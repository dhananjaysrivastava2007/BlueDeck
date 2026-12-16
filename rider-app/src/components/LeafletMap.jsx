import { useEffect, useRef } from "react";
import L from "leaflet";

export default function LeafletMap({
  shipment = null,
  riderPos = null,
  distanceM = 0,
  allowedRadiusM = 50,
  className = "h-52 w-full rounded-xl overflow-hidden",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = shipment
      ? [shipment.effective_lat ?? shipment.lat, shipment.effective_lng ?? shipment.lng]
      : [26.8467, 80.9462];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 16,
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
    if (!map || !group || !shipment) return;

    group.clearLayers();
    const geocodedLatLng = [shipment.lat, shipment.lng];
    const hasLearned =
      shipment.availability_status !== "LIVE_LOC_SHARED" &&
      Boolean(shipment.learned_doorstep?.trusted);
    const targetLatLng = hasLearned
      ? [shipment.learned_doorstep.lat, shipment.learned_doorstep.lng]
      : geocodedLatLng;

    // Dynamic geofence circle centered at active target (learned doorstep if >=3 else geocoded)
    L.circle(targetLatLng, {
      radius: allowedRadiusM,
      color: hasLearned ? "#0d9488" : "#0033a0",
      fillColor: hasLearned ? "#14b8a6" : "#0055d4",
      fillOpacity: 0.14,
      weight: 2,
      dashArray: "5, 5",
    }).addTo(group);

    // Geocoded Address Marker
    const geoIcon = L.divIcon({
      className: "",
      html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0033a0;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:11px;">G</div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    L.marker(geocodedLatLng, { icon: geoIcon })
      .bindPopup(
        `<strong>Geocoded Pin (${shipment.address_type})</strong><br/>${shipment.address}`
      )
      .addTo(group);

    const points = [geocodedLatLng];

    // Learned Doorstep Marker (when >=3 accepted deliveries)
    if (hasLearned) {
      const learnedIcon = L.divIcon({
        className: "",
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0d9488;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:12px;">L</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker(targetLatLng, { icon: learnedIcon })
        .bindPopup(
          `<strong>Learned Doorstep</strong><br/>Centroid of ${shipment.learned_doorstep.count} accepted deliveries`
        )
        .addTo(group);
      points.push(targetLatLng);
    }

    if (riderPos) {
      const rLatLng = [riderPos.lat, riderPos.lng];
      const withinRange = distanceM <= allowedRadiusM;
      const riderColor = withinRange ? "#16a34a" : "#d40511";

      const riderIcon = L.divIcon({
        className: "",
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:${riderColor};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:11px;">R</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      L.marker(rLatLng, { icon: riderIcon })
        .bindPopup(
          `<strong>Rider GPS</strong><br/>Distance: ${distanceM}m / ${allowedRadiusM}m`
        )
        .addTo(group);

      L.polyline([targetLatLng, rLatLng], {
        color: riderColor,
        weight: 2.5,
        dashArray: "6, 6",
      }).addTo(group);

      points.push(rLatLng);
    }

    if (points.length > 1) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 17 });
    } else {
      map.setView(targetLatLng, 16);
    }
  }, [shipment, riderPos, distanceM, allowedRadiusM]);

  return <div ref={containerRef} className={className} />;
}
