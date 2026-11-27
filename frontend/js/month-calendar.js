import { el } from "./dom.js";

const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

export function shopTodayISO() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Yakutsk",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addISODays(iso, count) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + count));
  return date.toISOString().slice(0, 10);
}

export function shopHorizon(count) {
  const today = shopTodayISO();
  const dates = [];
  for (let index = 0; index < count; index += 1) dates.push(addISODays(today, index));
  return dates;
}

function monthParts(iso) {
  const [year, month] = iso.split("-").map(Number);
  return { year, month };
}

function isoFromParts(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function mountMonthCalendar(container, options = {}) {
  const state = {
    selectable: options.selectable || new Set(),
    titles: options.titles || new Map(),
    multiple: Boolean(options.multiple),
    readOnly: Boolean(options.readOnly),
    selected: options.multiple ? (options.selected || new Set()) : (options.selected || ""),
    min: options.min || shopTodayISO(),
    max: options.max || addISODays(shopTodayISO(), 59),
    onChange: options.onChange || (() => {}),
    closedTitle: options.closedTitle ?? "В этот день доставки нет.",
  };
  const initial = state.multiple ? ([...state.selected][0] || state.min) : (state.selected || state.min);
  let cursor = monthParts(initial);

  function selectedHas(iso) {
    return state.multiple ? state.selected.has(iso) : state.selected === iso;
  }

  function canSelect(iso) {
    return iso >= state.min && iso <= state.max && state.selectable.has(iso);
  }

  function shift(delta) {
    const date = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1));
    cursor = { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
    render();
  }

  function choose(iso) {
    if (state.readOnly || !canSelect(iso)) return;
    if (state.multiple) {
      if (state.selected.has(iso)) state.selected.delete(iso);
      else state.selected.add(iso);
      state.onChange(state.selected);
    } else {
      state.selected = state.selected === iso ? "" : iso;
      state.onChange(state.selected);
    }
    render();
  }

  function render() {
    const { year, month } = cursor;
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const previousDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
    const cells = [];
    for (let index = firstWeekday; index > 0; index -= 1) {
      const day = previousDays - index + 1;
      const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
      cells.push({ iso: isoFromParts(previous.year, previous.month, day), day, outside: true });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({ iso: isoFromParts(year, month, day), day, outside: false });
    }
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
      cells.push({ iso: isoFromParts(next.year, next.month, nextDay), day: nextDay, outside: true });
      nextDay += 1;
    }
    const minMonth = monthParts(state.min);
    const maxMonth = monthParts(state.max);
    const atMin = year < minMonth.year || (year === minMonth.year && month <= minMonth.month);
    const atMax = year > maxMonth.year || (year === maxMonth.year && month >= maxMonth.month);
    const today = shopTodayISO();
    container.replaceChildren(el("div", { class: "mini-cal" }, [
      el("div", { class: "mini-cal-head" }, [
        el("button", {
          type: "button",
          class: "mini-cal-nav",
          disabled: atMin,
          "aria-label": "Предыдущий месяц",
          onClick: () => shift(-1),
        }, ["‹"]),
        el("strong", {}, [`${MONTHS[month - 1]} ${year}`]),
        el("button", {
          type: "button",
          class: "mini-cal-nav",
          disabled: atMax,
          "aria-label": "Следующий месяц",
          onClick: () => shift(1),
        }, ["›"]),
      ]),
      el("div", { class: "mini-cal-week" }, WEEKDAYS.map((name) => el("span", {}, [name]))),
      el("div", { class: "mini-cal-grid" }, cells.map((cell) => {
        const open = !cell.outside && canSelect(cell.iso) && !state.readOnly;
        const chosen = !cell.outside && selectedHas(cell.iso);
        const classes = ["mini-cal-day"];
        if (cell.outside) classes.push("is-outside");
        else if (!canSelect(cell.iso)) classes.push("is-closed");
        if (chosen) classes.push("is-selected");
        if (cell.iso === today) classes.push("is-today");
        const title = cell.outside ? "" : (state.titles.get(cell.iso) || (canSelect(cell.iso) ? "" : state.closedTitle));
        return el("button", {
          type: "button",
          class: classes.join(" "),
          disabled: !open,
          title: title || undefined,
          onClick: () => choose(cell.iso),
        }, [String(cell.day)]);
      })),
    ]));
  }

  render();
  return {
    setSelectable(selectable, titles) {
      state.selectable = selectable || new Set();
      if (titles) state.titles = titles;
      if (!state.multiple && state.selected && !state.selectable.has(state.selected)) {
        state.selected = "";
        state.onChange("");
      }
      render();
    },
    setSelected(value) {
      state.selected = state.multiple ? value : (value || "");
      if (!state.multiple && value) cursor = monthParts(value);
      render();
    },
  };
}
