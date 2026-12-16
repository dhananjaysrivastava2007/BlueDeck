import { useEffect, useRef } from "react";
import L from "leaflet";

export default function LeafletMap({
  events = [],
  riders = [],
  onSelectShipment = null,
  className = "h-80 w-full rounded-xl overflow-hidden",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [26.8467, 80.9462],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];
    const colorMap = {
      ACCEPTED: "#16a34a",
      BLOCKED: "#d40511",
      HELD: "#ea580c",
    };

    events.forEach((ev) => {
      const lat = ev.rider_lat ?? ev.shipment_lat;
      const lng = ev.rider_lng ?? ev.shipment_lng;
      if (lat == null || lng == null) return;

      boundsPoints.push([lat, lng]);
      const fill = colorMap[ev.decision] || "#64748b";

      const marker = L.circleMarker([lat, lng], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: fill,
        fillOpacity: 0.9,
      });

      marker.bindPopup(`
        <div style="font-size:12px;min-width:170px;">
          <div style="font-weight:700;color:#0033a0;">${ev.awb_number || "Shipment"}</div>
          <div><b>Decision:</b> <span style="color:${fill};font-weight:700;">${ev.decision}</span></div>
          <div><b>Status Req:</b> ${ev.requested_status}</div>
          <div><b>Rider:</b> ${ev.rider_name || "-"}</div>
          <div><b>Distance:</b> ${Math.round(ev.distance_m)}m</div>
          <div><b>Risk Score:</b> ${ev.risk_score}/100</div>
        </div>
      `);

      if (onSelectShipment) {
        marker.on("click", () => onSelectShipment(ev.shipment_id));
      }

      marker.addTo(group);
    });

    riders.forEach((r) => {
      if (r.active_lat == null || r.active_lng == null) return;
      boundsPoints.push([r.active_lat, r.active_lng]);
      const riderPin = L.circleMarker([r.active_lat, r.active_lng], {
        radius: 8,
        color: "#0033a0",
        weight: 3,
        fillColor: "#38bdf8",
        fillOpacity: 0.95,
      });
      const updatedLabel = r.last_gps_at
        ? new Date(r.last_gps_at).toLocaleTimeString()
        : "Seed / Standby";
      riderPin.bindPopup(`
        <div style="font-size:12px;min-width:160px;">
          <div style="font-weight:700;color:#0033a0;">Rider: ${r.name}</div>
          <div><b>Code:</b> ${r.employee_code}</div>
          <div><b>Zone:</b> ${r.zone}</div>
          <div><b>Live GPS:</b> ${r.active_lat.toFixed(5)}, ${r.active_lng.toFixed(5)}</div>
          <div><b>Last Sync:</b> ${updatedLabel}</div>
        </div>
      `);
      riderPin.addTo(group);
    });

    if (boundsPoints.length > 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 13 });
    } else {
      map.setView([26.8467, 80.9462], 12);
    }
  }, [events, riders, onSelectShipment]);

  return <div ref={containerRef} className={className} />;
}
