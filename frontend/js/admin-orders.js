import { api } from "./api.js";
import { el, field } from "./dom.js";
import {
  EVENT_LABEL,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABEL,
  isTerminalStatus,
  labelOf,
} from "./labels.js";
import { mountPage, showProblem } from "./layout.js";
import { formatDate, formatMoney, minorToRublesInput, rublesToMinor } from "./money.js";
import { readStaff } from "./storage.js";
import { requireStaff } from "./staff.js";
import { DELIVERY_DAY_FULL, deliveryDayFull, formatDeliveryDate, isDeliveryDayError } from "./delivery-days.js";
import { mountMonthCalendar } from "./month-calendar.js";
import { PHONE_INVALID, isPhone, isPhoneError } from "./phone.js";

const STATUS_OPTIONS = Object.entries(ORDER_STATUS_LABEL);

const staff = requireStaff();
const page = document.body.dataset.page;
if (staff && page === "orders") initOrders();
if (staff && page === "order") initOrder();

function initOrders() {
  const shell = mountPage({ active: "orders", admin: true });
  const query = el("input", { type: "search" });
  const createdFrom = el("input", { type: "date" });
  const createdTo = el("input", { type: "date" });
  const mine = el("input", { type: "checkbox" });
  const statusBox = el("div", { class: "button-row" }, STATUS_OPTIONS.map(([value, text]) => el("label", { class: "check" }, [
    el("input", { type: "checkbox", value }),
    text,
  ])));
  const table = el("div", { class: "table-wrap" });
  const more = el("button", { class: "button secondary", type: "button", hidden: true }, ["Показать ещё"]);
  let nextPageToken = "";
  let orders = [];

  shell.main.append(
    el("h1", {}, ["Заказы"]),
    el("form", { class: "toolbar", onSubmit: (event) => { event.preventDefault(); load(true); } }, [
      field("Поиск", query),
      field("Создан с", createdFrom),
      field("Создан по", createdTo),
      el("label", { class: "check" }, [mine, "Только мои"]),
      statusBox,
      el("button", { class: "button", type: "submit" }, ["Найти"]),
    ]),
    table,
    more,
  );
  more.addEventListener("click", () => load(false));
  load(true);

  async function load(reset) {
    if (reset) {
      orders = [];
      nextPageToken = "";
    }
    const current = readStaff();
    try {
      const payload = await api("/api/v1/admin/orders", {
        auth: true,
        query: {
          "filter.query": query.value.trim(),
          "filter.statuses": [...statusBox.querySelectorAll("input:checked")].map((input) => input.value),
          "filter.createdFrom": createdFrom.value ? startOfDay(createdFrom.value) : undefined,
          "filter.createdTo": createdTo.value ? nextDay(createdTo.value) : undefined,
          "filter.assignedAdminId": mine.checked ? current?.user?.id : undefined,
          "page.pageSize": 20,
          "page.pageToken": reset ? undefined : nextPageToken,
        },
      });
      orders = orders.concat(payload.orders || []);
      nextPageToken = payload.page?.nextPageToken || "";
      render();
    } catch (error) {
      showProblem(shell, error);
    }
  }

  function render() {
    more.hidden = !nextPageToken;
    if (!orders.length) {
      table.replaceChildren(el("div", { class: "empty" }, ["Заказов не найдено."]));
      return;
    }
    table.replaceChildren(el("table", {}, [
      el("thead", {}, [el("tr", {}, ["Номер", "Покупатель", "Статус", "Сумма", "Доставка", "Создан"].map((title) => el("th", {}, [title])))]),
      el("tbody", {}, orders.map((entry) => {
        const order = entry.order || {};
        return el("tr", {}, [
          el("td", {}, [el("a", { href: `order.html?id=${encodeURIComponent(order.id)}` }, [order.number || "Заказ"])]),
          el("td", {}, [order.customer?.fullName || "", el("div", { class: "muted" }, [order.customer?.phone || ""])]),
          el("td", {}, [labelOf(ORDER_STATUS_LABEL, order.status)]),
          el("td", {}, [formatMoney(order.total)]),
          el("td", {}, [formatDeliveryDate(order.delivery?.deliveryDate) || "—"]),
          el("td", {}, [formatDate(order.createdAt)]),
        ]);
      })),
    ]));
  }
}

