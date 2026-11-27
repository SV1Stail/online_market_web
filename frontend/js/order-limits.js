import { MIN_ORDER_TOTAL_RUB } from "./config.js";
import { formatMoney } from "./money.js";

const orderMinimumMinor = BigInt(MIN_ORDER_TOTAL_RUB) * 100n;

export function orderMinimumWarning() {
  return `Минимальная сумма заказа ${formatMoney({ minorUnits: orderMinimumMinor.toString(), currencyCode: "RUB" })}.`;
}

export function belowOrderMinimum(total) {
  return minorValue(total) < orderMinimumMinor;
}

export function priceLabel(price, unit) {
  const money = formatMoney(price);
  const label = String(unit || "").trim();
  return label ? `${money} / ${label}` : money;
}

export function minimumSummary(product) {
  const parts = [];
  const quantity = Number(product?.minOrderQuantity || 0);
  const unit = String(product?.unitOfMeasure || "").trim();
  if (Number.isInteger(quantity) && quantity > 0) {
    parts.push(unit ? `Минимум ${quantity} × ${unit}` : `Минимум ${quantity}`);
  }
  if (positiveAmount(product?.minOrderAmount)) {
    parts.push(`Минимум на сумму ${formatMoney(product.minOrderAmount)}`);
  }
  return parts.join(". ");
}

export function lineProblems(item) {
  const problems = [];
  const quantity = Number(item?.quantity || 0);
  const minQuantity = Number(item?.minOrderQuantity || 0);
  const unit = String(item?.unitOfMeasure || "").trim();
  if (Number.isInteger(minQuantity) && minQuantity > 0 && quantity < minQuantity) {
    problems.push(unit ? `Нужно не меньше ${minQuantity} × ${unit}` : `Нужно не меньше ${minQuantity}`);
  }
  if (positiveAmount(item?.minOrderAmount) && minorValue(item.lineTotal) < minorValue(item.minOrderAmount)) {
    problems.push(`Нужно не меньше ${formatMoney(item.minOrderAmount)}`);
  }
  return problems;
}

export function orderQuantityLabel(item) {
  const unit = String(item?.unitOfMeasure || "").trim();
  return unit ? `${item.quantity} × ${unit}` : String(item?.quantity ?? "");
}

function positiveAmount(money) {
  return minorValue(money) > 0n;
}

function minorValue(money) {
  if (!money || money.minorUnits === undefined || money.minorUnits === null || money.minorUnits === "") return 0n;
  try {
    return BigInt(money.minorUnits);
  } catch {
    return 0n;
  }
}
