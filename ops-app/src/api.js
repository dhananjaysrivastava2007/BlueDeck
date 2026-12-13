const API_BASE = import.meta.env.VITE_API_URL || "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  seedDemo: () => request("/seed", { method: "POST" }),
  getMode: () => request("/ops/mode"),
  setMode: (mode) =>
    request("/ops/mode", {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),
  getShipmentDetail: (id) => request(`/shipments/${id}`),
  getOpsEvents: () => request("/ops/events"),
  getOpsAlerts: () => request("/ops/alerts"),
  resolveAlert: (id) => request(`/ops/alerts/${id}/resolve`, { method: "POST" }),
  sendPreadviceAll: () => request("/ops/send-preadvice-all", { method: "POST" }),
  getAppeals: () => request("/ops/appeals"),
  resolveAppeal: (id, payload) =>
    request(`/ops/appeals/${id}/resolve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getOpsStats: () => request("/ops/stats"),
  getOpsRiders: () => request("/ops/riders"),
  geocodeAddress: (q) => request(`/geocode?q=${encodeURIComponent(q)}`),
  createShipment: (payload) =>
    request("/shipments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createShipmentsBulk: (payload) =>
    request("/shipments/bulk", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createRider: (payload) =>
    request("/riders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getWhatsappConfig: () => request("/ops/whatsapp"),
  setWhatsappConfig: (demo_phone) =>
    request("/ops/whatsapp", {
      method: "POST",
      body: JSON.stringify({ demo_phone }),
    }),
};
