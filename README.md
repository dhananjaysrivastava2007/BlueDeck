# Blue Dart StatusGate — Wrong Status Code Elimination

**StatusGate** is a real-time delivery status validation system built for the Blue Dart **"Wrong Status Code Elimination"** hackathon challenge. It separates **Rider**, **Customer**, and **Operations** into three independent frontend applications backed by one shared Flask + ML API.

---

## Applications & Ports

| Application | Directory | Default Port | Description |
| :--- | :--- | :--- | :--- |
| **Backend API + ML** | `/backend` | `5000` | Python Flask, SQLAlchemy, SQLite, & `IsolationForest` StatusGate engine |
| **Rider App (PWA)** | `/rider-app` | `5173` | Mobile-first field rider app with dynamic geofence, learned doorstep, Fast Lane, & Appeals |
| **Customer App** | `/customer-app` | `5174` | Standalone WhatsApp-style customer chat simulator (OTP, Pre-Advice, Safe Place, Yes/No dispute) |
| **Ops Dashboard App** | `/ops-app` | `5175` | Operations control center with Shadow/Soft/Hard toggle, live map, appeals queue, & productivity metrics |

---

## Key Capabilities
- **Enforcement Modes**: Switch live between **Shadow** (passive logging), **Soft** (warning + alert), and **Hard** (strict block/hold).
- **Dynamic Geofence & Learned Doorstep**: Base radius by `address_type` (`HOUSE` 50m, `SHOP` 60m, `OFFICE` 80m, `APARTMENT` 120m, `SOCIETY` 150m) + GPS accuracy pad (`<= 50m`). After 3 accepted deliveries at an address, the learned centroid becomes the trusted doorstep.
- **Exception Delivery Reasons & Pre-Advice**: Supports `SELF` (OTP), `GUARD` / `NEIGHBOUR` / `RECEPTION` (live photo + receiver name), and `SAFE_PLACE` (customer pre-approval), plus pre-delivery availability checks (`Available`, `Evening`, `Guard OK`, `Change Location`).
- **Confidence Score & Explainability**: Circular 0–100 Delivery Confidence Gauge alongside Risk Score (60% Rules + 40% IsolationForest) and plain-English `reasons` / `tamper_flags` chips.
- **Trust Score, Fast Lane, Appeals & Productivity**: Dynamic Rider Trust Score (Fast Lane OTP-only for `trust >= 80` and low risk), Rider Appeals workflow with False Positive Rate tracking, and seconds-per-update productivity charts against a 20s plain-scan baseline.

---

## Quick Start (Run Each App Separately)

### 1. Backend (`/backend`, Port 5000)
```bash
cd backend
pip install -r requirements.txt
python app.py
```
> **Windows note:** If `pip.exe` is blocked by an Application Control policy, run `python -m pip install -r requirements.txt` instead.

### 2. Rider App (`/rider-app`, Port 5173)
```bash
cd rider-app
npm install
npm run dev
```
Open **`http://localhost:5173`**.

### 3. Customer App (`/customer-app`, Port 5174)
```bash
cd customer-app
npm install
npm run dev
```
Open **`http://localhost:5174`**.

### 4. Operations Dashboard App (`/ops-app`, Port 5175)
```bash
cd ops-app
npm install
npm run dev
```
Open **`http://localhost:5175`**.

---

## 10-Step Live Demo Script

Click **Reset** (in Rider App) or **Reset Demo** (in Ops App) anytime to restore clean seed data (`POST /api/seed`).

1. **Wrong Location `DELIVERED` is Blocked** (`http://localhost:5173`)
   - Select **Rajesh Kumar (`BD-R101`)** and open **`BD784901001` (Aarav Sharma)**.
   - Set **Simulate Location** to **`Far away (~1.8 km, Blocked)`** and tap **Submit DELIVERED**.
   - **Result:** **`BLOCKED`** (*"Not at delivery location"*).

2. **Correct Location with OTP is Accepted (Fast Lane)** (`http://localhost:5173` + `http://localhost:5174`)
   - Tap **Fix Issue & Try Again**, switch **Simulate Location** to **`At address (~15m away)`**, and tap **Request OTP**.
   - Switch to the **Customer App (`http://localhost:5174`)**, select **Aarav Sharma (`BD784901001`)**, and read the 4-digit OTP.
   - Enter the OTP in the **Rider App** (`SELF` mode, Fast Lane active for trust >= 80) and tap **Submit DELIVERED** → **`ACCEPTED`** with circular **Confidence Gauge**.

