import { api, ApiError, errorDetail, humanError } from "./api.js";
import { itemCount } from "./cart-client.js";
import { clearStaff, readCart, readCookieConsent, readStaff, writeCookieConsent } from "./storage.js";
import { el } from "./dom.js";
import { ROLE_LABEL, labelOf } from "./labels.js";

let cartBadge = null;

export function mountPage({ active, admin = false }) {
  const prefix = admin ? "../" : "";
  document.body.classList.add("page");

  const skip = el("a", { class: "skip", href: "#content" }, ["К содержанию"]);
  const header = el("header", { class: "site-header" }, [
    el("div", { class: "header-inner" }, [
      el("a", { class: "brand", href: `${prefix}index.html` }, [
        el("img", { class: "brand-logo", src: `${prefix}assets/logo.jpg`, alt: "Гольфстрим", width: "72", height: "72" }),
        el("span", { class: "brand-text" }, [
          el("span", { class: "brand-name" }, ["Гольфстрим"]),
          el("span", { class: "brand-place" }, ["Якутск · замороженная продукция"]),
        ]),
      ]),
      el("nav", { class: "site-nav", "aria-label": "Разделы" }, [
        navLink(`${prefix}index.html`, "Каталог", active === "catalog"),
        cartLink(prefix, active === "cart"),
        staffLink(prefix, active),
      ]),
    ]),
  ]);

  if (admin) {
    header.append(el("div", { class: "admin-nav-wrap" }, [
      el("nav", { class: "admin-nav", "aria-label": "Кабинет сотрудника" }, [
        navLink("orders.html", "Заказы", active === "orders"),
        navLink("deliveries.html", "Доставки", active === "deliveries"),
        navLink("products.html", "Товары", active === "products"),
        navLink("categories.html", "Категории", active === "categories"),
        el("button", { class: "text-button", type: "button", onClick: () => logout(prefix) }, ["Выйти"]),
      ]),
    ]));
  }

  const alert = el("div", { class: "banner error", role: "alert", hidden: true });
  const status = el("div", { class: "banner", role: "status", hidden: true });
  const main = el("main", { id: "content", class: "site-main" });
  const footer = el("footer", { class: "site-footer" }, [
    el("div", { class: "footer-inner" }, [
      el("p", {}, ["Замороженная продукция. Заказ привозит курьер."]),
      el("p", {}, [
        el("a", { href: `${prefix}privacy.html` }, ["Политика конфиденциальности"]),
      ]),
      el("p", {}, [
        el("a", { href: "https://t.me/golfstreamykt", rel: "noopener noreferrer", target: "_blank" }, ["Канал Гольфстрим"]),
      ]),
    ]),
  ]);

  document.body.append(skip, header, alert, status, main, footer);
  mountCookieNotice(prefix);
  refreshCartBadge();
  return {
    main,
    notify(message) {
      showBanner(status, message);
      if (message) showBanner(alert, "");
    },
    fail(message, detail) {
      showBanner(alert, message, detail);
      if (message) showBanner(status, "");
    },
  };
}

function mountCookieNotice(prefix) {
  if (readCookieConsent()) return;
  const notice = el("div", { class: "cookie-notice", role: "dialog", "aria-label": "Файлы cookie" }, [
    el("p", {}, [
      "Сайт может использовать файлы cookie. Нажимая «Хорошо», вы соглашаетесь с их использованием. ",
      el("a", { href: `${prefix}privacy.html` }, ["Политика конфиденциальности"]),
      ".",
    ]),
    el("button", {
      class: "button",
      type: "button",
      onClick: () => {
        writeCookieConsent();
        notice.remove();
      },
    }, ["Хорошо"]),
  ]);
  document.body.append(notice);
}

function navLink(href, text, current) {
  return el("a", { href, ...(current ? { "aria-current": "page" } : {}) }, [text]);
}

function cartLink(prefix, current) {
  cartBadge = el("span", { class: "cart-badge", hidden: true }, ["0"]);
  return el("a", {
    class: "cart-link",
    href: `${prefix}cart.html`,
    ...(current ? { "aria-current": "page" } : {}),
  }, [cartIcon(), "Корзина", cartBadge]);
}

function cartIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "cart-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 6h15l-1.5 9h-12L5 3H2");
  const leftWheel = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  leftWheel.setAttribute("cx", "9");
  leftWheel.setAttribute("cy", "20");
  leftWheel.setAttribute("r", "1");
  const rightWheel = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  rightWheel.setAttribute("cx", "18");
  rightWheel.setAttribute("cy", "20");
  rightWheel.setAttribute("r", "1");
  svg.append(path, leftWheel, rightWheel);
  return svg;
}

function staffLink(prefix, active) {
  const staff = readStaff();
  if (!staff) return navLink(`${prefix}login.html`, "Вход", active === "login");
  const role = (staff.user?.roles || []).map((item) => labelOf(ROLE_LABEL, item)).join(", ");
  return el("a", { href: `${prefix}admin/orders.html`, ...(active === "orders" || active === "deliveries" || active === "products" || active === "categories" ? { "aria-current": "page" } : {}) }, [
    staff.user?.displayName || "Кабинет",
    role ? el("span", { class: "nav-role" }, [role]) : null,
  ]);
}

function showBanner(node, message, detail) {
  node.replaceChildren();
  if (!message) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  node.append(document.createTextNode(message));
  if (detail) node.append(el("span", { class: "banner-detail" }, [detail]));
}

export function setCartCount(count) {
  if (!cartBadge) return;
  const value = Number(count) || 0;
  cartBadge.hidden = value <= 0;
  cartBadge.textContent = String(value);
}

export async function refreshCartBadge() {
  const stored = readCart();
  if (!stored) {
    setCartCount(0);
    return;
  }
  try {
    const payload = await api(`/api/v1/carts/${stored.id}:get`, {
      method: "POST",
      body: { cartId: stored.id, cartToken: stored.token },
    });
    setCartCount(itemCount(payload.cart));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) setCartCount(0);
  }
}

async function logout(prefix) {
  const staff = readStaff();
  try {
    if (staff?.refreshToken) {
      await api("/api/v1/admin/auth/logout", { method: "POST", body: { refreshToken: staff.refreshToken } });
    }
  } catch {
    // Local session is cleared even if the server already forgot the token.
  }
  clearStaff();
  window.location.assign(`${prefix}login.html`);
}

export function showProblem(shell, error, fallback) {
  shell.fail(humanError(error, fallback), errorDetail(error));
}
