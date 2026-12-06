const CART_KEY = "golfstream.cart";
const ORDERS_KEY = "golfstream.orders";
const STAFF_KEY = "golfstream.staff";
const ATTEMPT_KEY = "golfstream.checkoutAttempt";
const COOKIE_KEY = "golfstream.cookieConsent";

function readJSON(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || "null");
  } catch {
    return null;
  }
}

export function readCart() {
  const value = readJSON(localStorage, CART_KEY);
  if (!value?.id || !value?.token) return null;
  return { id: value.id, token: value.token, version: String(value.version ?? "0") };
}

export function writeCart(cart, token) {
  const current = readCart();
  const nextToken = token || current?.token;
  if (!cart?.id || !nextToken) return null;
  const stored = { id: cart.id, token: nextToken, version: String(cart.version ?? "0") };
  localStorage.setItem(CART_KEY, JSON.stringify(stored));
  return stored;
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
}

export function rememberOrder(number, token) {
  const current = readJSON(localStorage, ORDERS_KEY) || { tokens: {} };
  const tokens = current.tokens || {};
  if (number && token) tokens[number] = token;
  localStorage.setItem(ORDERS_KEY, JSON.stringify({ lastNumber: number || current.lastNumber || "", tokens }));
}

export function orderToken(number) {
  const current = readJSON(localStorage, ORDERS_KEY);
  return current?.tokens?.[number] || "";
}

export function readStaff() {
  const value = readJSON(localStorage, STAFF_KEY);
  if (!value?.refreshToken) return null;
  return value;
}

export function writeStaff(session) {
  localStorage.setItem(STAFF_KEY, JSON.stringify(session));
}

export function clearStaff() {
  localStorage.removeItem(STAFF_KEY);
}

export function checkoutKey(fingerprint) {
  const current = readJSON(sessionStorage, ATTEMPT_KEY);
  if (current?.fingerprint === fingerprint && current.key) return current.key;
  const key = crypto.randomUUID();
  sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify({ fingerprint, key }));
  return key;
}

export function clearCheckoutKey() {
  sessionStorage.removeItem(ATTEMPT_KEY);
}

export function readCookieConsent() {
  return localStorage.getItem(COOKIE_KEY) === "accepted";
}

export function writeCookieConsent() {
  localStorage.setItem(COOKIE_KEY, "accepted");
}
