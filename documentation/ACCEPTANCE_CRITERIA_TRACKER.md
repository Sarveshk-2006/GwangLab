# GwangLab — Acceptance Criteria Tracker, QA Checklist & Security Triage

> Branch: `feat/phase10-qa-security-calibration` (uncommitted)
> Live `.env` status: `backend/.env` = **absent**, `mobile/.env` = **absent** (all MongoDB Atlas CRUD, multi-user Atlas isolation, and live Gemini checks are honestly marked `Needs Live .env` until rotated credentials are placed locally).

---

## 1. Twenty Acceptance Criteria Tracker (`GwangLab.pdf` pp. 37–38)

Status legend:
- **Unit-Tested**: Verified via automated unit/offline tests (no live DB/device required).
- **E2E Verified**: Verified against real `cv-service` MediaPipe model or ephemeral Express HTTP server.
- **Needs Live .env**: Code implemented and unit-tested; awaits local rotated `backend/.env` (MongoDB Atlas + Gemini).
- **Needs Device QA**: Code implemented and typechecked/unit-tested; awaits real iOS/Android Expo Go device test.

| # | Criterion | Primary Files / Endpoints | Automated Evidence | Status | Remaining Verification |
|---|---|---|---|---|---|
| 1 | Register / Login / Logout & session persistence | `backend/src/routes/auth.ts`, `mobile/app/auth/*.tsx`, `mobile/src/context/AuthContext.tsx` | `app.security.test.ts` (`401` on `/api/auth/me`) | Needs Live .env | Live register, duplicate `409`, login, token revocation on logout |
| 2 | Skin Profile onboarding & editing persists | `backend/src/routes/skinProfile.ts`, `mobile/app/onboarding.tsx`, `mobile/app/(tabs)/profile.tsx` | `mobile` `tsc` + pre-fill logic verified | Needs Live .env | Live onboarding save, reload, and edit round-trip |
| 3 | Auth-gated protected endpoints & user data isolation | `backend/src/middleware/auth.ts`, `backend/src/app.ts`, `backend/src/routes/*.ts` | `app.security.test.ts` (15 protected routes return `401`) | E2E Verified (unauth) / Needs Live .env (multi-user) | Register User A & B on Atlas and confirm `404` on cross-user scan/routine access |
| 4 | Camera capture & gallery upload (JPG/PNG/HEIC) | `mobile/app/(tabs)/scan.tsx` (`expo-camera`, `expo-image-picker`, `expo-image-manipulator`) | `SaveFormat.JPEG` enforced on all 4 manipulations | Needs Device QA | Test real camera capture + PNG/HEIC gallery picks on Android/iOS |
| 5 | Quality gate rejects blurry/dark/bright/tilted/multi-face shots (no bypass) | `cv-service/app/quality.py`, `backend/src/routes/scans.ts` (`/validate`, `/analyze`), `mobile/app/(tabs)/scan.tsx` | `verify_poc.py` (Test A + 2 portraits), `test_scoring.py`, 0 `"Analyse Anyway"` hits | E2E Verified (CV) / Needs Device QA | Test real dim, backlit, turned `>22°`, 2-face, and phone EXIF photos |
| 6 | Verified MediaPipe 478-landmark T-zone / U-zone / under-eye extraction | `cv-service/app/zones.py`, `cv-service/app/main.py` | `verify_poc.py` (`landmarkCount = 478`, clean `chin` polygon) | E2E Verified | Confirm front-camera mirroring vs. anatomical left/right on phone |
| 7 | Deterministic skin-tone-fair D65 CIE `L*a*b*` 5 metrics & Glass Skin score | `cv-service/app/scoring.py` (`kglow-mp478-lab-v2.0.0`) | `test_scoring.py` (`6/6` passed, 0 `Math.random` hits) | E2E Verified | Validate varied skin tones using real photos in calibration table below |
| 8 | Transparent capture confidence score & cap on mild turn/asymmetry | `cv-service/app/confidence.py`, `mobile/app/scan-results/[id].tsx` | `test_confidence.py` (`4/4`), `hero-analysis`=`94 high`, `hero-scan`=`79 medium` | E2E Verified (CV) / Needs Device QA | Visually inspect confidence badge, charts, and `"Full Photo"` layout on a real device |
| 9 | Polygon-masked `12×12` spatial heatmaps (no background/eye/lip bleed) | `cv-service/app/heatmaps.py`, `mobile/src/components/Charts.tsx` | `test_scoring.py` + `Charts.tsx` `Face Map` / `Full Photo` aspect scaling | E2E Verified (CV) / Needs Device QA | Confirm `"Full Photo"` overlay alignment on real portrait selfie |
| 10 | Photo privacy default (`retainPhoto = false` discards raw photo) | `backend/src/routes/scans.ts`, `mobile/app/(tabs)/scan.tsx` | `scans.ts` drops `photoDataUrl` unless `retainPhoto === true`; `DATA_URL_RE` validated | Unit-Tested / Needs Live .env | Confirm MongoDB `skin_scans` doc has no `photoDataUrl` when toggle is off |
| 11 | Gemini AI strictly backend-only with retries, timeouts & deterministic fallbacks | `backend/src/services/geminiService.ts`, `aiFallbackService.ts`, `contextService.ts` | `geminiService.test.ts` + `aiFallbackService.test.ts` + `contextService.test.ts` (23 tests) + live `gemini-3.5-flash-lite` E2E | E2E Verified | Routine, chat, and ingredient explanation verified live (`aiSource: "gemini"`, `fallbackUsed: false`) |
| 12 | Sensitivity synonym filtering (never leaks conflicting actives) | `backend/src/services/aiFallbackService.ts`, `mobile/src/utils/productMatching.ts` | `aiFallbackService.test.ts`, `geminiService.test.ts`, `productMatching.test.ts` | Unit-Tested | Test end-to-end routine generation with `Vitamin C` / `Retinoids` sensitivity |
| 13 | Cosmetic-only framing & medical query dermatologist redirect | `backend/src/services/aiFallbackService.ts`, `geminiService.ts`, `mobile/src/utils/pdfReportHtml.ts` | 0 medical-claim hits; redirect tested without calling Gemini | Unit-Tested | Spot-check live Gemini chat replies |
| 14 | Personalized AM/PM routines, custom steps & active routine switching | `backend/src/routes/routines.ts`, `mobile/app/(tabs)/routine.tsx` | `backend` `tsc`/`lint`/`test`, fallback badge UI added | Needs Live .env | Generate, edit, switch, and delete routines on Atlas |
| 15 | Daily routine tracker, local `dateKey` streak & monthly calendar | `backend/src/routes/routineLogs.ts`, `mobile/src/utils/dateKey.ts`, `RoutineCalendar.tsx` | `dateKey.test.ts` (`2/2`), `routine.tsx` dynamic `getLocalDateKey()` | Unit-Tested / Needs Live .env | Log steps AM/PM and verify streak + calendar rendering |
| 16 | K-Beauty Ingredient Library & AI explanation (seeded + free-text) | `backend/src/routes/ingredients.ts`, `backend/src/routes/ai.ts`, `mobile/app/ingredients.tsx` | `ai.ts` `404` only on missing explicit `ingredientId`; fallback tested | Unit-Tested / Needs Live .env | Seed Atlas (`seedData.ts`), search, favourite, and ask AI |
| 17 | Curated Product catalogue, personalized matching & honest pricing | `backend/src/routes/products.ts`, `mobile/src/utils/productMatching.ts`, `products.tsx` | `productMatching.test.ts` (`3/3`), `"Price unverified — check retailer"` | Unit-Tested / Needs Live .env | Verify seed products, category chips, sort toggle & wishlist |
| 18 | Hardened PDF export (escaped HTML, SVG radar, zones, routines, ingredients) | `mobile/src/utils/pdfReportHtml.ts`, `mobile/src/utils/pdfReport.ts` | `pdfReportHtml.test.ts` (`3/3`), XSS neutralized, finite SVG radar | Unit-Tested / Needs Device QA | Export & open PDF via Android/iOS share sheet |
| 19 | Local notifications scheduler (all 4 kinds, permission guard, logout cancel) | `mobile/src/utils/notificationPlan.ts`, `notifications.ts`, `settings.tsx`, `AuthContext.tsx` | `notificationPlan.test.ts` (`3/3`), SDK 52 `DAILY`/`WEEKLY` (`1 = Sunday`) | Unit-Tested / Needs Device QA | Verify real delivery on Android 13+ / iOS & cancellation on logout |
| 20 | Security headers, CORS allowlist, payload caps, error handling & repo hygiene | `backend/src/app.ts`, `errorHandler.ts`, `.gitignore`, `documentation/DECISIONS.md` | `app.security.test.ts` (`5/5`), `errorHandler.test.ts` (`5/5`), 0 tracked secrets/artifacts | E2E Verified (HTTP) / Needs Live .env & Device QA | Test live UI/network failure paths + rotate PDF p. 5 credentials before placing `backend/.env` |

