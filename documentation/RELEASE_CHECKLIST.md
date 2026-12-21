# GwangLab Release Checklist & Post-MVP Backlog

## 1. Branch Chain (Untouched `main`)
1. `feat/phase2-baseline` (`7fc1d3b`) — `.gitignore`, locked `npm ci`, `documentation/DECISIONS.md`
2. `feat/phase3-backend-hardening` (`88be347`) — ESLint 9, lazy `env.ts`, `validation.ts`, `tokenVersion`, route/IDOR hardening
3. `feat/phase4-mediapipe-poc` (`a655cfb`) — Python 3.12 MediaPipe 478-landmark PoC, fixed `chin` polygon
4. `feat/phase5-cv-bridge-quality-gate` (`0352481`) — Configurable quality gate, confidence cap, Express CV bridge
5. `feat/phase6-cv-scoring-heatmaps` (`74fc069`) — D65 CIE `L*a*b*` scoring (`kglow-mp478-lab-v2.0.0`), polygon heatmaps, `/api/scans/analyze`
6. `feat/phase7-gemini-hardening` (`10b1b21`) — Allowlisted AI context, delimiter sanitizer, retries/timeouts, synonym sensitivity guard, fallbacks
7. `feat/phase8a-mobile-cv-and-fixes` (`f1d0c8f`) — Mobile CV v2 scanner (no bypass), masked heatmaps, token refresh, local `dateKey`
8. `feat/phase8b-mobile-completion` (`fb72a0c`) — Splash handoff, onboarding edit pre-fill, `RoutineCalendar`, product matching, dead-code cleanup
9. `feat/phase9-pdf-and-notifications` (`2e8ebe6`) — Escaped PDF builder + SVG radar, SDK 52 Expo notifications scheduler
10. `feat/phase10-qa-security-calibration` (`cb18176`) — Ephemeral HTTP security suite (`43/43` backend), 20-criterion tracker, audit triage
11. `feat/phase11-deployment-and-docs` *(current, uncommitted)* — Docker/Compose/EAS templates + aligned documentation

---

## 2. Four Mandatory Pre-Merge Gates (Manual User Actions)
- [ ] **1. Credential Rotation & Live `.env` Verification:** Rotate MongoDB Atlas password, both Gemini API keys exposed in `GwangLab.pdf` p. 5, and generate a fresh random `JWT_SECRET`. Create local `backend/.env`, `cv-service/.env`, and `mobile/.env`, run `npm run seed`, and execute live E2E checks (register/login, cross-user `404` isolation, `retainPhoto: false` check, live Gemini response, account deletion).
- [ ] **2. Offline Backup:** Confirm a clean offline backup copy exists outside `D:\GwangLab\GwangLab`.
- [ ] **3. Negative-Photo Threshold Calibration:** Run `cv-service/scripts/verify_poc.py --image` on local `dim`, `bright`, `tilted >22°`, `two_faces`, `blurry`, `phone_exif`, and varied skin-tone portraits (outside the repo); fill out [ACCEPTANCE_CRITERIA_TRACKER.md](ACCEPTANCE_CRITERIA_TRACKER.md).
- [ ] **4. Expo Go Real-Device QA:** Complete the real-device checklist in [ACCEPTANCE_CRITERIA_TRACKER.md](ACCEPTANCE_CRITERIA_TRACKER.md) (camera, PNG/HEIC gallery, `"Full Photo"` alignment, front-camera mirroring, PDF share sheet, Android 13+ notifications, logout cancellation).

---

## 3. Merge Steps (Only After All 4 Gates Pass)
```powershell
cd D:\GwangLab\GwangLab
git checkout main
git merge --no-ff feat/phase11-deployment-and-docs -m "release: GwangLab v1.0 mobile, Express API, and MediaPipe CV service"
# Tag and push only when ready:
# git tag -a v1.0.0 -m "GwangLab v1.0.0"
# git push origin main --tags
```

---

## 4. Post-MVP Backlog
- **Planned major dependency upgrades** (isolated branch + regression tests): `mongoose@9`, `nodemailer@10`, `zod@4`, and Expo SDK upgrade (verify against official Expo release docs — do **not** trust misaligned `npm audit` major jump hints blindly).
- **Container & cloud build smoke tests:** Build/test `cv-service/Dockerfile` (verify `opencv-contrib-python` vs `opencv-python-headless` import on Debian slim), `backend/Dockerfile`, `docker-compose.example.yml`, and `mobile/eas.json` preview APK.
- **Native Google Sign-In:** Add native OAuth client IDs (`@react-native-google-signin/google-signin` or Expo AuthSession native redirect) if desired beyond web-only OAuth.
- **Heatmap grid density tuning:** Consider increasing `GRID_SIZE` from `12` to `18–20` in `cv-service/app/heatmaps.py` if wide selfies feel coarse on real devices.
- **Multi-device auth scaling:** Move from single `tokenVersion` integer to per-device refresh tokens / Redis session store if fine-grained device revocation is needed.
- **Media storage scaling:** Migrate opt-in retained `photoDataUrl` blobs from MongoDB documents to S3/R2/GridFS if retention volume grows.
- **Calendar query scaling:** Add month-scoped `?from=&to=` fetching to `RoutineCalendar` for multi-year logging histories.
- **Minor dev log polish:** Optionally mask/omit `${email}` in `backend/src/services/emailService.ts:33` (`ALLOW_DEV_RESET_CODE=true` dev-only log).
- **Production email & catalog verification:** Configure verified SMTP delivery for password resets and replace `priceVerified: false` catalog placeholders with verified retailer pricing & affiliate sources if commercialized.

