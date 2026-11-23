import { api, ApiError } from "./api.js";
import { clearCart, readCart, writeCart } from "./storage.js";

export async function getOpenCart({ recreate = false } = {}) {
  const stored = readCart();
  if (!stored || recreate) return createCart(recreate ? "Прежняя корзина недоступна. Начали новую." : "");
  try {
    const payload = await api(`/api/v1/carts/${stored.id}:get`, {
      method: "POST",
      body: { cartId: stored.id, cartToken: stored.token },
    });
    const cart = payload.cart;
    writeCart(cart, stored.token);
    if (cart.status !== "CART_STATUS_OPEN") {
      return { cart, stored: readCart(), notice: "" };
    }
    return { cart, stored: readCart(), notice: "" };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
      return createCart("Прежняя корзина недоступна. Начали новую.");
    }
    throw error;
  }
}

async function createCart(notice) {
  clearCart();
  const payload = await api("/api/v1/carts", { method: "POST", body: { currencyCode: "RUB" } });
  const stored = writeCart(payload.cart, payload.cartToken);
  return { cart: payload.cart, stored, notice };
}

export async function ensureOpenCart() {
  const current = await getOpenCart();
  if (current.cart?.status === "CART_STATUS_OPEN") return current;
  return createCart(current.cart?.status === "CART_STATUS_CHECKED_OUT"
    ? "Прошлая корзина уже оформлена. Начали новую."
    : "Срок корзины истёк. Начали новую.");
}

export async function changeCart(path, method, extra) {
  let stored = readCart();
  if (!stored) throw new ApiError(401, 16, "cart missing");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload = await api(path, {
        method,
        body: {
          cartId: stored.id,
          cartToken: stored.token,
          expectedVersion: stored.version || "0",
          ...extra,
        },
      });
      writeCart(payload.cart, stored.token);
      return payload.cart;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && attempt === 0) {
        const fresh = await getOpenCart();
        if (fresh.cart?.status !== "CART_STATUS_OPEN") throw error;
        stored = fresh.stored;
        continue;
      }
      throw error;
    }
  }
  throw new ApiError(409, 10, "conflict");
}

export async function addProduct(productId, quantity) {
  const { stored, notice } = await ensureOpenCart();
  const cart = await changeCart(`/api/v1/carts/${stored.id}/items`, "POST", { productId, quantity });
  return { cart, notice };
}

export function itemCount(cart) {
  return (cart?.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}
