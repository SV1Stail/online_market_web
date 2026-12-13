import { ApiError } from "./api.js";
import { changeCart, getOpenCart, itemCount } from "./cart-client.js";
import { el } from "./dom.js";
import { AVAILABILITY_LABEL, CART_STATUS_LABEL, labelOf } from "./labels.js";
import { mountPage, setCartCount, showProblem } from "./layout.js";
import { formatDate, formatMoney } from "./money.js";
import { belowOrderMinimum, lineProblems, orderMinimumWarning, priceLabel } from "./order-limits.js";
import { readCart, clearCart } from "./storage.js";

const shell = mountPage({ active: "cart" });
const root = el("div", { class: "stack" });
shell.main.append(root);
load();

async function load() {
  root.replaceChildren(el("p", { class: "muted" }, ["Загружаем корзину…"]));
  if (!readCart()) {
    renderEmpty("Корзина пустая. Выберите товары в каталоге.");
    setCartCount(0);
    return;
  }
  try {
    const { cart, notice } = await getOpenCart();
    if (notice) shell.notify(notice);
    render(cart);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      renderEmpty("Корзина недоступна. Начните выбор заново.");
      return;
    }
    showProblem(shell, error);
    renderEmpty("Не удалось открыть корзину.");
  }
}

function renderEmpty(message) {
  root.replaceChildren(
    el("h1", {}, ["Корзина"]),
    el("div", { class: "empty" }, [el("p", {}, [message]), el("a", { class: "button", href: "index.html" }, ["В каталог"])]),
  );
}

function render(cart) {
  setCartCount(itemCount(cart));
  const open = cart?.status === "CART_STATUS_OPEN";
  const items = cart?.items || [];
  root.replaceChildren(el("h1", {}, ["Корзина"]));
  if (!open) {
    root.append(el("div", { class: "empty" }, [
      el("p", {}, [labelOf(CART_STATUS_LABEL, cart?.status), cart?.expiresAt ? ` · до ${formatDate(cart.expiresAt)}` : ""]),
      el("button", { class: "button", type: "button", onClick: startNew }, ["Начать новую корзину"]),
    ]));
    return;
  }
  if (!items.length) {
    renderEmpty("В корзине пока нет товаров.");
    return;
  }
  const lines = el("div", {});
  for (const item of items) lines.append(renderLine(cart, item));
  const lineBlocked = items.some((item) => lineProblems(item).length > 0);
  const belowMinimum = belowOrderMinimum(cart.total);
  const blocked = lineBlocked || belowMinimum;
  root.append(
    el("section", { class: "card" }, [lines]),
    el("section", { class: "card stack" }, [
      el("div", { class: "total-row" }, [el("span", {}, ["Итого"]), el("strong", {}, [formatMoney(cart.total)])]),
      el("p", { class: "muted" }, [`Корзина открыта до ${formatDate(cart.expiresAt)}. Сумма берётся из актуальных цен.`]),
      lineBlocked ? el("p", { class: "problem" }, ["Заказ нельзя оформить, пока отмеченные позиции не дотянут до минимума."]) : null,
      el("div", { class: "order-submit" }, [
        blocked
          ? el("button", { class: "button", type: "button", disabled: true }, ["Оформить заказ"])
          : el("a", { class: "button", href: "checkout.html" }, ["Оформить заказ"]),
        belowMinimum ? el("div", { class: "order-notes" }, [el("p", {}, [orderMinimumWarning()])]) : null,
        el("button", { class: "button secondary", type: "button", onClick: () => clear(cart) }, ["Очистить"]),
      ]),
    ]),
  );
}

function renderLine(cart, item) {
  const available = item.availability === "PRODUCT_AVAILABILITY_AVAILABLE";
  const problems = lineProblems(item);
  const savedQuantity = String(item.quantity || 1);
  const input = el("input", { class: "qty", type: "number", min: "1", max: "10000", value: savedQuantity });
  const save = el("button", { class: "button secondary", type: "button", onClick: () => update(cart, item, input) }, ["Сохранить"]);
  input.addEventListener("input", () => markSave(save, input.value !== savedQuantity));
  return el("div", { class: problems.length ? "line below-minimum" : "line" }, [
    el("div", {}, [
      el("strong", {}, [item.productName || "Товар"]),
      el("div", { class: "price" }, [priceLabel(item.unitPrice, item.unitOfMeasure)]),
      available ? null : el("div", { class: "badge warn" }, [labelOf(AVAILABILITY_LABEL, item.availability)]),
      ...problems.map((problem) => el("div", { class: "problem" }, [problem])),
    ]),
    input,
    el("strong", { class: "price" }, [formatMoney(item.lineTotal)]),
    el("div", { class: "button-row" }, [
      save,
      el("button", { class: "button secondary", type: "button", onClick: () => remove(cart, item) }, ["Убрать"]),
    ]),
  ]);
}

function markSave(button, dirty) {
  button.classList.toggle("secondary", !dirty);
}

async function update(cart, item, input) {
  const quantity = Number(input.value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
    shell.fail("Количество должно быть от 1 до 10 000.");
    return;
  }
  const stored = readCart();
  try {
    const next = await changeCart(`/api/v1/carts/${stored.id}/items/${item.id}`, "PATCH", { itemId: item.id, quantity });
    shell.notify("Количество обновлено.");
    render(next);
  } catch (error) {
    showProblem(shell, error, "Не удалось изменить количество.");
  }
}

async function remove(cart, item) {
  const stored = readCart();
  try {
    const next = await changeCart(`/api/v1/carts/${stored.id}/items/${item.id}:remove`, "POST", { itemId: item.id });
    shell.notify("Позиция убрана.");
    render(next);
  } catch (error) {
    showProblem(shell, error, "Не удалось убрать позицию.");
  }
}

async function clear() {
  const stored = readCart();
  try {
    const next = await changeCart(`/api/v1/carts/${stored.id}:clear`, "POST", {});
    shell.notify("Корзина очищена.");
    render(next);
  } catch (error) {
    showProblem(shell, error, "Не удалось очистить корзину.");
  }
}

function startNew() {
  clearCart();
  window.location.assign("index.html");
}
