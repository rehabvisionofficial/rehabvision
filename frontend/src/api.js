// =============================================================================
// api.js — every call from the website to the backend goes through here.
// It adds the login token, turns errors into readable messages, and keeps
// sessions that couldn't be sent (offline) so they can be sent later.
// =============================================================================

import { tabToken } from "./auth/tabToken.js";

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
export async function api(path, { method = "GET", body } = {}) {
  if (demoHandler) {
    try {
      return await demoHandler(path, { method, body });
    } catch (e) {
      throw e instanceof ApiError ? e : new ApiError(e.message, e.status ?? 500);
    }
  }
  return networkApi(path, { method, body });
}

// The real request (the demo's pretend server uses it for the few read-only calls it allows)
export async function networkApi(path, { method = "GET", body, token = authToken() } = {}) {
  const headers = {};
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers,
      body: body === undefined || isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your internet connection.", 0);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

// ---- Sessions, with an offline queue ----------------------------------------

function readQueue() {
  try { return JSON.parse(storageGet(PENDING_KEY) || "[]"); } catch { return []; }
}
function writeQueue(queue) {
  storageSet(PENDING_KEY, queue.length ? JSON.stringify(queue) : null);
}

const enqueue = (item) => writeQueue([...readQueue(), item]);
export const pendingCount = (userId) => readQueue().filter((q) => q.userId === userId).length;

// The server refused the content itself: sending it again can never work
const refused = (e) => e.status === 400 || e.status === 404;

// Saves a finished session. If it can't be delivered now (offline, server
// trouble, login expired), it is kept on this device for this account and sent
// later; its clientId makes sure it is stored once, however often it is sent.
// Returns { state: "saved", id, planChanged } or { state: "pending" }.
export async function saveSession(userId, summary) {
  // never queue a demo session for the real server
  if (demoHandler) throw new ApiError("Not available in the demo", 403);
  try {
    const data = await api("/sessions", { method: "POST", body: summary });
    return { state: "saved", id: data.session._id, planChanged: Boolean(data.planChanged) };
  } catch (e) {
    if (refused(e)) throw e;
    enqueue({ userId, summary });
    return { state: "pending" };
  }
}

// Adds pain / difficulty / a note to a session saved by saveSession: on the
// server if it is there, else to the copy waiting on this device.
export async function addSessionReport(userId, { id, clientId }, report) {
  const queue = readQueue();
  const waiting = queue.find((q) => q.userId === userId && q.summary?.clientId === clientId);
  if (waiting) {
    waiting.summary = { ...waiting.summary, ...report };
    writeQueue(queue);
    return { state: "pending" };
  }
  try {
    await api(`/sessions/${id}/report`, { method: "PATCH", body: report });
    return { state: "saved" };
  } catch (e) {
    if (refused(e)) throw e;
    enqueue({ userId, sessionId: id, report });
    return { state: "pending" };
  }
}

// Tries to send this user's queued sessions and reports. Others' on a shared
// device are left alone. Returns how many were sent.
// If a send is already running, callers share it, so nothing is sent twice.
let flushing = null;
export function flushPendingSessions(userId) {
  if (!flushing) {
    flushing = doFlush(userId).finally(() => { flushing = null; });
  }
  return flushing;
}

async function doFlush(userId) {
  let sent = 0;
  for (const item of readQueue().filter((q) => q.userId === userId)) {
    let done = true;
    try {
      if (item.summary) await api("/sessions", { method: "POST", body: item.summary });
      else await api(`/sessions/${item.sessionId}/report`, { method: "PATCH", body: item.report });
      sent += 1;
    } catch (e) {
      done = refused(e); // invalid ones are dropped, the rest wait
      if (e.status === 0 || e.status === 401) break;
    }
    // read again: another tab may have added something meanwhile
    if (done) {
      const mine = JSON.stringify(item);
      const queue = readQueue();
      const i = queue.findIndex((q) => JSON.stringify(q) === mine);
      if (i >= 0) { queue.splice(i, 1); writeQueue(queue); }
    }
  }
  return sent;
}

// ---- The exercise in progress ------------------------------------------------
// Kept rep by rep, so a closed tab or an empty battery doesn't lose the work.
const DRAFT_KEY = "sessionDraft";
const DRAFT_STALE_MS = 10 * 60 * 1000; // younger drafts may still be running in another tab
export const saveDraft = (userId, summary) => {
  if (!demoHandler) storageSet(DRAFT_KEY, summary ? JSON.stringify({ userId, at: Date.now(), summary }) : null);
};
// An abandoned exercise becomes a partial session, ready to be sent
export function recoverDraft(userId, now = Date.now()) {
  let draft = null;
  try { draft = JSON.parse(storageGet(DRAFT_KEY) || "null"); } catch { /* broken: dropped below */ }
  if (!draft || draft.userId !== userId || now - draft.at < DRAFT_STALE_MS) return false;
  storageSet(DRAFT_KEY, null);
  if (!draft.summary?.reps?.length) return false;
  enqueue({ userId, summary: { ...draft.summary, outcome: "partial", stopReason: "other" } });
  return true;
}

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
