import { useEffect, useRef } from "react";
import L from "leaflet";

export default function LeafletMap({
  events = [],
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

    if (boundsPoints.length > 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 13 });
    } else {
      map.setView([26.8467, 80.9462], 12);
    }
  }, [events, onSelectShipment]);

  return <div ref={containerRef} className={className} />;
}
