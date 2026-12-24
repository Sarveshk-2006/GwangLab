# GwangLab

### AI-Powered Korean Skincare Companion (Cosmetic Image-Based Indicators & Personalized Routines)

> **Live Web App:** [https://gwanglab-mobile.vercel.app](https://gwanglab-mobile.vercel.app)

GwangLab is a three-service Korean skincare (K-Beauty) mobile platform built with **React Native + Expo 52**, a **Node.js + Express + TypeScript** REST API backed by **MongoDB Atlas**, and a private **Python 3.12 + FastAPI + MediaPipe Face Landmarker** computer vision microservice (`kglow-mp478-lab-v2.0.0`).

> **Current status:** Code-complete across Phases 1–11 (backend `43/43`, mobile `15/15`, `expo-doctor` `18/18`, `cv-service` `10/10` + synthetic/portrait PoC passing). **Pending manual gates before merging to `main`:** rotated live `backend/.env` (MongoDB Atlas + Gemini E2E), offline backup, personal negative-photo threshold calibration, and Expo Go real-device QA. Dockerfiles and `mobile/eas.json` are templates not yet build-tested in this environment.

---

## Architecture

```text
Expo Mobile App (mobile/)
   │  HTTPS / REST + Bearer JWT (SecureStore)
   ▼
Express REST API (backend/, port 5000)
   ├── MongoDB Atlas (14 Mongoose collections)
   ├── Google Gemini API (gemini-3.5-flash-lite default, server-side only, deterministic fallbacks)
   └── Private CV Microservice (cv-service/, port 8001, X-CV-Service-Key)
         └── MediaPipe Face Landmarker (478 landmarks) + OpenCV + D65 CIE L*a*b*
```

### Design Palette (`mobile/src/theme/tokens.ts`)
| Role | Token | Hex |
|---|---|---|
| Primary Background | Soft Ivory | `#FFF9F5` |
| Card / Surface | Pure White | `#FFFFFF` |
| Soft Highlight | Blush Pink | `#F5DCE3` |
| Primary Accent | Rose Mauve | `#C47791` |
| Deep Accent | Dusty Rose | `#A85D79` |
| Subtle Container | Warm Beige | `#EDE1D5` |
| Primary Text | Deep Cocoa | `#493B3D` |
| Positive / Complete | Muted Sage | `#A9B9A1` |
| AI / Fallback Accent | Soft Lavender | `#DDD4E8` |

---

## Repository Layout

```text
GwangLab/
├── mobile/                  # Expo SDK 52 + React Native + TypeScript + Expo Router
│   ├── app/                 # Screens across 6 modules (Auth, Home, Scanner, Routines, Progress, Profile)
│   ├── src/
│   │   ├── api/             # Typed API client, AbortController timeouts, v2 CV types
│   │   ├── components/      # UI primitives, Charts (radar/trend/masked heatmap), RoutineCalendar
│   │   ├── context/         # AuthContext (SecureStore, session token refresh, logout notification cleanup)
│   │   ├── engine/          # Legacy skinAnalysis.ts retained solely as reference unit test
│   │   ├── theme/           # Official GwangLab palette & typography tokens
│   │   └── utils/           # dateKey, productMatching, pdfReportHtml, pdfReport, notificationPlan, notifications
│   ├── eas.json             # EAS Build profile template (not yet build-tested)
│   └── .env.example
├── backend/                 # Node 22 + Express + TypeScript + Mongoose + Zod + ESLint 9
│   ├── src/
│   │   ├── config/          # Lazy env loader (test-safe) & MongoDB connector
│   │   ├── middleware/      # JWT + tokenVersion auth, rate limiters, structured errorHandler
│   │   ├── models/          # 14 Mongoose schemas
│   │   ├── routes/          # 10 Express routers (/api/*)
│   │   ├── seed/            # Curated K-beauty ingredients & products (priceVerified: false)
│   │   ├── services/        # cvService, contextService, geminiService, aiFallbackService, emailService
│   │   └── utils/           # escapeRegex, ObjectId checks, UTC/local dateKey validation
│   ├── Dockerfile           # Multi-stage Node 22 template (not yet build-tested)
│   └── .env.example
├── cv-service/              # Python 3.12 + FastAPI + MediaPipe 1.5.0 + OpenCV
│   ├── app/                 # main.py, zones.py, quality.py, confidence.py, scoring.py, heatmaps.py
│   ├── scripts/             # verify_poc.py, test_confidence.py, test_scoring.py
│   ├── requirements.txt     # Pinned Python 3.12 deps
│   ├── Dockerfile           # python:3.12-slim template (not yet build-tested)
│   └── .env.example
├── documentation/           # Architecture decisions, formulas, API, setup, QA tracker, release checklist
├── docker-compose.example.yml
└── README.md
```

---

## Screen Coverage (21 Target Screens Across 6 Modules)

| Module | Target Screens | Implemented Route(s) |
|---|---|---|
| Auth & Onboarding (4) | Splash, Login, Register, Skin Profile Onboarding | `app/_layout.tsx` + `index.tsx`, `auth/login.tsx`, `auth/register.tsx`, `onboarding.tsx` (also edit mode) |
| Home (1) | Home Dashboard | `(tabs)/home.tsx` |
| AI Skin Analysis (7) | Scanner Intro, Live Camera, Image Review, Processing, Results, Zone Analysis, Detailed Insights | `(tabs)/scan.tsx` (intro/camera/validating/review/processing), `scan-results/[id].tsx` (results, masked heatmap, zone chips, metric accordions, PDF export) |
| Personalized Skincare (4) | My Routine, Ingredient Library, AI Assistant, Product Recommendations | `(tabs)/routine.tsx`, `ingredients.tsx`, `chat.tsx`, `products.tsx` |
| Progress & Tracking (3) | Skin Progress, Scan History, Daily Routine Tracker | `(tabs)/progress.tsx`, `scan-history.tsx`, `scan-compare.tsx`, `RoutineCalendar.tsx` inside `(tabs)/routine.tsx` (`Tracker` tab) |
| Profile & Settings (2) | Profile, Settings | `(tabs)/profile.tsx`, `settings.tsx`, `legal.tsx` |

*(Unauthenticated landing page lives at `app/welcome.tsx`.)*

---

## Quick Start (Local)

Full copy-paste instructions (including MongoDB Atlas, Gemini API, LAN IP firewall rules, and Android/iOS builds) are in [documentation/setup-and-build.md](documentation/setup-and-build.md).

```powershell
# 1. Start CV microservice (Python 3.12 venv; port 8001)
cd cv-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001

# 2. Start Express API (after creating backend/.env from backend/.env.example)
cd backend
npm run build
npm run seed   # optional; also runs on boot
npm run dev

# 3. Start Expo mobile app (after creating mobile/.env from mobile/.env.example)
cd mobile
npx expo start
```

---

## Documentation Index

- [documentation/setup-and-build.md](documentation/setup-and-build.md) — Prerequisites, Atlas, Gemini, local run, Docker templates, Android/iOS builds
- [documentation/database-and-api.md](documentation/database-and-api.md) — All 14 Mongoose collections, Express REST API, and internal `cv-service` contract
- [documentation/SKIN_ANALYSIS_FORMULAS.md](documentation/SKIN_ANALYSIS_FORMULAS.md) — Authoritative D65 CIE `L*a*b*` math (`kglow-mp478-lab-v2.0.0`), weights, confidence, and limitations
- [documentation/skin-analysis-spec.md](documentation/skin-analysis-spec.md) — Concise pipeline overview & K-Beauty zone grouping summary
- [documentation/DECISIONS.md](documentation/DECISIONS.md) — Architecture Decision Records (ADR-001–006)
- [documentation/ACCEPTANCE_CRITERIA_TRACKER.md](documentation/ACCEPTANCE_CRITERIA_TRACKER.md) — 20-criterion status tracker, device QA checklist, calibration table, and `npm audit` triage
- [documentation/RELEASE_CHECKLIST.md](documentation/RELEASE_CHECKLIST.md) — Branch chain, pre-merge gates, merge commands, and post-MVP backlog

---

## Important Disclaimer

GwangLab provides **cosmetic image-based skincare indicators** for educational and wellness purposes only. Standard RGB photos cannot directly measure clinical hydration, sebum output, pore depth, or skin barrier integrity, and results are influenced by lighting, camera quality, and angle. GwangLab does **not** diagnose medical conditions, prescribe treatments, or replace professional dermatological consultation.

---

## Project Info

- **Developer:** Janhavi Prashant Shigwan (FYMCA – Division B, Roll No. `26MCA099`, 2026–2027)
- **Project Guide:** Ms. Mansi Rajapurkar
