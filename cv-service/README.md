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
- `GET /health` — MediaPipe/OpenCV versions, model load status, expected min landmarks (`468`), SHA-256 prefix.
- `POST /analyze/poc` — multipart `file` upload (`image/jpeg`, `image/png`, `image/webp`, max `10 MB`); returns `landmarkCount`, `quality`, `zones`, `tZone`, `uZone`, `processingMs`, `note`.

## 4. Verification

```powershell
# Test A: automated synthetic quality & HTTP endpoint checks
cv-service\.venv\Scripts\python.exe cv-service\scripts\verify_poc.py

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

