// =============================================================================
// api.js — every call from the website to the backend goes through here.
// It adds the login token, turns errors into readable messages, and keeps
// sessions that couldn't be sent (offline) so they can be sent later.
// =============================================================================

import { tabToken } from "./auth/tabToken.js";
import { makeSessionQueue } from "./sessionQueue.js";

const TOKEN_KEY = "authToken";
const PENDING_KEY = "pendingSessions";

// Browser storage can be blocked (e.g. private mode), so wrap every access
function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* ignore */ }
}

// Each tab keeps its own login (see auth/tabToken.js)
const loginToken = tabToken({ getItem: storageGet, setItem: storageSet, removeItem: (k) => storageSet(k, null) }, TOKEN_KEY);
if (typeof window !== "undefined") window.addEventListener("storage", loginToken.onStorage);
export const getToken = loginToken.get;
export const setToken = loginToken.set;

// Admin page (/admin): its own token, separate from any physio/patient login on
// this device. While the admin page is open (setAdminMode(true)), every request
// carries the admin token instead (review queue, documents).
const ADMIN_KEY = "adminToken";
export const getAdminToken = () => storageGet(ADMIN_KEY);
export const setAdminToken = (token) => storageSet(ADMIN_KEY, token);
let adminMode = false;
export const setAdminMode = (on) => { adminMode = on; };
const authToken = () => (adminMode ? getAdminToken() : getToken());

// Demo (/demo): while the demo page is open it installs a pretend server
// (demo/demoBackend.js) that answers instead of the network, so the real pages
// run on sample patients and nothing reaches the physio's real account.
let demoHandler = null;
export const setDemoHandler = (handler) => { demoHandler = handler; };
export const demoActive = () => demoHandler !== null;

// An error from the API, with the HTTP status (0 = couldn't reach the server)
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Where the backend lives.
//  - Locally: empty, so requests go to "/api/..." on the website itself, and
//    vite.config.js forwards them to the backend on port 5001.
//  - Hosted: set VITE_API_URL to the backend's address when building
//    (e.g. https://rehabvision-api.onrender.com in Vercel's environment
//    variables). It's built into the website, so it is not a secret.
const API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");

// api("/auth/login", { method: "POST", body: {...} }) -> parsed JSON
// body can also be a FormData (file uploads): it is sent as-is, and the
// browser sets the multipart Content-Type itself.
export async function api(path, { method = "GET", body, timeout } = {}) {
  if (demoHandler) {
    try {
      return await demoHandler(path, { method, body });
    } catch (e) {
      throw e instanceof ApiError ? e : new ApiError(e.message, e.status ?? 500);
    }
  }
  return networkApi(path, { method, body, timeout });
}

// The real request (the demo's pretend server uses it for the few read-only calls it allows)
// timeout (ms): give up on a connection that never answers; counts as "can't reach the server"
export async function networkApi(path, { method = "GET", body, timeout } = {}) {
  const headers = {};
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  const token = authToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  const stop = timeout ? new AbortController() : null;
  const timer = stop && setTimeout(() => stop.abort(), timeout);
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      signal: stop?.signal,
      body: body === undefined || isForm ? body : JSON.stringify(body),
    });
  } catch {
    clearTimeout(timer);
    throw new ApiError("Can't reach the server. Check your internet connection.", 0);
  }

  const data = await res.json().catch(() => null);
  clearTimeout(timer);
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

// ---- Sessions, with an offline queue ----------------------------------------
// Every result gets an id on this device (clientId) before it is sent. The server
// stores one record per id, so a lost reply, a double tap or two open tabs can
// never create a second one. The rules are in sessionQueue.js.
const queue = makeSessionQueue({
  read: () => storageGet(PENDING_KEY),
  write: (v) => storageSet(PENDING_KEY, v),
  send: (path, options) => api(path, { ...options, timeout: 30000 }),
});
// The demo has its own queue, in memory: its sessions never wait for the real server
let demoPending = null;
const demoQueue = makeSessionQueue({ read: () => demoPending, write: (v) => { demoPending = v; }, send: (path, options) => api(path, options) });
const pick = (name) => (...args) => (demoHandler ? demoQueue : queue)[name](...args);
export const saveSession = pick("save");
export const addSessionReport = pick("report");
export const flushPendingSessions = pick("flush");
export const pendingSessions = pick("list");
export const forgetFailedSession = pick("forget");

// A physio's profile photo (served without a login token: <img> can't send one;
// the key is random and changes with every new photo)
export const photoUrl = (key) => (key ? `${API_BASE}/api/photos/${encodeURIComponent(key)}` : null);

// A private file (verification/aid document) as a Blob, sent with the login token
export async function apiBlob(path) {
  if (demoHandler) throw new ApiError("Not available in the demo", 403);
  const token = authToken();
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError("Can't reach the server. Check your internet connection.", 0);
  }
  if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
  return res.blob();
}
