import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapPin, PackagePlus, Search, Upload, X } from "lucide-react";
import { api } from "../api";

const ADDRESS_TYPES = [
  { value: "HOUSE", label: "HOUSE (50m Geofence)" },
  { value: "SHOP", label: "SHOP (60m Geofence)" },
  { value: "OFFICE", label: "OFFICE (80m Geofence)" },
  { value: "APARTMENT", label: "APARTMENT (120m Geofence)" },
  { value: "SOCIETY", label: "SOCIETY (150m Geofence)" },
];

const SAMPLE_CSV = `awb_number,customer_name,customer_phone,address,pincode,address_type,cod_amount,package_type,lat,lng
,Ankit Verma,9839012345,"15/4, Indiranagar Sector 8, Lucknow",226016,HOUSE,1299,Electronics - COD,26.8842,80.9895
,Roshni Kapoor,9415098765,"Tower B, Shalimar Grand, Gomti Nagar, Lucknow",226010,APARTMENT,0,Documents - Express,26.8578,81.0031`;

function parseCsvRows(csvText, defaultRiderId) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line) => {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const obj = { rider_id: defaultRiderId };
    headers.forEach((h, idx) => {
      if (cols[idx] !== undefined && cols[idx] !== "") {
        obj[h] = cols[idx];
      }
    });
    return obj;
  });
}

