const API_BASE =
  process.env.REACT_APP_API_BASE ||
  (window.location.hostname === "localhost"
    ? "http://localhost:5000/api"
    : "https://interngate.onrender.com/api");

let tokenGetter = null;

export function setTokenGetter(fn) {
  tokenGetter = fn;
}

export async function getToken() {
  if (!tokenGetter) {
    throw new Error("Auth0 token getter is not initialized");
  }

  return tokenGetter();
}

const DEFAULT_TIMEOUT_MS = 15000;

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

async function request(
  path,
  {
    method = "GET",
    body,
    auth = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (auth) {
    if (!tokenGetter) {
      throw new Error("Not authenticated yet");
    }

    const token = await withTimeout(
      tokenGetter(),
      timeoutMs,
      "Timed out getting authentication token. Please sign in again."
    );
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(
        "Server did not respond in time. The backend may be waking up or offline."
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Request failed (${response.status})`
    );
  }

  return data;
}

export const api = {
  sync: (payload) =>
    request("/auth/sync", {
      method: "POST",
      body: payload,
    }),

  me: () =>
    request("/auth/me"),

  updateProfile: (payload) =>
    request("/auth/me", {
      method: "PUT",
      body: payload,
    }),

  createRequest: (payload) =>
    request("/requests", {
      method: "POST",
      body: payload,
    }),

  myRequests: () =>
    request("/requests/mine"),

  allRequests: () =>
    request("/requests"),

  updateStatus: (id, payload) =>
    request(`/requests/${id}/status`, {
      method: "PATCH",
      body: payload,
    }),

  attachOfferLetter: (id, payload) =>
    request(`/requests/${id}/offer-letter`, {
      method: "PATCH",
      body: payload,
    }),

  deleteRequest: (id) =>
    request(`/requests/${id}`, {
      method: "DELETE",
    }),

  getFacultyList: () =>
    request("/auth/faculty"),

  attachCertificate: (id, payload) =>
    request(`/requests/${id}/certificate`, {
      method: "PATCH",
      body: payload,
    }),

  facultyRequests: () =>
    request("/requests/faculty-assigned"),

  assignFaculty: (id, payload) =>
    request(`/requests/${id}/assign-faculty`, {
      method: "PATCH",
      body: payload,
    }),

  scheduleReview: (id, payload) =>
    request(`/requests/${id}/schedule-review`, {
      method: "PATCH",
      body: payload,
    }),

  evaluateStudent: (id, payload) =>
    request(`/requests/${id}/evaluate`, {
      method: "PATCH",
      body: payload,
    }),
};