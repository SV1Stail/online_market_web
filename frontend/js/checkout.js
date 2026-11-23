import { api } from "./api.js";
import { getOpenCart, itemCount } from "./cart-client.js";
import { el, field } from "./dom.js";
import { DELIVERY_LABEL, ORDER_STATUS_LABEL, labelOf } from "./labels.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { formatMoney } from "./money.js";
import { checkoutKey, clearCart, clearCheckoutKey, readCart, rememberOrder } from "./storage.js";

const shell = mountPage({ active: "cart" });
const root = el("div", { class: "stack" });
shell.main.append(el("h1", {}, ["Оформление"]), root);
load();

async function load() {
  if (!readCart()) {
    root.append(empty("Сначала добавьте товары в корзину."));
    return;
  }
  try {
    const { cart, notice } = await getOpenCart();
    if (notice) shell.notify(notice);
    setCartCount(itemCount(cart));
    if (cart.status !== "CART_STATUS_OPEN" || !(cart.items || []).length) {
      root.append(empty("Для заказа нужна открытая корзина с товарами."));
      return;
    }
    if ((cart.items || []).some((item) => item.availability !== "PRODUCT_AVAILABILITY_AVAILABLE")) {
      shell.fail("В корзине есть товар, которого нет в наличии. Уберите его перед оформлением.");
    }
    root.append(renderForm(cart));
  } catch (error) {
    showProblem(shell, error);
  }
}

function empty(message) {
  return el("div", { class: "empty" }, [el("p", {}, [message]), el("a", { class: "button", href: "cart.html" }, ["К корзине"])]);
}

function renderForm(cart) {
  const fullName = el("input", { type: "text", required: true, maxlength: "255", autocomplete: "name" });
  const phone = el("input", { type: "text", required: true, maxlength: "64", autocomplete: "tel" });
  const email = el("input", { type: "email", maxlength: "320", autocomplete: "email" });
  const pickup = el("input", { type: "radio", name: "delivery", value: "DELIVERY_METHOD_PICKUP", checked: true });
  const courier = el("input", { type: "radio", name: "delivery", value: "DELIVERY_METHOD_COURIER" });
  const city = el("input", { type: "text", maxlength: "255", value: "Якутск" });
  const address = el("input", { type: "text", maxlength: "2000", autocomplete: "street-address" });
  const deliveryComment = el("textarea", { maxlength: "4000" });
  const customerComment = el("textarea", { maxlength: "4000" });
  const courierFields = el("div", { class: "form-grid", hidden: true }, [
    field("Город", city),
    field("Адрес", address),
    field("Комментарий к доставке", deliveryComment),
  ]);
  const toggle = () => { courierFields.hidden = !courier.checked; };
  pickup.addEventListener("change", toggle);
  courier.addEventListener("change", toggle);

  const form = el("form", { class: "split", onSubmit: (event) => submit(event, {
    fullName, phone, email, courier, city, address, deliveryComment, customerComment,
  }) }, [
    el("div", { class: "card form-grid" }, [
      el("h2", {}, ["Контакты"]),
      field("Имя", fullName),
      field("Телефон", phone),
      field("Почта", email, "Необязательно"),
      el("fieldset", { class: "form-grid" }, [
        el("legend", { class: "field-label" }, ["Получение"]),
        el("label", { class: "check" }, [pickup, DELIVERY_LABEL.DELIVERY_METHOD_PICKUP]),
        el("label", { class: "check" }, [courier, DELIVERY_LABEL.DELIVERY_METHOD_COURIER]),
      ]),
      courierFields,
      field("Комментарий к заказу", customerComment),
      el("button", { class: "button", type: "submit" }, ["Подтвердить заказ"]),
    ]),
    el("aside", { class: "card stack" }, [
      el("h2", {}, ["Ваш заказ"]),
      ...(cart.items || []).map((item) => el("p", {}, [`${item.productName} × ${item.quantity}`, el("br"), formatMoney(item.lineTotal)])),
      el("div", { class: "total-row" }, [el("span", {}, ["Итого"]), el("strong", {}, [formatMoney(cart.total)])]),
      el("p", { class: "muted" }, ["Итог посчитает магазин. Повторная отправка той же формы не создаст второй заказ."]),
    ]),
  ]);
  return form;
}

async function submit(event, controls) {
  event.preventDefault();
  const stored = readCart();
  if (!stored) {
    shell.fail("Корзина не найдена.");
    return;
  }
  const method = controls.courier.checked ? "DELIVERY_METHOD_COURIER" : "DELIVERY_METHOD_PICKUP";
  const customer = {
    fullName: controls.fullName.value.trim(),
    phone: controls.phone.value.trim(),
    email: controls.email.value.trim(),
  };
  const delivery = {
    method,
    city: method === "DELIVERY_METHOD_COURIER" ? controls.city.value.trim() : "",
    address: method === "DELIVERY_METHOD_COURIER" ? controls.address.value.trim() : "",
    comment: controls.deliveryComment.value.trim(),
  };
  if (!customer.fullName || !customer.phone) {
    shell.fail("Укажите имя и телефон.");
    return;
  }
  if (method === "DELIVERY_METHOD_COURIER" && (!delivery.city || !delivery.address)) {
    shell.fail("Для доставки курьером нужны город и адрес.");
    return;
  }
  const customerComment = controls.customerComment.value.trim();
  const fingerprint = JSON.stringify({ cartId: stored.id, customer, delivery, customerComment });
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const fresh = await getOpenCart();
    if (fresh.cart.status !== "CART_STATUS_OPEN" || !(fresh.cart.items || []).length) {
      shell.fail("Корзина пустая, истекла или уже оформлена.");
      button.disabled = false;
      return;
    }
    const payload = await api("/api/v1/orders", {
      method: "POST",
      body: {
        cartId: fresh.stored.id,
        cartToken: fresh.stored.token,
        customer,
        delivery,
        customerComment,
        idempotencyKey: checkoutKey(fingerprint),
      },
    });
    rememberOrder(payload.order.number, payload.orderToken);
    clearCart();
    clearCheckoutKey();
    setCartCount(0);
    renderSuccess(payload.order);
  } catch (error) {
    showProblem(shell, error, "Заказ не создан. Проверьте, что корзина открыта, в ней есть товары и все они в наличии.");
    button.disabled = false;
  }
}

function renderSuccess(order) {
  root.replaceChildren(el("section", { class: "card stack" }, [
    el("h2", {}, ["Заказ принят"]),
    el("p", {}, ["Номер заказа: ", el("strong", {}, [order.number])]),
    el("p", {}, ["Статус: ", labelOf(ORDER_STATUS_LABEL, order.status)]),
    el("p", { class: "price" }, [formatMoney(order.total)]),
    el("p", {}, ["Номер сохранён в этом браузере. Без сохранённого доступа открыть заказ позже не получится: не отправляйте ссылку с секретом и не копируйте его в адресную строку."]),
    el("a", { class: "button", href: `order.html?number=${encodeURIComponent(order.number)}` }, ["Открыть заказ"]),
  ]));
}
