import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Phone,
  Camera,
  KeyRound,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Navigation,
  ShieldAlert,
  Package,
  Smartphone,
  ExternalLink,
  Truck,
  RotateCcw,
  Zap,
  MessageSquareWarning,
  Search,
  RefreshCw,
} from "lucide-react";
import {
  api,
  CUSTOMER_APP_URL,
  OPS_APP_URL,
  compressImageFile,
  haversineMeters,
} from "./api";
import LeafletMap from "./components/LeafletMap";
import ConfidenceGauge from "./components/ConfidenceGauge";

const DELIVERED_REASONS = [
  { value: "SELF", label: "SELF — Handed to Customer (OTP Required)" },
  { value: "GUARD", label: "GUARD — Security Guard (Photo + Name)" },
  { value: "NEIGHBOUR", label: "NEIGHBOUR — Neighbour (Photo + Name)" },
  { value: "RECEPTION", label: "RECEPTION — Reception Desk (Photo + Name)" },
  { value: "SAFE_PLACE", label: "SAFE_PLACE — Pre-Approved Safe Place" },
];

const REASON_CODES = [
  { value: "", label: "Select undelivered reason..." },
  { value: "CUSTOMER_NOT_AVAILABLE", label: "Customer Not Available" },
  { value: "PREMISES_CLOSED", label: "Premises / Shop Closed" },
  { value: "ADDRESS_INCOMPLETE", label: "Address Incomplete / Unlocatable" },
  { value: "CUSTOMER_REFUSED", label: "Customer Refused Delivery" },
  { value: "RESCHEDULE_REQUESTED", label: "Customer Requested Reschedule" },
];

