export const DELIVERY_DAY_FULL = "На этот день нельзя заказать доставку.";

export function formatDeliveryDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [year, month, day] = iso.split("-");
  return `${day}.${month}.${year}`;
}

export function weekdayName(iso) {
  const names = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const [year, month, day] = iso.split("-").map(Number);
  return names[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] || "";
}

export function deliveryDayFull(day) {
  if (!day) return false;
  const remaining = day.remaining;
  return remaining === undefined || remaining === null || Number(remaining) <= 0;
}

export function isDeliveryDayError(error) {
  return String(error?.message || "").includes("fully booked");
}
