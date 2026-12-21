# GwangLab Architecture Decision Records (ADRs)

## ADR-001: Governing Specification
- **Status:** Accepted
- **Decision:** The Master Development Prompt (pp. 6–40) is the single source of truth for GwangLab's scope, architecture, and 21-screen mobile experience, superseding the earlier Vite/Supabase web synopsis (pp. 1–4). The official brand name is **GwangLab**.

## ADR-002: Database
- **Status:** Accepted
- **Decision:** **MongoDB Atlas** with **Mongoose** ODM (`backend/src/models/`) is the exclusive primary database. Supabase is not used.

## ADR-003: Technology Stack Lock
- **Status:** Accepted
- **Decision:** Lock the current production baseline stack:
  - **Mobile:** Expo SDK 52 (`~52.0.38`), React Native (`0.76.9`), TypeScript (`~5.3.3`), Expo Router (`~4.0.19`), `StyleSheet` with `mobile/src/theme/tokens.ts`, React Native SVG, Reanimated, Expo Camera/Image Picker/Notifications/SecureStore/Print.
  - **Backend:** Node.js + Express (`^4.21.2`) + TypeScript (`^5.8.2`) + Mongoose (`^8.12.1`) + Zod (`^3.24.2`).
  - **AI:** Google Gemini API (`@google/genai`, `GEMINI_MODEL` defaulting to `gemini-3.5-flash-lite`) strictly on the backend; no client-side Gemini SDK or keys.

## ADR-004: MediaPipe 468-Point CV Runtime
- **Status:** Accepted (PoC active on `feat/phase4-mediapipe-poc`)
- **Context:** The existing `mobile/src/engine/skinAnalysis.ts` uses hardcoded rectangular regions (`DEFAULT_REGIONS`) and static `landmarksSummary` coordinates with no landmark detector. The Phase 3 environment probe confirmed Python `3.12.10` is already installed locally alongside Python `3.13.7`/`3.14.0`, whereas no Android SDK or `adb` is installed on this machine.
- **Decision:** Adopt **Option A — Python 3.12 FastAPI + MediaPipe Face Landmarker + OpenCV microservice** (`cv-service/`) as the active CV runtime:
  - Uses `mediapipe.tasks.python.vision.FaceLandmarker` (MediaPipe `1.5.0`, where legacy `mp.solutions` is removed) with Google's official float16 `face_landmarker.task` bundle (SHA-256 `64184E229B263107BC2B804C6625DB1341FF2BB731874B0BCC2FE6544E0BC9FF`).
  - Uses standard K-Beauty zone grouping: `tZone` = `["forehead", "nose", "chin"]`, `uZone` = `["leftCheek", "rightCheek"]`, plus `underEyeLeft`, `underEyeRight`, and `chin` individually, with eyes and outer lips masked out.
  - **Screen 7 UX approach:** Throttled live guidance checks on camera capture + full landmark/zone polygon mesh overlay on the captured review and result views, keeping Expo Go workflow intact without requiring local Android SDK/native prebuilds.
- **Deferred Alternative:** Option B (Expo Dev Client custom native MediaPipe module) remains deferred until/unless offline on-device inference without a CV backend is required.

## ADR-005: Cosmetic-Only Framing
- **Status:** Accepted
- **Decision:** Standard RGB facial photos produce **cosmetic, image-based wellness indicators only** — never clinical measurements, medical diagnoses, or prescriptions. All scan UI, PDF reports, legal text, and Gemini system prompts must preserve this framing.

## ADR-006: Privacy Default for Captured Photos
- **Status:** Accepted
- **Decision:** `photoRetained` defaults to `false`. Raw/compressed photo data URLs (`photoDataUrl`, `thumbnailDataUrl`) are only persisted when the user explicitly opts in per scan (logged in `consent_records` with `consentType: 'photo_retention'`). Users may delete individual photos, individual scans, or all scan history at any time.

---

## Baseline Gaps Caught in Phase 2 Diagnostics

Executed on branch `feat/phase2-baseline` (Node `v22.20.0`, npm `11.6.3`, Python `3.14.0`):

1. **Backend ESLint 9 unconfigured & missing parser:** `npm run lint` failed (exit `2`) — no `eslint.config.(js|mjs|cjs)` exists, and `typescript-eslint` is **not** installed in `backend/package.json` (`@eslint/js` is only present transitively via `eslint@9.39.5`). Declare both `typescript-eslint` and `@eslint/js` in `devDependencies` before adding `backend/eslint.config.mjs`.
2. **Backend `npm test` silently runs 0 tests:** `package.json` executes `node --test dist/**/*.test.js`, which exited `0` with `# tests 0` because `dist/` is not pre-built.
3. **Backend unit test coupled to eager env validation:** Running `npx tsx --test src/services/geminiService.test.ts` failed (exit `1`) at `backend/src/config/env.ts:9` (`Missing required environment variable: MONGODB_URI`) because importing `geminiService.ts` eagerly loads `env.ts` and initializes `GoogleGenAI`.
4. **Undocumented mobile env var:** `EXPO_PUBLIC_GOOGLE_CLIENT_ID` is referenced in `mobile/src/context/AuthContext.tsx`, `mobile/app/auth/login.tsx`, and `mobile/app/auth/register.tsx`, but is missing from `mobile/.env.example`.
5. **Audit advisories (not modified in Phase 2):** `backend` `npm ci` reported 4 vulnerabilities (2 high, 2 critical) and `eslint@9.39.5` deprecation warning; `mobile` `npm ci` reported 48 vulnerabilities (40 moderate, 7 high, 1 critical) plus transitive deprecations (`glob`, `rimraf`, `tar`, `uuid`, `@xmldom/xmldom`).
6. **Passing baseline checks:** `backend` `npx tsc --noEmit` (exit `0`), `mobile` `npx tsc --noEmit` (exit `0`), `mobile` `npm test` (exit `0`, 4/4 passed), and `npx --yes expo-doctor` (exit `0`, 18/18 passed).

