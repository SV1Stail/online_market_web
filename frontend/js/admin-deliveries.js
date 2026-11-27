import { api } from "./api.js";
import { el, field } from "./dom.js";
import { mountPage, showProblem } from "./layout.js";
import { requireStaff } from "./staff.js";
import { formatDeliveryDate, weekdayName } from "./delivery-days.js";
import { mountMonthCalendar, shopHorizon } from "./month-calendar.js";

const SCHEDULE_ALL = "DELIVERY_SCHEDULE_KIND_ALL";
const SCHEDULE_WEEKDAYS = "DELIVERY_SCHEDULE_KIND_WEEKDAYS";
const SCHEDULE_DATES = "DELIVERY_SCHEDULE_KIND_DATES";

const staff = requireStaff();
if (staff && document.body.dataset.page === "deliveries") initDeliveries();

function initDeliveries() {
  const shell = mountPage({ active: "deliveries", admin: true });
  const editor = el("div", {});
  const list = el("div", { class: "stack" });
  shell.main.append(
    el("h1", {}, ["Доставки"]),
    el("p", { class: "muted" }, ["Город или посёлок, сколько адресов можно привезти за день и в какие дни туда есть доставка. Отменённые заказы место не занимают."]),
    editor,
    list,
  );
  let places = [];
  let editing = null;
  renderEditor();
  load();

  async function load() {
    try {
      const payload = await api("/api/v1/delivery-places");
      places = payload.places || [];
      renderList();
    } catch (error) {
      showProblem(shell, error, "Список городов не открылся.");
    }
  }

  function renderList() {
    if (!places.length) {
      list.replaceChildren(el("div", { class: "empty" }, ["Городов доставки пока нет."]));
      return;
    }
    list.replaceChildren(el("div", { class: "stack" }, places.map((place) => el("article", { class: "card stack" }, [
      el("strong", {}, [place.name]),
      el("p", { class: "muted" }, [`До ${place.dailyLimit || 0} адресов в день. ${scheduleLabel(place)}`]),
      el("div", { class: "button-row" }, [
        el("button", { class: "button secondary", type: "button", onClick: () => edit(place) }, ["Изменить"]),
        el("button", { class: "button danger", type: "button", onClick: () => remove(place) }, ["Удалить"]),
      ]),
    ]))));
  }

  function edit(place) {
    editing = place;
    renderEditor();
  }

  function renderEditor() {
    const current = editing;
    const name = el("input", { type: "text", maxlength: "255", required: true, value: current?.name || "" });
    const limit = el("input", { type: "number", min: "0", max: "10000", required: true, value: String(current?.dailyLimit ?? 20) });
    const kind = current?.scheduleKind || SCHEDULE_ALL;
    const selected = new Set(kind === SCHEDULE_DATES ? (current?.dates || []) : []);
    const all = el("input", { type: "radio", name: "schedule", value: SCHEDULE_ALL, checked: kind === SCHEDULE_ALL });
    const weekdays = el("input", { type: "radio", name: "schedule", value: SCHEDULE_WEEKDAYS, checked: kind === SCHEDULE_WEEKDAYS });
    const dates = el("input", { type: "radio", name: "schedule", value: SCHEDULE_DATES, checked: kind === SCHEDULE_DATES });
    const calendar = el("div", { hidden: kind !== SCHEDULE_DATES });
    const horizon = shopHorizon(60);
    mountMonthCalendar(calendar, {
      multiple: true,
      selectable: new Set(horizon),
      selected,
      min: horizon[0],
      max: horizon[horizon.length - 1],
      titles: new Map(),
      closedTitle: "Этот день вне ближайших 60 дней.",
    });
    const paint = () => {
      calendar.hidden = selectedKind() !== SCHEDULE_DATES;
    };
    const selectedKind = () => [all, weekdays, dates].find((input) => input.checked)?.value || SCHEDULE_ALL;
    for (const input of [all, weekdays, dates]) input.addEventListener("change", paint);
    paint();
    editor.replaceChildren(el("form", { class: "card stack", onSubmit: (event) => save(event, current, name, limit, selectedKind, selected) }, [
      el("h2", {}, [current ? "Изменить место" : "Новый город или посёлок"]),
      field("Название", name),
      field("Адресов в день", limit),
      el("fieldset", { class: "stack" }, [
        el("legend", {}, ["Дни доставки"]),
        el("label", { class: "check" }, [all, "Все дни"]),
        el("label", { class: "check" }, [weekdays, "Только будние"]),
        el("label", { class: "check" }, [dates, "Отдельные дни"]),
      ]),
      calendar,
      el("div", { class: "button-row" }, [
        el("button", { class: "button", type: "submit" }, [current ? "Сохранить" : "Добавить"]),
        current ? el("button", { class: "button secondary", type: "button", onClick: () => { editing = null; renderEditor(); } }, ["Отмена"]) : null,
      ]),
    ]));
  }

  async function save(event, current, name, limit, selectedKind, selected) {
    event.preventDefault();
    const title = name.value.trim();
    const dailyLimit = Number(limit.value);
    const scheduleKind = selectedKind();
    if (!title) {
      shell.fail("Укажите название.");
      return;
    }
    if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || dailyLimit > 10000) {
      shell.fail("Лимит должен быть целым числом от 0 до 10 000.");
      return;
    }
    const dates = scheduleKind === SCHEDULE_DATES ? [...selected].sort() : [];
    if (scheduleKind === SCHEDULE_DATES && !dates.length) {
      shell.fail("Отметьте хотя бы один день.");
      return;
    }
    const body = { name: title, dailyLimit, scheduleKind, dates };
    try {
      if (current?.id) {
        await api(`/api/v1/admin/delivery-places/${current.id}`, { method: "PATCH", auth: true, body });
        shell.notify(`${title} сохранён.`);
      } else {
        await api("/api/v1/admin/delivery-places", { method: "POST", auth: true, body });
        shell.notify(`${title} добавлен.`);
      }
      editing = null;
      renderEditor();
      load();
    } catch (error) {
      if (String(error?.message || "").includes("already exists")) {
        shell.fail("Такой город уже есть.");
        return;
      }
      showProblem(shell, error, "Город не сохранился.");
    }
  }

  async function remove(place) {
    if (!window.confirm(`Удалить «${place.name}»? Уже оформленные заказы останутся.`)) return;
    try {
      await api(`/api/v1/admin/delivery-places/${place.id}`, { method: "DELETE", auth: true });
      if (editing?.id === place.id) {
        editing = null;
        renderEditor();
      }
      shell.notify(`${place.name} удалён.`);
      load();
    } catch (error) {
      showProblem(shell, error, "Город не удалён.");
    }
  }
}

function scheduleLabel(place) {
  if (place.scheduleKind === SCHEDULE_WEEKDAYS) return "Будни.";
  if (place.scheduleKind === SCHEDULE_DATES) {
    const dates = (place.dates || []).map((date) => `${weekdayName(date)} ${formatDeliveryDate(date)}`);
    return dates.length ? dates.join(", ") : "Дни не выбраны.";
  }
  return "Все дни.";
}

