from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

Base = declarative_base()


def utcnow():
    return datetime.now(timezone.utc)


class Rider(Base):
    __tablename__ = "riders"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    employee_code = Column(String(32), unique=True, nullable=False)
    phone_masked = Column(String(32), nullable=False)
    vehicle_no = Column(String(32), nullable=False)
    device_id = Column(String(64), nullable=False)
    zone = Column(String(100), nullable=False)
    active_lat = Column(Float, nullable=False)
    active_lng = Column(Float, nullable=False)
    last_gps_accuracy_m = Column(Float, nullable=True)
    last_gps_at = Column(DateTime, nullable=True)
    total_deliveries = Column(Integer, default=0)
    undelivered_count = Column(Integer, default=0)
    trust_score = Column(Float, default=85.0)
    created_at = Column(DateTime, default=utcnow)

    shipments = relationship("Shipment", back_populates="rider")
    events = relationship("StatusEvent", back_populates="rider")


class Shipment(Base):
    __tablename__ = "shipments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    awb_number = Column(String(32), unique=True, nullable=False)
    rider_id = Column(Integer, ForeignKey("riders.id"), nullable=False)
    customer_name = Column(String(100), nullable=False)
    customer_phone_masked = Column(String(32), nullable=False)
    customer_phone_actual = Column(String(32), nullable=False)
    address = Column(String(255), nullable=False)
    address_type = Column(String(24), default="HOUSE")
    pincode = Column(String(10), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    cod_amount = Column(Float, default=0.0)
    package_type = Column(String(64), default="Express Parcel")
    current_status = Column(String(32), default="OUT_FOR_DELIVERY")
    safe_place_approved = Column(Boolean, default=False)
    availability_status = Column(String(24), default="UNKNOWN")
    receiver_name = Column(String(100), nullable=True)
    geofence_arrived_at = Column(DateTime, nullable=True)
    otp_code = Column(String(10), nullable=True)
    otp_verified = Column(Boolean, default=False)
    otp_sent_at = Column(DateTime, nullable=True)
    photo = Column(Text, nullable=True)
    call_attempts = Column(Integer, default=0)
    total_call_duration_s = Column(Integer, default=0)
    last_decision = Column(String(24), default="PENDING")
    last_risk_score = Column(Float, default=0.0)
    last_confidence_score = Column(Float, default=0.0)
    last_reason = Column(String(255), default="")
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)
    created_at = Column(DateTime, default=utcnow)

    rider = relationship("Rider", back_populates="shipments")
    events = relationship(
        "StatusEvent", back_populates="shipment", order_by="StatusEvent.created_at"
    )
    call_logs = relationship(
        "CallLog", back_populates="shipment", order_by="CallLog.created_at"
    )
    feedback_messages = relationship(
        "CustomerFeedback",
        back_populates="shipment",
        order_by="CustomerFeedback.created_at",
    )
    alerts = relationship(
        "Alert", back_populates="shipment", order_by="Alert.created_at"
    )


class StatusEvent(Base):
    __tablename__ = "status_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    rider_id = Column(Integer, ForeignKey("riders.id"), nullable=False)
    requested_status = Column(String(32), nullable=False)
    rider_lat = Column(Float, nullable=False)
    rider_lng = Column(Float, nullable=False)
    distance_m = Column(Float, nullable=False)
    allowed_radius_m = Column(Float, default=100.0)
    gps_accuracy_m = Column(Float, nullable=True)
    otp_provided = Column(String(16), nullable=True)
    otp_verified = Column(Boolean, default=False)
    photo = Column(Text, nullable=True)
    call_attempts = Column(Integer, default=0)
    total_call_duration_s = Column(Integer, default=0)
    reason_code = Column(String(64), nullable=True)
    receiver_name = Column(String(100), nullable=True)
    device_id = Column(String(64), nullable=True)
    device_changed = Column(Boolean, default=False)
    travel_speed_kmh = Column(Float, default=0.0)
    rule_score = Column(Float, default=0.0)
    ml_anomaly_score = Column(Float, default=0.0)
    risk_score = Column(Float, default=0.0)
    risk_breakdown = Column(Text, default="{}")
    decision = Column(String(24), nullable=False)  # ACCEPTED | HELD | BLOCKED
    reason = Column(String(255), nullable=False)
    dwell_time_s = Column(Integer, default=0)
    enforcement_mode = Column(String(16), default="hard")
    shadow_decision = Column(String(24), nullable=True)
    shadow_reason = Column(String(255), nullable=True)
    confidence_score = Column(Float, default=0.0)
    confidence_breakdown = Column(Text, default="{}")
    reasons = Column(Text, default="[]")
    tamper_flags = Column(Text, default="[]")
    fast_lane_used = Column(Boolean, default=False)
    seconds_per_update = Column(Integer, default=20)
    overturned_by_appeal = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)

    shipment = relationship("Shipment", back_populates="events")
    rider = relationship("Rider", back_populates="events")


class CallLog(Base):
    __tablename__ = "call_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    rider_id = Column(Integer, ForeignKey("riders.id"), nullable=False)
    attempt_number = Column(Integer, nullable=False)
    duration_s = Column(Integer, nullable=False)
    masked_bridge_number = Column(String(32), default="+91 8000-XXX-999")
    status = Column(String(32), default="NO_ANSWER")
    created_at = Column(DateTime, default=utcnow)

    shipment = relationship("Shipment", back_populates="call_logs")


