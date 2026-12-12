import json
from datetime import datetime, timedelta, timezone
from ml_engine import compute_allowed_radius_m, compute_confidence_score
from models import (
    Alert,
    Appeal,
    CallLog,
    CustomerAvailability,
    CustomerFeedback,
    DoorstepPoint,
    Rider,
    Shipment,
    StatusEvent,
    SystemSetting,
)

ADDRESS_TYPES_CYCLE = ["HOUSE", "SHOP", "APARTMENT", "OFFICE", "SOCIETY"]


def make_address_key(pincode: str, address: str) -> str:
    return f"{pincode.strip()}:{address.strip().lower()}"


def _ago(minutes: int) -> datetime:
    return datetime.now(timezone.utc) - timedelta(minutes=minutes)


LUCKNOW_SHIPMENTS = [
    # Rider 1: Rajesh Kumar (Shipments 1-9) - clean active shipments for live demo
    {
        "awb": "BD784901001",
        "rider_idx": 0,
        "customer_name": "Aarav Sharma",
        "phone_masked": "+91 98*** **412",
        "phone_actual": "+919839011412",
        "address": "B-42, Vibhuti Khand, Gomti Nagar, Lucknow",
        "pincode": "226010",
        "lat": 26.8615,
        "lng": 81.0082,
        "cod": 1499.0,
        "pkg": "Electronics - Prepaid",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901002",
        "rider_idx": 0,
        "customer_name": "Priya Mishra",
        "phone_masked": "+91 94*** **208",
        "phone_actual": "+919415022208",
        "address": "18, Mahatma Gandhi Marg, Hazratganj, Lucknow",
        "pincode": "226001",
        "lat": 26.8467,
        "lng": 80.9462,
        "cod": 850.0,
        "pkg": "Apparel - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901003",
        "rider_idx": 0,
        "customer_name": "Rohan Srivastava",
        "phone_masked": "+91 97*** **631",
        "phone_actual": "+919793044631",
        "address": "3/114, Vishal Khand, Gomti Nagar, Lucknow",
        "pincode": "226010",
        "lat": 26.8548,
        "lng": 80.9964,
        "cod": 0.0,
        "pkg": "Documents - Express",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901004",
        "rider_idx": 0,
        "customer_name": "Neha Agarwal",
        "phone_masked": "+91 99*** **519",
        "phone_actual": "+919935055519",
        "address": "C-12, Mahanagar Extension, Lucknow",
        "pincode": "226006",
        "lat": 26.8756,
        "lng": 80.9565,
        "cod": 2299.0,
        "pkg": "Home Appliances - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901005",
        "rider_idx": 0,
        "customer_name": "Siddharth Tiwari",
        "phone_masked": "+91 96*** **884",
        "phone_actual": "+919621077884",
        "address": "44, Butler Palace Colony, Lucknow",
        "pincode": "226001",
        "lat": 26.8495,
        "lng": 80.9589,
        "cod": 0.0,
        "pkg": "Medical Supplies - Priority",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901006",
        "rider_idx": 0,
        "customer_name": "Ananya Gupta",
        "phone_masked": "+91 91*** **340",
        "phone_actual": "+919140033340",
        "address": "2/89, Viram Khand, Gomti Nagar, Lucknow",
        "pincode": "226010",
        "lat": 26.8521,
        "lng": 81.0155,
        "cod": 599.0,
        "pkg": "Books - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784901007",
        "rider_idx": 0,
        "customer_name": "Karan Malhotra",
        "phone_masked": "+91 98*** **107",
        "phone_actual": "+919838099107",
        "address": "112, Patrakar Puram, Gomti Nagar, Lucknow",
        "pincode": "226010",
        "lat": 26.8569,
        "lng": 80.9921,
        "cod": 0.0,
        "pkg": "Laptop Accessory - Prepaid",
        "status": "DELIVERED",
    },
    {
        "awb": "BD784901008",
        "rider_idx": 0,
        "customer_name": "Meera Saxena",
        "phone_masked": "+91 95*** **773",
        "phone_actual": "+919554066773",
        "address": "D-8, Nirala Nagar, Lucknow",
        "pincode": "226020",
        "lat": 26.8722,
        "lng": 80.9398,
        "cod": 0.0,
        "pkg": "Banking Kit - Secure",
        "status": "DELIVERED",
    },
    {
        "awb": "BD784901009",
        "rider_idx": 0,
        "customer_name": "Deepak Yadav",
        "phone_masked": "+91 93*** **901",
        "phone_actual": "+919335011901",
        "address": "71, Gokhale Marg, Hazratganj, Lucknow",
        "pincode": "226001",
        "lat": 26.8505,
        "lng": 80.9522,
        "cod": 1200.0,
        "pkg": "Footwear - COD",
        "status": "DELIVERED",
    },
    # Rider 2: Amit Verma (Shipments 10-17)
    {
        "awb": "BD784902010",
        "rider_idx": 1,
        "customer_name": "Shubham Shukla",
        "phone_masked": "+91 98*** **311",
        "phone_actual": "+919839122311",
        "address": "542/19, Chander Nagar, Alambagh, Lucknow",
        "pincode": "226005",
        "lat": 26.8132,
        "lng": 80.9034,
        "cod": 999.0,
        "pkg": "Mobile Case - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784902011",
        "rider_idx": 1,
        "customer_name": "Pooja Pandey",
        "phone_masked": "+91 94*** **654",
        "phone_actual": "+919450188654",
        "address": "23, Station Road, Charbagh, Lucknow",
        "pincode": "226004",
        "lat": 26.8317,
        "lng": 80.9195,
        "cod": 0.0,
        "pkg": "Cosmetics - Prepaid",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784902012",
        "rider_idx": 1,
        "customer_name": "Nitin Bajpai",
        "phone_masked": "+91 97*** **802",
        "phone_actual": "+919794100802",
        "address": "F-14, Rajajipuram, Lucknow",
        "pincode": "226017",
        "lat": 26.8428,
        "lng": 80.8842,
        "cod": 1750.0,
        "pkg": "Watch - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784902013",
        "rider_idx": 1,
        "customer_name": "Kavita Joshi",
        "phone_masked": "+91 99*** **449",
        "phone_actual": "+919918155449",
        "address": "89, Krishna Nagar, Kanpur Road, Lucknow",
        "pincode": "226023",
        "lat": 26.7985,
        "lng": 80.8921,
        "cod": 0.0,
        "pkg": "Documents - Prepaid",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784902014",
        "rider_idx": 1,
        "customer_name": "Harsh Vardhan",
        "phone_masked": "+91 96*** **198",
        "phone_actual": "+919648177198",
        "address": "B-201, Ashiyana Colony, Lucknow",
        "pincode": "226012",
        "lat": 26.7921,
        "lng": 80.9145,
        "cod": 0.0,
        "pkg": "Pharma Cold-Pack",
        "status": "DELIVERED",
    },
    {
        "awb": "BD784902015",
        "rider_idx": 1,
        "customer_name": "Swati Dubey",
        "phone_masked": "+91 91*** **710",
        "phone_actual": "+919161144710",
        "address": "14, Singar Nagar, Alambagh, Lucknow",
        "pincode": "226005",
        "lat": 26.8178,
        "lng": 80.9089,
        "cod": 650.0,
        "pkg": "Apparel - COD",
        "status": "DELIVERED",
    },
    {
        "awb": "BD784902016",
        "rider_idx": 1,
        "customer_name": "Manish Tripathi",
        "phone_masked": "+91 98*** **522",
        "phone_actual": "+919839555522",
        "address": "E-32, LDA Colony, Kanpur Road, Lucknow",
        "pincode": "226012",
        "lat": 26.7962,
        "lng": 80.9056,
        "cod": 0.0,
        "pkg": "Tech Gadget - Prepaid",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784902017",
        "rider_idx": 1,
        "customer_name": "Ritu Kapoor",
        "phone_masked": "+91 94*** **993",
        "phone_actual": "+919415888993",
        "address": "9, Aminabad Market Road, Lucknow",
        "pincode": "226018",
        "lat": 26.8471,
        "lng": 80.9278,
        "cod": 1150.0,
        "pkg": "Jewelry Box - COD",
        "status": "UNDELIVERED",
    },
    # Rider 3: Vikram Singh (Shipments 18-25) - includes flagged/held/blocked history
    {
        "awb": "BD784903018",
        "rider_idx": 2,
        "customer_name": "Saurabh Awasthi",
        "phone_masked": "+91 98*** **244",
        "phone_actual": "+919839777244",
        "address": "B-15, Sector 14, Indira Nagar, Lucknow",
        "pincode": "226016",
        "lat": 26.8819,
        "lng": 80.9912,
        "cod": 2499.0,
        "pkg": "Smartwatch - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784903019",
        "rider_idx": 2,
        "customer_name": "Divya Chaturvedi",
        "phone_masked": "+91 95*** **618",
        "phone_actual": "+919532666618",
        "address": "K-45, Sector H, Aliganj, Lucknow",
        "pincode": "226024",
        "lat": 26.8935,
        "lng": 80.9428,
        "cod": 0.0,
        "pkg": "Fashion - Prepaid",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784903020",
        "rider_idx": 2,
        "customer_name": "Vivek Rastogi",
        "phone_masked": "+91 97*** **102",
        "phone_actual": "+919721444102",
        "address": "4/21, Vikas Nagar, Lucknow",
        "pincode": "226022",
        "lat": 26.8974,
        "lng": 80.9612,
        "cod": 890.0,
        "pkg": "Home Decor - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784903021",
        "rider_idx": 2,
        "customer_name": "Shreya Nigam",
        "phone_masked": "+91 99*** **376",
        "phone_actual": "+919936333376",
        "address": "12, Jankipuram Extension, Lucknow",
        "pincode": "226021",
        "lat": 26.9172,
        "lng": 80.9489,
        "cod": 0.0,
        "pkg": "Documents - Express",
        "status": "HELD",
    },
    {
        "awb": "BD784903022",
        "rider_idx": 2,
        "customer_name": "Prashant Maurya",
        "phone_masked": "+91 96*** **855",
        "phone_actual": "+919695222855",
        "address": "77, Munshi Pulia, Indira Nagar, Lucknow",
        "pincode": "226016",
        "lat": 26.8856,
        "lng": 80.9965,
        "cod": 1800.0,
        "pkg": "Audio Gear - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784903023",
        "rider_idx": 2,
        "customer_name": "Nandini Khare",
        "phone_masked": "+91 91*** **490",
        "phone_actual": "+919198111490",
        "address": "A-9, Kapoorthala Bagh, Aliganj, Lucknow",
        "pincode": "226024",
        "lat": 26.8832,
        "lng": 80.9465,
        "cod": 0.0,
        "pkg": "Healthcare - Prepaid",
        "status": "DELIVERED",
    },
    {
        "awb": "BD784903024",
        "rider_idx": 2,
        "customer_name": "Gaurav Dixit",
        "phone_masked": "+91 98*** **019",
        "phone_actual": "+919889000019",
        "address": "33, Chinhat Tiraha, Faizabad Road, Lucknow",
        "pincode": "226028",
        "lat": 26.8768,
        "lng": 81.0315,
        "cod": 1350.0,
        "pkg": "Sports Shoes - COD",
        "status": "OUT_FOR_DELIVERY",
    },
    {
        "awb": "BD784903025",
        "rider_idx": 2,
        "customer_name": "Alok Pathak",
        "phone_masked": "+91 94*** **732",
        "phone_actual": "+919451999732",
        "address": "105, Tedhi Pulia, Kursi Road, Lucknow",
        "pincode": "226022",
        "lat": 26.8911,
        "lng": 80.9698,
        "cod": 0.0,
        "pkg": "E-Commerce Parcel",
        "status": "HELD",
    },
]


