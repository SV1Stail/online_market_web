import { api } from "./api.js";
import { getOpenCart, itemCount } from "./cart-client.js";
import { el, field } from "./dom.js";
import { ORDER_STATUS_LABEL, labelOf } from "./labels.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { formatMoney } from "./money.js";
import { belowOrderMinimum, lineProblems, orderMinimumWarning, orderQuantityLabel, priceLabel } from "./order-limits.js";
import { checkoutKey, clearCart, clearCheckoutKey, readCart, rememberOrder } from "./storage.js";
import { DELIVERY_DAY_FULL, deliveryDayFull, isDeliveryDayError } from "./delivery-days.js";
import { mountMonthCalendar } from "./month-calendar.js";
import { PHONE_INVALID, isPhone, isPhoneError } from "./phone.js";

function isOrderMinimumError(error) {
  return String(error?.message || "").includes("below the minimum");
}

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
    if ((cart.items || []).some((item) => lineProblems(item).length > 0)) {
      shell.fail("В корзине есть товар ниже минимума. Увеличьте количество или уберите позицию.");
    }
    let places = [];
    try {
      const payload = await api("/api/v1/delivery-places");
      places = payload.places || [];
    } catch {
      places = [];
    }
    root.append(renderForm(cart, places));
  } catch (error) {
    showProblem(shell, error);
  }
}

function empty(message) {
  return el("div", { class: "empty" }, [el("p", {}, [message]), el("a", { class: "button", href: "cart.html" }, ["К корзине"])]);
}

