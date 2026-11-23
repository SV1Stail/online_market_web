import { api } from "./api.js";
import { el, field } from "./dom.js";
import { ROLE_LABEL, labelOf } from "./labels.js";
import { mountPage, showProblem } from "./layout.js";
import { readStaff, writeStaff } from "./storage.js";

const shell = mountPage({ active: "login" });
const existing = readStaff();

if (existing?.refreshToken) {
  const roles = (existing.user?.roles || []).map((role) => labelOf(ROLE_LABEL, role)).join(", ");
  shell.main.append(el("section", { class: "card stack" }, [
    el("h1", {}, ["Вы уже вошли"]),
    el("p", {}, [existing.user?.displayName || "Сотрудник", roles ? ` · ${roles}` : ""]),
    el("a", { class: "button", href: destination() }, ["Открыть кабинет"]),
  ]));
} else {
  const login = el("input", { type: "text", required: true, maxlength: "255", autocomplete: "username" });
  const password = el("input", { type: "password", required: true, maxlength: "1024", autocomplete: "current-password" });
  shell.main.append(el("form", { class: "card form-grid", style: "max-width: 28rem", onSubmit: (event) => signIn(event, login, password) }, [
    el("h1", {}, ["Вход для сотрудников"]),
    el("p", { class: "muted" }, ["Личный кабинет покупателя появится позже. Сейчас вход открывает заказы и каталог магазина."]),
    field("Логин", login),
    field("Пароль", password),
    el("button", { class: "button", type: "submit" }, ["Войти"]),
  ]));
}

async function signIn(event, login, password) {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const payload = await api("/api/v1/admin/auth/login", {
      method: "POST",
      body: { login: login.value.trim(), password: password.value },
    });
    writeStaff({
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      accessTokenExpiresAt: payload.accessTokenExpiresAt,
      refreshTokenExpiresAt: payload.refreshTokenExpiresAt,
      user: payload.user,
    });
    window.location.assign(destination());
  } catch (error) {
    showProblem(shell, error);
    if (error?.status === 401) shell.fail("Неверный логин или пароль.");
    button.disabled = false;
  }
}

function destination() {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  if (/^(orders|order|products|product|categories)\.html(\?[A-Za-z0-9_&=%.-]*)?$/.test(next)) return `admin/${next}`;
  return "admin/orders.html";
}
