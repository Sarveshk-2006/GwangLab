# GwangLab CV Service — Phase 4 MediaPipe PoC

Isolated **Python 3.12** FastAPI microservice for MediaPipe Face Landmarker (478-point output: 468 canonical face mesh + 10 iris points), facial zone polygon masks, and deterministic quality/head-pose gating.

> **PoC Scope:** Cosmetic landmark & quality pipeline only — no skin scoring, no database connections, no Gemini calls, and zero disk writes of uploaded images.

## 1. Setup (Python 3.12 venv)

```powershell
# Use Python 3.12 explicitly (not Python 3.14)
& "C:\Users\Sarvesh Kulkarni\AppData\Local\Programs\Python\Python312\python.exe" -m venv cv-service\.venv
cv-service\.venv\Scripts\python.exe -m pip install --upgrade pip
cv-service\.venv\Scripts\python.exe -m pip install -r cv-service\requirements.txt
```

## 2. Official Model Asset

Download Google's official MediaPipe `face_landmarker.task` (float16) bundle into `cv-service/models/` (gitignored):

- **URL:** `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
- **Expected size:** `3,758,596` bytes (~3.58 MB)
- **Verified SHA-256:** `64184E229B263107BC2B804C6625DB1341FF2BB731874B0BCC2FE6544E0BC9FF`

```powershell
Invoke-WebRequest `
  -Uri "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" `
  -OutFile "cv-service\models\face_landmarker.task" -UseBasicParsing
Get-FileHash "cv-service\models\face_landmarker.task" -Algorithm SHA256
```

## 3. Run the FastAPI Server

```powershell
cd cv-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Endpoints:
- `GET /health` — MediaPipe/OpenCV versions, `algorithmVersion` (`kglow-mp478-lab-v2.0.0`), model load status, expected min landmarks (`468`), SHA-256 prefix (always unauthenticated; leaks no secrets).
- `POST /v1/validate-and-extract` — quality & landmark gate only; multipart `file` upload (`image/jpeg`, `image/png`, `image/webp`, max `10 MB`); returns `landmarkCount`, `quality`, `confidence`, `zones`, `tZone`, `uZone`, `processingMs`.
- `POST /v1/analyze` — full Phase 6 pipeline (`kglow-mp478-lab-v2.0.0`). On failed quality (`passed=False` or `<40 px` core zone), returns HTTP `200` with `analysisStatus: "rejected_quality"` and `null` scores/heatmaps. On success, returns `analysisStatus: "completed"`, `overallScore`, 5 skin-tone-fair CIE `L*a*b*` `metrics`, `scoringWeights`, `zones`, `tZone`, `uZone`, `heatmapGrid` (`12×12`, `0..1`), `heatmapFaceMask`, `faceOvalPolygon`, `zonePolygons`, `landmarksSummary`, `observations`, and cosmetic `disclaimer`. See [`documentation/SKIN_ANALYSIS_FORMULAS.md`](../documentation/SKIN_ANALYSIS_FORMULAS.md).
- `POST /analyze/poc` — legacy PoC inspection endpoint (`validate-and-extract` + `note`).

### Optional Internal Authentication
Set `CV_SERVICE_API_KEY` to require matching `X-CV-Service-Key` header (constant-time `hmac.compare_digest`) on `/v1/validate-and-extract` and `/analyze/poc`. When unset (local loopback dev), requests are accepted without a key.

### Configurable Quality Thresholds (Env Vars)
| Variable | Default | Purpose |
|---|---|---|
| `CV_DARK_GRAY_THRESHOLD` | `45.0` | Hard fail `TOO_DARK` below this `faceOval` mean grayscale |
| `CV_BRIGHT_GRAY_THRESHOLD` | `230.0` | Hard fail `TOO_BRIGHT` above this mean grayscale |
| `CV_OVEREXPOSED_RATIO_MAX` | `0.18` | Hard fail `TOO_BRIGHT` if ≥245 px fraction exceeds this |
| `CV_BLUR_LAPLACIAN_THRESHOLD` | `55.0` | Hard fail `BLURRY` below this Laplacian variance |
| `CV_MIN_FACE_HEIGHT_RATIO` | `0.20` | Hard fail `FACE_TOO_SMALL` below this face-height/frame-height ratio |
| `CV_MAX_ABS_YAW` / `CV_MAX_ABS_PITCH` / `CV_MAX_ABS_ROLL` | `22.0` / `20.0` / `18.0` | Hard fail `WRONG_ORIENTATION` |
| `CV_SOFT_YAW_WARN` | `12.0` | Non-blocking warning `MILD_HEAD_TURN` when `12° < |yaw| ≤ 22°` |

### Confidence Score Formula (`app/confidence.py`)
Equal-weighted (`0.25` each) normalized deterministic blend mapped to `0..100`:
- `sharpness` (`0.25`): ramps `0 → 0.5` up to `CV_BLUR_LAPLACIAN_THRESHOLD`, `0.5 → 1.0` up to `max(3.5×threshold, 140)`.
- `lighting` (`0.25`): `0.7 × brightnessMidtone` (ideal `105..190`) + `0.3 × (1 - overexposedRatio / max)`.
- `headPose` (`0.25`): `0.5 × min(yaw_s, pitch_s, roll_s) + 0.5 × mean(...)`.
- `symmetry` (`0.25`): `0.7 × (min(L,R) / max(L,R)) + 0.3 × faceHeightCoverage`.
- Levels: `high` (`≥ 80`), `medium` (`55..79`), `low` (`< 55`). Failed quality (`passed=False`) caps `score ≤ 40` and forces `level="low"`. A `MILD_HEAD_TURN` warning or cheek visibility ratio `< 60%` caps `score ≤ 79` (`"medium"`).

## 4. Verification

```powershell
# Test A: automated synthetic quality & HTTP endpoint checks
cv-service\.venv\Scripts\python.exe cv-service\scripts\verify_poc.py

# Confidence engine & API-key unit tests
cv-service\.venv\Scripts\python.exe cv-service\scripts\test_confidence.py

# Test B: run on your own local portrait (saves overlay to gitignored cv-service/tmp_output/)
cv-service\.venv\Scripts\python.exe cv-service\scripts\verify_poc.py --image "C:\path\to\portrait.jpg"
```

## Zone Grouping (Standard K-Beauty Convention)
- **`tZone`:** `["forehead", "nose", "chin"]` (`chin` is also returned individually)
- **`uZone`:** `["leftCheek", "rightCheek"]`
- **Under-Eye:** `underEyeLeft`, `underEyeRight` *(subject-anatomical left/right)*
- **Excluded interiors:** `leftEye`, `rightEye`, `lips` are masked out of `faceOval` and every zone mask.

## Runtime & Packaging Notes
- **Confirmed `landmarkCount`:** `478` (468 canonical face mesh + 10 iris points) — verified on `hero-analysis-portrait.jpg` and `hero-scan-portrait.jpg`.
- **EXIF orientation:** Both `POST /analyze/poc` and `verify_poc.py --image` decode uploads in memory through `PIL.ImageOps.exif_transpose()` (`pillow==13.0.0`).
- **Headless Linux / Docker (Phase 11 note):** `mediapipe==1.5.0` transitively pulls `opencv-contrib-python==5.1.0.95` alongside `opencv-python-headless==5.1.0.95`. Both work cleanly on Windows, but dual `cv2` wheels in Linux containers can cause `libGL` or import-shadowing issues; deduplicate/install system libs carefully when Dockerizing.