function renderForm(cart, places) {
  const fullName = el("input", { type: "text", required: true, maxlength: "255", autocomplete: "name" });
  const phone = el("input", { type: "text", required: true, maxlength: "64", autocomplete: "tel" });
  const email = el("input", { type: "email", maxlength: "320", autocomplete: "email" });
  const city = el("select", { required: true });
  const deliveryDate = el("input", { type: "hidden" });
  const calendarHost = el("div");
  const dayNote = el("p", { class: "problem", hidden: true }, [DELIVERY_DAY_FULL]);
  const address = el("input", { type: "text", required: true, maxlength: "2000", autocomplete: "street-address" });
  const deliveryComment = el("textarea", { maxlength: "4000" });
  const customerComment = el("textarea", { maxlength: "4000" });
  const consent = el("input", { type: "checkbox", name: "privacyConsent" });
  const controls = {
    fullName, phone, email, deliveryDate, city, address, deliveryComment, customerComment, consent, deliveryDays: [],
  };
  city.append(el("option", { value: "" }, ["Выберите город"]));
  for (const place of places) city.append(el("option", { value: place.name }, [place.name]));
  const preferred = places.find((place) => place.name.toLowerCase() === "якутск");
  if (preferred) city.value = preferred.name;
  else if (places.length === 1) city.value = places[0].name;

  const lineBlocked = (cart.items || []).some((item) => lineProblems(item).length > 0);
  const belowMinimum = belowOrderMinimum(cart.total);
  const button = el("button", { class: "button", type: "submit", disabled: true }, ["Подтвердить заказ"]);
  const calendar = mountMonthCalendar(calendarHost, {
    selectable: new Set(),
    selected: "",
    onChange(value) {
      deliveryDate.value = value;
      refreshDay();
    },
  });
  const refreshDay = () => {
    const day = controls.deliveryDays.find((item) => item.date === deliveryDate.value);
    const full = deliveryDayFull(day);
    const missing = !city.value || !deliveryDate.value;
    const noDays = Boolean(city.value) && controls.deliveryDays.every((item) => deliveryDayFull(item));
    dayNote.hidden = !full && !noDays;
    dayNote.textContent = full ? DELIVERY_DAY_FULL : "В этот город пока нет дней доставки.";
    button.disabled = lineBlocked || belowMinimum || full || missing || !places.length || !consent.checked;
  };
  consent.addEventListener("change", refreshDay);
  const loadDays = async () => {
    controls.deliveryDays = [];
    deliveryDate.value = "";
    calendar.setSelected("");
    if (!city.value) {
      calendar.setSelectable(new Set());
      refreshDay();
      return;
    }
    try {
      const payload = await api("/api/v1/delivery-days", { query: { city: city.value } });
      controls.deliveryDays = payload.days || [];
    } catch (error) {
      showProblem(shell, error, "Дни доставки не открылись.");
      controls.deliveryDays = [];
    }
    const selectable = new Set();
    const titles = new Map();
    for (const day of controls.deliveryDays) {
      if (deliveryDayFull(day)) titles.set(day.date, DELIVERY_DAY_FULL);
      else selectable.add(day.date);
    }
    calendar.setSelectable(selectable, titles);
    refreshDay();
  };
  city.addEventListener("change", () => { loadDays(); });
  loadDays();
  const form = el("form", { class: "split", onSubmit: (event) => submit(event, controls) }, [
    el("div", { class: "card form-grid" }, [
      el("h2", {}, ["Контакты"]),
      field("Имя", fullName),
      field("Телефон", phone),
      field("Почта", email, "Необязательно"),
      el("h2", {}, ["Доставка"]),
      places.length ? null : el("p", { class: "problem" }, ["Города доставки пока не настроены."]),
      field("Город", city),
      el("div", { class: "field" }, [el("span", { class: "field-label" }, ["День доставки"]), calendarHost]),
      dayNote,
      field("Адрес", address),
      field("Комментарий к доставке", deliveryComment, "Необязательно"),
      field("Комментарий к заказу", customerComment),
      el("label", { class: "check policy-consent" }, [
        consent,
        el("span", {}, [
          "Я соглашаюсь с ",
          el("a", {
            href: "privacy.html",
            onClick: (event) => event.stopPropagation(),
          }, ["политикой конфиденциальности"]),
        ]),
      ]),
      el("div", { class: "order-submit" }, [
        button,
        el("div", { class: "order-notes" }, [
          belowMinimum ? el("p", {}, [orderMinimumWarning()]) : null,
          el("p", {}, ["Менеджер свяжется с Вами для подтверждения доставки в ближайшее время"]),
          el("p", {}, ["Доставка пн-пт 12:00-17:00, сб 11:00-15:00, вс выходной."]),
          el("p", {}, ["Оплата при получении наличными или картой. При оплате наличными скидка 3%"]),
        ]),
      ]),
    ]),
    el("aside", { class: "card stack" }, [
      el("h2", {}, ["Ваш заказ"]),
      ...(cart.items || []).map((item) => {
        const problems = lineProblems(item);
        return el("p", { class: problems.length ? "below-minimum" : "" }, [
          `${item.productName} × ${orderQuantityLabel(item)}`,
          el("br"),
          el("span", { class: "price" }, [priceLabel(item.unitPrice, item.unitOfMeasure)]),
          " · ",
          el("span", { class: "price" }, [formatMoney(item.lineTotal)]),
          ...problems.map((problem) => el("div", { class: "problem" }, [problem])),
        ]);
      }),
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
  const customer = {
    fullName: controls.fullName.value.trim(),
    phone: controls.phone.value.trim(),
    email: controls.email.value.trim(),
  };
  const delivery = {
    method: "DELIVERY_METHOD_COURIER",
    city: controls.city.value.trim(),
    address: controls.address.value.trim(),
    comment: controls.deliveryComment.value.trim(),
    deliveryDate: controls.deliveryDate.value,
  };
  if (!customer.fullName || !customer.phone) {
    shell.fail("Укажите имя и телефон.");
    return;
  }
  if (!isPhone(customer.phone)) {
    shell.fail(PHONE_INVALID);
    return;
  }
  if (!delivery.city) {
    shell.fail("Выберите город доставки.");
    return;
  }
  if (!delivery.deliveryDate) {
    shell.fail("Выберите день доставки.");
    return;
  }
  const selectedDay = (controls.deliveryDays || []).find((day) => day.date === delivery.deliveryDate);
  if (deliveryDayFull(selectedDay)) {
    shell.fail(DELIVERY_DAY_FULL);
    return;
  }
  if (!delivery.address) {
    shell.fail("Напишите адрес доставки.");
    return;
  }
  if (!controls.consent.checked) {
    shell.fail("Подтвердите согласие с политикой конфиденциальности.");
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
      button.disabled = !controls.consent.checked;
      return;
    }
    if ((fresh.cart.items || []).some((item) => lineProblems(item).length > 0)) {
      shell.fail("В корзине есть товар ниже минимума. Увеличьте количество или уберите позицию.");
      button.disabled = !controls.consent.checked;
      return;
    }
    if (belowOrderMinimum(fresh.cart.total)) {
      shell.fail(orderMinimumWarning());
      button.disabled = true;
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
    shell.fail("");
    renderSuccess(payload.order);
  } catch (error) {
    if (isDeliveryDayError(error)) {
      shell.fail(DELIVERY_DAY_FULL);
      button.disabled = !controls.consent.checked;
      return;
    }
    if (isOrderMinimumError(error)) {
      shell.fail(orderMinimumWarning());
      button.disabled = true;
      return;
    }
    if (isPhoneError(error)) {
      shell.fail(PHONE_INVALID);
      button.disabled = !controls.consent.checked;
      return;
    }
    showProblem(shell, error, "Заказ не создан. Проверьте, что корзина открыта, в ней есть товары и все они в наличии.");
    button.disabled = !controls.consent.checked;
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