3. **`UNDELIVERED` Without Call Attempts is Blocked** (`http://localhost:5173`)
   - Open **`BD784901002` (Priya Mishra)**, switch to **Undelivered Flow**, choose a reason, attach a live camera photo, and submit without calling → **`BLOCKED`** (*"Call attempts required"*).
   - *(Follow-up)* Tap **Call Customer** twice (`>= 2` calls, `>= 20s` total) and submit again → **`ACCEPTED`**.

4. **Customer Disputes Delivery -> Alert Appears & Parcel Held** (`http://localhost:5174`)
   - In the **Customer App**, select **Aarav Sharma (`BD784901001`)** and tap **No / Dispute Status**.
   - **Result:** Creates a **`CRITICAL`** alert and sets the shipment to **`HELD`**.

5. **Ops Dashboard Shows Impact** (`http://localhost:5175`)
   - Open the **Ops App** (`http://localhost:5175`, auto-refreshes every 5 seconds).
   - Inspect **KPI cards** (complaint calls prevented/month from 40,000 calls/mo baseline, avg extra time vs 20s plain scan, % updates on Fast Lane, false positive rate), **Lucknow event map**, **Rider leaderboard** (with Trust Scores), and **Productivity & Risk Trend charts**.

6. **Switch to Shadow Mode & Show Flagged-But-Accepted Updates** (`http://localhost:5175` + `http://localhost:5173`)
   - In the **Ops App** header, switch the Mode toggle from **Hard** to **Shadow**.
   - In the **Rider App**, pick an active shipment, set location to **`500m away (Blocked)`**, and submit `DELIVERED`.
   - **Result:** Rider gets **`ACCEPTED`** (zero workflow disruption), while **Ops App** displays the **Shadow Mode KPIs**: *Would-have-been-blocked updates* and *Shadow accuracy*. Switch back to **Hard** afterward.

7. **Show Learned Doorstep & Dynamic Geofence on the Map** (`http://localhost:5173`)
   - Open **`BD784901003` (Rohan Srivastava)** (`APARTMENT` — 120m base radius).
   - Observe both the **Geocoded (`G`)** and **Learned Doorstep (`L`)** markers, the dynamic radius circle (`Base 120m + GPS ±Xm`), and the **"Doorstep learned from 3 deliveries"** badge.

8. **Show a "Why Flagged" Explanation** (`http://localhost:5173` + `http://localhost:5175`)
   - On any shipment in the **Rider App**, check **"Simulate Mock GPS (0m accuracy tamper flag)"** (or submit with short dwell / wrong location) and submit.
   - Observe plain-English `reasons` and `tamper_flags` chips on the Rider Result screen, the **Ops Alert Feed**, and the **Shipment Evidence Timeline**.

9. **Send Pre-Advice & Show Availability Badge** (`http://localhost:5175` + `http://localhost:5174` + `http://localhost:5173`)
   - In the **Ops App**, click **"Send pre-advice to all today's shipments"**.
   - Open the **Customer App (`http://localhost:5174`)**, pick an active shipment, and tap **`Leave with guard`** or **`Reschedule to evening`** (or **`Yes (Available)`**).
   - Return to the **Rider App** shipment list to see the live availability badge (**`Guard OK`**, **`Evening`**, **`Available`**) and check the **"Undelivered Avoided (Pre-Advice)"** KPI in Ops.

10. **Approve a Rider Appeal** (`http://localhost:5173` + `http://localhost:5175`)
    - Trigger a `BLOCKED` or `HELD` update in the **Rider App**, tap **Appeal This BLOCKED Decision**, enter an explanation (e.g., *"GPS drifted under metro flyover; handed to customer"*), and submit.
    - In the **Ops App**, switch to the **Appeals** tab and click **Approve & Accept Status**.
    - **Result:** The shipment status updates to `ACCEPTED`, rider trust recovers, and the **False Positive Rate** KPI updates immediately.