---

## 2. Manual Real-Device QA Checklist (Expo Go — Android / iOS)

- [ ] Point `mobile/.env` `EXPO_PUBLIC_API_URL` to your computer's LAN IP (`http://<LAN-IP>:5000/api`) and confirm `/api/health` is reachable from the phone.
- [ ] Cold launch app: confirm native splash hands off cleanly with no flicker or stuck spinner.
- [ ] Capture a well-lit front portrait via camera AND upload a PNG + HEIC image from the gallery.
- [ ] Verify quality rejection disables `"Analyze My Skin"` (no bypass) on dim, blurry, turned `>22°`, and 2-face photos.
- [ ] Complete a scan with `Save photo in scan history?` **OFF** (confirm no photo appears in history/results) and one with it **ON**.
- [ ] Toggle `"Face Map"` vs. `"Full Photo"` in Scan Results: confirm zero portrait stretching and check front-camera mirroring vs. `Left Cheek` / `Right Cheek` labels.
- [ ] Tap `"Export & Share PDF Report"`: confirm PDF renders radar chart, zone table, active routines, ingredients, and disclaimer cleanly in system viewer.
- [ ] Enable all 4 reminder toggles in Settings on Android 13+ / iOS: confirm permission prompt, scheduled count message, and cancellation upon logging out.
- [ ] Change password in Settings and confirm subsequent API requests stay signed in (refreshed JWT persisted).
- [ ] Test deleting a single scan, deleting scan history, exporting JSON data, and deleting a test account.

