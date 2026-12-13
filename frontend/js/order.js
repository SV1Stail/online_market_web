import { api } from "./api.js";
import { el, field } from "./dom.js";
import { DELIVERY_LABEL, ORDER_STATUS_LABEL, labelOf } from "./labels.js";
import { mountPage, showProblem } from "./layout.js";
import { formatDate, formatMoney } from "./money.js";
import { orderQuantityLabel } from "./order-limits.js";
import { formatDeliveryDate } from "./delivery-days.js";
import { orderToken, rememberOrder } from "./storage.js";

const shell = mountPage({ active: "cart" });
const root = el("div", { class: "stack" });
shell.main.append(el("h1", {}, ["Заказ"]), root);
const params = new URLSearchParams(window.location.search);
const number = params.get("number") || "";
const token = number ? orderToken(number) : "";

if (number && token) load(number, token);
else root.append(lookupForm(number));

function lookupForm(prefilled) {
  const numberInput = el("input", { type: "text", required: true, maxlength: "64", value: prefilled });
  const tokenInput = el("input", { type: "text", required: true, autocomplete: "off" });
  return el("form", { class: "card form-grid", onSubmit: (event) => find(event, numberInput, tokenInput) }, [
    el("p", {}, ["Если заказ оформлен в этом браузере, откройте его по номеру. Иначе введите номер и секретный доступ. Он не попадёт в адрес."]),
    field("Номер заказа", numberInput),
    field("Секретный доступ", tokenInput),
    el("button", { class: "button", type: "submit" }, ["Показать заказ"]),
  ]);
}

async function find(event, numberInput, tokenInput) {
  event.preventDefault();
  const orderNumber = numberInput.value.trim();
  const secret = tokenInput.value.trim();
  rememberOrder(orderNumber, secret);
  const url = new URL(window.location.href);
  url.search = `?number=${encodeURIComponent(orderNumber)}`;
  window.history.replaceState({}, "", url);
  await load(orderNumber, secret);
}

async function load(orderNumber, secret) {
  root.replaceChildren(el("p", { class: "muted" }, ["Загружаем заказ…"]));
  try {
    const payload = await api("/api/v1/orders:lookup", {
      method: "POST",
      body: { orderNumber, orderToken: secret },
    });
    render(payload.order);
  } catch (error) {
    root.replaceChildren(lookupForm(orderNumber));
    showProblem(shell, error, "Заказ не открылся. Проверьте номер и секретный доступ.");
  }
}

function render(order) {
  document.title = `${order.number} — Гольфстрим`;
  const delivery = order.delivery || {};
  root.replaceChildren(el("section", { class: "card stack" }, [
    el("p", { class: "eyebrow" }, [order.number]),
    el("h2", {}, [order.name || "Заказ"]),
    el("p", {}, [labelOf(ORDER_STATUS_LABEL, order.status)]),
    el("p", { class: "price" }, [formatMoney(order.total)]),
    el("p", { class: "muted" }, [`Создан ${formatDate(order.createdAt)} · обновлён ${formatDate(order.updatedAt)}`]),
    el("h3", {}, ["Состав"]),
    ...(order.items || []).map((item) => el("p", {}, [
      `${item.productName} × ${orderQuantityLabel(item)} — `,
      el("span", { class: "price" }, [formatMoney(item.lineTotal)]),
    ])),
    el("h3", {}, ["Получение"]),
    el("p", {}, [labelOf(DELIVERY_LABEL, delivery.method)]),
    formatDeliveryDate(delivery.deliveryDate) ? el("p", {}, [`Доставка ${formatDeliveryDate(delivery.deliveryDate)}`]) : null,
    delivery.city || delivery.address ? el("p", {}, [[delivery.city, delivery.address].filter(Boolean).join(", ")]) : null,
    delivery.comment ? el("p", {}, [delivery.comment]) : null,
    el("h3", {}, ["Контакты"]),
    el("p", {}, [order.customer?.fullName || ""]),
    el("p", {}, [order.customer?.phone || ""]),
    order.customer?.email ? el("p", {}, [order.customer.email]) : null,
    order.customerComment ? el("p", {}, [order.customerComment]) : null,
  ]));
}