class CustomerFeedback(Base):
    __tablename__ = "customer_feedback"

    id = Column(Integer, primary_key=True, autoincrement=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    direction = Column(String(16), nullable=False)  # OUTBOUND | INBOUND
    message_type = Column(String(32), nullable=False)  # OTP | CONFIRMATION | REPLY | INFO
    message_text = Column(Text, nullable=False)
    reply_value = Column(String(32), nullable=True)  # YES | NO | RESCHEDULE
    disputed = Column(Boolean, default=False)
    twilio_sid = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=utcnow)

    shipment = relationship("Shipment", back_populates="feedback_messages")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    rider_id = Column(Integer, ForeignKey("riders.id"), nullable=False)
    event_id = Column(Integer, ForeignKey("status_events.id"), nullable=True)
    severity = Column(String(16), nullable=False)  # LOW | MEDIUM | HIGH | CRITICAL
    alert_type = Column(String(48), nullable=False)
    title = Column(String(140), nullable=False)
    message = Column(Text, nullable=False)
    resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)

    shipment = relationship("Shipment", back_populates="alerts")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key = Column(String(64), primary_key=True)
    value = Column(String(255), nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class DoorstepPoint(Base):
    __tablename__ = "doorstep_points"

    id = Column(Integer, primary_key=True, autoincrement=True)
    address_key = Column(String(300), unique=True, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    count = Column(Integer, default=1)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class CustomerAvailability(Base):
    __tablename__ = "customer_availability"

    id = Column(Integer, primary_key=True, autoincrement=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    choice = Column(String(32), nullable=False)  # AVAILABLE | EVENING | LEAVE_WITH_GUARD | CHANGE_LOCATION
    note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow)


class Appeal(Base):
    __tablename__ = "appeals"

    id = Column(Integer, primary_key=True, autoincrement=True)
    event_id = Column(Integer, ForeignKey("status_events.id"), nullable=False)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), nullable=False)
    rider_id = Column(Integer, ForeignKey("riders.id"), nullable=False)
    reason_text = Column(Text, nullable=False)
    photo = Column(Text, nullable=True)
    status = Column(String(24), default="PENDING")  # PENDING | APPROVED | REJECTED
    supervisor_note = Column(Text, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow)


def _ensure_column(engine, table_name: str, col_name: str, col_def: str):
    insp = inspect(engine)
    if table_name in insp.get_table_names():
        existing = {c["name"] for c in insp.get_columns(table_name)}
        if col_name not in existing:
            with engine.begin() as conn:
                conn.execute(
                    text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                )


def init_db(db_url: str):
    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    engine = create_engine(db_url, connect_args=connect_args)
    Base.metadata.create_all(bind=engine)

    # Non-destructive migration for existing SQLite databases
    _ensure_column(engine, "riders", "last_gps_accuracy_m", "FLOAT")
    _ensure_column(engine, "riders", "last_gps_at", "DATETIME")
    _ensure_column(engine, "riders", "trust_score", "FLOAT DEFAULT 85.0")
    _ensure_column(engine, "shipments", "address_type", "VARCHAR(24) DEFAULT 'HOUSE'")
    _ensure_column(engine, "shipments", "safe_place_approved", "BOOLEAN DEFAULT 0")
    _ensure_column(engine, "shipments", "availability_status", "VARCHAR(24) DEFAULT 'UNKNOWN'")
    _ensure_column(engine, "shipments", "receiver_name", "VARCHAR(100)")
    _ensure_column(engine, "shipments", "geofence_arrived_at", "DATETIME")
    _ensure_column(engine, "shipments", "last_confidence_score", "FLOAT DEFAULT 0.0")
    _ensure_column(engine, "status_events", "allowed_radius_m", "FLOAT DEFAULT 100.0")
    _ensure_column(engine, "status_events", "gps_accuracy_m", "FLOAT")
    _ensure_column(engine, "status_events", "receiver_name", "VARCHAR(100)")
    _ensure_column(engine, "status_events", "dwell_time_s", "INTEGER DEFAULT 0")
    _ensure_column(engine, "status_events", "enforcement_mode", "VARCHAR(16) DEFAULT 'hard'")
    _ensure_column(engine, "status_events", "shadow_decision", "VARCHAR(24)")
    _ensure_column(engine, "status_events", "shadow_reason", "VARCHAR(255)")
    _ensure_column(engine, "status_events", "confidence_score", "FLOAT DEFAULT 0.0")
    _ensure_column(engine, "status_events", "confidence_breakdown", "TEXT DEFAULT '{}'")
    _ensure_column(engine, "status_events", "reasons", "TEXT DEFAULT '[]'")
    _ensure_column(engine, "status_events", "tamper_flags", "TEXT DEFAULT '[]'")
    _ensure_column(engine, "status_events", "fast_lane_used", "BOOLEAN DEFAULT 0")
    _ensure_column(engine, "status_events", "seconds_per_update", "INTEGER DEFAULT 20")
    _ensure_column(engine, "status_events", "overturned_by_appeal", "BOOLEAN DEFAULT 0")

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    with SessionLocal() as session:
        if not session.get(SystemSetting, "enforcement_mode"):
            session.add(SystemSetting(key="enforcement_mode", value="hard"))
            session.commit()
    return engine, SessionLocal