---

## 3. Negative-Photo & Threshold Calibration Table

> **Calibrated defaults applied (Step 4C):** `CV_MIN_FACE_HEIGHT_RATIO=0.20` (was hardcoded `0.25`) and `CV_BLUR_LAPLACIAN_THRESHOLD=55.0` (was `40.0`). `CV_DARK_GRAY_THRESHOLD=45.0` and `CV_MAX_ABS_YAW=22.0` kept unchanged.

Run locally with photos stored **outside** the repo:
```powershell
cv-service\.venv\Scripts\python.exe cv-service\scripts\verify_poc.py --image "C:\path\to\photo.jpg"
```

| Test Photo | Expected Outcome | Before (`fhr>=0.25`, `lap>=40`) | After (`fhr>=0.20`, `lap>=55`) | Key Metrics (`fhr` / `lap` / `bri` / `ovr` / `yaw`) |
|---|---|---|---|---|
| `good_indoor.jpeg` | Pass (`passed: true`) | `false` (`FACE_TOO_SMALL`, `conf=40 low`) | **`true`** (`[]`, `conf=80 high`) | `0.245` / `78.17` / `113.90` / `0.0` / `-1.74°` |
| `phone_exif.jpeg` | Pass upright (`passed: true`) | `true` (`[]`, `conf=83 high`) | **`true`** (`[]`, `conf=80 high`) | `0.291` / `72.72` / `98.10` / `0.0` / `3.05°` |
| `glasses_test.jpeg` | Pass (`passed: true`) | `true` (`[]`, `conf=71 medium`) | **`true`** (`[]`, `conf=68 medium`) | `0.251` / `85.18` / `123.13` / `0.0` / `8.40°` |
| `blur.jpeg` | `BLURRY` (`passed: false`) | `true` (`[]`, `conf=74 medium`) | **`false`** (`BLURRY`, `conf=40 low`) | `0.251` / `51.59` / `121.95` / `0.0001` / `4.69°` |
| `dim.jpeg` | `TOO_DARK` (`passed: false`) | `false` (`FACE_TOO_SMALL, TOO_DARK, BLURRY`, `40`) | **`false`** (`TOO_DARK, BLURRY`, `conf=40 low`) | `0.245` / `8.64` / `38.68` / `0.0` / `-1.73°` |
| `tilted_gt22.jpeg` | Reject head turn/blur (`passed: false`) | `false` (`MILD_HEAD_TURN, BLURRY`, `40`) | **`false`** (`MILD_HEAD_TURN, BLURRY`, `conf=40 low`) | `0.261` / `25.70` / `126.39` / `0.0001` / `17.41°` |
| `two_faces.jpeg` | `MULTIPLE_FACES` (`passed: false`) | `false` (`MULTIPLE_FACES`, `conf=40 low`) | **`false`** (`MULTIPLE_FACES`, `conf=40 low`) | `null` / `160.61` / `89.21` / `0.0011` / `null` (`2` faces) |
| `bright.jpeg` | Test overexposure / glare | `false` (`FACE_TOO_SMALL`, `conf=40 low`) | **`true`** (`[]`, `conf=87 high`) *(not clipped!)* | `0.227` / `168.37` / `124.60` / `0.0` / `-0.25°` |

