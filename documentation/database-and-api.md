# GwangLab Database & API Documentation

## 1. MongoDB Atlas Collections (`gwanglab` — 14 Mongoose Collections)

1. **`users`**: `name`, `email` (unique), `passwordHash`, `googleId`, `tokenVersion` (default `0`, incremented on logout/password reset/change for server-side JWT revocation), `termsAcceptedAt`, `favoriteIngredients` (`ObjectId[]` ref `Ingredient`).
2. **`skin_profiles`**: `userId` (unique), `ageRange`, `skinType`, `concerns`, `sensitivities`, `currentRoutine`, `goals`, `budget`, `routineComplexity`, `onboardingCompleted`.
3. **`consent_records`**: Timestamped audit trail (`userId`, `consentType`: `camera_processing` | `photo_retention` | `ai_disclosure` | `terms`, `granted`, `version`).
4. **`reset_tokens`**: Single-use SHA-256 hashed password reset tokens with 15-minute MongoDB TTL expiry index.
5. **`skin_scans`**:
   - Core: `userId`, `algorithmVersion` (`kglow-mp478-lab-v2.0.0` for v2), `analysisStatus` (`completed` | `rejected_quality` | `failed`), `captureSource` (`camera` | `upload`), `lightingNote`, `overallScore`, `strongestMetric`, `weakestMetric`, `observations`.
   - Privacy: `photoRetained` (default `false`), optional `photoDataUrl` & `thumbnailDataUrl` (validated via `DATA_URL_RE` and dropped unless `retainPhoto === true`).
   - v2 CV metadata: `imageQuality` (`passed`, `issues[]`, `brightness`, `overexposedRatio`, `laplacianVariance`, `faceCount`, `yawDeg`, `pitchDeg`, `rollDeg`), `confidence` (`score`, `level`, `reasons[]`), `heatmapGrid` (`rows`, `cols`, `oiliness`, `redness`, `texture`, `hydration` in `0..1`), `heatmapFaceMask` (`144` `0`/`1` ints), `faceOvalPolygon`, `zonePolygons`, `landmarksSummary`, `scoringWeights`, `disclaimer`.
6. **`skin_metrics`**: `scanId`, `userId`, `luminosity`, `hydrationSebumBalance`, `poreTexture`, `toneEvenness`, `barrierRedness`, `overallScore` (`0–100`).
7. **`zone_analysis`**: `scanId`, `userId`, `zones[]` covering standard K-Beauty `tZone` (`forehead, nose, chin`), `uZone` (`leftCheek, rightCheek`), combined `underEye`, plus individual `forehead`, `nose`, `leftCheek`, `rightCheek`, `chin`, `underEyeLeft`, `underEyeRight`. Includes `pixelCount`, CIE `meanL`/`meanA`/`meanB`, 5 metric scores, qualitative `levels` (`oiliness`/`redness`/`texture`/`dehydration`), and `summary`.
8. **`skin_routines`**: `userId`, `period` (`AM` | `PM`), `name`, `rationale`, `steps[]`, `generatedBy` (`ai` | `custom`), `aiSource` (`gemini` | `fallback` | `custom`), `fallbackUsed` (boolean, default `false`), `isActive`. Setting `isActive: true` deactivates sibling routines for the same `(userId, period)`.
9. **`routine_logs`**: `userId`, `routineId`, `period`, `dateKey` (`YYYY-MM-DD`, validated ±1 day of UTC to support local timezones), `completedSteps[]`, `totalSteps`, `completedAll`. Unique index on `(userId, routineId, dateKey)`. Deleting a routine removes its orphaned logs.
10. **`ingredients`**: Curated K-beauty ingredient library (`slug` unique, `name`, `koreanName`, `category`, `benefits`, `suitableFor`, `cautions`, `description`, `howToUse`, `pairWellWith`, `avoidWith`, `concentrationNote`).
11. **`products`**: Curated K-beauty catalogue (`slug` unique, `name`, `brand`, `category`, `keyIngredients`, `skinTypes`, `concerns`, `description`, `howToUse`, `size`, optional `price`/`currency`, `priceVerified` default `false`, `source`, `verificationDate`). Seeded items keep `priceVerified: false` with no fabricated prices.
12. **`chat_history`**: `userId`, `role` (`user` | `assistant`), `content`, `contextUsed` (`hasProfile`, `hasLatestScan`, `hasRoutines`).
13. **`wishlists`**: User-saved product wishlist references (`userId`, `productId`).
14. **`notification_preferences`**: `userId` (unique), `amEnabled`, `amTime`, `pmEnabled`, `pmTime`, `completionNudgeEnabled`, `weeklySummaryEnabled`, `weeklySummaryDay`.

---

## 2. Express REST API (`/api`)

All protected routes require `Authorization: Bearer <JWT>` and verify `user.tokenVersion === payload.tv` (returns `401` otherwise). CORS uses an explicit `CORS_ORIGINS` allowlist (origin-less native requests allowed). Default JSON limit is `1mb`; `/api/scans` uses a scoped `4mb` limit.

