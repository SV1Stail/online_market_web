import { API_BASE } from "./config.js";
import { clearStaff, readStaff, writeStaff } from "./storage.js";

export class ApiError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message || "request failed");
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function buildUrl(path, query) {
  const origin = API_BASE || window.location.origin;
  const url = new URL(path, origin.endsWith("/") ? origin : `${origin}/`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== undefined && item !== null && item !== "") url.searchParams.append(key, String(item));
        }
      } else url.searchParams.set(key, String(value));
    }
  }
  return url;
}

async function parseError(response) {
  const retryHeader = response.headers.get("Retry-After");
  const retryAfter = retryHeader ? Number.parseInt(retryHeader, 10) : undefined;
  let payload = {};
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { message: text.slice(0, 300) };
    }
  }
  return new ApiError(response.status, payload.code, payload.message || response.statusText, Number.isFinite(retryAfter) ? retryAfter : undefined);
}

let refreshInFlight = null;

async function refreshStaff() {
  const staff = readStaff();
  if (!staff?.refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = fetch(buildUrl("/api/v1/admin/auth/refresh"), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: staff.refreshToken }),
    })
      .then(async (response) => {
        if (!response.ok) return false;
        const payload = await response.json();
        writeStaff({
          ...staff,
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          accessTokenExpiresAt: payload.accessTokenExpiresAt,
          refreshTokenExpiresAt: payload.refreshTokenExpiresAt,
        });
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function api(path, { method = "GET", body, query, auth = false, retry = true } = {}) {
  const headers = { Accept: "application/json", "X-Request-ID": crypto.randomUUID() };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    let staff = readStaff();
    if (!staff?.refreshToken) throw new ApiError(401, 16, "authentication required");
    if (!staff.accessToken) {
      const refreshed = await refreshStaff();
      if (!refreshed) {
        clearStaff();
        throw new ApiError(401, 16, "authentication required");
      }
      staff = readStaff();
    }
    headers.Authorization = `Bearer ${staff.accessToken}`;
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 14, "network");
  }

  if (auth && retry && response.status === 401) {
    const refreshed = await refreshStaff();
    if (refreshed) return api(path, { method, body, query, auth, retry: false });
    clearStaff();
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return {};
  const text = await response.text();
  if (!text) return {};
  return JSON.parse(text);
}

export function humanError(error, fallback) {
  if (!(error instanceof ApiError)) return fallback || "Не получилось выполнить запрос. Попробуйте ещё раз.";
  if (error.status === 0 || error.code === 14) return "Не удалось связаться с магазином. Проверьте соединение и попробуйте ещё раз.";
  if (error.status === 429 || error.code === 8) {
    const wait = error.retryAfter ? ` Повторите через ${error.retryAfter} с.` : "";
    return `Слишком много запросов.${wait}`;
  }
  if (error.status === 401 || error.code === 16) return "Не удалось подтвердить доступ. Проверьте данные и попробуйте снова.";
  if (error.status === 403 || error.code === 7) return "Недостаточно прав для этого действия.";
  if (error.status === 404 || error.code === 5) return "Ничего не найдено.";
  if (error.status === 409 || error.code === 10) return "Данные уже изменились. Обновите страницу и повторите действие.";
  if (error.status === 412 || error.code === 9) return fallback || "Сейчас это действие недоступно.";
  if (error.status === 400 || error.code === 3) return "Проверьте введённые данные.";
  return fallback || "Не получилось выполнить запрос. Попробуйте ещё раз.";
}

export function errorDetail(error) {
  if (error instanceof ApiError && (error.status === 400 || error.code === 3) && error.message && error.message !== "network") {
    return error.message;
  }
  return "";
}
