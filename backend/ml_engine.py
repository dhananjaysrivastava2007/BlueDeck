import logging
import math
import numpy as np

logger = logging.getLogger(__name__)

try:
    from sklearn.ensemble import IsolationForest as SklearnIsolationForest
    from sklearn.preprocessing import StandardScaler as SklearnStandardScaler

    SKLEARN_AVAILABLE = True
except (ImportError, OSError) as exc:
    logger.warning(
        "scikit-learn unavailable (%s); using pure-NumPy IsolationForest implementation.",
        exc,
    )
    SklearnIsolationForest = None
    SklearnStandardScaler = None
    SKLEARN_AVAILABLE = False


ADDRESS_TYPE_RADIUS_M = {
    "HOUSE": 50.0,
    "SHOP": 60.0,
    "OFFICE": 80.0,
    "APARTMENT": 120.0,
    "SOCIETY": 150.0,
}


def compute_allowed_radius_m(
    address_type: str | None, gps_accuracy_m: float | None = None
) -> tuple[float, float, float]:
    """
    Compute dynamic geofence radius = base_by_address_type + min(gps_accuracy_m, 50).
    Returns: (allowed_radius_m, base_radius_m, accuracy_pad_m)
    """
    atype = str(address_type or "HOUSE").upper().strip()
    base = ADDRESS_TYPE_RADIUS_M.get(atype, 50.0)
    acc = max(0.0, float(gps_accuracy_m)) if gps_accuracy_m is not None else 0.0
    pad = min(acc, 50.0)
    return round(base + pad, 1), base, round(pad, 1)


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute Haversine distance in meters between two GPS coordinates."""
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r * c, 2)


class _PureStandardScaler:
    def __init__(self):
        self.mean_ = None
        self.scale_ = None

    def fit_transform(self, X: np.ndarray) -> np.ndarray:
        self.mean_ = np.mean(X, axis=0)
        std = np.std(X, axis=0)
        self.scale_ = np.where(std < 1e-8, 1.0, std)
        return (X - self.mean_) / self.scale_

    def transform(self, X: np.ndarray) -> np.ndarray:
        return (X - self.mean_) / self.scale_


class _IsolationTreeNode:
    __slots__ = ("split_attr", "split_val", "left", "right", "size")

    def __init__(self, split_attr=None, split_val=None, left=None, right=None, size=0):
        self.split_attr = split_attr
        self.split_val = split_val
        self.left = left
        self.right = right
        self.size = size


def _c_factor(n: int) -> float:
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    return 2.0 * (math.log(n - 1.0) + 0.5772156649) - (2.0 * (n - 1.0) / n)


class _PureIsolationForest:
    """Pure-NumPy IsolationForest (Liu, Ting, Zhou 2008) used if sklearn DLLs are blocked by OS policy."""

    def __init__(self, n_estimators: int = 150, max_samples: int = 256, random_state: int = 42):
        self.n_estimators = n_estimators
        self.max_samples = max_samples
        self.rng = np.random.default_rng(random_state)
        self.trees = []
        self.sample_size_ = max_samples

    def _build_tree(self, X: np.ndarray, depth: int, max_depth: int) -> _IsolationTreeNode:
        n = len(X)
        if depth >= max_depth or n <= 1:
            return _IsolationTreeNode(size=n)
        n_features = X.shape[1]
        attrs = self.rng.permutation(n_features)
        for attr in attrs:
            col = X[:, attr]
            c_min, c_max = float(np.min(col)), float(np.max(col))
            if c_max > c_min:
                split_val = float(self.rng.uniform(c_min, c_max))
                mask = col < split_val
                return _IsolationTreeNode(
                    split_attr=int(attr),
                    split_val=split_val,
                    left=self._build_tree(X[mask], depth + 1, max_depth),
                    right=self._build_tree(X[~mask], depth + 1, max_depth),
                    size=n,
                )
        return _IsolationTreeNode(size=n)

    def fit(self, X: np.ndarray):
        n = len(X)
        self.sample_size_ = min(self.max_samples, n)
        max_depth = int(math.ceil(math.log2(max(2, self.sample_size_))))
        self.trees = []
        for _ in range(self.n_estimators):
            idx = self.rng.choice(n, size=self.sample_size_, replace=False)
            self.trees.append(self._build_tree(X[idx], 0, max_depth))
        return self

    def _path_length(self, x: np.ndarray, node: _IsolationTreeNode, depth: int) -> float:
        if node.left is None and node.right is None:
            return depth + _c_factor(node.size)
        if x[node.split_attr] < node.split_val:
            return self._path_length(x, node.left, depth + 1)
        return self._path_length(x, node.right, depth + 1)

    def decision_function(self, X: np.ndarray) -> np.ndarray:
        c_n = max(1e-6, _c_factor(self.sample_size_))
        scores = np.empty(len(X), dtype=float)
        for i, row in enumerate(X):
            avg_h = sum(self._path_length(row, t, 0) for t in self.trees) / len(self.trees)
            anomaly_s = 2.0 ** (-avg_h / c_n)
            # Match sklearn convention: positive = normal, negative = anomalous
            scores[i] = 0.5 - anomaly_s
        return scores


class StatusGateML:
    """
    Hybrid Rule + IsolationForest anomaly scoring engine.
    Trained at startup on 600 synthetic past delivery events (~5% injected anomalies).
    """

    def __init__(self, random_state: int = 42):
        self.random_state = random_state
        if SKLEARN_AVAILABLE:
            self.scaler = SklearnStandardScaler()
            self.model = SklearnIsolationForest(
                n_estimators=150,
                contamination=0.05,
                random_state=self.random_state,
            )
            self.engine_backend = "scikit-learn IsolationForest"
        else:
            self.scaler = _PureStandardScaler()
            self.model = _PureIsolationForest(
                n_estimators=150,
                max_samples=256,
                random_state=self.random_state,
            )
            self.engine_backend = "Pure-NumPy IsolationForest (fallback)"

        self._score_min = -0.25
        self._score_max = 0.25
        self.training_stats = {}
        self.train_on_synthetic()

    def generate_synthetic_events(self, n_samples: int = 600) -> np.ndarray:
        """
        Generate 600 synthetic delivery events with ~5% injected anomalies.
        Features:
          0: distance_m
          1: rider_undelivered_ratio (0..1)
          2: travel_speed_kmh
          3: pincode_na_count
          4: past_disputes
          5: device_changed (0 or 1)
        """
        rng = np.random.default_rng(self.random_state)
        n_anomalies = max(1, int(round(n_samples * 0.05)))
        n_normal = n_samples - n_anomalies

        normal_dist = rng.uniform(3.0, 68.0, size=n_normal)
        normal_undel_ratio = rng.uniform(0.04, 0.22, size=n_normal)
        normal_speed = rng.uniform(4.0, 42.0, size=n_normal)
        normal_na_pincode = rng.integers(0, 3, size=n_normal).astype(float)
        normal_disputes = rng.choice([0.0, 1.0], size=n_normal, p=[0.92, 0.08])
        normal_device_changed = rng.choice([0.0, 1.0], size=n_normal, p=[0.98, 0.02])

        normal = np.column_stack(
            [
                normal_dist,
                normal_undel_ratio,
                normal_speed,
                normal_na_pincode,
                normal_disputes,
                normal_device_changed,
            ]
        )

        anom_dist = rng.uniform(140.0, 2800.0, size=n_anomalies)
        anom_undel_ratio = rng.uniform(0.42, 0.85, size=n_anomalies)
        anom_speed = rng.uniform(90.0, 360.0, size=n_anomalies)
        anom_na_pincode = rng.integers(4, 12, size=n_anomalies).astype(float)
        anom_disputes = rng.integers(2, 6, size=n_anomalies).astype(float)
        anom_device_changed = rng.choice([0.0, 1.0], size=n_anomalies, p=[0.25, 0.75])

        anomalies = np.column_stack(
            [
                anom_dist,
                anom_undel_ratio,
                anom_speed,
                anom_na_pincode,
                anom_disputes,
                anom_device_changed,
            ]
        )

        dataset = np.vstack([normal, anomalies])
        rng.shuffle(dataset)

        self.training_stats = {
            "total_samples": int(n_samples),
            "normal_samples": int(n_normal),
            "injected_anomalies": int(n_anomalies),
            "anomaly_rate_pct": round(100.0 * n_anomalies / n_samples, 1),
            "backend": self.engine_backend,
        }
        return dataset

    def train_on_synthetic(self):
        X = self.generate_synthetic_events(600)
        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled)
        raw_scores = self.model.decision_function(X_scaled)
        self._score_min = float(np.percentile(raw_scores, 2))
        self._score_max = float(np.percentile(raw_scores, 98))

    def compute_ml_anomaly_score(self, features: dict) -> float:
        vec = np.array(
            [
                [
                    float(features["distance_m"]),
                    float(features["rider_undelivered_ratio"]),
                    float(features["travel_speed_kmh"]),
                    float(features["pincode_na_count"]),
                    float(features["past_disputes"]),
                    1.0 if features["device_changed"] else 0.0,
                ]
            ]
        )
        vec_scaled = self.scaler.transform(vec)
        raw = float(self.model.decision_function(vec_scaled)[0])
        span = max(0.05, self._score_max - self._score_min)
        normalized = (self._score_max - raw) / span
        score = max(0.0, min(100.0, normalized * 100.0))
        return round(score, 2)

    def compute_rule_score(self, features: dict) -> tuple[float, dict]:
        """
        Compute rule risk score (0-100) from the 6 domain features:
          1. distance_m
          2. rider_undelivered_ratio vs fleet_avg_undelivered_ratio
          3. travel_speed_kmh (impossible travel speed between consecutive events)
          4. pincode_na_count (repeated 'not available' in the same pincode)
          5. past_disputes (past customer disputes)
          6. device_changed (device change indicator)
        """
        dist = float(features["distance_m"])
        allowed_radius = float(features.get("allowed_radius_m", 100.0))
        undel_ratio = float(features["rider_undelivered_ratio"])
        fleet_avg = float(features.get("fleet_avg_undelivered_ratio", 0.14))
        speed = float(features["travel_speed_kmh"])
        pincode_na = int(features["pincode_na_count"])
        disputes = int(features["past_disputes"])
        device_changed = bool(features["device_changed"])
        short_dwell = bool(features.get("short_dwell", False))
        tamper_count = int(features.get("tamper_count", 0))
        availability_conflict = bool(features.get("availability_conflict", False))

        if dist <= min(30.0, allowed_radius * 0.6):
            dist_pts = 0.0
        elif dist <= allowed_radius:
            span = max(10.0, allowed_radius - min(30.0, allowed_radius * 0.6))
            dist_pts = ((dist - min(30.0, allowed_radius * 0.6)) / span) * 14.0
        else:
            dist_pts = min(25.0, 14.0 + ((dist - allowed_radius) / 400.0) * 11.0)

        excess_ratio = max(0.0, undel_ratio - fleet_avg)
        ratio_pts = min(20.0, (excess_ratio / 0.30) * 20.0)

        if speed <= 55:
            speed_pts = 0.0
        elif speed <= 90:
            speed_pts = ((speed - 55.0) / 35.0) * 10.0
        else:
            speed_pts = min(20.0, 10.0 + ((speed - 90.0) / 110.0) * 10.0)

        na_pts = min(15.0, max(0, pincode_na - 1) * 4.5)
        dispute_pts = min(15.0, disputes * 6.0)
        device_pts = 15.0 if device_changed else 0.0
        dwell_pts = 12.0 if short_dwell else 0.0
        tamper_pts = min(25.0, tamper_count * 12.0)
        avail_pts = 18.0 if availability_conflict else 0.0

        total_rule = min(
            100.0,
            dist_pts
            + ratio_pts
            + speed_pts
            + na_pts
            + dispute_pts
            + device_pts
            + dwell_pts
            + tamper_pts
            + avail_pts,
        )

        breakdown = {
            "distance_pts": round(dist_pts, 1),
            "undelivered_ratio_pts": round(ratio_pts, 1),
            "travel_speed_pts": round(speed_pts, 1),
            "pincode_na_pts": round(na_pts, 1),
            "past_disputes_pts": round(dispute_pts, 1),
            "device_change_pts": round(device_pts, 1),
            "short_dwell_pts": round(dwell_pts, 1),
            "tamper_pts": round(tamper_pts, 1),
            "availability_conflict_pts": round(avail_pts, 1),
        }
        return round(total_rule, 2), breakdown

    def score_event(self, features: dict) -> dict:
        rule_score, breakdown = self.compute_rule_score(features)
        ml_score = self.compute_ml_anomaly_score(features)
        combined = round(min(100.0, max(0.0, 0.60 * rule_score + 0.40 * ml_score)), 2)
        return {
            "rule_score": rule_score,
            "ml_anomaly_score": ml_score,
            "risk_score": combined,
            "breakdown": {
                **breakdown,
                "rule_weighted_60": round(0.60 * rule_score, 1),
                "ml_weighted_40": round(0.40 * ml_score, 1),
            },
        }


def compute_confidence_score(
    distance_m: float,
    otp_verified: bool,
    has_photo: bool,
    requested_status: str,
    call_attempts: int,
    total_call_duration_s: int,
    dwell_time_s: int,
    customer_confirmed: bool = False,
    allowed_radius_m: float = 100.0,
) -> tuple[float, dict]:
    """
    Compute Delivery Confidence Score (0-100) from verified evidence weights:
      - GPS proximity: 30
      - OTP verified: 25
      - Photo present: 15
      - Valid call log (for undelivered): 15
      - Dwell time at location: 10
      - Customer confirmation: 5
    """
    if distance_m <= min(30.0, allowed_radius_m * 0.6):
        gps_pts = 30.0
    elif distance_m <= allowed_radius_m:
        gps_pts = 24.0
    elif distance_m <= allowed_radius_m * 2.0:
        gps_pts = 10.0
    else:
        gps_pts = 0.0

    otp_pts = 25.0 if otp_verified else 0.0
    photo_pts = 15.0 if has_photo else 0.0

    if requested_status == "UNDELIVERED":
        if call_attempts >= 2 and total_call_duration_s >= 20:
            call_pts = 15.0
        elif call_attempts >= 1 or total_call_duration_s > 0:
            call_pts = 7.0
        else:
            call_pts = 0.0
    else:
        call_pts = 0.0

    if distance_m <= allowed_radius_m:
        if requested_status == "UNDELIVERED":
            if dwell_time_s >= 60:
                dwell_pts = 10.0
            elif dwell_time_s >= 20:
                dwell_pts = 5.0
            else:
                dwell_pts = 2.0
        else:
            if dwell_time_s >= 20:
                dwell_pts = 10.0
            elif dwell_time_s >= 10:
                dwell_pts = 5.0
            else:
                dwell_pts = 2.0
    else:
        dwell_pts = 0.0

    confirm_pts = 5.0 if customer_confirmed else 0.0
    total = round(
        min(100.0, gps_pts + otp_pts + photo_pts + call_pts + dwell_pts + confirm_pts),
        1,
    )
    breakdown = {
        "gps_proximity": {"score": gps_pts, "max": 30},
        "otp_verified": {"score": otp_pts, "max": 25},
        "photo_present": {"score": photo_pts, "max": 15},
        "valid_call_log": {"score": call_pts, "max": 15},
        "dwell_time": {"score": dwell_pts, "max": 10},
        "customer_confirmation": {"score": confirm_pts, "max": 5},
    }
    return total, breakdown


def build_plain_english_reasons(
    requested_status: str,
    distance_m: float,
    allowed_radius_m: float,
    address_type: str,
    otp_verified: bool,
    otp_input: str,
    has_photo: bool,
    call_attempts: int,
    total_call_duration_s: int,
    reason_code: str | None,
    receiver_name: str | None,
    safe_place_approved: bool,
    dwell_time_s: int,
    pincode: str,
    pincode_undel_rate_pct: float,
    pincode_na_count: int,
    fleet_avg_undel_pct: float,
    rider_undel_pct: float,
    travel_speed_kmh: float,
    past_disputes: int,
    device_changed: bool,
    device_id: str,
    tamper_flags: list[str],
    ml_anomaly_score: float,
    risk_score: float,
    availability_conflict: bool = False,
    fast_lane_used: bool = False,
) -> list[str]:
    """Generate plain-English explainability reasons for every StatusGate decision."""
    reasons = []

    if distance_m > allowed_radius_m:
        reasons.append(
            f"Rider was {round(distance_m)}m from address (max {round(allowed_radius_m)}m allowed for {address_type})"
        )

    if requested_status == "DELIVERED":
        del_reason = str(reason_code or "SELF").upper()
        if del_reason == "SELF" and not otp_verified:
            if otp_input:
                reasons.append("Entered OTP did not match customer OTP (SELF delivery requires OTP)")
            else:
                reasons.append("Valid 4-digit customer OTP required for SELF delivery")
        elif del_reason in ("GUARD", "NEIGHBOUR", "RECEPTION"):
            if not has_photo:
                reasons.append(f"Live camera photo required for {del_reason} delivery")
            if not (receiver_name and receiver_name.strip()):
                reasons.append(f"Receiver name required for {del_reason} delivery")
        elif del_reason == "SAFE_PLACE" and not safe_place_approved:
            reasons.append("SAFE_PLACE delivery requires prior customer pre-approval")

    if requested_status == "UNDELIVERED":
        if call_attempts < 2:
            reasons.append(f"Only {call_attempts} call attempt(s) logged (min 2 required)")
        if total_call_duration_s < 20:
            reasons.append(f"Call duration only {total_call_duration_s}s (min 20s required)")
        if not reason_code:
            reasons.append("No undelivered reason code selected")
        if not has_photo:
            reasons.append("No premise/door photo provided")
        if dwell_time_s < 60:
            reasons.append(
                f"Short dwell time at location: {dwell_time_s}s (min 60s expected for undelivered)"
            )
    else:
        if dwell_time_s < 20:
            reasons.append(
                f"Short dwell time at location: {dwell_time_s}s (min 20s expected for delivered)"
            )

    if travel_speed_kmh > 55.0:
        reasons.append(
            f"Impossible travel speed: {round(travel_speed_kmh)} km/h between two deliveries"
        )

    if pincode_na_count >= 2 and pincode_undel_rate_pct > fleet_avg_undel_pct:
        reasons.append(
            f"{round(pincode_undel_rate_pct)}% undelivered rate in pincode {pincode} vs {round(fleet_avg_undel_pct)}% average"
        )

    if rider_undel_pct > fleet_avg_undel_pct + 8.0:
        reasons.append(
            f"Rider undelivered rate {round(rider_undel_pct)}% exceeds {round(fleet_avg_undel_pct)}% fleet average"
        )

    if past_disputes > 0:
        reasons.append(f"Rider has {past_disputes} past customer dispute(s) on record")

    if device_changed:
        reasons.append(f"Unrecognized device change detected ({device_id})")

    for tf in tamper_flags:
        if tf not in reasons:
            reasons.append(tf)

    if availability_conflict:
        reasons.append(
            "Customer confirmed Available via pre-advice, yet rider requested UNDELIVERED"
        )

    if ml_anomaly_score >= 60.0:
        reasons.append(
            f"ML IsolationForest flagged anomalous pattern (score {round(ml_anomaly_score)}/100)"
        )

    if 30.0 <= risk_score <= 65.0 and not (otp_verified and has_photo):
        reasons.append(
            f"Medium risk ({round(risk_score)}/100) requires both OTP and photo verification"
        )

    if not reasons:
        reasons.append(
            f"Rider verified within {round(distance_m)}m of {address_type} address (limit {round(allowed_radius_m)}m)"
        )
        if otp_verified:
            reasons.append("Customer 4-digit OTP verified")
        if has_photo:
            reasons.append("Live delivery photo proof attached")
        if requested_status == "UNDELIVERED" and call_attempts >= 2:
            reasons.append(
                f"{call_attempts} masked call attempts ({total_call_duration_s}s) verified"
            )
        if fast_lane_used:
            reasons.append("Fast Lane applied (trust >= 80 & low risk): OTP-only delivery")

    return reasons
