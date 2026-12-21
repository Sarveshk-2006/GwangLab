# GwangLab Setup, Environment & Build Guide

## 1. Prerequisites
- **Node.js 22.x** + npm (tested on `v22.20.0` / npm `11.6.3`).
- **Python 3.12.x** (important: if Python `3.14` is on your Windows `PATH`, create `cv-service/.venv` explicitly using Python `3.12` because official MediaPipe wheels lag newer Python releases).
- **Expo Go** on Android/iOS for live device QA, or **EAS CLI** for cloud APK/AAB/iOS builds.
- **MongoDB Atlas** account (free M0 cluster works for dev/QA).
- **Google AI Studio** account for a **Gemini API key** (backend-only).

---

## 2. Credential Rotation & `.env` Setup (Zero Secrets in Git)

> Before creating any `.env` file, ensure any previously exposed credentials (e.g., MongoDB Atlas password, Gemini API keys from `GwangLab.pdf` p. 5, and `JWT_SECRET`) have been rotated.

Generate fresh random secrets (run locally):
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Copy the example files (never commit real `.env` files):
```powershell
Copy-Item cv-service\.env.example cv-service\.env
Copy-Item backend\.env.example backend\.env
Copy-Item mobile\.env.example mobile\.env
```

Key variable roles:
- **`backend/.env`**: `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGINS` (comma-separated browser origins, e.g., `http://localhost:8081,http://localhost:19006`), `ALLOW_DEV_RESET_CODE=false`, `CV_SERVICE_URL=http://127.0.0.1:8001`, `CV_SERVICE_API_KEY` (must match `cv-service/.env` in production), optional `SMTP_*`, optional `GOOGLE_CLIENT_ID` (web-only OAuth).
- **`cv-service/.env`**: `CV_SERVICE_API_KEY` + optional `CV_*` threshold overrides.
- **`mobile/.env`**: `EXPO_PUBLIC_API_URL` (`http://<YOUR_LAN_IP>:5000/api` for physical phone, `http://10.0.2.2:5000/api` for Android Emulator, `http://localhost:5000/api` for web/iOS Simulator) + optional `EXPO_PUBLIC_GOOGLE_CLIENT_ID` (web only).

---

## 3. MongoDB Atlas Setup
1. Create an **M0 (or higher)** cluster in MongoDB Atlas.
2. Under **Database Access**, create a dedicated database user with **read/write** permission on the `gwanglab` database (do not reuse admin/root passwords).
3. Under **Network Access**, allowlist only your dev machine IP (or production egress IPs) — avoid `0.0.0.0/0` in production.
4. Copy the `mongodb+srv://...` connection string into `backend/.env` as `MONGODB_URI` (append `/gwanglab?retryWrites=true&w=majority`).

---

## 4. Google Gemini API Setup
1. Open [Google AI Studio](https://aistudio.google.com/) and generate a restricted API key.
2. Place it **only** in `backend/.env` as `GEMINI_API_KEY` — **never** inside `mobile/.env` or `EXPO_PUBLIC_*`.
3. GwangLab uses `gemini-3.5-flash-lite` by default (override via optional `GEMINI_MODEL` in `backend/.env`) server-side with `12s` per-attempt timeout and transient retry (`[500, 1200]` ms). If the key is unset, rate-limited (`429`), or timing out, Express automatically serves deterministic sensitivity-safe fallback routines/chat/ingredient notes with `aiSource: "fallback"`.

---

## 5. Running All 3 Services Locally

### Terminal 1 — `cv-service` (Python 3.12, port `8001`)
```powershell
cd cv-service
# One-time venv creation using Python 3.12 explicitly:
& "C:\Path\To\Python312\python.exe" -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Download models/face_landmarker.task (see cv-service/README.md for SHA-256 verification)

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

### Terminal 2 — `backend` (Node 22, port `5000`)
```powershell
cd backend
npm ci
npm run build
npm run seed   # Seeds curated K-beauty ingredients & products (idempotent upsert)
npm run dev
```

### Terminal 3 — `mobile` (Expo 52)
```powershell
cd mobile
npm ci
npx expo start
```

> **Windows Firewall (physical phone on LAN):** On a **Private** network profile, allow inbound TCP `5000` (do **not** expose `cv-service` port `8001` to the LAN — Express talks to `127.0.0.1:8001`).

---

## 6. Verification & Automated Test Suites
```powershell
# Backend
cd backend; npx tsc --noEmit; npm run lint; npm run build; npm test; npm run test:dist

# Mobile
cd mobile; npx tsc --noEmit; npm test; npx expo-doctor

# CV Service
cd cv-service
.\.venv\Scripts\python.exe scripts\test_confidence.py
.\.venv\Scripts\python.exe scripts\test_scoring.py
.\.venv\Scripts\python.exe scripts\verify_poc.py
```

---

## 7. Production Deployment Overview (Templates)

> **Note:** `backend/Dockerfile`, `cv-service/Dockerfile`, and `docker-compose.example.yml` are **templates** and have **not yet been build-tested** in this environment.

1. Keep **`cv-service` private** (internal network / private service only — never publish port `8001` publicly) and set a strong shared `CV_SERVICE_API_KEY` on both `cv-service` and `backend`.
2. Note on Linux Docker packaging: `mediapipe==1.5.0` pulls `opencv-contrib-python` alongside `opencv-python-headless`; test `cv2` import inside the built container when deploying.
3. Put HTTPS termination (reverse proxy / Render / Railway / Fly.io / VPS Nginx + TLS) in front of `backend` (`PORT=5000`), set `NODE_ENV=production`, `ALLOW_DEV_RESET_CODE=false`, and restrict `CORS_ORIGINS`.
4. Run `docker compose -f docker-compose.example.yml up --build -d` (after creating real `.env` files) to test the combined stack locally.

---

## 8. Android & iOS Builds (`mobile/eas.json` Template)

> `mobile/eas.json` is a template (**not yet build-tested** in this environment).

- **Android Preview APK (internal testing):**
  ```powershell
  cd mobile
  eas build -p android --profile preview
  ```
- **Android Production AAB (Play Store):**
  ```powershell
  eas build -p android --profile production
  ```
- **Android 13+ note:** `mobile/app.json` includes `READ_EXTERNAL_STORAGE` for older Android API compatibility; modern Android 13+ uses the system photo picker / `READ_MEDIA_IMAGES` via `expo-image-picker` seamlessly.
- **Expo SDK 52 note:** Store versions of Expo Go typically track newer SDK releases; for reliable testing on Expo SDK 52, use an EAS `development` or `preview` build (`eas build -p android --profile preview`) rather than assuming current Play/App Store Expo Go compatibility.
- **iOS Build:** Requires an Apple Developer account and either **EAS cloud build** (`eas build -p ios --profile production`) or a macOS machine with Xcode.
