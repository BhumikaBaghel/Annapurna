# Annapurna — Surplus Food Rescue & Safety Triage

**Annapurna** is a full-stack community food rescue platform that allows anyone to donate surplus food **without signing up**, verifies food safety **before pickup** using deterministic holding-time rules + **Google Gemini Vision**, routes safe meals to **Community Drop Points** while diverting spoiled food to **Compost Hubs**, and lets donors watch the delivery volunteer's **live GPS trail** all the way to the destination drop point.

---

## Table of Contents

1. [Core Features](#1-core-features)
2. [Tech Stack & Project Structure](#2-tech-stack--project-structure)
3. [Prerequisites](#3-prerequisites)
4. [Environment Variables](#4-environment-variables)
5. [Backend Setup & Startup (FastAPI)](#5-backend-setup--startup-fastapi)
6. [Frontend Setup & Startup (Next.js)](#6-frontend-setup--startup-nextjs)
7. [Testing the Full Flow Locally](#7-testing-the-full-flow-locally)
8. [Food-Safety Triage Rules](#8-food-safety-triage-rules)
9. [API Endpoints Reference](#9-api-endpoints-reference)
10. [Automated Tests & Production Build](#10-automated-tests--production-build)
11. [Database & Optional DBeaver Guide](#11-database--optional-dbeaver-guide)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Core Features

- **Zero-Signup Donor Flow (`/donate`)**: Donors enter dish name, category, quantity, age (hours), storage condition, upload a photo, and detect their current location—receiving an instant tracking code (`ANP-XXXX`).
- **Hybrid Fail-Safe Food Triage (`GREEN` vs `RED`)**:
  - **GREEN (Safe to Eat)** — Passes holding-time rules **and** Gemini Vision inspection → matched to the nearest **Community Drop Point**.
  - **RED (Compost Only)** — Flagged by either holding-time rules **or** Gemini Vision → strictly routed to a **Compost Recovery Hub** (API blocks `RED` items from ever being delivered to a Community Drop Point).
  - **Strict AI Availability**: If `GEMINI_API_KEY` is missing, invalid, or unreachable, the temporary image upload is cleaned up, no database record is saved, and the user sees `"We can't process this request at the moment"`.
- **100% Free Location Detection & Live Delivery Trail (`/donate` & `/track`)**:
  - Uses browser GPS (`navigator.geolocation`), free Nominatim / BigDataCloud street reverse-geocoding, interactive Leaflet/OpenStreetMap maps, OSRM road-snapped routes, free Google Maps Embed views, and Google's `$0.00` **Maps URLs API** (`Open Full Route in Google Maps`) — **zero Google Cloud billing or map API key required**.
  - Auto-refreshes every 4 seconds during active deliveries (`ASSIGNED` / `PICKED_UP`) to draw the volunteer's live breadcrumb polyline (`trail_points`) toward whichever Drop Point or Compost Hub the volunteer selects.
- **Volunteer Pickup & Delivery Queue (`/volunteer`)**: Filter by Green/Red or status, claim pickups, switch compatible destination hubs, broadcast real browser GPS (`Share Live GPS`), or run **Simulate Delivery Trail** to test live movement from a single laptop.
- **Community Drop Points & Compost Hubs Directory (`/drop-points`)**: Browse active locations, operating hours, contact numbers, capacity, and live delivery/en-route counts.

---

## 2. Tech Stack & Project Structure

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic v2, Pillow, `google-genai` (Gemini Vision), Pytest |
| **Database & Storage** | Built-in SQLite (`backend/annapurna.db`) + local sanitized image storage (`backend/uploads/`) |
| **Frontend** | Next.js 15 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS, Leaflet, Lucide Icons |
| **Maps & Routing** | Free Browser Geolocation, OpenStreetMap + Leaflet, Nominatim/BigDataCloud Reverse Geocoding, OSRM Road Routing, Free Google Maps Embed & Maps URLs API |

```text
Annapurna/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint, CORS, static /uploads, DB lifespan seed
│   │   ├── config.py                # Environment settings loader
│   │   ├── database.py              # SQLAlchemy SQLite engine & session dependency
│   │   ├── models.py                # DropPoint, Donation, DeliveryTrailPoint tables
│   │   ├── schemas.py               # Pydantic request/response schemas
│   │   ├── seed.py                  # Auto-seeds 3 Community Drop Points + 2 Compost Hubs
│   │   ├── routers/
│   │   │   ├── donations.py         # Intake, tracking lookup, status transitions, GPS trail pings
│   │   │   └── drop_points.py       # Hub directory & live impact statistics
│   │   └── services/
│   │       ├── safety_classifier.py # Holding-time rules + Gemini Vision classifier
│   │       └── storage.py           # Image validation, EXIF auto-orient, resize & cleanup
│   ├── tests/                       # Pytest unit & end-to-end API tests
│   ├── uploads/                     # Stored food images (served at /uploads/<file>)
│   ├── .env                         # Local backend environment variables
│   ├── .env.example                 # Template for backend environment variables
│   └── requirements.txt             # Python dependencies
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx             # Home page & live impact counters
    │   │   ├── donate/page.tsx      # Zero-signup donor intake + safety result card
    │   │   ├── track/page.tsx       # Tracking code lookup + live trail timeline
    │   │   ├── volunteer/page.tsx   # Volunteer pickup & delivery queue
    │   │   └── drop-points/page.tsx # Community Drop Points & Compost Hubs directory
    │   ├── components/
    │   │   ├── DonorLocationPicker.tsx # Free GPS detect + reverse geocode + interactive pin
    │   │   ├── DeliveryTrailMap.tsx    # Live volunteer breadcrumb polyline + Google Embed
    │   │   ├── DonationCard.tsx        # Volunteer status, hub picker, GPS & trail simulator
    │   │   ├── DropPointCard.tsx       # Hub info card
    │   │   ├── ImageUploadPreview.tsx  # Camera/file upload with preview
    │   │   ├── Navbar.tsx              # Responsive navigation bar
    │   │   └── SafetyBadge.tsx         # High-contrast GREEN / RED badge
    │   └── lib/
    │       ├── api.ts               # Typed REST client
    │       └── types.ts             # Shared TypeScript interfaces
    ├── .env.local                   # Local frontend environment variables
    ├── .env.local.example           # Template for frontend environment variables
    ├── next.config.ts               # Next.js config
    └── package.json                 # Scripts & frontend dependencies
```

---

## 3. Prerequisites

- **Python**: `3.10` or newer (`python --version`)
- **Node.js**: `20.x` or `22.x` LTS (`node -v` and `npm -v`)
- **Shell**: Use **Windows Command Prompt (`cmd.exe`)** rather than PowerShell so Windows script execution policies (`npm.ps1` / `Activate.ps1`) never block commands.
- **Google Gemini API Key**: Required for food photo safety inspection (`GEMINI_API_KEY`).

---

## 4. Environment Variables

### Backend (`backend\.env`)

If `backend\.env` does not exist yet, copy `backend\.env.example`:
```cmd
cd c:\Users\Bhumi\Annapurna\backend
copy .env.example .env
```

Edit `backend\.env`:
```env
# Auto-created SQLite database file (no external database setup needed)
DATABASE_URL=sqlite:///./annapurna.db

# Directory where uploaded food photos are stored
UPLOAD_DIR=./uploads

# REQUIRED: Paste your Google Gemini API key here
GEMINI_API_KEY=your_actual_gemini_api_key_here
GEMINI_MODEL=gemini-flash-latest

# Allowed frontend origins (comma-separated)
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

### Frontend (`frontend\.env.local`)

If `frontend\.env.local` does not exist yet, copy `frontend\.env.local.example`:
```cmd
cd c:\Users\Bhumi\Annapurna\frontend
copy .env.local.example .env.local
```

Default contents of `frontend\.env.local`:
```env
# FastAPI backend base URL
NEXT_PUBLIC_API_URL=http://localhost:8000

# OPTIONAL: Google's $0.00 unlimited Maps Embed API key.
# Leave blank to use zero-key interactive maps, free reverse geocoding, and zero-key Google Maps embeds/URLs.
NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY=
```

---

## 5. Backend Setup & Startup (FastAPI)

Open a **Windows Command Prompt (`cmd.exe`)** window:

### First-Time Setup
```cmd
cd c:\Users\Bhumi\Annapurna\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```
*(Make sure `GEMINI_API_KEY` is set in `backend\.env` before submitting donations.)*

### Start the Backend Server (Every Run)
```cmd
cd c:\Users\Bhumi\Annapurna\backend
.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

When started, FastAPI automatically:
1. Creates `backend\annapurna.db` and `backend\uploads\` if they don't exist.
2. Seeds 5 active hubs (3 Community Drop Points + 2 Compost Hubs).

Verify the backend is live:
- **Health Check**: http://localhost:8000/api/health → `{"status":"ok","service":"annapurna-backend"}`
- **Interactive Swagger UI**: http://localhost:8000/docs

---

## 6. Frontend Setup & Startup (Next.js)

Open a **second Windows Command Prompt (`cmd.exe`)** window (keep the backend running in the first window):

### First-Time Setup
```cmd
cd c:\Users\Bhumi\Annapurna\frontend
npm install
```

### Start the Frontend Dev Server (Every Run)
```cmd
cd c:\Users\Bhumi\Annapurna\frontend
npm run dev
```
> **Note:** `npm run dev` automatically runs a `predev` step that clears any stale `.next` cache before launching `next dev --turbopack` on port `3000`.

Open the application in your browser:
- **Web App**: http://localhost:3000

---

## 7. Testing the Full Flow Locally

1. **Donate Safe Surplus Food (`/donate`)**:
   - Go to http://localhost:3000/donate.
   - Enter Dish Name (e.g., `Vegetable Pulao`), Category `Cooked Meal`, Quantity `20 servings`, Age `1.5` hours, Storage `Refrigerated`, and upload a clear photo of fresh food.
   - Click **Detect Current Location** (or click anywhere on the interactive map) to populate your pickup address and GPS coordinates, enter a contact phone number, and submit.
   - Confirm you receive a **GREEN · Safe to Eat** verdict, Gemini Vision inspection notes, the nearest matched **Community Drop Point**, and a tracking code (`ANP-XXXX`).
2. **Donate Spoilt / Old Food (`/donate`)**:
   - Submit another dish with Age `14` hours at `Room Temperature` (or a photo of spoiled food).
   - Confirm it receives **RED · Compost Only** and is routed strictly to a **Compost Recovery Hub**.
3. **Watch the Live Volunteer Delivery Trail (`/track` + `/volunteer`)**:
   - Open `http://localhost:3000/track?code=ANP-XXXX` in **Tab 1**.
   - Open `http://localhost:3000/volunteer` in **Tab 2**.
   - In **Tab 2 (`/volunteer`)**, enter a volunteer name (e.g., `Rohan`), optionally select a compatible Drop Point from the dropdown, and click **Claim Pickup**.
   - Click **Simulate Delivery Trail** (for desktop testing) or **Share Live GPS** (on mobile/GPS devices).
   - Switch to **Tab 1 (`/track`)** — every 4 seconds the map automatically updates, moving the `[V]` volunteer marker and drawing the colored GPS breadcrumb trail toward `[D]` (Drop Point) or `[C]` (Compost Hub).
   - Back in **Tab 2**, click **Mark Picked Up from Donor**, then **Mark Delivered to Drop Point** (or **Mark Delivered to Compost Hub** for `RED`).

---

## 8. Food-Safety Triage Rules

Final status is **GREEN** only if **both** the deterministic table below **and** Gemini Vision return `GREEN`:

| Dish Category | Room Temp (`ROOM_TEMP`) | Hot-Held (`HOT_HELD`) | Refrigerated (`REFRIGERATED`) | Frozen (`FROZEN`) |
| --- | --- | --- | --- | --- |
| `COOKED_MEAL` | ≤ 4 hrs | ≤ 4 hrs | ≤ 48 hrs | ≤ 168 hrs |
| `DAIRY` | ≤ 2 hrs | ≤ 2 hrs | ≤ 72 hrs | ≤ 168 hrs |
| `BEVERAGE` | ≤ 4 hrs | ≤ 4 hrs | ≤ 72 hrs | ≤ 168 hrs |
| `BAKERY` | ≤ 48 hrs | ≤ 4 hrs | ≤ 120 hrs | ≤ 336 hrs |
| `RAW_PRODUCE` | ≤ 72 hrs | Unsafe (`RED`) | ≤ 168 hrs | ≤ 336 hrs |
| `DRY_GOODS` | ≤ 720 hrs | Unsafe (`RED`) | ≤ 720 hrs | ≤ 720 hrs |

---

## 9. API Endpoints Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/stats` | Live impact metrics (rescued servings, compost diverted, active hubs, pending pickups) |
| `POST` | `/api/donations` | `multipart/form-data` intake with food image, hybrid safety triage, and nearest hub assignment |
| `GET` | `/api/donations` | List donations (optional query params: `safety_status`, `status`, `q`) |
| `GET` | `/api/donations/track/{code}` | Public lookup by tracking code (`ANP-XXXX`), including `target_drop_point` and `trail_points` |
| `PATCH` | `/api/donations/{id}/status` | Claim pickup, switch compatible hub, mark `PICKED_UP`, `DELIVERED` (Green), or `COMPOSTED` (Red) |
| `POST` | `/api/donations/{id}/location` | Append live volunteer `{ latitude, longitude }` breadcrumb to `delivery_trail_points` |
| `GET` | `/api/drop-points` | List active Community Drop Points & Compost Hubs (optional `point_type` filter) |

---

## 10. Automated Tests & Production Build

Run all commands in **Command Prompt (`cmd.exe`)**:

```cmd
:: Run backend unit & API test suite (8 tests)
cd c:\Users\Bhumi\Annapurna\backend
.venv\Scripts\python -m pytest -v
```

```cmd
:: Run frontend TypeScript check
cd c:\Users\Bhumi\Annapurna\frontend
npx tsc --noEmit
```

```cmd
:: Create optimized Next.js production build & run production server
cd c:\Users\Bhumi\Annapurna\frontend
npm run build
npm run start
```

---

## 11. Database & Optional DBeaver Guide

- **Zero Setup Required**: SQLite is built into Python, and `backend\annapurna.db` is created and seeded automatically when FastAPI starts.
- **Inspecting Tables in DBeaver (Optional)**:
  1. Open DBeaver → **New Database Connection** → choose **SQLite**.
  2. Click **Browse...** and select `c:\Users\Bhumi\Annapurna\backend\annapurna.db`.
  3. Click **Finish** to browse `drop_points`, `donations`, and `delivery_trail_points`.
- **Resetting Local Data**: Stop the backend server, delete `backend\annapurna.db`, and restart Uvicorn to recreate a clean database with the 5 default hubs.

---

## 12. Troubleshooting

- **`"We can't process this request at the moment"` when submitting a donation**:
  - Verify `GEMINI_API_KEY` in `backend\.env` is set to a valid Google Gemini API key with no extra quotes or trailing spaces, then restart Uvicorn (or save `.env` and trigger a reload).
- **`npm : File ...\npm.ps1 cannot be loaded because running scripts is disabled`**:
  - You are in PowerShell. Open **Command Prompt (`cmd.exe`)** instead, or run `cmd /c "npm run dev"`.
- **`ENOENT: no such file or directory, open '...\.next\routes-manifest.json'` or `ChunkLoadError`**:
  - Stop the frontend dev server completely (`Ctrl + C`, then `Y`), and run `npm run dev` again—the `predev` script cleans `.next` automatically before Turbopack boots.
- **Port `8000` or `3000` already in use**:
  - Find and stop the existing process in `cmd.exe`:
    ```cmd
    netstat -ano | findstr :8000
    taskkill /PID <PID> /F
    ```