export default function DispatchModal({ riders, onClose, onDispatched }) {
  const [tab, setTab] = useState("SINGLE");
  const [awbNumber, setAwbNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("226010");
  const [addressType, setAddressType] = useState("HOUSE");
  const [codAmount, setCodAmount] = useState("0");
  const [packageType, setPackageType] = useState("Express Parcel - Prepaid");
  const [riderId, setRiderId] = useState(riders[0]?.id || 1);
  const [lat, setLat] = useState(26.8615);
  const [lng, setLng] = useState(81.0082);
  const [sendPreadvice, setSendPreadvice] = useState(true);

  const [geoResults, setGeoResults] = useState([]);
  const [geoMsg, setGeoMsg] = useState("");
  const [geocoding, setGeocoding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Bulk CSV state
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [bulkRiderId, setBulkRiderId] = useState(riders[0]?.id || 1);
  const [bulkPreadvice, setBulkPreadvice] = useState(true);

  const mapBoxRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (tab !== "SINGLE" || !mapBoxRef.current || mapRef.current) return;
    const map = L.map(mapBoxRef.current, {
      center: [lat, lng],
      zoom: 13,
      zoomControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng]).addTo(map);
    map.on("click", (e) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      setLat(nextLat);
      setLng(nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [tab]);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.panTo([lat, lng]);
    }
  }, [lat, lng]);

  const handleGeocode = async () => {
    const query = `${address} ${pincode}`.trim();
    if (!query) {
      setGeoMsg("Enter an address or pincode first.");
      return;
    }
    setGeocoding(true);
    setGeoMsg("");
    setGeoResults([]);
    try {
      const res = await api.geocodeAddress(query);
      if (res.results && res.results.length > 0) {
        setGeoResults(res.results);
        setLat(res.results[0].lat);
        setLng(res.results[0].lng);
      } else {
        setGeoMsg(
          res.message || "No exact match found — click anywhere on the map to set pin."
        );
      }
    } catch (err) {
      setGeoMsg(err.message);
    } finally {
      setGeocoding(false);
    }
  };

  const handleSubmitSingle = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await api.createShipment({
        awb_number: awbNumber.trim() || undefined,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        address: address.trim(),
        pincode: pincode.trim(),
        address_type: addressType,
        cod_amount: Number(codAmount || 0),
        package_type: packageType.trim() || undefined,
        rider_id: Number(riderId),
        lat: Number(lat),
        lng: Number(lng),
        send_preadvice: sendPreadvice,
      });
      onDispatched(
        `Parcel ${res.shipment.awb_number} dispatched to ${res.shipment.rider_name}!`
      );
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitBulk = async (e) => {
    e.preventDefault();
    setError("");
    const rows = parseCsvRows(csvText, Number(bulkRiderId));
    if (rows.length === 0) {
      setError("Paste valid CSV with header row and at least 1 parcel row.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createShipmentsBulk({
        shipments: rows,
        send_preadvice: bulkPreadvice,
      });
      onDispatched(
        `Imported & dispatched ${res.created_count} parcel(s) to manifest!`
      );
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setCsvText(String(ev.target?.result || ""));
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-bdblue-600" />
            <div>
              <h2 className="text-base font-black text-slate-900">
                Dispatch New Parcel to Manifest
              </h2>
              <p className="text-[11px] text-slate-500">
                Syncs instantly to Rider Terminal & Customer Simulator
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab("SINGLE")}
            className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold transition ${
              tab === "SINGLE"
                ? "bg-white text-bdblue-700 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Single Parcel Intake
          </button>
          <button
            type="button"
            onClick={() => setTab("BULK")}
            className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold transition ${
              tab === "BULK"
                ? "bg-white text-bdblue-700 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Bulk CSV Manifest
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-bdred-700 text-xs font-bold px-3 py-2 rounded-xl">
            {error}
          </div>
        )}

        {tab === "SINGLE" ? (
          <form onSubmit={handleSubmitSingle} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  AWB Number (leave blank to auto-generate)
                </label>
                <input
                  type="text"
                  value={awbNumber}
                  onChange={(e) => setAwbNumber(e.target.value)}
                  placeholder="e.g. BD784905001"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Assign Rider *
                </label>
                <select
                  value={riderId}
                  onChange={(e) => setRiderId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white focus:outline-none focus:border-bdblue-600"
                >
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.employee_code}) — {r.zone}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Aditya Shukla"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Customer Phone (masked for rider)
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98390 12345"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Delivery Address *
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House/Flat, Colony, Lucknow"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                  />
                  <button
                    type="button"
                    onClick={handleGeocode}
                    disabled={geocoding}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold shrink-0 disabled:opacity-60"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{geocoding ? "Finding..." : "Find GPS"}</span>
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Pincode *
                </label>
                <input
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="226010"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
            </div>

            {geoMsg && (
              <p className="text-[11px] text-amber-700 font-semibold">{geoMsg}</p>
            )}
            {geoResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {geoResults.map((g, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => {
                      setLat(g.lat);
                      setLng(g.lng);
                    }}
                    className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-bdblue-800 hover:bg-blue-100 text-left truncate max-w-full"
                  >
                    Pin #{idx + 1}: {g.display_name.slice(0, 60)}...
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-bdred-600" />
                  Click Map to Set Exact Doorstep Pin
                </span>
                <span className="font-mono text-slate-500">
                  {lat}, {lng}
                </span>
              </div>
              <div
                ref={mapBoxRef}
                className="h-44 w-full rounded-xl border border-slate-300 overflow-hidden"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Address Type (Geofence)
                </label>
                <select
                  value={addressType}
                  onChange={(e) => setAddressType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white focus:outline-none focus:border-bdblue-600"
                >
                  {ADDRESS_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  COD Amount (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  value={codAmount}
                  onChange={(e) => setCodAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Package Type
                </label>
                <input
                  type="text"
                  value={packageType}
                  onChange={(e) => setPackageType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sendPreadvice}
                onChange={(e) => setSendPreadvice(e.target.checked)}
                className="rounded"
              />
              <span>
                Send Pre-Delivery Availability Check to Customer Simulator immediately
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
            >
              {submitting ? "Dispatching Parcel..." : "Dispatch Parcel to Rider"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitBulk} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-600">
                Upload `.csv` or edit bulk manifest rows below:
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Load CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFile}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-[11px] focus:outline-none focus:border-bdblue-600"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Assign All Imported Parcels To
                </label>
                <select
                  value={bulkRiderId}
                  onChange={(e) => setBulkRiderId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
                >
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.employee_code})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2.5 mt-4 sm:mt-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkPreadvice}
                  onChange={(e) => setBulkPreadvice(e.target.checked)}
                />
                <span>Send Pre-Advice to all</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-60"
            >
              {submitting
                ? "Importing Manifest..."
                : `Import & Dispatch (${parseCsvRows(csvText, bulkRiderId).length} Parcels)`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
