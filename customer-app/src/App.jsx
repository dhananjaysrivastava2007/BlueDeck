import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCheck,
  ShieldCheck,
  Send,
  AlertOctagon,
  ThumbsUp,
  RefreshCw,
  MessageCircle,
  Search,
  MapPin,
  Navigation,
  ExternalLink,
} from "lucide-react";
import { api } from "./api";

export default function App() {
  const [threads, setThreads] = useState([]);
  const [selectedShipmentId, setSelectedShipmentId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [connectError, setConnectError] = useState("");
  const [sending, setSending] = useState(false);
  const [sharingLoc, setSharingLoc] = useState(false);
  const [locFallbackOpen, setLocFallbackOpen] = useState(false);
  const [locError, setLocError] = useState("");
  const [locNote, setLocNote] = useState("");
  const [customMsg, setCustomMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef(null);

  const fetchThreads = useCallback(async () => {
    try {
      const data = await api.getCustomerMessages();
      const list = data.threads || [];
      setThreads(list);
      setConnectError("");
      setSelectedShipmentId((prev) => {
        if (list.length === 0) return null;
        if (prev && list.some((t) => t.shipment.id === Number(prev))) {
          return prev;
        }
        return list[0].shipment.id;
      });
    } catch (err) {
      console.error(err);
      setConnectError(
        "Waking up backend server (first load may take ~20-30s)..."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
    const timer = setInterval(fetchThreads, 2500);
    return () => clearInterval(timer);
  }, [fetchThreads]);

  const activeThread = useMemo(
    () =>
      threads.find((t) => t.shipment.id === Number(selectedShipmentId)) ||
      threads[0] ||
      null,
    [threads, selectedShipmentId]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      ({ shipment }) =>
        shipment.awb_number?.toLowerCase().includes(q) ||
        shipment.customer_name?.toLowerCase().includes(q) ||
        shipment.address?.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages?.length, selectedShipmentId]);

  const handleReply = async (replyVal, textOverride = "") => {
    if (!activeThread) return;
    setSending(true);
    try {
      await api.sendCustomerReply({
        shipment_id: activeThread.shipment.id,
        reply: replyVal,
        message: textOverride || undefined,
      });
      setCustomMsg("");
      await fetchThreads();
    } catch (err) {
      alert(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleAvailability = async (choice) => {
    if (!activeThread) return;
    setSending(true);
    try {
      await api.sendAvailability({
        shipment_id: activeThread.shipment.id,
        choice,
      });
      await fetchThreads();
    } catch (err) {
      alert(err.message);
    } finally {
      setSending(false);
    }
  };

  const availabilityBadgeLabel = (status) => {
    const map = {
      AVAILABLE: "Available",
      EVENING: "Evening",
      GUARD_OK: "Guard OK",
      CHANGE_LOCATION: "Change Loc",
      LIVE_LOC_SHARED: "Live Loc Shared",
    };
    return map[status] || null;
  };

  const handleShareCurrentLocation = () => {
    if (!activeThread) return;
    setLocError("");
    if (!navigator.geolocation) {
      setLocFallbackOpen(true);
      setLocError("Browser Geolocation unavailable; share pin with note below.");
      return;
    }
    setSharingLoc(true);
    const attemptGeo = (highAcc) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            await api.shareLocation({
              shipment_id: activeThread.shipment.id,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              gps_accuracy_m: pos.coords.accuracy,
              note: locNote.trim() || undefined,
            });
            setLocNote("");
            setLocFallbackOpen(false);
            await fetchThreads();
          } catch (err) {
            alert(err.message);
          } finally {
            setSharingLoc(false);
          }
        },
        (err) => {
          if (highAcc && (err.code === 2 || err.code === 3)) {
            attemptGeo(false);
            return;
          }
          setSharingLoc(false);
          setLocFallbackOpen(true);
          setLocError(
            err.code === 1
              ? "Location permission denied. Allow Location in browser site settings (or Windows Settings -> Location) or send pin below."
              : "Device/Wi-Fi GPS unavailable indoors. Turn on Location Services or click 'Send Current Pin' below."
          );
        },
        {
          enableHighAccuracy: highAcc,
          maximumAge: highAcc ? 15000 : 60000,
          timeout: highAcc ? 6000 : 10000,
        }
      );
    };
    attemptGeo(true);
  };

  const handleSendFallbackLocation = async (offsetLat = 0.0004, offsetLng = -0.0003) => {
    if (!activeThread) return;
    setSharingLoc(true);
    try {
      const baseLat = activeThread.shipment.lat || 26.8467;
      const baseLng = activeThread.shipment.lng || 80.9462;
      await api.shareLocation({
        shipment_id: activeThread.shipment.id,
        lat: Number((baseLat + offsetLat).toFixed(6)),
        lng: Number((baseLng + offsetLng).toFixed(6)),
        gps_accuracy_m: 15,
        note: locNote.trim() || "Updated current drop pin",
      });
      setLocNote("");
      setLocFallbackOpen(false);
      setLocError("");
      await fetchThreads();
    } catch (err) {
      alert(err.message);
    } finally {
      setSharingLoc(false);
    }
  };

  const hasConfirmationPrompt = useMemo(() => {
    if (!activeThread) return false;
    return activeThread.messages.some(
      (m) => m.message_type === "CONFIRMATION"
    );
  }, [activeThread]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Standalone Customer App Header */}
      <header className="bg-[#075E54] text-white shadow-md sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base tracking-tight">
                  StatusGate Customer Chat
                </span>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/30 border border-emerald-300/40">
                  WhatsApp Simulator
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 leading-tight">
                Auto-polls OTPs & confirmations every 2.5s •{" "}
                {window.location.hostname === "localhost"
                  ? "Port 5174"
                  : "Live Cloud"}
              </p>
            </div>
          </div>

          <button
            onClick={fetchThreads}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4">
        {connectError && (
          <div className="mb-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2 text-xs font-bold flex items-center justify-between gap-2">
            <span>{connectError}</span>
            <button
              onClick={fetchThreads}
              className="px-2.5 py-1 rounded-lg bg-[#075E54] text-white text-[11px] font-bold shrink-0"
            >
              Retry
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mobile-single-col">
          {/* Thread Selector */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-[#128C7E] text-white px-4 py-3 text-sm font-bold">
              Active Customer Chats ({filteredThreads.length})
            </div>
            <div className="p-2 border-b border-slate-100 bg-slate-50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search AWB or customer..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-[#128C7E]"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-[260px] md:max-h-[490px] overflow-y-auto">
              {loading && threads.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">
                  Loading chats...
                </div>
              ) : (
                filteredThreads.map(({ shipment, messages }) => {
                  const isSelected = activeThread?.shipment.id === shipment.id;
                  const lastMsg = messages[messages.length - 1];
                  return (
                    <button
                      key={shipment.id}
                      onClick={() => setSelectedShipmentId(shipment.id)}
                      className={`w-full text-left px-4 py-3 transition flex flex-col gap-1 ${
                        isSelected ? "bg-emerald-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {shipment.customer_name}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                          {shipment.awb_number}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate max-w-[170px]">
                          {lastMsg
                            ? lastMsg.message_text
                            : "Waiting for OTP or delivery update"}
                        </span>
                        {shipment.otp_code && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px] shrink-0">
                            OTP: {shipment.otp_code}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* WhatsApp Chat Window */}
          <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden flex flex-col h-[570px]">
            <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white text-[#075E54] flex items-center justify-center font-black text-sm shrink-0">
                  BD
                </div>
                <div>
                  <div className="flex items-center gap-1.5 font-bold text-sm">
                    <span>Blue Dart StatusGate</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  </div>
                  <p className="text-[11px] text-emerald-100">
                    {activeThread
                      ? `${activeThread.shipment.customer_name} • ${activeThread.shipment.awb_number}`
                      : "Select a shipment"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {availabilityBadgeLabel(
                  activeThread?.shipment.availability_status
                ) && (
                  <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-sky-500/30 border border-sky-200/50 text-white">
                    {availabilityBadgeLabel(
                      activeThread?.shipment.availability_status
                    )}
                  </span>
                )}
                {activeThread?.shipment.safe_place_approved && (
                  <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-500/30 border border-emerald-300/50 text-white">
                    ✓ Safe Place Approved
                  </span>
                )}
                {activeThread?.shipment.otp_code && (
                  <div className="bg-white/15 border border-white/25 rounded-lg px-2.5 py-1 text-right">
                    <div className="text-[9px] uppercase tracking-wider text-emerald-100">
                      Latest OTP
                    </div>
                    <div className="text-sm font-mono font-black tracking-widest">
                      {activeThread.shipment.otp_code}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 whatsapp-bg p-4 overflow-y-auto space-y-3">
              {!activeThread || activeThread.messages.length === 0 ? (
                <div className="mx-auto max-w-sm bg-white/90 rounded-xl p-4 text-center shadow-sm border border-amber-200 mt-10">
                  <p className="text-xs font-bold text-slate-700">
                    Waiting for StatusGate messages for{" "}
                    {activeThread?.shipment.awb_number}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    In the Rider App, tap <b>Request OTP</b> or submit an{" "}
                    <b>ACCEPTED</b> status update to see messages arrive here.
                  </p>
                </div>
              ) : (
                activeThread.messages.map((m) => {
                  const isOutboundFromBlueDart = m.direction === "OUTBOUND";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${
                        isOutboundFromBlueDart ? "justify-start" : "justify-end"
                      }`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-sm text-sm ${
                          isOutboundFromBlueDart
                            ? "bg-white text-slate-800 rounded-tl-none"
                            : m.disputed
                            ? "bg-red-100 text-red-950 border border-red-300 rounded-tr-none"
                            : "bg-[#DCF8C6] text-slate-900 rounded-tr-none"
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider mb-0.5 opacity-60">
                          {isOutboundFromBlueDart
                            ? `Blue Dart • ${m.message_type}`
                            : activeThread.shipment.customer_name}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                          {m.message_text}
                        </p>
                        {m.message_type === "LOCATION" &&
                          (() => {
                            const match = m.message_text.match(
                              /(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/
                            );
                            if (!match) return null;
                            const [, mLat, mLng] = match;
                            return (
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${mLat}&mlon=${mLng}#map=17/${mLat}/${mLng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition"
                              >
                                <MapPin className="w-3 h-3" />
                                <span>Open Live Pin on Map</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            );
                          })()}
                        <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500">
                          <span>
                            {m.created_at
                              ? new Date(m.created_at).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : ""}
                          </span>
                          {!isOutboundFromBlueDart && (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-600" />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {activeThread && (
              <div className="bg-[#f0f2f5] border-t border-slate-200 p-3 space-y-2">
                {/* Pre-Delivery Availability Quick Replies (Feature 8) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500 mr-1">
                    Pre-Advice:
                  </span>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleAvailability("AVAILABLE")}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-[11px] font-bold transition disabled:opacity-50"
                  >
                    Yes (Available)
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleAvailability("EVENING")}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold transition disabled:opacity-50"
                  >
                    Reschedule to evening
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleAvailability("LEAVE_WITH_GUARD")}
                    className="px-2.5 py-1 rounded-lg bg-teal-100 hover:bg-teal-200 text-teal-900 border border-teal-300 text-[11px] font-bold transition disabled:opacity-50"
                  >
                    Leave with guard
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleAvailability("CHANGE_LOCATION")}
                    className="px-2.5 py-1 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 border border-purple-300 text-[11px] font-bold transition disabled:opacity-50"
                  >
                    Change location
                  </button>
                  <button
                    type="button"
                    disabled={sending || sharingLoc}
                    onClick={handleShareCurrentLocation}
                    className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 text-[11px] font-bold inline-flex items-center gap-1 transition disabled:opacity-50"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>
                      {sharingLoc
                        ? "Getting GPS..."
                        : "Share Current Live Location"}
                    </span>
                  </button>
                </div>

                {locFallbackOpen && (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-2.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sky-900 text-[11px]">
                        {locError || "Share Current Location"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLocFallbackOpen(false)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                      >
                        Close
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        type="text"
                        value={locNote}
                        onChange={(e) => setLocNote(e.target.value)}
                        placeholder="Landmark note (e.g. Near Gate 2)..."
                        className="flex-1 min-w-[160px] rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={sharingLoc}
                        onClick={handleShareCurrentLocation}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-bold"
                      >
                        Retry GPS
                      </button>
                      <button
                        type="button"
                        disabled={sharingLoc}
                        onClick={() => handleSendFallbackLocation(0.00035, -0.00025)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                      >
                        Send Current Pin
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleReply("YES")}
                    className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-50"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Yes, Confirmed</span>
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleReply("NO")}
                    className="flex-1 min-w-[150px] py-2 px-3 rounded-xl bg-bdred-600 hover:bg-bdred-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-50"
                  >
                    <AlertOctagon className="w-3.5 h-3.5" />
                    <span>No / Dispute Status</span>
                  </button>
                  {!activeThread.shipment.safe_place_approved && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => handleReply("APPROVE_SAFE_PLACE")}
                      className="py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      Pre-approve Safe Place
                    </button>
                  )}
                  {activeThread.shipment.current_status === "UNDELIVERED" && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => handleReply("RESCHEDULE")}
                      className="py-2 px-3 rounded-xl bg-bdblue-600 hover:bg-bdblue-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      Reschedule
                    </button>
                  )}
                </div>

                {!hasConfirmationPrompt && (
                  <p className="text-[10px] text-slate-500 text-center">
                    Quick replies work anytime — or submit a delivery in Rider
                    App first to see the confirmation prompt.
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customMsg.trim()) return;
                    const lower = customMsg.toLowerCase();
                    const inferred =
                      lower.includes("no") ||
                      lower.includes("not") ||
                      lower.includes("dispute")
                        ? "NO"
                        : "YES";
                    handleReply(inferred, customMsg.trim());
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={customMsg}
                    onChange={(e) => setCustomMsg(e.target.value)}
                    placeholder="Type a custom customer reply..."
                    className="flex-1 rounded-full bg-white border border-slate-300 px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#075E54]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !customMsg.trim()}
                    className="w-9 h-9 rounded-full bg-[#075E54] hover:bg-[#064c44] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
