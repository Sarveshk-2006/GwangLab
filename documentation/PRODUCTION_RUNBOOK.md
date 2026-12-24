# GwangLab $0 Free-Tier Production Deployment Runbook

> **Live Web App:** [https://gwanglab-mobile.vercel.app](https://gwanglab-mobile.vercel.app)

This runbook deploys the complete `GwangLab` stack using **permanent free-tier services** (no 30-day expiring databases, no paid starter plans, no ephemeral local disk storage).

> **Security rule:** Never commit `.env` files, API keys, MongoDB URIs, `JWT_SECRET`, or `CV_SERVICE_API_KEY`. Always rotate any credential ever stored locally or in PDFs/docs.

---

## 1. Free-Tier Architecture Overview

| Layer | Free Provider | Persistent? | Notes / Caveats |
| --- | --- | --- | --- |
| **Database & Media** | **MongoDB Atlas M0 Free** (512 MB) | Yes (no 30-day expiry) | Stores all collections (`users` incl. durable `avatarDataUrl` PFPs ≤350 KB, `skin_profiles`, `skin_scans`, `skin_metrics`, `zone_analysis`, `skin_routines`, `routine_logs`, `skin_check_ins`, `routine_adjustments`, 30 `ingredients`, 22 `products`). Zero local disk loss on redeploy. |
| **Backend API** | **Render Free Web Service** (Docker) | Stateless (DB-backed) | Sleeps after **15 min idle**; first request wakes in ~30–60s. Auto-seeds catalogs idempotently on boot. |
| **CV Microservice** | **Hugging Face Spaces — Free Docker CPU** (2 vCPU, 16 GB RAM) | Stateless | Required separately because MediaPipe + OpenCV (~1.4 GB image) exceeds Render Free's 512 MB RAM. Sleeps when idle; wakes on scan. Set `CV_SERVICE_API_KEY` so unauthenticated callers are blocked. |
| **Web Frontend** | **Vercel Hobby (Free)** or **Netlify Free** | Static CDN | SPA fallback configured (`mobile/vercel.json` + `mobile/public/_redirects`) so direct loads/refreshes of `/profile`, `/check-in`, `/ingredients`, `/products`, and `/scan-results/[id]` never `404`. |
| **Mobile Builds** | **EAS Free Tier** | Yes | Up to 30 free cloud builds/month (`mobile/eas.json`). |

*(Optional future upgrade: if PFP uploads ever exceed 350 KB or high traffic fills Atlas M0's 512 MB, move `users.avatarDataUrl` to **Cloudflare R2 Free** — 10 GB storage, 0 egress fees — or **Cloudinary Free**.)*

---

## 2. Environment Variables

### `backend` (Render Free Web Service — `render.yaml`)
| Variable | Value / Notes |
| --- | --- |
| `NODE_ENV` | `production` (required; blocks `ALLOW_DEV_RESET_CODE=true` and hides stack traces) |
| `PORT` | `5000` (Render may also inject its own `PORT`; `server.ts` reads `process.env.PORT`) |
| `TRUST_PROXY` | `1` (required behind Render HTTPS proxy for `express-rate-limit`) |
| `ALLOW_DEV_RESET_CODE` | `false` |
| `MONGODB_URI` | Atlas M0 `mongodb+srv://...` connection string |
| `JWT_SECRET` | Fresh 64-byte random hex string |
| `GEMINI_API_KEY` | Rotated Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `CV_SERVICE_URL` | Your HF Space HTTPS URL (e.g. `https://<user>-gwanglab-cv.hf.space`) |
| `CV_SERVICE_API_KEY` | Shared secret matching `cv-service` |
| `CV_SERVICE_TIMEOUT_MS` | `25000` (gives extra headroom for cold wakes) |
| `CORS_ORIGINS` | Exact deployed web origin(s), e.g. `https://gwanglab-mobile.vercel.app` (comma-separated, no trailing slash) |
| `GOOGLE_CLIENT_ID` | Optional (Google Sign-In) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional (password reset emails) |

### `cv-service` (Hugging Face Spaces Free Docker Space)
| Variable | Value / Notes |
| --- | --- |
| `PORT` | `7860` (set automatically or in Space Settings; `Dockerfile` respects `${PORT:-8001}`) |
| `CV_SERVICE_API_KEY` | Same shared secret as backend |
| `CV_MIN_FACE_HEIGHT_RATIO` | `0.20` |
| `CV_BLUR_LAPLACIAN_THRESHOLD` | `55.0` |
| `CV_DARK_GRAY_THRESHOLD` | `45.0` |
| `CV_MAX_ABS_YAW` | `22.0` |

### `mobile` / Expo Web (Vercel / Netlify / EAS Build-Time Env)
| Variable | Value / Notes |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Deployed backend URL ending in `/api` (e.g. `https://gwanglab-backend.onrender.com/api`) |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | Optional (only when Google Sign-In is enabled) |

---

## 3. Step-by-Step Free Deployment

### Step 1 — MongoDB Atlas M0 (Free, Permanent)
1. Confirm your **M0 Free** cluster is active (no expiration).
2. Under **Network Access**, allow Render's outbound egress IPs (or `0.0.0.0/0` with strong unique credentials).
3. Copy the SRV connection string into Render's `MONGODB_URI`.

### Step 2 — CV Microservice (Hugging Face Spaces Free Docker)
1. Create a new **Space** → SDK: **Docker** → Hardware: **CPU basic (Free)** → Visibility: **Public or Private** (private needs HF token; public is fine if `CV_SERVICE_API_KEY` is enforced!).
2. Push the contents of `cv-service/` (`Dockerfile`, `requirements.txt`, `app/`).
3. In Space **Settings → Variables & Secrets**, add `CV_SERVICE_API_KEY` (Secret) and `PORT=7860` (Variable).
4. Verify `GET https://<user>-gwanglab-cv.hf.space/health` returns `200`.

### Step 3 — Backend API (Render Free Web Service via `render.yaml`)
1. Push your clean release branch to GitHub (`main` or release branch).
2. In **Render Dashboard → New → Blueprint**, connect the repo and select `render.yaml` (`plan: free`).
3. Fill in every `sync: false` secret (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CV_SERVICE_URL`, `CV_SERVICE_API_KEY`, `CORS_ORIGINS`).
4. Verify `GET https://<backend>.onrender.com/api/health` returns `200` (`{"status":"ok","service":"gwanglab-backend",...}`).

### Step 4 — Web Frontend (Vercel Hobby Free)
`mobile/vercel.json` is already configured with `npx expo export -p web`, `outputDirectory: "dist"`, and SPA rewrites so `/profile`, `/check-in`, `/ingredients`, `/products`, and `/scan-results/[id]` never `404` on reload.
1. Set `EXPO_PUBLIC_API_URL=https://<backend>.onrender.com/api` in **Vercel Project Settings → Environment Variables** (or during `vercel` link).
2. Deploy:
   ```powershell
   cd D:\GwangLab\GwangLab\mobile
   vercel --prod
   ```
3. Add the resulting `https://<project>.vercel.app` origin to backend `CORS_ORIGINS` in Render and redeploy/restart.

*(Netlify alternative: upload/connect `mobile/` with build command `npx expo export -p web` and publish directory `dist` — `mobile/public/_redirects` handles SPA fallback automatically.)*

### Step 5 — Native Mobile App (EAS Free Tier)
```powershell
cd D:\GwangLab\GwangLab\mobile
eas build -p android --profile preview     # Installable APK
```
Set `EXPO_PUBLIC_API_URL=https://<backend>.onrender.com/api` in EAS environment (`eas env:create`) before building.

---

## 4. Free-Tier Caveats
- **Cold starts:** Render Free sleeps after 15 minutes idle (~30–60s wake time). The app's `profile.tsx` offline banner + **Retry** button handles wake-ups cleanly without request loops. *(Optional: ping `/api/health` every 14 min from a free uptime monitor like UptimeRobot if you want it kept warm during demos.)*
- **MongoDB M0 limit:** 512 MB total storage. Because PFPs are resized client-side to `256×256` JPEG (~10–30 KB each) and scan photos stay opt-in only, thousands of accounts fit comfortably on M0.
- **No paid Render Private Service required:** Running `cv-service` on Hugging Face Spaces Free Docker avoids Render's paid `pserv` plan while giving 16 GB RAM for MediaPipe.

---

## 5. Live Verification Checklist
- [ ] `GET https://<backend>/api/health` → `200`
- [ ] `GET https://<cv-space>/health` → `200` (`modelLoaded: true`)
- [ ] Hard-refresh `<web>/profile`, `<web>/check-in`, `<web>/ingredients`, `<web>/products` → `200` (zero `404`)
- [ ] Sign up / log in / refresh browser / log out & back in → session + `skinType` + `currentRoutine` + `planManagement` persist
- [ ] Upload PFP (JPG/PNG/WebP) → refresh browser → PFP persists; replace & remove work cleanly
- [ ] Run face scan (valid portrait succeeds; blank/blurry rejected)
- [ ] Log AM/PM routine step + skip/reaction feedback + submit check-in + apply adaptive adjustment
- [ ] Open Ingredients (30 items) & Curated Products (22 items) → hover/open previews + real skin-fit evaluations + product→ingredient link
- [ ] DevTools console shows zero `validateDOMNesting`, `props.pointerEvents`, `shadow*`, or `useNativeDriver` warnings