| Prefix | Method & Path | Auth / Limiter | Notes |
|---|---|---|---|
| `/api/health` | `GET /api/health` | Public / `generalLimiter` | Health probe (`{ status, service, timestamp }`) + Helmet headers |
| `/api/auth` | `GET /config` | Public | Returns `{ googleEnabled, googleClientId }` |
| `/api/auth` | `POST /register`, `POST /login`, `POST /google` | Public / `authLimiter` | Issues JWT containing `tv: tokenVersion` |
| `/api/auth` | `POST /forgot-password`, `POST /reset-password` | Public / `authLimiter` | SHA-256 single-use reset tokens; `devResetCode` returned **only** when `NODE_ENV=development && ALLOW_DEV_RESET_CODE=true` |
| `/api/auth` | `POST /change-password` | Auth / `authLimiter` | Increments `tokenVersion` and returns refreshed `{ message, token }` |
| `/api/auth` | `POST /logout` | Auth | Increments `tokenVersion` (revokes active JWTs) |
| `/api/auth` | `GET /me` | Auth | Current user + `skinProfile` |
| `/api/users` | `GET/PUT /profile`, `GET/POST /consent`, `GET /export`, `DELETE /account` | Auth | Account details, consent log, JSON export, cascading account deletion |
| `/api/skin-profile` | `GET/POST/PUT /` | Auth | Skin profile read/upsert |
| `/api/scans` | `GET /cv-status` | Auth | Returns `{ available: boolean }` from `cv-service /health` |
| `/api/scans` | `POST /validate` | Auth / `scanLimiter` | Transient pre-capture quality & landmark gate (`<= 3 MB` decoded); persists nothing |
| `/api/scans` | `POST /analyze` | Auth / `scanLimiter` | Server-authoritative v2 scoring; returns **`422 QUALITY_CHECK_FAILED`** on bad image (saves nothing), **`503 CV_SERVICE_UNAVAILABLE`** if CV offline, **`201`** with full v2 payload on pass |
| `/api/scans` | `POST /` *(deprecated)* | Auth | Legacy client-scored ingestion kept for backward compatibility only |
| `/api/scans` | `GET /`, `GET /:id`, `GET /:id/report`, `DELETE /:id/photo`, `DELETE /:id`, `DELETE /` | Auth | Owner-scoped reads, JSON report export, photo-only wipe, single/all deletion |
| `/api/routines` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` | Auth | `scanId` ownership verified (`404`); `DELETE` cascades `RoutineLog` cleanup |
| `/api/routines` | `POST /generate` | Auth / `aiLimiter` | Generates AM/PM routines via Gemini (or deterministic fallback); returns `{ routines\|generated, aiSource, fallbackUsed, disclaimer }` |
| `/api/routine-logs` | `POST /`, `POST /undo` | Auth | Accepts local `dateKey` (`YYYY-MM-DD`, ±1 day UTC); verifies routine ownership |
| `/api/routine-logs` | `GET /` | Auth | Optional `?from=&to=`; returns full history when omitted |
| `/api/routine-logs` | `GET /progress` | Auth | Accepts `?todayDateKey=YYYY-MM-DD`; returns `{ streak, weekly, totalLoggedDays, calendar }` |
| `/api/ai` | `POST /chat`, `GET/DELETE /chat/history` | Auth / `aiLimiter` (`POST`) | Medical redirect + Gemini retry/fallback; preserves `{ userMessage, assistantMessage }` + adds `{ reply, aiSource, fallbackUsed, disclaimer }` |
| `/api/ai` | `POST /generate-routine` | Auth / `aiLimiter` | Optional owned `scanId`; returns `{ generated, aiSource, fallbackUsed, disclaimer }` |
| `/api/ai` | `POST /ingredient-explanation` | Auth / `aiLimiter` | `ingredientId` (`404` if missing) OR free-text `ingredientName` (works even if unseeded); returns `{ ingredientName, explanation, aiSource, fallbackUsed, disclaimer }` |
| `/api/ingredients` | `GET /`, `GET /favorites`, `GET /:id`, `POST /:id/favorite` | Auth | Escaped `$regex` search; ObjectId validation |
| `/api/products` | `GET /`, `GET /wishlist`, `GET /:id`, `POST/DELETE /wishlist/:productId` | Auth | Escaped `$regex` search; ObjectId validation |
| `/api/notifications` | `GET/PUT /preferences` | Auth | Stores AM/PM times & 4 reminder toggles |

---

## 3. Internal `cv-service` Contract (Private Network, Port `8001`)

When `CV_SERVICE_API_KEY` is non-empty, `POST` routes require header `X-CV-Service-Key` validated via `hmac.compare_digest` (`401` on mismatch). `GET /health` remains accessible for container health checks.

- `GET /health` → `{ status, mediapipeVersion, opencvVersion, modelLoaded, expectedMinLandmarks, modelSha256Prefix }`
- `POST /analyze/poc` *(PoC debug)* → multipart `file` (`image/jpeg|png|webp`, max `10 MB`)
- `POST /v1/validate-and-extract` → `{ landmarkCount, quality, confidence, zones, tZone, uZone, processingMs }`
- `POST /v1/analyze` → Returns `analysisStatus: "rejected_quality"` (null scores/heatmaps) OR `analysisStatus: "completed"` with `algorithmVersion`, `overallScore`, `metrics`, `strongestMetric`, `weakestMetric`, `scoringWeights`, `zones`, `tZone`, `uZone`, `heatmapGrid` (`12×12` floats `0..1`), `heatmapFaceMask` (`144` `0`/`1` ints), `faceOvalPolygon`, `zonePolygons`, `landmarksSummary`, `observations`, `processingMs`, `disclaimer`.
