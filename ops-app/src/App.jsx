import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ShieldBan,
  CheckCircle2,
  PhoneOff,
  AlertTriangle,
  MapPin,
  Award,
  X,
  Phone,
  Camera,
  MessageSquare,
  Cpu,
  RefreshCw,
  BarChart3,
  RotateCcw,
  Send,
  Zap,
  Clock,
  Scale,
  CalendarCheck,
  PackagePlus,
  UserPlus,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { api } from "./api";
import LeafletMap from "./components/LeafletMap";
import ConfidenceGauge from "./components/ConfidenceGauge";
import DispatchModal from "./components/DispatchModal";
import AddRiderModal from "./components/AddRiderModal";

export default function App() {
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [riders, setRiders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState("");
  const [resetting, setResetting] = useState(false);
  const [mode, setMode] = useState("hard");
  const [switchingMode, setSwitchingMode] = useState(false);
  const [activeTab, setActiveTab] = useState("OVERVIEW");
  const [appeals, setAppeals] = useState([]);
  const [sendingPreadvice, setSendingPreadvice] = useState(false);
  const [preadviceToast, setPreadviceToast] = useState("");
  const [waConfig, setWaConfig] = useState({
    twilio_configured: false,
    mode: "simulator",
    demo_phone: "",
  });
  const [waPhoneInput, setWaPhoneInput] = useState("");
  const [savingWa, setSavingWa] = useState(false);

  const [timelineData, setTimelineData] = useState(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [addRiderOpen, setAddRiderOpen] = useState(false);
  const [connectError, setConnectError] = useState("");

  const fetchAll = useCallback(async () => {
    try {
      const [s, e, a, r, m, ap, wa] = await Promise.all([
        api.getOpsStats(),
        api.getOpsEvents(),
        api.getOpsAlerts(),
        api.getOpsRiders(),
        api.getMode(),
        api.getAppeals(),
        api.getWhatsappConfig().catch(() => null),
      ]);
      setStats(s);
      setEvents(e);
      setAlerts(a);
      setRiders(r);
      setMode(m.mode || "hard");
      setAppeals(ap);
      setConnectError("");
      if (wa) {
        setWaConfig(wa);
        setWaPhoneInput((prev) => (prev === "" && wa.demo_phone ? wa.demo_phone : prev));
      }
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error(err);
      setConnectError(
        "Waking up backend server on cloud (Render cold-start takes ~20-30s)..."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveWhatsappPhone = async (e) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      const res = await api.setWhatsappConfig(waPhoneInput.trim());
      setWaConfig(res);
      setPreadviceToast(
        res.demo_phone
          ? `Live WhatsApp target set to ${res.demo_phone}`
          : "Live WhatsApp override cleared (using shipment phone / simulator)"
      );
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingWa(false);
    }
  };

  const handleSendPreadviceAll = async () => {
    setSendingPreadvice(true);
    setPreadviceToast("");
    try {
      const res = await api.sendPreadviceAll();
      setPreadviceToast(
        `Pre-advice sent to ${res.sent_count} active shipment(s)! Check Customer App.`
      );
      await fetchAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSendingPreadvice(false);
    }
  };

  const handleResolveAppeal = async (appealId, action) => {
    try {
      await api.resolveAppeal(appealId, { action });
      await fetchAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleModeChange = async (newMode) => {
    setSwitchingMode(true);
    try {
      const res = await api.setMode(newMode);
      setMode(res.mode);
      await fetchAll();
    } catch (err) {
      alert(`Failed to switch mode: ${err.message}`);
    } finally {
      setSwitchingMode(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 5000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const handleReset = async () => {
    setResetting(true);
    try {
      await api.seedDemo();
      setTimelineData(null);
      await fetchAll();
    } catch (err) {
      alert(`Reset failed: ${err.message}`);
    } finally {
      setResetting(false);
    }
  };

  const openShipmentTimeline = useCallback(async (shipmentId) => {
    if (!shipmentId) return;
    setTimelineLoading(true);
    try {
      const data = await api.getShipmentDetail(shipmentId);
      setTimelineData(data);
    } catch (err) {
      alert(err.message);
    } finally {
      setTimelineLoading(false);
    }
  }, []);

  const handleResolveAlert = async (alertId) => {
    try {
      await api.resolveAlert(alertId);
      fetchAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const decisionBadge = (decision) => {
    if (decision === "ACCEPTED") {
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    }
    if (decision === "BLOCKED") {
      return "bg-red-100 text-bdred-700 border-red-200";
    }
    return "bg-orange-100 text-orange-800 border-orange-300";
  };

  const severityBadge = (sev) => {
    if (sev === "CRITICAL") return "bg-bdred-600 text-white";
    if (sev === "HIGH") return "bg-orange-500 text-white";
    return "bg-amber-100 text-amber-800";
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Standalone Ops Control Center Header */}
      <header className="bg-bdblue-700 text-white shadow-md sticky top-0 z-40 border-b-2 border-bdred-600">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-tight text-base sm:text-lg">
                  StatusGate Ops
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-bdred-600 text-white">
                  Blue Dart
                </span>
              </div>
              <p className="text-[11px] text-blue-200 leading-tight hidden sm:block">
                Operations Control Center •{" "}
                {window.location.hostname === "localhost"
                  ? "Port 5175"
                  : "Live Cloud"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Overview vs Appeals Tab Switcher */}
            <div className="flex items-center bg-bdblue-900/70 border border-white/20 rounded-xl p-0.5">
              <button
                onClick={() => setActiveTab("OVERVIEW")}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition ${
                  activeTab === "OVERVIEW"
                    ? "bg-white text-bdblue-800 shadow"
                    : "text-blue-100 hover:bg-white/10"
                }`}
              >
                Overview
              </button>
              <button
                onClick={() => setActiveTab("APPEALS")}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 ${
                  activeTab === "APPEALS"
                    ? "bg-white text-bdblue-800 shadow"
                    : "text-blue-100 hover:bg-white/10"
                }`}
              >
                <span>Appeals</span>
                {appeals.filter((ap) => ap.status === "PENDING").length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-bdred-600 text-white text-[10px]">
                    {appeals.filter((ap) => ap.status === "PENDING").length}
                  </span>
                )}
              </button>
            </div>

            {/* Enforcement Mode Segmented Toggle */}
            <div className="flex items-center bg-bdblue-900/70 border border-white/20 rounded-xl p-0.5">
              <span className="text-[10px] font-bold uppercase text-blue-200 px-2 hidden md:inline">
                Mode:
              </span>
              {[
                { key: "shadow", label: "Shadow" },
                { key: "soft", label: "Soft" },
                { key: "hard", label: "Hard" },
              ].map((m) => (
                <button
                  key={m.key}
                  onClick={() => handleModeChange(m.key)}
                  disabled={switchingMode}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
                    mode === m.key
                      ? m.key === "shadow"
                        ? "bg-indigo-500 text-white shadow"
                        : m.key === "soft"
                        ? "bg-amber-500 text-slate-950 shadow"
                        : "bg-bdred-600 text-white shadow"
                      : "text-blue-100 hover:bg-white/10"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-emerald-200 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live 5s {lastUpdated ? `(${lastUpdated})` : ""}
            </span>
            <button
              onClick={fetchAll}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20"
              title="Refresh Now"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleReset}
              disabled={resetting}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-bdred-600 hover:bg-bdred-700 text-white transition disabled:opacity-50"
            >
              <RotateCcw
                className={`w-3.5 h-3.5 ${resetting ? "animate-spin" : ""}`}
              />
              <span>{resetting ? "Resetting..." : "Reset Demo"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 space-y-5 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {activeTab === "APPEALS"
                ? "Rider Appeals Queue"
                : "Real-Time StatusGate Telemetry"}
            </h1>
            <p className="text-xs text-slate-500">
              IsolationForest trained on {stats?.ml_training?.total_samples || 600}{" "}
              events ({stats?.ml_training?.anomaly_rate_pct || 5}% anomalies) •
              Enforcement Mode: <b className="uppercase">{mode}</b>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={handleSaveWhatsappPhone}
              className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1 shadow-sm"
            >
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                  waConfig.twilio_configured
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {waConfig.twilio_configured
                  ? "WhatsApp: Twilio Live"
                  : "WhatsApp: Simulator"}
              </span>
              <input
                type="text"
                value={waPhoneInput}
                onChange={(e) => setWaPhoneInput(e.target.value)}
                placeholder="Demo WA +91..."
                className="w-32 text-xs font-semibold text-slate-800 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingWa}
                className="text-[11px] font-bold px-2 py-1 rounded-lg bg-bdblue-600 hover:bg-bdblue-700 text-white disabled:opacity-50"
              >
                {savingWa ? "..." : "Set"}
              </button>
            </form>

            <button
              type="button"
              onClick={() => setDispatchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-extrabold shadow-sm transition"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>Dispatch Parcel</span>
            </button>

            <button
              type="button"
              onClick={() => setAddRiderOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold shadow-sm transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Rider</span>
            </button>

            <button
              onClick={handleSendPreadviceAll}
              disabled={sendingPreadvice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm transition disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingPreadvice
                  ? "Sending Pre-Advice..."
                  : "Send pre-advice to all today's shipments"}
              </span>
            </button>
          </div>
        </div>

        {(loading && !stats) || connectError ? (
          <div className="bg-blue-50 border border-blue-200 text-bdblue-800 rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2">
            <span>
              {connectError || "Connecting to StatusGate backend telemetry..."}
            </span>
            <button
              onClick={fetchAll}
              className="px-2.5 py-1 rounded-lg bg-bdblue-600 text-white text-[11px] font-bold shrink-0"
            >
              Retry
            </button>
          </div>
        ) : null}

        {preadviceToast && (
          <div className="bg-teal-50 border border-teal-300 text-teal-900 rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between">
            <span>✓ {preadviceToast}</span>
            <button
              onClick={() => setPreadviceToast("")}
              className="text-teal-700 hover:text-teal-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === "APPEALS" ? (
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Scale className="w-4 h-4 text-bdblue-600" />
                <span>
                  Rider Appeals ({appeals.filter((a) => a.status === "PENDING").length}{" "}
                  Pending • {stats?.approved_appeals ?? 0} Approved • False
                  Positive Rate: {stats?.false_positive_rate_pct ?? 0}%)
                </span>
              </h2>
            </div>

            {appeals.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-500">
                No rider appeals submitted yet. Blocked or held attempts can be
                appealed from the Rider App.
              </div>
            ) : (
              <div className="space-y-3">
                {appeals.map((ap) => (
                  <div
                    key={ap.id}
                    className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-bdblue-700">
                          {ap.awb_number}
                        </span>
                        <span className="text-xs text-slate-600 font-semibold">
                          • {ap.customer_name} • Rider: {ap.rider_name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                          ap.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                            : ap.status === "REJECTED"
                            ? "bg-red-100 text-bdred-700 border-red-200"
                            : "bg-amber-100 text-amber-800 border-amber-300"
                        }`}
                      >
                        {ap.status}
                      </span>
                    </div>

                    <div className="bg-white rounded-lg p-3 border border-slate-200 text-xs">
                      <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                        Rider&apos;s Appeal Explanation
                      </div>
                      <p className="font-semibold text-slate-800">
                        {ap.reason_text}
                      </p>
                    </div>

                    {ap.event && (
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold">
                          Original: {ap.event.shadow_decision || ap.event.decision} (
                          {ap.event.requested_status})
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold">
                          Distance: {Math.round(ap.event.distance_m)}m
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold">
                          Risk: {ap.event.risk_score}/100
                        </span>
                        {ap.event.reasons?.map((rsn, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-900 font-semibold"
                          >
                            • {rsn}
                          </span>
                        ))}
                      </div>
                    )}

                    {ap.photo && ap.photo.startsWith("data:image") && (
                      <img
                        src={ap.photo}
                        alt="Appeal attachment"
                        className="h-32 w-56 object-cover rounded-lg border border-slate-200"
                      />
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        onClick={() => openShipmentTimeline(ap.shipment_id)}
                        className="text-xs font-bold text-bdblue-700 hover:underline"
                      >
                        Inspect Shipment Evidence →
                      </button>
                      {ap.status === "PENDING" && (
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            onClick={() => handleResolveAppeal(ap.id, "REJECT")}
                            className="px-3.5 py-1.5 rounded-lg bg-bdred-600 hover:bg-bdred-700 text-white text-xs font-extrabold transition"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => handleResolveAppeal(ap.id, "APPROVE")}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
                          >
                            Approve & Accept Status
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>

        {/* Shadow Mode KPI Strip (shown when enforcement_mode === 'shadow') */}
        {mode === "shadow" && (
          <div className="bg-indigo-950 text-white rounded-2xl p-4 shadow-md border border-indigo-700 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                Shadow Mode Active (Passive Audit)
              </div>
              <div className="text-sm font-semibold text-indigo-100 mt-0.5">
                All rider updates are accepted while StatusGate records what
                would have been blocked/held.
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 border border-white/15">
              <div className="text-[11px] font-bold uppercase text-indigo-200">
                Would-Have-Been-Blocked Updates
              </div>
              <div className="text-2xl font-black text-amber-300 mt-1">
                {stats?.would_have_been_blocked ?? 0}
              </div>
              <div className="text-[11px] text-indigo-200">
                Across {stats?.shadow_events_count ?? 0} shadow event(s) (
                {stats?.would_have_been_held ?? 0} held)
              </div>
            </div>
            <div className="bg-white/10 rounded-xl p-3 border border-white/15">
              <div className="text-[11px] font-bold uppercase text-indigo-200">
                Shadow Accuracy (vs Disputes)
              </div>
              <div className="text-2xl font-black text-emerald-300 mt-1">
                {stats?.shadow_accuracy_pct != null
                  ? `${stats.shadow_accuracy_pct}%`
                  : "—"}
              </div>
              <div className="text-[11px] text-indigo-200">
                Evaluated against later customer disputes
              </div>
            </div>
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase">
                Total Status Updates
              </span>
              <Activity className="w-5 h-5 text-bdblue-600" />
            </div>
            <div className="text-3xl font-black text-slate-900 mt-2">
              {stats?.total_updates ?? (loading ? "..." : 0)}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stats?.accepted_count || 0} accepted • {stats?.held_count || 0} held
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-red-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-bdred-600 uppercase">
                Blocked False Updates
              </span>
              <ShieldBan className="w-5 h-5 text-bdred-600" />
            </div>
            <div className="text-3xl font-black text-bdred-600 mt-2">
              {stats?.blocked_false_updates ?? (loading ? "..." : 0)}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Stopped before wrong code entered system
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700 uppercase">
                Status Accuracy
              </span>
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-3xl font-black text-emerald-700 mt-2">
              {stats ? `${stats.accuracy_pct}%` : "..."}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stats?.disputed_count || 0} customer dispute(s) logged
            </p>
          </div>

          <div className="bg-gradient-to-br from-bdblue-700 to-bdblue-900 text-white rounded-2xl p-4 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-200 uppercase">
                Complaint Calls Prevented
              </span>
              <PhoneOff className="w-5 h-5 text-red-300" />
            </div>
            <div className="text-3xl font-black mt-2">
              {stats
                ? `${stats.estimated_calls_prevented_month.toLocaleString()}/mo`
                : "..."}
            </div>
            <p className="text-[11px] text-blue-200 mt-1">
              From 40,000 calls/mo baseline (50% wrong-status linked)
            </p>
          </div>
        </div>

        {/* Productivity, Pre-Advice & Appeal KPIs (Features 8, 9, 10, 11) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-teal-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-teal-800 uppercase">
                Undelivered Avoided (Pre-Advice)
              </span>
              <CalendarCheck className="w-4 h-4 text-teal-600" />
            </div>
            <div className="text-2xl font-black text-teal-700 mt-1.5">
              {stats?.undelivered_avoided_by_preadvice ?? 0}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats?.preadvice_sent_count ?? 0} pre-advice check(s) sent
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Avg Extra Time / Delivery
              </span>
              <Clock className="w-4 h-4 text-bdblue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              {stats
                ? `${stats.avg_extra_time_s >= 0 ? "+" : ""}${
                    stats.avg_extra_time_s
                  }s`
                : "..."}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats?.avg_seconds_per_update ?? 20}s avg vs 20s plain scan
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-700 uppercase">
                % Updates on Fast Lane
              </span>
              <Zap className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1.5">
              {stats ? `${stats.fast_lane_pct}%` : "..."}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              OTP-only for riders with trust ≥ 80
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-amber-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-800 uppercase">
                False Positive Rate
              </span>
              <Scale className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-amber-700 mt-1.5">
              {stats ? `${stats.false_positive_rate_pct}%` : "..."}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats?.approved_appeals ?? 0} approved appeal(s) / blocked
            </p>
          </div>
        </div>

        {/* Map + Alert Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mobile-single-col">
          <div className="lg:col-span-2 bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <MapPin className="w-4 h-4 text-bdblue-600" />
                <span>Lucknow Live StatusGate Event Map</span>
              </h2>
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="flex items-center gap-1 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Accepted
                </span>
                <span className="flex items-center gap-1 text-bdred-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-bdred-600" />
                  Blocked
                </span>
                <span className="flex items-center gap-1 text-orange-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                  Held
                </span>
                <span className="flex items-center gap-1 text-sky-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 border-2 border-bdblue-700" />
                  Live Rider
                </span>
              </div>
            </div>

            <LeafletMap
              events={events}
              riders={riders}
              onSelectShipment={openShipmentTimeline}
              className="h-80 w-full rounded-xl overflow-hidden border border-slate-200"
            />
            <p className="text-[11px] text-slate-400">
              Click any marker to inspect its complete GPS, OTP, call log, photo,
              and ML risk evidence timeline.
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-col h-[420px]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-bdred-600" />
                <span>Supervisor Alert Feed</span>
              </h2>
              <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-red-100 text-bdred-700">
                {alerts.filter((a) => !a.resolved).length} Open
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {alerts.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-10">
                  No active alerts.
                </div>
              ) : (
                alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl p-3 border text-xs transition ${
                      a.resolved
                        ? "bg-slate-50 border-slate-200 opacity-60"
                        : "bg-red-50/40 border-red-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded ${severityBadge(
                          a.severity
                        )}`}
                      >
                        {a.severity}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {a.created_at
                          ? new Date(a.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900">
                      {a.title}
                    </div>
                    <p className="text-slate-600 mt-0.5 leading-snug">
                      {a.message}
                    </p>
                    {a.reasons && a.reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {a.reasons.map((rsn, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-red-200 text-red-900"
                          >
                            • {rsn}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        onClick={() => openShipmentTimeline(a.shipment_id)}
                        className="text-[11px] font-bold text-bdblue-700 hover:underline"
                      >
                        Inspect {a.awb_number} →
                      </button>
                      {!a.resolved && (
                        <button
                          onClick={() => handleResolveAlert(a.id)}
                          className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Risk Trend Chart + Rider Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mobile-single-col">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
            <h2 className="font-extrabold text-slate-900 text-sm mb-3">
              Risk-Score Trend (60% Rules + 40% IsolationForest)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats?.risk_trend || []}>
                  <defs>
                    <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d40511" stopOpacity={0.35} />
                      <stop
                        offset="95%"
                        stopColor="#d40511"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine
                    y={65}
                    stroke="#ea580c"
                    strokeDasharray="4 4"
                    label={{ value: "Hold >65", fontSize: 10, fill: "#ea580c" }}
                  />
                  <ReferenceLine
                    y={30}
                    stroke="#16a34a"
                    strokeDasharray="4 4"
                    label={{ value: "Low <30", fontSize: 10, fill: "#16a34a" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="risk_score"
                    name="Risk Score"
                    stroke="#d40511"
                    strokeWidth={2.5}
                    fill="url(#riskGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="ml_score"
                    name="ML Anomaly"
                    stroke="#0033a0"
                    strokeWidth={1.8}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
            <h2 className="font-extrabold text-slate-900 text-sm mb-3 flex items-center gap-2">
              <Award className="w-4 h-4 text-bdblue-600" />
              <span>Rider Accuracy & Risk Leaderboard</span>
            </h2>
            <div className="space-y-2.5">
              {riders.map((r, idx) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs text-white ${
                        idx === 0
                          ? "bg-emerald-600"
                          : idx === 1
                          ? "bg-bdblue-600"
                          : "bg-orange-500"
                      }`}
                    >
                      #{idx + 1}
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {r.name}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({r.employee_code})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.zone} • Undelivered ratio: {r.undelivered_ratio_pct}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        Trust
                      </div>
                      <div
                        className={`text-sm font-black ${
                          r.trust_score >= 80
                            ? "text-emerald-700"
                            : "text-amber-600"
                        }`}
                      >
                        {r.trust_score}
                        {r.fast_lane_eligible ? " ⚡" : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        Accuracy
                      </div>
                      <div className="text-sm font-black text-emerald-700">
                        {r.accuracy_pct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        Avg Risk
                      </div>
                      <div
                        className={`text-sm font-black ${
                          r.avg_risk_score < 30
                            ? "text-emerald-700"
                            : r.avg_risk_score <= 65
                            ? "text-amber-600"
                            : "text-bdred-600"
                        }`}
                      >
                        {r.avg_risk_score}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Productivity Chart: Avg Seconds per Update Over Time (Feature 11) */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-slate-900 text-sm">
              Productivity Impact: Avg Seconds per Update Over Time (vs 20s Plain Scan Baseline)
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              Current Avg: {stats?.avg_seconds_per_update ?? 20}s
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats?.risk_trend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} unit="s" />
                <Tooltip />
                <ReferenceLine
                  y={20}
                  stroke="#16a34a"
                  strokeDasharray="4 4"
                  label={{ value: "20s Plain Scan", fontSize: 10, fill: "#16a34a" }}
                />
                <Line
                  type="monotone"
                  dataKey="seconds_per_update"
                  name="Seconds / Update"
                  stroke="#0033a0"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Audit Events Table */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-extrabold text-slate-900 text-sm">
              Recent StatusGate Validation Audit Log (Click any row for Evidence
              Timeline)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                  <th className="py-2 pr-3">AWB / Customer</th>
                  <th className="py-2 pr-3">Rider</th>
                  <th className="py-2 pr-3">Req. Status</th>
                  <th className="py-2 pr-3">Distance</th>
                  <th className="py-2 pr-3">Risk</th>
                  <th className="py-2 pr-3">Confidence</th>
                  <th className="py-2 pr-3">Decision</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => openShipmentTimeline(ev.shipment_id)}
                    className="hover:bg-blue-50/50 cursor-pointer transition"
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-bdblue-700">
                        {ev.awb_number}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ev.customer_name}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-700">
                      {ev.rider_name}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-slate-800">
                      {ev.requested_status}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span
                        className={
                          ev.distance_m <= (ev.allowed_radius_m || 100)
                            ? "text-emerald-700 font-bold"
                            : "text-bdred-600 font-bold"
                        }
                      >
                        {Math.round(ev.distance_m)}m
                      </span>
                      <div className="text-[9px] text-slate-400">
                        {ev.address_type} (≤{Math.round(ev.allowed_radius_m || 100)}m)
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold">
                      {ev.risk_score}
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold">
                      <span
                        className={
                          ev.confidence_score > 70
                            ? "text-emerald-700"
                            : ev.confidence_score >= 40
                            ? "text-orange-600"
                            : "text-bdred-600"
                        }
                      >
                        {Math.round(ev.confidence_score || 0)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${decisionBadge(
                          ev.decision
                        )}`}
                      >
                        {ev.decision}
                      </span>
                      {ev.enforcement_mode === "shadow" &&
                        ev.shadow_decision &&
                        ev.shadow_decision !== ev.decision && (
                          <div className="text-[9px] font-bold text-indigo-700 mt-0.5">
                            Shadow: {ev.shadow_decision}
                          </div>
                        )}
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-xs truncate">
                      {ev.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}
      </main>

      {/* Shipment Evidence Timeline Modal */}
      {(timelineData || timelineLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase text-bdblue-600">
                  Shipment Evidence Timeline
                </span>
                <h3 className="text-lg font-black text-slate-900">
                  {timelineData?.shipment?.awb_number || "Loading..."} —{" "}
                  {timelineData?.shipment?.customer_name}
                </h3>
              </div>
              <button
                onClick={() => setTimelineData(null)}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {timelineLoading ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Loading full audit trail...
              </div>
            ) : (
              timelineData && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <div className="text-[10px] text-slate-500">Status</div>
                      <div className="font-extrabold text-slate-900">
                        {timelineData.shipment.current_status}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        {timelineData.shipment.address_type} (base{" "}
                        {timelineData.shipment.base_geofence_m}m)
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <div className="text-[10px] text-slate-500">OTP / Doorstep</div>
                      <div className="font-extrabold text-bdblue-700">
                        {timelineData.shipment.otp_verified
                          ? "OTP Verified"
                          : timelineData.shipment.otp_sent
                          ? "OTP Sent"
                          : "No OTP"}
                      </div>
                      {timelineData.shipment.learned_doorstep?.trusted && (
                        <div className="text-[9px] text-teal-700 font-bold mt-0.5">
                          Doorstep ({timelineData.shipment.learned_doorstep.count})
                        </div>
                      )}
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <div className="text-[10px] text-slate-500">Calls</div>
                      <div className="font-extrabold text-slate-900">
                        {timelineData.shipment.call_attempts} (
                        {timelineData.shipment.total_call_duration_s}s)
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <div className="text-[10px] text-slate-500">
                        Last Risk
                      </div>
                      <div className="font-extrabold text-bdred-600">
                        {timelineData.shipment.last_risk_score}/100
                      </div>
                    </div>
                  </div>

                  {timelineData.events?.length > 0 && (
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                      <ConfidenceGauge
                        score={
                          timelineData.events[timelineData.events.length - 1]
                            .confidence_score
                        }
                        breakdown={
                          timelineData.events[timelineData.events.length - 1]
                            .confidence_breakdown
                        }
                        size={96}
                      />
                    </div>
                  )}

                  {timelineData.shipment.photo && (
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1.5">
                      <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-bdblue-600" />
                        <span>Captured Photo Proof</span>
                      </div>
                      {timelineData.shipment.photo.startsWith("data:image") ? (
                        <img
                          src={timelineData.shipment.photo}
                          alt="POD evidence"
                          className="h-40 w-full object-cover rounded-lg border border-slate-200"
                        />
                      ) : (
                        <div className="text-xs font-mono bg-white p-2 rounded border border-slate-200 text-slate-600">
                          Demo Photo Asset: {timelineData.shipment.photo}
                        </div>
                      )}
                    </div>
                  )}

                  {timelineData.call_logs?.length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-extrabold text-slate-700 uppercase flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-bdblue-600" />
                        <span>Masked Call Logs</span>
                      </h4>
                      {timelineData.call_logs.map((c) => (
                        <div
                          key={c.id}
                          className="flex justify-between text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200"
                        >
                          <span className="font-semibold">
                            Attempt #{c.attempt_number} via{" "}
                            {c.masked_bridge_number}
                          </span>
                          <span className="font-bold text-bdblue-700">
                            {c.duration_s}s ({c.status})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {timelineData.feedback?.length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-extrabold text-slate-700 uppercase flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Customer Confirmation & Replies</span>
                      </h4>
                      {timelineData.feedback.map((f) => (
                        <div
                          key={f.id}
                          className={`text-xs p-2.5 rounded-lg border ${
                            f.disputed
                              ? "bg-red-50 border-red-300 text-red-900"
                              : "bg-slate-50 border-slate-200 text-slate-700"
                          }`}
                        >
                          <div className="font-bold text-[10px] uppercase opacity-70">
                            {f.direction} • {f.message_type}
                            {f.disputed ? " • DISPUTED" : ""}
                          </div>
                          <div>{f.message_text}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-700 uppercase flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-bdred-600" />
                      <span>StatusGate Decisions & Risk Breakdown</span>
                    </h4>
                    {timelineData.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-slate-200 p-3 space-y-2 bg-white"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${decisionBadge(
                              ev.decision
                            )}`}
                          >
                            {ev.decision} ({ev.requested_status})
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {Math.round(ev.distance_m)}m / ≤
                            {Math.round(ev.allowed_radius_m || 100)}m • Dwell{" "}
                            {ev.dwell_time_s}s • {ev.travel_speed_kmh} km/h
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800">
                          {ev.reason}
                          {ev.reason_code ? ` [${ev.reason_code}]` : ""}
                          {ev.receiver_name ? ` (Receiver: ${ev.receiver_name})` : ""}
                        </p>
                        {ev.tamper_flags && ev.tamper_flags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {ev.tamper_flags.map((tf, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-50 border border-red-300 text-bdred-700"
                              >
                                ⚠ {tf}
                              </span>
                            ))}
                          </div>
                        )}
                        {ev.shadow_decision &&
                          ev.enforcement_mode !== "hard" && (
                            <div className="text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-900 px-2.5 py-1.5 rounded-lg">
                              <b>Mode: {ev.enforcement_mode?.toUpperCase()}</b>{" "}
                              • Strict verdict would be:{" "}
                              <b>{ev.shadow_decision}</b>
                            </div>
                          )}
                        {ev.reasons && ev.reasons.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {ev.reasons.map((rsn, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800"
                              >
                                • {rsn}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="grid grid-cols-4 gap-1.5 text-[11px] bg-slate-50 p-2 rounded-lg">
                          <div>
                            <span className="text-slate-500">Confidence:</span>{" "}
                            <b
                              className={
                                ev.confidence_score > 70
                                  ? "text-emerald-700"
                                  : ev.confidence_score >= 40
                                  ? "text-orange-600"
                                  : "text-bdred-600"
                              }
                            >
                              {Math.round(ev.confidence_score || 0)}
                            </b>
                          </div>
                          <div>
                            <span className="text-slate-500">Total Risk:</span>{" "}
                            <b className="text-slate-900">{ev.risk_score}</b>
                          </div>
                          <div>
                            <span className="text-slate-500">Rule (60%):</span>{" "}
                            <b>{ev.rule_score}</b>
                          </div>
                          <div>
                            <span className="text-slate-500">ML (40%):</span>{" "}
                            <b className="text-bdblue-700">
                              {ev.ml_anomaly_score}
                            </b>
                          </div>
                        </div>
                        {ev.risk_breakdown && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                            <span>Dist: +{ev.risk_breakdown.distance_pts}</span>
                            <span>•</span>
                            <span>
                              Undel Ratio: +
                              {ev.risk_breakdown.undelivered_ratio_pts}
                            </span>
                            <span>•</span>
                            <span>
                              Speed: +{ev.risk_breakdown.travel_speed_pts}
                            </span>
                            <span>•</span>
                            <span>
                              Pincode NA: +{ev.risk_breakdown.pincode_na_pts}
                            </span>
                            <span>•</span>
                            <span>
                              Disputes: +{ev.risk_breakdown.past_disputes_pts}
                            </span>
                            <span>•</span>
                            <span>
                              Device Swap: +{ev.risk_breakdown.device_change_pts}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {dispatchOpen && (
        <DispatchModal
          riders={riders}
          onClose={() => setDispatchOpen(false)}
          onDispatched={(msg) => {
            setPreadviceToast(msg);
            fetchAll();
          }}
        />
      )}

      {addRiderOpen && (
        <AddRiderModal
          onClose={() => setAddRiderOpen(false)}
          onAdded={(msg) => {
            setPreadviceToast(msg);
            fetchAll();
          }}
        />
      )}
    </div>
  );
}
