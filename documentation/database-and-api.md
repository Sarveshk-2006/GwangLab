# GwangLab Database & API Documentation

## MongoDB Atlas Collections (`gwanglab`)
- `users`: User accounts (`name`, `email`, `passwordHash`, `googleId`, `termsAcceptedAt`, `favoriteIngredients`).
- `skin_profiles`: Onboarding skin profile (`ageRange`, `skinType`, `concerns`, `sensitivities`, `currentRoutine`, `goals`, `budget`, `routineComplexity`, `onboardingCompleted`).
- `consent_records`: Timestamped consent audit trail (`camera_processing`, `photo_retention`, `ai_disclosure`, `terms`).
- `reset_tokens`: Single-use SHA-256 hashed password reset tokens with 15-minute TTL index.
- `skin_scans`: Scan metadata (`algorithmVersion`, `captureSource`, `lightingNote`, `photoRetained`, optional `photoDataUrl` & `thumbnailDataUrl`, `overallScore`, `strongestMetric`, `weakestMetric`, `observations`, `heatmapGrid`, `landmarksSummary`).
- `skin_metrics`: Five-axis Glass Skin scores (`luminosity`, `hydrationSebumBalance`, `poreTexture`, `toneEvenness`, `barrierRedness`).
- `zone_analysis`: Per-zone CIE L*a*b* means and scores (`tZone`, `uZone`, `underEye`, `forehead`, `nose`, `leftCheek`, `rightCheek`, `chin`).
- `skin_routines`: User AM/PM routines (`period`, `name`, `rationale`, `steps`, `generatedBy`, `isActive`).
- `routine_logs`: Daily step completion logs with unique index `(userId, routineId, dateKey)`.
- `ingredients`: Curated K-beauty ingredient library.
- `products`: Curated K-beauty product catalogue (`source`, `verificationDate`, `priceVerified`).
- `chat_history`: User and Gemini assistant messages.
- `wishlists`: User-saved product wishlist items.
- `notification_preferences`: AM/PM reminder times and notification toggles.

## REST API Endpoints (`/api`)
- `GET /api/health`: Service health check.
- `/api/auth`: `GET /config`, `POST /register`, `POST /login`, `POST /google`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /me`.
- `/api/users`: `GET/PUT /profile`, `GET/POST /consent`, `GET /export`, `DELETE /account`.
- `/api/skin-profile`: `GET/POST/PUT /`.
- `/api/scans`: `POST /`, `GET /`, `GET /:id`, `GET /:id/report`, `DELETE /:id/photo`, `DELETE /:id`, `DELETE /`.
- `/api/routines`: `GET /`, `POST /generate`, `POST /`, `PUT /:id`, `DELETE /:id`.
- `/api/routine-logs`: `POST /`, `POST /undo`, `GET /`, `GET /progress`.
- `/api/ai`: `POST /chat`, `GET/DELETE /chat/history`, `POST /generate-routine`, `POST /ingredient-explanation`.
- `/api/ingredients`: `GET /`, `GET /favorites`, `GET /:id`, `POST /:id/favorite`.
- `/api/products`: `GET /`, `GET /wishlist`, `GET /:id`, `POST/DELETE /wishlist/:productId`.
- `/api/notifications`: `GET/PUT /preferences`.