function initOrder() {
  const shell = mountPage({ active: "orders", admin: true });
  const orderId = new URLSearchParams(window.location.search).get("id") || "";
  const root = el("div", { class: "stack" });
  shell.main.append(el("a", { href: "orders.html" }, ["← К заказам"]), root);
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    root.append(el("div", { class: "empty" }, ["Не указан заказ."]));
    return;
  }
  load();

  async function load() {
    try {
      const [orderPayload, eventsPayload, placesPayload] = await Promise.all([
        api(`/api/v1/admin/orders/${orderId}`, { auth: true }),
        api(`/api/v1/admin/orders/${orderId}/events`, { auth: true, query: { "page.pageSize": 50 } }),
        api("/api/v1/delivery-places").catch(() => ({ places: [] })),
      ]);
      render(orderPayload.order, eventsPayload.events || [], placesPayload.places || []);
    } catch (error) {
      showProblem(shell, error, "Заказ не найден.");
    }
  }

  function render(entry, events, places) {
    const order = entry?.order || {};
    const terminal = isTerminalStatus(order.status);
    const version = String(order.version ?? "0");
    document.title = `${order.number || "Заказ"} — кабинет`;
    const current = readStaff();
    root.replaceChildren(
      el("section", { class: "card stack" }, [
        el("p", { class: "eyebrow" }, [order.number || ""]),
        el("h1", {}, [order.name || "Заказ"]),
        el("p", {}, [labelOf(ORDER_STATUS_LABEL, order.status), " · ", formatMoney(order.total)]),
        el("p", { class: "muted" }, [`Обновлён ${formatDate(order.updatedAt)}`]),
      ]),
      detailsForm(entry, version, terminal, current, places),
      itemsPanel(order, version, terminal),
      statusPanel(order, version, terminal),
      eventsPanel(events),
    );
  }

  function detailsForm(entry, version, terminal, current, places) {
    const order = entry.order || {};
    const customer = order.customer || {};
    const delivery = order.delivery || {};
    const name = el("input", { type: "text", maxlength: "255", value: order.name || "", disabled: terminal });
    const fullName = el("input", { type: "text", maxlength: "255", value: customer.fullName || "", disabled: terminal });
    const phone = el("input", { type: "text", maxlength: "64", value: customer.phone || "", disabled: terminal });
    const email = el("input", { type: "email", maxlength: "320", value: customer.email || "", disabled: terminal });
    const city = el("select", { disabled: terminal, required: !terminal });
    const deliveryDate = el("input", { type: "hidden", value: delivery.deliveryDate || "" });
    const calendarHost = el("div");
    const known = new Set((places || []).map((place) => place.name));
    if (delivery.city && !known.has(delivery.city)) city.append(el("option", { value: delivery.city }, [delivery.city]));
    city.append(el("option", { value: "" }, ["Выберите город"]));
    for (const place of places || []) city.append(el("option", { value: place.name }, [place.name]));
    city.value = delivery.city || "";
    const calendar = mountMonthCalendar(calendarHost, {
      selectable: new Set(),
      selected: delivery.deliveryDate || "",
      readOnly: terminal,
      onChange(value) { deliveryDate.value = value; },
    });
    const fillDates = async (selected) => {
      deliveryDate.value = selected || "";
      calendar.setSelected(selected || "");
      if (!city.value) {
        calendar.setSelectable(new Set());
        return;
      }
      try {
        const payload = await api("/api/v1/delivery-days", { query: { city: city.value } });
        const selectable = new Set();
        const titles = new Map();
        for (const day of payload.days || []) {
          const keepCurrent = day.date === delivery.deliveryDate;
          if (deliveryDayFull(day) && !keepCurrent) titles.set(day.date, DELIVERY_DAY_FULL);
          else selectable.add(day.date);
        }
        if (selected && !selectable.has(selected)) selectable.add(selected);
        calendar.setSelectable(selectable, titles);
        calendar.setSelected(selected || "");
        deliveryDate.value = selected || "";
      } catch (error) {
        showProblem(shell, error, "Дни доставки не открылись.");
      }
    };
    if (!terminal) city.addEventListener("change", () => fillDates(""));
    fillDates(delivery.deliveryDate || "");
    const address = el("input", { type: "text", value: delivery.address || "", disabled: terminal });
    const deliveryComment = el("textarea", { maxlength: "4000", value: delivery.comment || "", disabled: terminal });
    const customerComment = el("textarea", { maxlength: "4000", value: order.customerComment || "", disabled: terminal });
    const internalComment = el("textarea", { maxlength: "4000", value: entry.internalComment || "", disabled: terminal });
    const assigned = el("input", { type: "checkbox", checked: entry.assignedAdminId && entry.assignedAdminId === current?.user?.id, disabled: terminal });
    return el("form", { class: "card form-grid", onSubmit: (event) => saveDetails(event, version, {
      name, fullName, phone, email, deliveryDate, city, address, deliveryComment, customerComment, internalComment, assigned, current,
    }) }, [
      el("h2", {}, ["Данные"]),
      field("Название", name),
      el("div", { class: "two" }, [field("Имя", fullName), field("Телефон", phone)]),
      field("Почта", email),
      el("p", {}, ["Доставка курьером"]),
      field("Город", city),
      el("div", { class: "field" }, [el("span", { class: "field-label" }, ["День доставки"]), calendarHost]),
      field("Адрес", address),
      field("Комментарий к доставке", deliveryComment),
      field("Комментарий покупателя", customerComment),
      field("Внутренний комментарий", internalComment),
      el("label", { class: "check" }, [assigned, "Я ответственный"]),
      entry.assignedAdminId && entry.assignedAdminId !== current?.user?.id
        ? el("p", { class: "muted" }, [`Сейчас назначен другой сотрудник: ${entry.assignedAdminId}. Снятие флажка очистит назначение.`])
        : null,
      terminal ? el("p", { class: "muted" }, ["Завершённый и отменённый заказ нельзя менять."]) : el("button", { class: "button", type: "submit" }, ["Сохранить данные"]),
    ]);
  }

  async function saveDetails(event, version, controls) {
    event.preventDefault();
    if (!isPhone(controls.phone.value)) {
      shell.fail(controls.phone.value.trim() ? PHONE_INVALID : "Укажите телефон.");
      return;
    }
    if (!controls.deliveryDate.value) {
      shell.fail("Укажите день доставки.");
      return;
    }
    if (!controls.city.value.trim() || !controls.address.value.trim()) {
      shell.fail("Нужны город и адрес доставки.");
      return;
    }
    try {
      await api(`/api/v1/admin/orders/${orderId}`, {
        method: "PATCH",
        auth: true,
        body: {
          orderId,
          patch: {
            name: controls.name.value.trim(),
            customer: {
              fullName: controls.fullName.value.trim(),
              phone: controls.phone.value.trim(),
              email: controls.email.value.trim(),
            },
            delivery: {
              method: "DELIVERY_METHOD_COURIER",
              deliveryDate: controls.deliveryDate.value,
              city: controls.city.value.trim(),
              address: controls.address.value.trim(),
              comment: controls.deliveryComment.value.trim(),
            },
            customerComment: controls.customerComment.value.trim(),
            internalComment: controls.internalComment.value.trim(),
            assignedAdminId: controls.assigned.checked ? controls.current?.user?.id || "" : "",
          },
          updateMask: "name,customer,delivery,customerComment,internalComment,assignedAdminId",
          expectedVersion: version,
        },
      });
      shell.notify("Данные заказа сохранены.");
      load();
    } catch (error) {
      if (isDeliveryDayError(error)) {
        shell.fail(DELIVERY_DAY_FULL);
        return;
      }
      if (isPhoneError(error)) {
        shell.fail(PHONE_INVALID);
        return;
      }
      showProblem(shell, error, "Данные заказа не сохранились.");
      if (error?.status === 409) load();
    }
  }

  function itemsPanel(order, version, terminal) {
    const productQuery = el("input", { type: "search", placeholder: "Название товара" });
    const results = el("div", { class: "stack" });
    const quantity = el("input", { class: "qty", type: "number", min: "1", max: "10000", value: "1" });
    const customPrice = el("input", { type: "text", placeholder: "Цена каталога" });
    let picked = "";
    return el("section", { class: "card stack" }, [
      el("h2", {}, ["Состав"]),
      ...(order.items || []).map((item) => itemRow(item, version, terminal)),
      terminal ? null : el("form", { class: "form-grid", onSubmit: (event) => addItem(event, version, pickedId, quantity, customPrice) }, [
        el("h3", {}, ["Добавить товар"]),
        el("div", { class: "button-row" }, [
          productQuery,
          el("button", { class: "button secondary", type: "button", onClick: () => searchProducts(productQuery, results, (id) => { picked = id; }) }, ["Найти"]),
        ]),
        results,
        el("div", { class: "two" }, [field("Количество", quantity), field("Своя цена, ₽", customPrice, "Пусто — цена из каталога")]),
        el("button", { class: "button", type: "submit" }, ["Добавить"]),
      ]),
    ]);

    function pickedId() { return picked; }
  }

  function itemRow(item, version, terminal) {
    const name = el("input", { type: "text", maxlength: "255", value: item.productName || "", disabled: terminal });
    const quantity = el("input", { class: "qty", type: "number", min: "1", max: "10000", value: String(item.quantity || 1), disabled: terminal });
    const price = el("input", { type: "text", value: minorToRublesInput(item.unitPrice?.minorUnits), disabled: terminal });
    return el("form", { class: "line", onSubmit: (event) => saveItem(event, item, version, name, quantity, price) }, [
      field("Название", name),
      field("Количество", quantity),
      field("Цена, ₽", price),
      terminal ? el("strong", {}, [formatMoney(item.lineTotal)]) : el("div", { class: "button-row" }, [
        el("button", { class: "button secondary", type: "submit" }, ["Сохранить"]),
        el("button", { class: "button secondary", type: "button", onClick: () => removeItem(item, version) }, ["Убрать"]),
      ]),
    ]);
  }

  async function saveItem(event, item, version, name, quantity, price) {
    event.preventDefault();
    const count = Number(quantity.value);
    if (!name.value.trim() || !Number.isInteger(count) || count < 1 || count > 10000) {
      shell.fail("Проверьте название и количество от 1 до 10 000.");
      return;
    }
    let minorUnits;
    try {
      minorUnits = rublesToMinor(price.value);
    } catch (error) {
      shell.fail(error.message);
      return;
    }
    try {
      await api(`/api/v1/admin/orders/${orderId}/items/${item.id}`, {
        method: "PATCH",
        auth: true,
        body: {
          orderId,
          itemId: item.id,
          patch: {
            productName: name.value.trim(),
            quantity: count,
            unitPrice: { minorUnits, currencyCode: "RUB" },
          },
          updateMask: "productName,quantity,unitPrice",
          expectedVersion: version,
        },
      });
      shell.notify("Позиция сохранена.");
      load();
    } catch (error) {
      showProblem(shell, error, "Позиция не сохранилась.");
      if (error?.status === 409) load();
    }
  }

  async function removeItem(item, version) {
    if (!window.confirm("Убрать позицию из заказа?")) return;
    try {
      await api(`/api/v1/admin/orders/${orderId}/items/${item.id}`, {
        method: "DELETE",
        auth: true,
        query: { expectedVersion: version },
      });
      shell.notify("Позиция убрана.");
      load();
    } catch (error) {
      showProblem(shell, error, "Позицию не удалось убрать.");
    }
  }

  async function searchProducts(input, results, pick) {
    try {
      const payload = await api("/api/v1/admin/products", {
        auth: true,
        query: { "filter.query": input.value.trim(), "page.pageSize": 8 },
      });
      const products = (payload.products || []).filter((product) => product.availability !== "PRODUCT_AVAILABILITY_ARCHIVED");
      results.replaceChildren(...products.map((product) => el("button", {
        type: "button",
        class: "button secondary",
        onClick: () => {
          pick(product.id);
          results.replaceChildren(el("p", {}, [`Выбран: ${product.name}`]));
        },
      }, [`${product.name} · ${formatMoney(product.price)}`])));
      if (!products.length) results.replaceChildren(el("p", { class: "muted" }, ["Ничего не найдено."]));
    } catch (error) {
      showProblem(shell, error);
    }
  }

  async function addItem(event, version, pickedId, quantity, customPrice) {
    event.preventDefault();
    const productId = pickedId();
    const count = Number(quantity.value);
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(count) || count < 1 || count > 10000) {
      shell.fail("Выберите товар и укажите количество от 1 до 10 000.");
      return;
    }
    const body = { orderId, productId, quantity: count, expectedVersion: version };
    if (customPrice.value.trim()) {
      try {
        body.unitPrice = { minorUnits: rublesToMinor(customPrice.value), currencyCode: "RUB" };
      } catch (error) {
        shell.fail(error.message);
        return;
      }
    }
    try {
      await api(`/api/v1/admin/orders/${orderId}/items`, { method: "POST", auth: true, body });
      shell.notify("Позиция добавлена.");
      load();
    } catch (error) {
      showProblem(shell, error, "Позицию не удалось добавить.");
      if (error?.status === 409) load();
    }
  }

  function statusPanel(order, version, terminal) {
    const next = NEXT_ORDER_STATUS[order.status] || [];
    const comment = el("textarea", { maxlength: "4000", disabled: terminal });
    return el("section", { class: "card stack" }, [
      el("h2", {}, ["Статус"]),
      el("p", {}, [labelOf(ORDER_STATUS_LABEL, order.status)]),
      terminal || !next.length ? el("p", { class: "muted" }, ["Дальше статус не меняется."]) : field("Комментарий к смене", comment),
      el("div", { class: "button-row" }, next.map((status) => el("button", {
        class: status === "ORDER_STATUS_CANCELLED" ? "button danger" : "button",
        type: "button",
        onClick: () => changeStatus(status, version, comment),
      }, [labelOf(ORDER_STATUS_LABEL, status)]))),
    ]);
  }

  async function changeStatus(status, version, comment) {
    try {
      await api(`/api/v1/admin/orders/${orderId}:changeStatus`, {
        method: "POST",
        auth: true,
        body: { orderId, status, comment: comment.value.trim(), expectedVersion: version },
      });
      shell.notify("Статус обновлён.");
      load();
    } catch (error) {
      showProblem(shell, error, "Такой переход статуса сейчас недоступен.");
      if (error?.status === 409) load();
    }
  }

  function eventsPanel(events) {
    return el("section", { class: "card" }, [
      el("h2", {}, ["История"]),
      el("div", { class: "events" }, (events.length ? events : [null]).map((event) => event ? el("article", { class: "event" }, [
        el("strong", {}, [labelOf(EVENT_LABEL, event.type)]),
        el("div", { class: "muted" }, [formatDate(event.createdAt)]),
        event.comment ? el("p", {}, [event.comment]) : null,
        ...(event.changes || []).map((change) => el("p", { class: "muted" }, [`${change.fieldPath}: ${change.oldValue || "—"} → ${change.newValue || "—"}`])),
      ]) : el("p", { class: "muted" }, ["Событий пока нет."]))),
    ]);
  }
}

function startOfDay(dateValue) {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(year, month - 1, day).toISOString();
}

function nextDay(dateValue) {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(year, month - 1, day + 1).toISOString();
}
