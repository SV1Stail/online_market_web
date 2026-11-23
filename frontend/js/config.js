// Local static server on :3000 calls the gateway directly.
// The container entrypoint rewrites this file so the browser uses same-origin /api.
export const API_BASE = "http://127.0.0.1:8082";
