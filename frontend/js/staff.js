import { readStaff } from "./storage.js";

const ADMIN_PAGE = /^(orders|order|products|product|categories|deliveries)\.html(\?[A-Za-z0-9_&=%.-]*)?$/;

export function requireStaff() {
  const staff = readStaff();
  if (staff?.refreshToken) return staff;
  const file = `${window.location.pathname.split("/").pop() || ""}${window.location.search}`;
  const next = ADMIN_PAGE.test(file) ? `?next=${encodeURIComponent(file)}` : "";
  window.location.replace(`../login.html${next}`);
  return null;
}
