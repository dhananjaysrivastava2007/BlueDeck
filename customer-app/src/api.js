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
  getCustomerMessages: (shipmentId) =>
    request(
      shipmentId
        ? `/customer/messages?shipment_id=${shipmentId}`
        : "/customer/messages"
    ),
  sendCustomerReply: (payload) =>
    request("/customer/reply", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  sendAvailability: (payload) =>
    request("/customer/availability", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  shareLocation: (payload) =>
    request("/customer/location", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
