export default function ConfidenceGauge({
  score = 0,
  breakdown = null,
  size = 96,
  compact = false,
}) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const strokeWidth = compact ? 7 : 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped > 70 ? "#16a34a" : clamped >= 40 ? "#ea580c" : "#d40511";
  const textColor =
    clamped > 70
      ? "text-emerald-700"
      : clamped >= 40
      ? "text-orange-600"
      : "text-bdred-600";
  const bandLabel =
    clamped > 70 ? "High Confidence" : clamped >= 40 ? "Moderate" : "Low";

  const breakdownItems = breakdown
    ? [
        { key: "gps_proximity", label: "GPS" },
        { key: "otp_verified", label: "OTP" },
        { key: "photo_present", label: "Photo" },
        { key: "valid_call_log", label: "Calls" },
        { key: "dwell_time", label: "Dwell" },
        { key: "customer_confirmation", label: "Cust." },
      ]
    : [];

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative inline-flex items-center justify-center">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-black leading-none ${
              compact ? "text-base" : "text-xl"
            } ${textColor}`}
          >
            {Math.round(clamped)}
          </span>
          <span className="text-[9px] font-bold uppercase text-slate-400 mt-0.5">
            / 100
          </span>
        </div>
      </div>

      {!compact && (
        <div className="text-center">
          <div className={`text-xs font-extrabold ${textColor}`}>
            {bandLabel}
          </div>
          <div className="text-[10px] text-slate-500">Delivery Confidence</div>
        </div>
      )}

      {breakdown && !compact && (
        <div className="grid grid-cols-3 gap-1.5 w-full text-[10px]">
          {breakdownItems.map((item) => {
            const entry = breakdown[item.key] || { score: 0, max: 0 };
            return (
              <div
                key={item.key}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 flex items-center justify-between"
              >
                <span className="text-slate-500 font-semibold">{item.label}</span>
                <span className="font-extrabold text-slate-800">
                  {entry.score}/{entry.max}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