def seed_database(session, ml_engine, reset: bool = False):
    if reset:
        session.query(Appeal).delete()
        session.query(CustomerAvailability).delete()
        session.query(Alert).delete()
        session.query(CustomerFeedback).delete()
        session.query(CallLog).delete()
        session.query(StatusEvent).delete()
        session.query(DoorstepPoint).delete()
        session.query(Shipment).delete()
        session.query(Rider).delete()
        mode_setting = session.get(SystemSetting, "enforcement_mode")
        if mode_setting:
            mode_setting.value = "hard"
        else:
            session.add(SystemSetting(key="enforcement_mode", value="hard"))
        session.commit()
    elif session.query(Rider).count() > 0:
        return {"seeded": False, "message": "Database already populated"}

    riders_data = [
        {
            "name": "Rajesh Kumar",
            "employee_code": "BD-R101",
            "phone_masked": "+91 98*** **101",
            "vehicle_no": "UP32-BD-4410",
            "device_id": "DEV-RK-901",
            "zone": "Gomti Nagar & Hazratganj",
            "active_lat": 26.8615,
            "active_lng": 81.0082,
            "total_deliveries": 142,
            "undelivered_count": 12,
            "trust_score": 92.5,
        },
        {
            "name": "Amit Verma",
            "employee_code": "BD-R102",
            "phone_masked": "+91 94*** **102",
            "vehicle_no": "UP32-BD-7821",
            "device_id": "DEV-AV-332",
            "zone": "Alambagh & Charbagh",
            "active_lat": 26.8132,
            "active_lng": 80.9034,
            "total_deliveries": 118,
            "undelivered_count": 18,
            "trust_score": 85.0,
        },
        {
            "name": "Vikram Singh",
            "employee_code": "BD-R103",
            "phone_masked": "+91 97*** **103",
            "vehicle_no": "UP32-BD-5190",
            "device_id": "DEV-VS-774",
            "zone": "Indira Nagar & Aliganj",
            "active_lat": 26.8819,
            "active_lng": 80.9912,
            "total_deliveries": 95,
            "undelivered_count": 34,
            "trust_score": 52.0,
        },
    ]

    riders = []
    for rd in riders_data:
        r = Rider(**rd)
        session.add(r)
        riders.append(r)
    session.flush()

    shipments = []
    for idx, item in enumerate(LUCKNOW_SHIPMENTS):
        r = riders[item["rider_idx"]]
        addr_type = item.get("address_type") or ADDRESS_TYPES_CYCLE[idx % len(ADDRESS_TYPES_CYCLE)]
        s = Shipment(
            awb_number=item["awb"],
            rider_id=r.id,
            customer_name=item["customer_name"],
            customer_phone_masked=item["phone_masked"],
            customer_phone_actual=item["phone_actual"],
            address=item["address"],
            address_type=addr_type,
            pincode=item["pincode"],
            lat=item["lat"],
            lng=item["lng"],
            cod_amount=item["cod"],
            package_type=item["pkg"],
            current_status=item["status"],
            safe_place_approved=(idx == 4),
            last_decision="PENDING",
            last_risk_score=0.0,
            last_reason="",
        )
        session.add(s)
        shipments.append(s)
    session.flush()

    # Seed learned doorstep centroids (count >= 3) on select addresses so map & badge show immediately
    session.add(
        DoorstepPoint(
            address_key=make_address_key(shipments[2].pincode, shipments[2].address),
            lat=round(shipments[2].lat + 0.00022, 6),
            lng=round(shipments[2].lng - 0.00018, 6),
            count=3,
        )
    )
    session.add(
        DoorstepPoint(
            address_key=make_address_key(shipments[6].pincode, shipments[6].address),
            lat=round(shipments[6].lat + 0.00012, 6),
            lng=round(shipments[6].lng + 0.00010, 6),
            count=4,
        )
    )
    session.flush()

    # Seed realistic initial audit history on the already-completed/held shipments
    def add_historical_event(
        shipment: Shipment,
        rider: Rider,
        requested_status: str,
        rider_lat: float,
        rider_lng: float,
        distance_m: float,
        decision: str,
        reason: str,
        rule_score: float,
        ml_score: float,
        risk_score: float,
        mins_ago: int,
        otp_verified: bool = False,
        has_photo: bool = False,
        call_attempts: int = 0,
        call_dur: int = 0,
        reason_code: str | None = None,
        speed_kmh: float = 22.0,
        device_changed: bool = False,
        reasons_list: list[str] | None = None,
    ):
        conf_score, conf_breakdown = compute_confidence_score(
            distance_m=distance_m,
            otp_verified=otp_verified,
            has_photo=has_photo,
            requested_status=requested_status,
            call_attempts=call_attempts,
            total_call_duration_s=call_dur,
            dwell_time_s=24 if distance_m <= 100 else 0,
            customer_confirmed=(decision == "ACCEPTED" and shipment.id != shipments[24].id),
        )
        if reasons_list is None:
            reasons_list = []
            if distance_m > 100:
                reasons_list.append(
                    f"Rider was {round(distance_m)}m from address (max 100m allowed)"
                )
            if requested_status == "UNDELIVERED" and call_attempts < 2:
                reasons_list.append(
                    f"Only {call_attempts} call attempt(s) logged (min 2 required)"
                )
            if speed_kmh > 55:
                reasons_list.append(
                    f"Impossible travel speed: {round(speed_kmh)} km/h between two deliveries"
                )
            if device_changed:
                reasons_list.append("Unrecognized device change detected (DEV-UNK-999)")
            if not reasons_list:
                reasons_list.append(
                    f"Rider verified within {round(distance_m)}m of delivery address"
                )
                if otp_verified:
                    reasons_list.append("Customer 4-digit OTP verified")
                if has_photo:
                    reasons_list.append("Photo proof attached")

        ev = StatusEvent(
            shipment_id=shipment.id,
            rider_id=rider.id,
            requested_status=requested_status,
            rider_lat=rider_lat,
            rider_lng=rider_lng,
            distance_m=distance_m,
            otp_provided="4829" if otp_verified else None,
            otp_verified=otp_verified,
            photo="captured_proof_demo.jpg" if has_photo else None,
            call_attempts=call_attempts,
            total_call_duration_s=call_dur,
            reason_code=reason_code,
            device_id="DEV-UNK-999" if device_changed else rider.device_id,
            device_changed=device_changed,
            travel_speed_kmh=speed_kmh,
            rule_score=rule_score,
            ml_anomaly_score=ml_score,
            risk_score=risk_score,
            risk_breakdown=json.dumps(
                {
                    "distance_pts": round(min(25.0, distance_m / 40.0), 1),
                    "undelivered_ratio_pts": round(rule_score * 0.25, 1),
                    "travel_speed_pts": round(min(20.0, max(0.0, speed_kmh - 55.0) * 0.2), 1),
                    "pincode_na_pts": 4.5 if reason_code else 0.0,
                    "past_disputes_pts": 6.0 if decision == "HELD" else 0.0,
                    "device_change_pts": 15.0 if device_changed else 0.0,
                    "rule_weighted_60": round(0.6 * rule_score, 1),
                    "ml_weighted_40": round(0.4 * ml_score, 1),
                }
            ),
            decision=decision,
            reason=reason,
            allowed_radius_m=compute_allowed_radius_m(shipment.address_type, 12.0)[0],
            gps_accuracy_m=12.0,
            dwell_time_s=24 if distance_m <= 100 else 0,
            enforcement_mode="hard",
            shadow_decision=decision,
            shadow_reason=reason,
            confidence_score=conf_score,
            confidence_breakdown=json.dumps(conf_breakdown),
            reasons=json.dumps(reasons_list),
            tamper_flags=json.dumps(
                ["Device tamper: unrecognized device ID (DEV-UNK-999)"]
                if device_changed
                else []
            ),
            fast_lane_used=(
                rider.trust_score >= 80
                and risk_score < 30
                and requested_status == "DELIVERED"
                and otp_verified
            ),
            seconds_per_update=(
                18 if (rider.trust_score >= 80 and otp_verified and decision == "ACCEPTED")
                else 34 if decision != "ACCEPTED"
                else 26
            ),
            created_at=_ago(mins_ago),
        )
        session.add(ev)
        shipment.last_decision = decision
        shipment.last_risk_score = risk_score
        shipment.last_confidence_score = conf_score
        shipment.last_reason = reason
        shipment.otp_verified = otp_verified
        shipment.call_attempts = call_attempts
        shipment.total_call_duration_s = call_dur
        if has_photo:
            shipment.photo = "captured_proof_demo.jpg"
        session.flush()
        return ev

    # Shipment 7, 8, 9 (Rajesh DELIVERED)
    add_historical_event(
        shipments[6], riders[0], "DELIVERED", 26.8570, 80.9922, 14.2,
        "ACCEPTED", "All location, proof, and risk checks passed",
        8.0, 14.5, 10.6, 190, otp_verified=True, has_photo=True, speed_kmh=19.0
    )
    add_historical_event(
        shipments[7], riders[0], "DELIVERED", 26.8723, 80.9399, 15.6,
        "ACCEPTED", "All location, proof, and risk checks passed",
        6.5, 11.2, 8.4, 150, otp_verified=True, speed_kmh=24.0
    )
    add_historical_event(
        shipments[8], riders[0], "DELIVERED", 26.8506, 80.9523, 14.8,
        "ACCEPTED", "All location, proof, and risk checks passed",
        10.0, 16.0, 12.4, 115, otp_verified=True, has_photo=True, speed_kmh=21.0
    )

    # Shipment 14, 15 (Amit DELIVERED), 16 (Amit had a BLOCKED attempt, still OUT_FOR_DELIVERY), 17 (UNDELIVERED valid)
    add_historical_event(
        shipments[13], riders[1], "DELIVERED", 26.7922, 80.9146, 14.9,
        "ACCEPTED", "All location, proof, and risk checks passed",
        12.0, 18.0, 14.4, 140, otp_verified=True, speed_kmh=26.0
    )
    add_historical_event(
        shipments[14], riders[1], "DELIVERED", 26.8179, 80.9090, 14.8,
        "ACCEPTED", "All location, proof, and risk checks passed",
        11.0, 15.5, 12.8, 95, otp_verified=True, has_photo=True, speed_kmh=18.0
    )
    ev_blocked_amit = add_historical_event(
        shipments[15], riders[1], "DELIVERED", 26.8010, 80.9120, 825.4,
        "BLOCKED", "Not at delivery location",
        48.0, 62.0, 53.6, 70, otp_verified=False, speed_kmh=64.0
    )
    # Shipment 17 valid UNDELIVERED with 2 calls
    session.add(CallLog(shipment_id=shipments[16].id, rider_id=riders[1].id, attempt_number=1, duration_s=14, status="NO_ANSWER", created_at=_ago(65)))
    session.add(CallLog(shipment_id=shipments[16].id, rider_id=riders[1].id, attempt_number=2, duration_s=18, status="NO_ANSWER", created_at=_ago(63)))
    add_historical_event(
        shipments[16], riders[1], "UNDELIVERED", 26.8472, 80.9279, 15.1,
        "ACCEPTED", "All location, proof, and risk checks passed",
        16.0, 21.0, 18.0, 60, has_photo=True, call_attempts=2, call_dur=32, reason_code="CUSTOMER_NOT_AVAILABLE", speed_kmh=16.0
    )

    # Rider 3 (Vikram): Shipment 21 HELD (high risk), Shipment 22 BLOCKED attempt, Shipment 23 ACCEPTED, Shipment 25 HELD (customer dispute)
    ev_held_1 = add_historical_event(
        shipments[20], riders[2], "UNDELIVERED", 26.9173, 80.9490, 15.4,
        "HELD", "High risk score detected; held for supervisor review",
        74.0, 82.0, 77.2, 52, has_photo=True, call_attempts=2, call_dur=24, reason_code="CUSTOMER_NOT_AVAILABLE", speed_kmh=118.0, device_changed=True
    )
    session.add(
        Alert(
            shipment_id=shipments[20].id,
            rider_id=riders[2].id,
            event_id=ev_held_1.id,
            severity="HIGH",
            alert_type="HIGH_RISK_HOLD",
            title="High-Risk Undelivered Held (Speed + Device Swap)",
            message=f"AWB {shipments[20].awb_number} flagged with risk 77.2 (118 km/h travel & unrecognized device) for rider Vikram Singh.",
            resolved=False,
            created_at=_ago(52),
        )
    )

    ev_blocked_vikram = add_historical_event(
        shipments[21], riders[2], "UNDELIVERED", 26.8857, 80.9966, 15.2,
        "BLOCKED", "Call attempts required",
        38.0, 44.0, 40.4, 41, has_photo=False, call_attempts=0, call_dur=0, reason_code="PREMISES_CLOSED", speed_kmh=28.0
    )
    shipments[21].last_decision = "BLOCKED"
    shipments[21].last_reason = "Call attempts required"

    add_historical_event(
        shipments[22], riders[2], "DELIVERED", 26.8833, 80.9466, 15.0,
        "ACCEPTED", "All location, proof, and risk checks passed",
        18.0, 22.0, 19.6, 30, otp_verified=True, has_photo=True, speed_kmh=20.0
    )

    ev_held_2 = add_historical_event(
        shipments[24], riders[2], "DELIVERED", 26.8912, 80.9699, 15.5,
        "ACCEPTED", "All location, proof, and risk checks passed",
        21.0, 24.0, 22.2, 20, otp_verified=False, has_photo=True, speed_kmh=25.0
    )
    shipments[24].current_status = "HELD"
    shipments[24].last_decision = "HELD"
    shipments[24].last_risk_score = 72.0
    shipments[24].last_reason = "Customer disputed delivery status"

    session.add(
        CustomerFeedback(
            shipment_id=shipments[24].id,
            direction="OUTBOUND",
            message_type="CONFIRMATION",
            message_text=f"Hi {shipments[24].customer_name}, your Blue Dart parcel ({shipments[24].awb_number}) was marked DELIVERED. Was your parcel delivered? Reply Yes or No.",
            created_at=_ago(19),
        )
    )
    session.add(
        CustomerFeedback(
            shipment_id=shipments[24].id,
            direction="INBOUND",
            message_type="REPLY",
            message_text="No — I did not receive this parcel!",
            reply_value="NO",
            disputed=True,
            created_at=_ago(15),
        )
    )
    session.add(
        Alert(
            shipment_id=shipments[24].id,
            rider_id=riders[2].id,
            event_id=ev_held_2.id,
            severity="CRITICAL",
            alert_type="CUSTOMER_DISPUTE",
            title="Customer Disputed Delivery",
            message=f"Customer {shipments[24].customer_name} reported NOT receiving AWB {shipments[24].awb_number} marked DELIVERED by Vikram Singh.",
            resolved=False,
            created_at=_ago(15),
        )
    )

    session.commit()
    return {
        "seeded": True,
        "riders": len(riders),
        "shipments": len(shipments),
        "ml_training": ml_engine.training_stats,
    }
