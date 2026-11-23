export function formatMoney(money) {
  if (!money || money.minorUnits === undefined || money.minorUnits === null || money.minorUnits === "") {
    return "—";
  }
  let minor;
  try {
    minor = BigInt(money.minorUnits);
  } catch {
    return "—";
  }
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const rubles = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  return `${negative ? "−" : ""}${rubles},${fraction} ₽`;
}

export function rublesToMinor(input) {
  const normalized = String(input ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Укажите цену в рублях, не больше двух знаков после запятой.");
  }
  const [rubles, fraction = ""] = normalized.split(".");
  return (BigInt(rubles) * 100n + BigInt((fraction + "00").slice(0, 2))).toString();
}

export function minorToRublesInput(minorUnits) {
  if (minorUnits === undefined || minorUnits === null || minorUnits === "") return "";
  const minor = BigInt(minorUnits);
  const fraction = (minor % 100n).toString().padStart(2, "0");
  return `${minor / 100n},${fraction}`;
}

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
