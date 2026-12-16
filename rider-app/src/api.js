const API_BASE = import.meta.env.VITE_API_URL || "/api";

const isLocalhost =
  typeof window !== "undefined" && window.location.hostname === "localhost";

export const CUSTOMER_APP_URL =
  import.meta.env.VITE_CUSTOMER_APP_URL ||
  (isLocalhost ? "http://localhost:5174" : "https://blue-deck-lac.vercel.app");
export const OPS_APP_URL =
  import.meta.env.VITE_OPS_APP_URL ||
  (isLocalhost ? "http://localhost:5175" : "https://blue-deck-iqnn.vercel.app");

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
  getRiders: () => request("/riders"),
  shareRiderLocation: (riderId, payload) =>
    request(`/riders/${riderId}/location`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getShipments: (riderId) =>
    request(riderId ? `/shipments?rider_id=${riderId}` : "/shipments"),
  getShipmentDetail: (id) => request(`/shipments/${id}`),
  markArrived: (id) => request(`/shipments/${id}/arrive`, { method: "POST" }),
  requestOtp: (id) => request(`/shipments/${id}/request-otp`, { method: "POST" }),
  callCustomer: (id, payload = {}) =>
    request(`/shipments/${id}/call`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStatus: (id, payload) =>
    request(`/shipments/${id}/update-status`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitAppeal: (eventId, payload) =>
    request(`/events/${eventId}/appeal`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read photo file"));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => resolve(e.target.result);
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function generateDemoPhotoDataUrl(label = "POD Snapshot") {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 480, 320);
  ctx.fillStyle = "#0033a0";
  ctx.fillRect(0, 0, 480, 64);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("BLUE DART STATUSGATE POD", 20, 40);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "16px monospace";
  ctx.fillText(`PROOF: ${label}`, 24, 125);
  ctx.fillText(`TIME:  ${new Date().toLocaleTimeString()}`, 24, 160);
  ctx.fillText("VERIFIED CAMERA CAPTURE", 24, 195);
  ctx.strokeStyle = "#22c55e";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 84, 440, 210);
  return canvas.toDataURL("image/jpeg", 0.8);
}