export default function App() {
  const [riders, setRiders] = useState([]);
  const [selectedRiderId, setSelectedRiderId] = useState(1);
  const [shipments, setShipments] = useState([]);
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [connectError, setConnectError] = useState("");
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  // Location & simulation state
  const [locMode, setLocMode] = useState("AT_ADDRESS");
  const [browserGps, setBrowserGps] = useState(null);
  const [gpsNotice, setGpsNotice] = useState("");
  const [sharingLiveLoc, setSharingLiveLoc] = useState(false);
  const [liveShareStatus, setLiveShareStatus] = useState("");
  const watchIdRef = useRef(null);
  const selectedRiderIdRef = useRef(selectedRiderId);
  const [simAccuracyM, setSimAccuracyM] = useState(12);
  const [simulateMockGpsZero, setSimulateMockGpsZero] = useState(false);

  // Action form state
  const [actionTab, setActionTab] = useState("DELIVERED");
  const [deliveredReason, setDeliveredReason] = useState("SELF");
  const [receiverName, setReceiverName] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpBanner, setOtpBanner] = useState("");
  const [photoData, setPhotoData] = useState("");
  const [reasonCode, setReasonCode] = useState("");
  const [simulateDeviceSwap, setSimulateDeviceSwap] = useState(false);

  // Call & submission state
  const [callHistory, setCallHistory] = useState([]);
  const [calling, setCalling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [enforcementMode, setEnforcementMode] = useState("hard");
  const [arrivedSentId, setArrivedSentId] = useState(null);
  const [dwellTicker, setDwellTicker] = useState(0);

  // Appeal form state (Feature 10)
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealText, setAppealText] = useState("");
  const [appealPhoto, setAppealPhoto] = useState("");
  const [appealSending, setAppealSending] = useState(false);
  const [appealSubmitted, setAppealSubmitted] = useState(null);

  const loadRidersAndShipments = async (riderIdToUse) => {
    setLoading(true);
    try {
      const [rList, modeData] = await Promise.all([
        api.getRiders(),
        api.getMode().catch(() => ({ mode: "hard" })),
      ]);
      setRiders(rList);
      setEnforcementMode(modeData.mode || "hard");
      const targetId =
        riderIdToUse ||
        (rList.some((r) => r.id === selectedRiderId)
          ? selectedRiderId
          : rList[0]?.id);
      if (targetId) {
        setSelectedRiderId(targetId);
        const sList = await api.getShipments(targetId);
        setShipments(sList);
      }
      setConnectError("");
    } catch (err) {
      console.error(err);
      setConnectError(
        "Waking up backend server (first load may take ~20-30s on cloud)..."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRidersAndShipments(selectedRiderId);
  }, []);

  useEffect(() => {
    selectedRiderIdRef.current = selectedRiderId;
    if (selectedRiderId) {
      api.getShipments(selectedRiderId).then(setShipments).catch(console.error);
    }
  }, [selectedRiderId]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleLiveLocationShare = () => {
    if (sharingLiveLoc) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharingLiveLoc(false);
      setLiveShareStatus("Live location sharing paused.");
      return;
    }

    if (!navigator.geolocation) {
      setLiveShareStatus("Browser Geolocation not supported on this device.");
      return;
    }

    setSharingLiveLoc(true);
    setLiveShareStatus("Starting live GPS stream...");

    const startWatcher = (highAcc) => {
      watchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          setBrowserGps(coords);
          setLocMode("LIVE_GPS");
          try {
            await api.shareRiderLocation(selectedRiderIdRef.current, {
              lat: coords.lat,
              lng: coords.lng,
              gps_accuracy_m: coords.accuracy,
            });
            setLiveShareStatus(
              `Live GPS shared to Ops (±${Math.round(coords.accuracy)}m) • ${new Date().toLocaleTimeString()}`
            );
            setGpsNotice(
              `Live GPS streaming (±${Math.round(coords.accuracy)}m accuracy)`
            );
          } catch (err) {
            setLiveShareStatus(`Sync error: ${err.message}`);
          }
        },
        (err) => {
          if (watchIdRef.current !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
          if (highAcc && (err.code === 2 || err.code === 3)) {
            setLiveShareStatus("High-accuracy GPS timed out; switching to Wi-Fi/Network location...");
            startWatcher(false);
            return;
          }
          setSharingLiveLoc(false);
          setLiveShareStatus(
            err.code === 1
              ? "Location permission denied. Allow Location in browser address bar & Windows Settings."
              : "Location unavailable on this device/network. Turn on Windows/Device Location Services."
          );
        },
        {
          enableHighAccuracy: highAcc,
          maximumAge: highAcc ? 5000 : 60000,
          timeout: 10000,
        }
      );
    };

    startWatcher(true);
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await api.seedDemo();
      setSelectedShipment(null);
      setResult(null);
      await loadRidersAndShipments(selectedRiderId);
    } catch (err) {
      alert(`Reset failed: ${err.message}`);
    } finally {
      setResetting(false);
    }
  };

  const currentRider = useMemo(
    () => riders.find((r) => r.id === Number(selectedRiderId)) || null,
    [riders, selectedRiderId]
  );

  const nextSimAccuracy = (prev) => {
    let val = Number((9.5 + Math.random() * 8.5).toFixed(2));
    if (Math.abs(val - Number(prev || 0)) < 0.05) {
      val = Number((val + 1.37).toFixed(2));
    }
    return val;
  };

  const openShipment = async (s) => {
    setSelectedShipment(s);
    setResult(null);
    setDeliveredReason("SELF");
    setReceiverName("");
    setOtpInput("");
    setOtpBanner("");
    setPhotoData(s.photo || "");
    setReasonCode("");
    setSimulateDeviceSwap(false);
    setSimulateMockGpsZero(false);
    setLocMode("AT_ADDRESS");
    setSimAccuracyM((prev) => nextSimAccuracy(prev));
    setGpsNotice("");
    setArrivedSentId(null);
    setDwellTicker(0);
    try {
      const [detail, modeData] = await Promise.all([
        api.getShipmentDetail(s.id),
        api.getMode().catch(() => null),
      ]);
      setSelectedShipment(detail.shipment);
      setCallHistory(detail.call_logs || []);
      if (modeData?.mode) setEnforcementMode(modeData.mode);
    } catch (err) {
      console.error(err);
    }
  };

  const handleLocModeChange = (mode) => {
    setLocMode(mode);
    setGpsNotice("");
    setSimAccuracyM((prev) => nextSimAccuracy(prev));
    if (mode === "LIVE_GPS") {
      if (!navigator.geolocation) {
        setGpsNotice(
          "Browser Geolocation not supported; using last known GPS."
        );
        return;
      }
      setGpsNotice("Fetching browser GPS...");
      const fetchOnce = (highAcc) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setBrowserGps({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            });
            setGpsNotice(
              `Live GPS locked (±${Math.round(pos.coords.accuracy)}m accuracy)`
            );
          },
          (err) => {
            if (highAcc && (err.code === 2 || err.code === 3)) {
              setGpsNotice("Retrying via Wi-Fi / network location...");
              fetchOnce(false);
              return;
            }
            setGpsNotice(
              err.code === 1
                ? "Location permission blocked in browser/Windows Settings; using simulated GPS."
                : "Device GPS unavailable indoors; fallback to simulated address GPS."
            );
            setLocMode("AT_ADDRESS");
          },
          {
            enableHighAccuracy: highAcc,
            maximumAge: highAcc ? 15000 : 60000,
            timeout: highAcc ? 6000 : 10000,
          }
        );
      };
      fetchOnce(true);
    }
  };

  const activeRiderPos = useMemo(() => {
    if (!selectedShipment) return null;
    const tLat = selectedShipment.effective_lat ?? selectedShipment.lat;
    const tLng = selectedShipment.effective_lng ?? selectedShipment.lng;
    if (locMode === "LIVE_GPS" && browserGps) return browserGps;
    if (locMode === "AWAY_500M") {
      return {
        lat: tLat + 0.0045,
        lng: tLng + 0.0004,
      };
    }
    if (locMode === "FAR_AWAY") {
      return {
        lat: tLat + 0.015,
        lng: tLng + 0.008,
      };
    }
    return {
      lat: tLat + 0.00012,
      lng: tLng + 0.00008,
    };
  }, [selectedShipment, locMode, browserGps]);

  const gpsAccuracyM = useMemo(() => {
    if (simulateMockGpsZero) return 0;
    if (locMode === "LIVE_GPS" && browserGps?.accuracy != null) {
      return Math.round(browserGps.accuracy);
    }
    return simAccuracyM;
  }, [simulateMockGpsZero, locMode, browserGps, simAccuracyM]);

  const allowedRadiusM = useMemo(() => {
    if (!selectedShipment) return 50;
    const base = selectedShipment.base_geofence_m || 50;
    return Math.round(base + Math.min(Math.max(0, gpsAccuracyM), 50));
  }, [selectedShipment, gpsAccuracyM]);

  const liveDistanceM = useMemo(() => {
    if (!selectedShipment || !activeRiderPos) return 0;
    const tLat = selectedShipment.effective_lat ?? selectedShipment.lat;
    const tLng = selectedShipment.effective_lng ?? selectedShipment.lng;
    return haversineMeters(
      activeRiderPos.lat,
      activeRiderPos.lng,
      tLat,
      tLng
    );
  }, [selectedShipment, activeRiderPos]);

  // Send server-side arrived_at when rider first enters the dynamic geofence
  useEffect(() => {
    if (!selectedShipment || result) return;
    if (liveDistanceM <= allowedRadiusM && arrivedSentId !== selectedShipment.id) {
      setArrivedSentId(selectedShipment.id);
      api
        .markArrived(selectedShipment.id)
        .then((res) => {
          setSelectedShipment((prev) =>
            prev && prev.id === selectedShipment.id
              ? { ...prev, geofence_arrived_at: res.arrived_at }
              : prev
          );
        })
        .catch(() => {});
    }
  }, [selectedShipment, liveDistanceM, allowedRadiusM, arrivedSentId, result]);

  useEffect(() => {
    if (!selectedShipment?.geofence_arrived_at || result) {
      setDwellTicker(0);
      return;
    }
    const updateTicker = () => {
      const arrivedMs = new Date(selectedShipment.geofence_arrived_at).getTime();
      setDwellTicker(Math.max(0, Math.round((Date.now() - arrivedMs) / 1000)));
    };
    updateTicker();
    const t = setInterval(updateTicker, 1000);
    return () => clearInterval(t);
  }, [selectedShipment?.geofence_arrived_at, result]);

  const handleRequestOtp = async () => {
    if (!selectedShipment) return;
    try {
      const res = await api.requestOtp(selectedShipment.id);
      setOtpBanner(
        `4-digit OTP sent to ${res.customer_phone_masked} (${res.delivery_mode}). View in Customer App.`
      );
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCallCustomer = async () => {
    if (!selectedShipment) return;
    setCalling(true);
    try {
      const res = await api.callCustomer(selectedShipment.id);
      setCallHistory((prev) => [
        ...prev,
        {
          id: Date.now(),
          attempt_number: res.attempt_number,
          duration_s: res.duration_s,
          masked_bridge_number: res.masked_bridge_number,
          status: res.call_status,
        },
      ]);
      setSelectedShipment((prev) => ({
        ...prev,
        call_attempts: res.total_call_attempts,
        total_call_duration_s: res.total_call_duration_s,
      }));
    } catch (err) {
      alert(err.message);
    } finally {
      setCalling(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPhotoData(dataUrl);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSubmitStatus = async () => {
    if (!selectedShipment || !activeRiderPos) return;
    setSubmitting(true);
    try {
      const payload = {
        requested_status: actionTab,
        rider_lat: activeRiderPos.lat,
        rider_lng: activeRiderPos.lng,
        gps_accuracy_m: gpsAccuracyM,
        arrived_at: selectedShipment.geofence_arrived_at || undefined,
        otp: actionTab === "DELIVERED" ? otpInput.trim() : "",
        photo: photoData || "",
        reason_code:
          actionTab === "DELIVERED" ? deliveredReason : reasonCode,
        receiver_name:
          actionTab === "DELIVERED" &&
          ["GUARD", "NEIGHBOUR", "RECEPTION"].includes(deliveredReason)
            ? receiverName.trim()
            : "",
        device_info: simulateDeviceSwap
          ? "DEV-UNKNOWN-SPOOF-99"
          : currentRider?.device_id,
      };
      const res = await api.updateStatus(selectedShipment.id, payload);
      setResult(res);
      setSimAccuracyM((prev) => nextSimAccuracy(prev));
      setAppealOpen(false);
      setAppealText("");
      setAppealPhoto("");
      setAppealSubmitted(null);
      if (res.enforcement_mode) setEnforcementMode(res.enforcement_mode);
      setSelectedShipment(res.shipment);
      api.getShipments(selectedRiderId).then(setShipments).catch(() => {});
      api.getRiders().then(setRiders).catch(() => {});
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAppeal = async () => {
    if (!result?.event?.id || !appealText.trim()) return;
    setAppealSending(true);
    try {
      const res = await api.submitAppeal(result.event.id, {
        reason_text: appealText.trim(),
        photo: appealPhoto || undefined,
      });
      setAppealSubmitted(res.appeal);
      setAppealOpen(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setAppealSending(false);
    }
  };

  const availabilityBadge = (status) => {
    const map = {
      AVAILABLE: {
        label: "Available",
        cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
      },
      EVENING: {
        label: "Evening",
        cls: "bg-amber-100 text-amber-800 border-amber-200",
      },
      GUARD_OK: {
        label: "Guard OK",
        cls: "bg-teal-100 text-teal-800 border-teal-200",
      },
      CHANGE_LOCATION: {
        label: "Change Loc",
        cls: "bg-purple-100 text-purple-800 border-purple-200",
      },
      LIVE_LOC_SHARED: {
        label: "Live Loc Shared",
        cls: "bg-sky-100 text-sky-800 border-sky-300",
      },
      UNKNOWN: {
        label: "Unknown",
        cls: "bg-slate-100 text-slate-500 border-slate-200",
      },
    };
    return map[status] || map.UNKNOWN;
  };

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments.filter((s) => {
      if (filterStatus === "ACTIVE" && s.current_status !== "OUT_FOR_DELIVERY") {
        return false;
      }
      if (filterStatus === "DONE" && s.current_status === "OUT_FOR_DELIVERY") {
        return false;
      }
      if (!q) return true;
      return (
        s.awb_number?.toLowerCase().includes(q) ||
        s.customer_name?.toLowerCase().includes(q) ||
        s.address?.toLowerCase().includes(q) ||
        s.pincode?.toLowerCase().includes(q)
      );
    });
  }, [shipments, filterStatus, searchQuery]);

  const statusBadge = (status) => {
    const styles = {
      OUT_FOR_DELIVERY: "bg-blue-100 text-bdblue-700 border-blue-200",
      DELIVERED: "bg-emerald-100 text-emerald-800 border-emerald-200",
      UNDELIVERED: "bg-amber-100 text-amber-800 border-amber-200",
      HELD: "bg-orange-100 text-orange-800 border-orange-300",
    };
    return styles[status] || "bg-slate-100 text-slate-700 border-slate-200";
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Rider Standalone App Header */}
      <header className="bg-bdblue-700 text-white shadow-md sticky top-0 z-40 border-b-2 border-bdred-600">
        <div className="max-w-md mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm tracking-tight">
                  StatusGate Rider
                </span>
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-bdred-600 text-white">
                  Blue Dart
                </span>
              </div>
              <p className="text-[10px] text-blue-200 leading-tight">
                Mode: <b className="uppercase">{enforcementMode}</b> •{" "}
                {window.location.hostname === "localhost"
                  ? "Port 5173"
                  : "Field PWA"}
              </p>
            </div>
          </div>

          <button
            onClick={handleReset}
            disabled={resetting}
            title="Reset Demo Data"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/20 border border-white/20 transition disabled:opacity-50"
          >
            <RotateCcw
              className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`}
            />
            <span>{resetting ? "Resetting" : "Reset"}</span>
          </button>
        </div>
      </header>

      <main className="flex-1">
        {result && selectedShipment ? (
          <div className="max-w-md mx-auto px-3 py-4">
            <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
              <div
                className={`p-6 text-center ${
                  result.decision === "ACCEPTED"
                    ? "bg-emerald-600 text-white"
                    : result.decision === "HELD"
                    ? "bg-orange-500 text-white"
                    : "bg-bdred-600 text-white"
                }`}
              >
                <div className="flex justify-center mb-3">
                  {result.decision === "ACCEPTED" ? (
                    <CheckCircle2 className="w-14 h-14" />
                  ) : result.decision === "HELD" ? (
                    <AlertTriangle className="w-14 h-14" />
                  ) : (
                    <XCircle className="w-14 h-14" />
                  )}
                </div>
                <p className="text-xs uppercase tracking-widest font-bold opacity-90">
                  StatusGate Decision
                </p>
                <h2 className="text-3xl font-black tracking-tight mt-1">
                  {result.decision}
                </h2>
                <p className="text-sm mt-2 font-medium opacity-95">
                  {result.reason}
                </p>
              </div>

              <div className="p-5 space-y-4">
                {result.warning && (
                  <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3 text-amber-900 flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-black uppercase tracking-wide">
                        Soft Mode Warning
                      </div>
                      <div className="text-sm font-bold">{result.warning}</div>
                      <div className="text-xs text-amber-800 mt-0.5">
                        {result.shadow_reason}
                      </div>
                    </div>
                  </div>
                )}

                {result.enforcement_mode === "shadow" &&
                  result.shadow_decision !== "ACCEPTED" && (
                    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-900">
                      <span className="font-extrabold">Shadow Mode Telemetry:</span>{" "}
                      Passively accepted — under Hard mode this would have been{" "}
                      <b>{result.shadow_decision}</b>.
                    </div>
                  )}

                {/* Confidence Gauge */}
                <div className="bg-white rounded-xl p-3 border border-slate-200">
                  <ConfidenceGauge
                    score={result.confidence_score}
                    breakdown={result.confidence_breakdown}
                    size={96}
                  />
                </div>

                {/* Why Flagged / Decision Factors */}
                {result.reasons && result.reasons.length > 0 && (
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      Why Flagged / Decision Factors
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.reasons.map((r, i) => (
                        <span
                          key={i}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                            result.decision === "ACCEPTED" && !result.warning && result.shadow_decision === "ACCEPTED"
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                              : "bg-red-50 border-red-200 text-red-900"
                          }`}
                        >
                          • {r}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tamper Flags (Feature 7) */}
                {result.tamper_flags && result.tamper_flags.length > 0 && (
                  <div className="bg-red-50 border border-red-300 rounded-xl p-3 space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-bdred-700">
                      Tamper & Mock GPS Flags
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {result.tamper_flags.map((tf, i) => (
                        <span
                          key={i}
                          className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-red-200 text-bdred-700"
                        >
                          ⚠ {tf}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-medium">
                      GPS Distance
                    </div>
                    <div
                      className={`text-base font-extrabold ${
                        result.distance_m <= (result.allowed_radius_m || 100)
                          ? "text-emerald-600"
                          : "text-bdred-600"
                      }`}
                    >
                      {Math.round(result.distance_m)}m
                    </div>
                    <div className="text-[9px] text-slate-400">
                      Max {Math.round(result.allowed_radius_m || 100)}m
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-medium">
                      Risk Score
                    </div>
                    <div
                      className={`text-base font-extrabold ${
                        result.risk_score < 30
                          ? "text-emerald-600"
                          : result.risk_score <= 65
                          ? "text-amber-600"
                          : "text-bdred-600"
                      }`}
                    >
                      {result.risk_score}/100
                    </div>
                    <div className="text-[9px] text-slate-400">
                      Dwell {result.dwell_time_s ?? 0}s
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-medium">
                      ML Anomaly
                    </div>
                    <div className="text-base font-extrabold text-bdblue-700">
                      {result.ml_anomaly_score}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span>Rule Engine (60% weight)</span>
                    <span>{result.rule_score} / 100</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span>IsolationForest ML (40% weight)</span>
                    <span>{result.ml_anomaly_score} / 100</span>
                  </div>
                  <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-200">
                    <span>AWB {selectedShipment.awb_number}</span>
                    <span>Status: {selectedShipment.current_status}</span>
                  </div>
                </div>

                {result.fast_lane_used && (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3 text-xs text-emerald-900 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      <b>Fast Lane Delivery:</b> Verified via Rider Trust (
                      {result.rider_trust_score}) + OTP in{" "}
                      {result.seconds_per_update}s!
                    </span>
                  </div>
                )}

                {result.decision === "ACCEPTED" && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-bdblue-800">
                    <p className="font-semibold">
                      WhatsApp confirmation sent to{" "}
                      {selectedShipment.customer_name}!
                    </p>
                    <p className="mt-0.5 text-bdblue-700">
                      Customer can now reply Yes or No (Dispute) in the Customer
                      App.
                    </p>
                  </div>
                )}

                {/* Rider Appeal Flow (Feature 10) */}
                {result.decision !== "ACCEPTED" && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                    {appealSubmitted ? (
                      <div className="text-xs text-emerald-800 font-bold">
                        ✓ Appeal #{appealSubmitted.id} submitted to Ops
                        Dashboard (Status: {appealSubmitted.status}).
                      </div>
                    ) : !appealOpen ? (
                      <button
                        type="button"
                        onClick={() => setAppealOpen(true)}
                        className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <MessageSquareWarning className="w-4 h-4" />
                        <span>Appeal This {result.decision} Decision</span>
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold text-slate-800">
                          Submit Appeal to Operations Supervisor
                        </div>
                        <textarea
                          rows={2}
                          value={appealText}
                          onChange={(e) => setAppealText(e.target.value)}
                          placeholder="Explain why this status is valid (e.g. GPS drifted indoors, handed to customer at gate)..."
                          className="w-full rounded-xl border border-slate-300 bg-white p-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700">
                            <Camera className="w-3.5 h-3.5" />
                            <span>
                              {appealPhoto ? "Photo Attached ✓" : "Optional Photo"}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  setAppealPhoto(await compressImageFile(f));
                                }
                              }}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={appealSending || !appealText.trim()}
                            onClick={handleSubmitAppeal}
                            className="px-3.5 py-1.5 rounded-lg bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {appealSending ? "Sending..." : "Submit Appeal"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  {result.decision !== "ACCEPTED" && (
                    <button
                      onClick={() => setResult(null)}
                      className="w-full py-3 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white font-bold text-sm transition"
                    >
                      Fix Issue & Try Again
                    </button>
                  )}
                  {result.decision === "ACCEPTED" && (
                    <a
                      href={CUSTOMER_APP_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm text-center transition"
                    >
                      Open Customer App
                    </a>
                  )}
                  {result.decision === "HELD" && (
                    <a
                      href={OPS_APP_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm text-center transition"
                    >
                      Inspect Alert in Ops App
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setResult(null);
                      setSelectedShipment(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition"
                  >
                    Back to Shipment List
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : selectedShipment ? (
          <div className="max-w-md mx-auto px-3 py-3 pb-10 space-y-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setSelectedShipment(null)}
                className="flex items-center gap-1.5 text-sm font-bold text-bdblue-700 hover:text-bdblue-900"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openShipment(selectedShipment)}
                  title="Sync latest customer updates & location"
                  className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-bdblue-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full border ${statusBadge(
                    selectedShipment.current_status
                  )}`}
                >
                  {selectedShipment.current_status.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-bdblue-600 tracking-wide">
                    {selectedShipment.awb_number}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {selectedShipment.customer_name}
                  </h2>
                </div>
                {selectedShipment.cod_amount > 0 ? (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 shrink-0">
                    COD ₹{selectedShipment.cod_amount}
                  </span>
                ) : (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
                    PREPAID
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1.5 flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-bdred-600 shrink-0 mt-0.5" />
                <span>
                  {selectedShipment.address} — {selectedShipment.pincode}
                </span>
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Customer Contact: {selectedShipment.customer_phone_masked} (masked)
              </p>
            </div>

            <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Navigation className="w-4 h-4 text-bdblue-600" />
                  <span>
                    {selectedShipment.address_type} • Max {allowedRadiusM}m
                  </span>
                </div>
                <span
                  className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${
                    liveDistanceM <= allowedRadiusM
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-red-100 text-bdred-700 border border-red-300"
                  }`}
                >
                  {liveDistanceM.toLocaleString()}m away{" "}
                  {liveDistanceM <= allowedRadiusM
                    ? `(Within ${allowedRadiusM}m)`
                    : `(Outside ${allowedRadiusM}m)`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded bg-blue-50 text-bdblue-700 border border-blue-200">
                  Base {selectedShipment.base_geofence_m}m + GPS ±{gpsAccuracyM}m
                </span>
                {selectedShipment.learned_doorstep?.trusted ? (
                  <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-300">
                    Doorstep learned from {selectedShipment.learned_doorstep.count}{" "}
                    deliveries
                  </span>
                ) : selectedShipment.learned_doorstep ? (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    Learning doorstep: {selectedShipment.learned_doorstep.count}/3
                  </span>
                ) : null}
                {selectedShipment.geofence_arrived_at && (
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      (actionTab === "DELIVERED" && dwellTicker >= 20) ||
                      (actionTab === "UNDELIVERED" && dwellTicker >= 60)
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    Dwell: {dwellTicker}s
                  </span>
                )}
              </div>

              <LeafletMap
                shipment={selectedShipment}
                riderPos={activeRiderPos}
                distanceM={liveDistanceM}
                allowedRadiusM={allowedRadiusM}
                className="h-52 w-full rounded-xl overflow-hidden border border-slate-200"
              />

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Simulate Location (Indoor Demo Control)
                </label>
                <select
                  value={locMode}
                  onChange={(e) => handleLocModeChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-bdblue-500"
                >
                  <option value="AT_ADDRESS">At address (~15m away)</option>
                  <option value="AWAY_500M">500m away (Blocked)</option>
                  <option value="FAR_AWAY">Far away (~1.8 km, Blocked)</option>
                  <option value="LIVE_GPS">Live Browser GPS</option>
                </select>
                <button
                  type="button"
                  onClick={toggleLiveLocationShare}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition border ${
                    sharingLiveLoc
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700"
                      : "bg-sky-50 hover:bg-sky-100 text-bdblue-700 border-sky-200"
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    {sharingLiveLoc
                      ? "Sharing Current Live Location ● (Tap to Stop)"
                      : "Share Your Current Live Location"}
                  </span>
                </button>
                {(gpsNotice || liveShareStatus) && (
                  <p className="text-[11px] text-bdblue-700 font-medium">
                    {liveShareStatus || gpsNotice}
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
                <button
                  onClick={() => setActionTab("DELIVERED")}
                  className={`py-3 text-sm font-extrabold transition border-b-2 ${
                    actionTab === "DELIVERED"
                      ? "border-bdblue-600 text-bdblue-700 bg-white"
                      : "border-transparent text-slate-500"
                  }`}
                >
                  Delivered Flow
                </button>
                <button
                  onClick={() => setActionTab("UNDELIVERED")}
                  className={`py-3 text-sm font-extrabold transition border-b-2 ${
                    actionTab === "UNDELIVERED"
                      ? "border-bdred-600 text-bdred-600 bg-white"
                      : "border-transparent text-slate-500"
                  }`}
                >
                  Undelivered Flow
                </button>
              </div>

              <div className="p-4 space-y-4">
                {actionTab === "DELIVERED" ? (
                  <>
                    {currentRider?.fast_lane_eligible && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs text-emerald-900 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          <b>Fast Lane Active</b> (Trust{" "}
                          {currentRider.trust_score}/100): Only OTP needed for
                          SELF delivery!
                        </span>
                      </div>
                    )}

                    {selectedShipment.availability_status === "GUARD_OK" &&
                      deliveredReason === "GUARD" && (
                        <div className="bg-teal-50 border border-teal-200 rounded-xl p-2.5 text-xs text-teal-900 font-semibold">
                          ✓ Customer pre-approved &quot;Leave with guard&quot; —
                          GUARD delivery cleared with zero extra friction!
                        </div>
                      )}

                    {/* Delivered Reason Code (Feature 6) */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Delivery Handover Type
                      </label>
                      <select
                        value={deliveredReason}
                        onChange={(e) => setDeliveredReason(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-bdblue-500"
                      >
                        {DELIVERED_REASONS.map((dr) => (
                          <option key={dr.value} value={dr.value}>
                            {dr.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {deliveredReason === "SELF" && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <KeyRound className="w-4 h-4 text-bdblue-600" />
                            Customer OTP Verification (Required)
                          </span>
                          <a
                            href={CUSTOMER_APP_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-bold text-bdblue-600 hover:underline flex items-center gap-0.5"
                          >
                            <span>Customer App</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={handleRequestOtp}
                            className="px-3.5 py-2.5 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-bold shrink-0 transition"
                          >
                            Request OTP
                          </button>
                          <input
                            type="text"
                            maxLength={4}
                            placeholder="4-digit OTP"
                            value={otpInput}
                            onChange={(e) => setOtpInput(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-bold tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-bdblue-500"
                          />
                        </div>
                        {otpBanner && (
                          <p className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-2 font-medium">
                            {otpBanner}
                          </p>
                        )}
                      </div>
                    )}

                    {["GUARD", "NEIGHBOUR", "RECEPTION"].includes(
                      deliveredReason
                    ) && (
                      <div className="space-y-1.5 bg-blue-50/60 border border-blue-200 rounded-xl p-3">
                        <label className="text-xs font-bold text-bdblue-900">
                          Receiver Name ({deliveredReason} — Required + Live Photo)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g., Ramesh (Security Gate #2)"
                          value={receiverName}
                          onChange={(e) => setReceiverName(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-bdblue-500"
                        />
                        <p className="text-[11px] text-bdblue-700">
                          Customer will receive an instant WhatsApp prompt: &quot;Parcel handed to {receiverName || "<receiver>"}. Confirm?&quot;
                        </p>
                      </div>
                    )}

                    {deliveredReason === "SAFE_PLACE" && (
                      <div
                        className={`rounded-xl p-3 border text-xs ${
                          selectedShipment.safe_place_approved
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-red-50 border-red-200 text-bdred-700"
                        }`}
                      >
                        <div className="font-extrabold">
                          {selectedShipment.safe_place_approved
                            ? "✓ Safe Place Pre-Approved by Customer"
                            : "✕ Safe Place Not Pre-Approved by Customer"}
                        </div>
                        {!selectedShipment.safe_place_approved && (
                          <p className="mt-1">
                            Customer must tap <b>Pre-approve Safe Place</b> in the{" "}
                            <a
                              href={CUSTOMER_APP_URL}
                              target="_blank"
                              rel="noreferrer"
                              className="underline font-bold"
                            >
                              Customer App
                            </a>{" "}
                            before this option is allowed.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-bdblue-600" />
                        Live Camera Delivery Photo{" "}
                        {["GUARD", "NEIGHBOUR", "RECEPTION"].includes(
                          deliveredReason
                        )
                          ? "(Required)"
                          : "(Boosts Confidence +15)"}
                      </label>
                      <div className="flex flex-wrap gap-2 items-center">
                        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-300">
                          <Camera className="w-4 h-4" />
                          <span>Take Live Camera Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                        {photoData && (
                          <span className="text-xs font-bold text-emerald-700">
                            ✓ Photo captured
                          </span>
                        )}
                      </div>
                      {photoData && (
                        <img
                          src={photoData}
                          alt="Delivery proof"
                          className="h-28 w-full object-cover rounded-xl border border-slate-200"
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Phone className="w-4 h-4 text-bdred-600" />
                          Masked Customer Calling
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                            selectedShipment.call_attempts >= 2 &&
                            selectedShipment.total_call_duration_s >= 20
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-bdred-700"
                          }`}
                        >
                          {selectedShipment.call_attempts}/2 calls •{" "}
                          {selectedShipment.total_call_duration_s}s/20s
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500">
                        Customer number hidden (
                        {selectedShipment.customer_phone_masked}). Calls route via
                        masked Blue Dart bridge.
                      </p>

                      <button
                        type="button"
                        onClick={handleCallCustomer}
                        disabled={calling}
                        className="w-full py-2.5 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-60"
                      >
                        <Phone className="w-4 h-4" />
                        <span>
                          {calling
                            ? "Connecting Masked Call..."
                            : `Call Customer (Attempt #${
                                selectedShipment.call_attempts + 1
                              })`}
                        </span>
                      </button>

                      {callHistory.length > 0 && (
                        <div className="space-y-1 max-h-24 overflow-y-auto">
                          {callHistory.map((c) => (
                            <div
                              key={c.id}
                              className="flex justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-200"
                            >
                              <span className="font-semibold text-slate-700">
                                Attempt #{c.attempt_number} (
                                {c.masked_bridge_number})
                              </span>
                              <span className="font-bold text-bdblue-700">
                                {c.duration_s}s • {c.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Undelivered Reason Code
                      </label>
                      <select
                        value={reasonCode}
                        onChange={(e) => setReasonCode(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-bdred-500"
                      >
                        {REASON_CODES.map((rc) => (
                          <option key={rc.value} value={rc.value}>
                            {rc.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-bdred-600" />
                        Live Camera Premise Photo (Required)
                      </label>
                      <div className="flex flex-wrap gap-2 items-center">
                        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-300">
                          <Camera className="w-4 h-4" />
                          <span>Take Live Camera Photo</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                        {photoData && (
                          <span className="text-xs font-bold text-emerald-700">
                            ✓ Photo captured
                          </span>
                        )}
                      </div>
                      {photoData && (
                        <img
                          src={photoData}
                          alt="Premise proof"
                          className="h-28 w-full object-cover rounded-xl border border-slate-200"
                        />
                      )}
                    </div>
                  </>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simulateDeviceSwap}
                      onChange={(e) => setSimulateDeviceSwap(e.target.checked)}
                      className="rounded border-slate-300 text-bdblue-600"
                    />
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Simulate unrecognized device swap (tamper flag)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={simulateMockGpsZero}
                      onChange={(e) => setSimulateMockGpsZero(e.target.checked)}
                      className="rounded border-slate-300 text-bdblue-600"
                    />
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Simulate Mock GPS (0m accuracy tamper flag)</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleSubmitStatus}
                  disabled={submitting}
                  className={`w-full py-3.5 rounded-xl font-extrabold text-sm text-white shadow-md transition disabled:opacity-60 ${
                    actionTab === "DELIVERED"
                      ? "bg-bdblue-600 hover:bg-bdblue-700"
                      : "bg-bdred-600 hover:bg-bdred-700"
                  }`}
                >
                  {submitting
                    ? "Validating via StatusGate..."
                    : `Submit ${actionTab}`}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-md mx-auto px-3 py-4 space-y-4">
            <div className="bg-gradient-to-br from-bdblue-700 to-bdblue-900 text-white rounded-2xl p-4 shadow-md">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Rider Mobile Terminal
                </span>
                <div className="flex items-center gap-1.5">
                  {currentRider?.fast_lane_eligible && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500 text-white shadow-sm">
                      <Zap className="w-3 h-3" />
                      Fast Lane
                    </span>
                  )}
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/15">
                    Lucknow Hub
                  </span>
                </div>
              </div>
              <label className="block text-xs text-blue-100 font-semibold mb-1">
                Logged-in Rider
              </label>
              <select
                value={selectedRiderId}
                onChange={(e) => setSelectedRiderId(Number(e.target.value))}
                className="w-full rounded-xl bg-white text-slate-900 font-bold text-sm px-3 py-2.5 focus:outline-none"
              >
                {riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.employee_code}) — {r.zone}
                  </option>
                ))}
              </select>

              {currentRider && (
                <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                  <div className="bg-white/10 rounded-xl p-2">
                    <div className="text-[10px] text-blue-200">Trust Score</div>
                    <div
                      className={`text-xs font-extrabold ${
                        currentRider.trust_score >= 80
                          ? "text-emerald-300"
                          : "text-amber-300"
                      }`}
                    >
                      {currentRider.trust_score}/100
                    </div>
                  </div>
                  <div className="bg-white/10 rounded-xl p-2">
                    <div className="text-[10px] text-blue-200">Accuracy</div>
                    <div className="text-xs font-bold text-emerald-300">
                      {currentRider.accuracy_pct}%
                    </div>
                  </div>
                  <div className="bg-white/10 rounded-xl p-2">
                    <div className="text-[10px] text-blue-200">Vehicle</div>
                    <div className="text-xs font-bold">
                      {currentRider.vehicle_no}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={toggleLiveLocationShare}
                className={`w-full mt-3 py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  sharingLiveLoc
                    ? "bg-emerald-500 hover:bg-emerald-600 text-white"
                    : "bg-white/15 hover:bg-white/25 text-white border border-white/25"
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>
                  {sharingLiveLoc
                    ? "Sharing Current Live Location ●"
                    : "Share Your Current Live Location"}
                </span>
              </button>
              {liveShareStatus && (
                <p className="text-[10px] text-blue-100 mt-1.5 text-center font-medium">
                  {liveShareStatus}
                </p>
              )}
            </div>

            {connectError && (
              <div className="bg-blue-50 border border-blue-200 text-bdblue-800 rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between gap-2">
                <span>{connectError}</span>
                <button
                  onClick={() => loadRidersAndShipments(selectedRiderId)}
                  className="px-2.5 py-1 rounded-lg bg-bdblue-600 text-white text-[11px] font-bold shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search AWB, name, area, pincode..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => loadRidersAndShipments(selectedRiderId)}
                title="Refresh Manifest"
                className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-bdblue-700"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {[
                { key: "ALL", label: `All (${shipments.length})` },
                {
                  key: "ACTIVE",
                  label: `Active (${
                    shipments.filter(
                      (s) => s.current_status === "OUT_FOR_DELIVERY"
                    ).length
                  })`,
                },
                {
                  key: "DONE",
                  label: `Processed (${
                    shipments.filter(
                      (s) => s.current_status !== "OUT_FOR_DELIVERY"
                    ).length
                  })`,
                },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFilterStatus(f.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    filterStatus === f.key
                      ? "bg-bdblue-600 text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="text-center py-10 text-sm text-slate-500">
                Loading assigned manifest...
              </div>
            ) : (
              <div className="space-y-2.5 pb-8">
                {filteredShipments.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => openShipment(s)}
                    className="w-full text-left bg-white hover:border-bdblue-500 rounded-2xl p-4 shadow-sm border border-slate-200 transition active:scale-[0.99]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {connectError && (
              <div className="bg-blue-50 border border-blue-200 text-bdblue-800 rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between gap-2">
                <span>{connectError}</span>
                <button
                  onClick={() => loadRidersAndShipments(selectedRiderId)}
                  className="px-2.5 py-1 rounded-lg bg-bdblue-600 text-white text-[11px] font-bold shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search AWB, name, area, pincode..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold focus:outline-none focus:border-bdblue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => loadRidersAndShipments(selectedRiderId)}
                title="Refresh Manifest"
                className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-bdblue-700"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-bdblue-600 shrink-0" />
                        <span className="text-xs font-extrabold text-bdblue-700">
                          {s.awb_number}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            availabilityBadge(s.availability_status).cls
                          }`}
                        >
                          {availabilityBadge(s.availability_status).label}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${statusBadge(
                            s.current_status
                          )}`}
                        >
                          {s.current_status.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1.5 font-bold text-slate-900 text-sm">
                      {s.customer_name}
                    </div>
                    <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                      {s.address} ({s.pincode})
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] gap-1 flex-wrap">
                      <span className="text-slate-500 font-medium">
                        {s.address_type} ({s.base_geofence_m}m) • {s.package_type}
                      </span>
                      {s.learned_doorstep?.trusted && (
                        <span className="text-teal-700 font-bold">
                          Doorstep ({s.learned_doorstep.count})
                        </span>
                      )}
                      {s.last_decision === "BLOCKED" && (
                        <span className="text-bdred-600 font-bold flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Last attempt blocked
                        </span>
                      )}
                      {s.last_decision === "HELD" && (
                        <span className="text-orange-600 font-bold">
                          Held for review
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