> **Honest calibration note:** `bright.jpeg` had normal exposure (`brightness=124.6`, `overexposedRatio=0.0`), so testing a genuinely blown-out glare/backlight shot and a raw camera EXIF-rotated portrait remains an optional Step 5 real-device check.
>
> **In-memory `/v1/analyze` verification (after calibration):**
> - `good_indoor.jpeg`: `completed`, `overallScore=71` (`L=74, H/S=62, T=85, E=52, R=89`), `confidence=80 (high)`, `tZonePx=10952`, `uZonePx=5182`, `activeHeatmapCells=12`, `424.01 ms`.
> - `phone_exif.jpeg`: `completed`, `overallScore=66` (`L=60, H/S=67, T=81, E=43, R=80`), `confidence=80 (high)`, `tZonePx=13815`, `uZonePx=6690`, `activeHeatmapCells=15`, `510.20 ms`.

---

## 4. `npm audit --omit=dev` Triage Summary (Read-Only, Lockfiles Unchanged)

### Backend (`4` advisories: `2 high`, `2 critical`)
| Package | Severity | Classification | Risk & Non-Breaking Mitigation |
|---|---|---|---|
| `mongodb` / `mongoose` | Critical | **Runtime dependency** | SRV/OIDC/timeout driver advisories; fix requires `mongoose@9.x` (breaking). Mitigation: pin standard `mongodb+srv://` URI with Atlas TLS and no untrusted dynamic connection strings; plan controlled Mongoose upgrade post-launch. |
| `nodemailer` | High | **Runtime (only when SMTP enabled)** | SMTP parsing/addressparser advisories; fix requires `nodemailer@10.x` (breaking). Mitigation: app validates emails strictly with Zod, uses a fixed trusted SMTP host from env, and sends static server templates only. |
| `zod` | High | **Runtime dependency** | Memory exhaustion on oversized constrained collections; fix requires `zod@4.x` (breaking). Mitigation: Express enforces tight `1mb` global / `4mb` `/api/scans` payload caps + explicit `.max()` array/string bounds. |

### Mobile (`49` advisories: `41 moderate`, `7 high`, `1 critical`)
| Package | Severity | Classification | Risk & Non-Breaking Mitigation |
|---|---|---|---|
| `tar` | Critical | **CLI / build-time transitive** (`@expo/cli` / `cacache`) | Not bundled into iOS/Android app JS runtime. (`npm audit` suggests `expo@58.1.4` — treat as a misaligned/breaking transitive suggestion and check official Expo SDK docs before ever upgrading; keep `package-lock.json` untouched.) |
| `@expo/cli`, `cacache`, `@xmldom/xmldom`, `image-size`, `postcss` | High | **CLI / build-time transitive** | Dev/bundler tooling only; not shipped inside client runtime bundle. |
| `query-string` / `decode-uri-component` | High | **Runtime (low exposure)** | Parses URL query strings only; review/replace if accepting untrusted deep-link query payloads. |

> **Pre-live security reminders (manual user actions):**
> 1. Rotate MongoDB Atlas password, both Gemini API keys exposed in `GwangLab.pdf` p. 5, and generate a fresh random `JWT_SECRET`.
> 2. Keep an offline backup copy outside `D:\GwangLab\GwangLab`.
> 3. For Docker/Linux deployment in Phase 11, note `mediapipe==1.5.0` pulls `opencv-contrib-python` alongside `opencv-python-headless`.

