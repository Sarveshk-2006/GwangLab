"""GwangLab Phase 6 MediaPipe Face Landmarker & CIE L*a*b* Scoring Service (FastAPI).

Processes uploaded images strictly in memory — zero disk persistence, zero DB, zero Gemini.
Optional internal authentication via `CV_SERVICE_API_KEY` (`X-CV-Service-Key` header).
"""

from __future__ import annotations

import hashlib
import hmac
import io
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Dict, Optional

import cv2
import mediapipe as mp
import numpy as np
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from PIL import Image, ImageOps

from app.confidence import compute_confidence
from app.heatmaps import build_landmarks_summary, generate_polygon_heatmaps
from app.quality import evaluate_quality
from app.scoring import (
    ALGORITHM_VERSION,
    DISCLAIMER,
    InsufficientPixelsError,
    analyze_skin_zones,
)
from app.zones import ZONE_GROUPS, extract_zone_masks

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "face_landmarker.task"
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB cap

_landmarker: Optional[mp_vision.FaceLandmarker] = None
_model_sha256_prefix: Optional[str] = None


def _compute_sha256_prefix(path: Path, length: int = 12) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()[:length]


def _verify_service_key(provided_key: Optional[str]) -> None:
    expected = os.getenv("CV_SERVICE_API_KEY", "").strip()
    if not expected:
        return
    if not provided_key or not hmac.compare_digest(provided_key, expected):
        raise HTTPException(status_code=401, detail="Invalid or missing CV service key.")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    global _landmarker, _model_sha256_prefix

    if not MODEL_PATH.is_file():
        raise RuntimeError(
            f"Missing model bundle at {MODEL_PATH}. See cv-service/README.md to download it."
        )

    _model_sha256_prefix = _compute_sha256_prefix(MODEL_PATH)
    options = mp_vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(MODEL_PATH)),
        running_mode=mp_vision.RunningMode.IMAGE,
        num_faces=3,
        output_facial_transformation_matrixes=True,
        output_face_blendshapes=False,
    )
    _landmarker = mp_vision.FaceLandmarker.create_from_options(options)
    try:
        yield
    finally:
        if _landmarker is not None:
            _landmarker.close()
            _landmarker = None


app = FastAPI(
    title="GwangLab CV Service (Phase 6)",
    version="2.0.0",
    lifespan=lifespan,
)


def decode_image_in_memory(raw_bytes: bytes) -> np.ndarray:
    """Decode JPEG/PNG/WebP bytes in memory with EXIF orientation normalization -> BGR array."""
    try:
        with Image.open(io.BytesIO(raw_bytes)) as pil_img:
            pil_img = ImageOps.exif_transpose(pil_img)
            rgb = pil_img.convert("RGB")
            rgb_arr = np.asarray(rgb, dtype=np.uint8)
            return cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2BGR)
    except Exception:
        arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if bgr is None:
            raise HTTPException(status_code=400, detail="Could not decode image bytes.")
        return bgr


async def _read_and_detect(file: UploadFile) -> Dict[str, Any]:
    if _landmarker is None:
        raise HTTPException(status_code=503, detail="FaceLandmarker model is not loaded.")

    content_type = (file.content_type or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported content type '{content_type}'. Allowed: image/jpeg, image/png, image/webp.",
        )

    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Upload exceeds {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
        )
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    t0 = time.perf_counter()
    image_bgr = decode_image_in_memory(raw_bytes)
    height, width = image_bgr.shape[:2]

    image_rgb = np.ascontiguousarray(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB))
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb)
    result = _landmarker.detect(mp_image)

    face_landmarks_list = result.face_landmarks or []
    transform_matrices = result.facial_transformation_matrixes or []

    landmark_count = 0
    face_oval_res = None
    zone_results = {}
    zone_pixel_counts: Dict[str, int] = {}
    zones_meta: Dict[str, Any] = {}
    t_zone_summary: Dict[str, Any] = {"members": ZONE_GROUPS["tZone"], "totalPixelCount": 0}
    u_zone_summary: Dict[str, Any] = {"members": ZONE_GROUPS["uZone"], "totalPixelCount": 0}

    if len(face_landmarks_list) == 1:
        landmarks = face_landmarks_list[0]
        landmark_count = len(landmarks)
        face_oval_res, zone_results, _ = extract_zone_masks(landmarks, width, height)

        zones_meta["faceOval"] = {
            "pixelCount": face_oval_res.pixel_count,
            "bbox": list(face_oval_res.bbox),
            "polygonNorm": face_oval_res.polygon_norm,
        }
        for name, zr in zone_results.items():
            zone_pixel_counts[name] = zr.pixel_count
            zones_meta[name] = {
                "pixelCount": zr.pixel_count,
                "bbox": list(zr.bbox),
                "polygonNorm": zr.polygon_norm,
            }

        t_zone_summary["totalPixelCount"] = sum(
            zone_results[m].pixel_count for m in ZONE_GROUPS["tZone"]
        )
        u_zone_summary["totalPixelCount"] = sum(
            zone_results[m].pixel_count for m in ZONE_GROUPS["uZone"]
        )
    elif len(face_landmarks_list) > 1:
        landmark_count = len(face_landmarks_list[0])

    quality = evaluate_quality(
        image_bgr=image_bgr,
        face_landmarks_list=face_landmarks_list,
        transform_matrices=transform_matrices,
        face_oval_mask=face_oval_res.mask if face_oval_res is not None else None,
        face_bbox=face_oval_res.bbox if face_oval_res is not None else None,
    )
    confidence = compute_confidence(quality, zone_pixel_counts)

    return {
        "t0": t0,
        "width": width,
        "height": height,
        "image_bgr": image_bgr,
        "face_landmarks_list": face_landmarks_list,
        "landmark_count": landmark_count,
        "face_oval_res": face_oval_res,
        "zone_results": zone_results,
        "zones_meta": zones_meta,
        "t_zone_summary": t_zone_summary,
        "u_zone_summary": u_zone_summary,
        "quality": quality,
        "confidence": confidence,
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok" if _landmarker is not None else "unavailable",
        "mediapipeVersion": mp.__version__,
        "opencvVersion": cv2.__version__,
        "algorithmVersion": ALGORITHM_VERSION,
        "modelLoaded": _landmarker is not None,
        "expectedMinLandmarks": 468,
        "modelSha256Prefix": _model_sha256_prefix,
    }


@app.post("/v1/validate-and-extract")
async def validate_and_extract(
    file: UploadFile = File(...),
    x_cv_service_key: Optional[str] = Header(default=None, alias="X-CV-Service-Key"),
) -> Dict[str, Any]:
    _verify_service_key(x_cv_service_key)
    ctx = await _read_and_detect(file)
    elapsed_ms = round((time.perf_counter() - ctx["t0"]) * 1000.0, 2)
    return {
        "landmarkCount": ctx["landmark_count"],
        "quality": ctx["quality"],
        "confidence": ctx["confidence"],
        "zones": ctx["zones_meta"],
        "tZone": ctx["t_zone_summary"],
        "uZone": ctx["u_zone_summary"],
        "processingMs": elapsed_ms,
    }


@app.post("/v1/analyze")
async def analyze(
    file: UploadFile = File(...),
    x_cv_service_key: Optional[str] = Header(default=None, alias="X-CV-Service-Key"),
) -> Dict[str, Any]:
    _verify_service_key(x_cv_service_key)
    ctx = await _read_and_detect(file)
    quality = ctx["quality"]
    confidence = ctx["confidence"]

    def _rejected(extra_issue: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
        if extra_issue is not None:
            quality["issues"].append(extra_issue)
            quality["passed"] = False
            confidence["score"] = min(confidence["score"], 40)
            confidence["level"] = "low"
            confidence["reasons"].append(extra_issue["message"])
        elapsed_ms = round((time.perf_counter() - ctx["t0"]) * 1000.0, 2)
        return {
            "analysisStatus": "rejected_quality",
            "algorithmVersion": ALGORITHM_VERSION,
            "quality": quality,
            "confidence": confidence,
            "landmarkCount": ctx["landmark_count"],
            "metrics": None,
            "overallScore": None,
            "zones": None,
            "tZone": None,
            "uZone": None,
            "heatmapGrid": None,
            "observations": [],
            "processingMs": elapsed_ms,
            "disclaimer": DISCLAIMER,
        }

    if not quality["passed"] or ctx["face_oval_res"] is None:
        return _rejected()

    try:
        analysis = analyze_skin_zones(
            image_bgr=ctx["image_bgr"],
            face_oval_res=ctx["face_oval_res"],
            zone_results=ctx["zone_results"],
        )
    except InsufficientPixelsError as exc:
        return _rejected(
            {
                "code": "INSUFFICIENT_ZONE_PIXELS",
                "message": str(exc),
                "severity": "error",
            }
        )

    hm = generate_polygon_heatmaps(
        lab_f32=analysis["_lab_f32"],
        grad_map=analysis["_grad_map"],
        face_oval_mask=analysis["_oval_eroded"],
        face_median_a=analysis["_face_median_a"],
        face_median_chroma=analysis["_face_median_chroma"],
    )
    landmarks_summary = build_landmarks_summary(
        landmarks=ctx["face_landmarks_list"][0],
        face_oval_res=ctx["face_oval_res"],
        zone_results=ctx["zone_results"],
        width=ctx["width"],
        height=ctx["height"],
    )

    zone_polygons = {
        name: zr.polygon_norm
        for name, zr in ctx["zone_results"].items()
    }
    elapsed_ms = round((time.perf_counter() - ctx["t0"]) * 1000.0, 2)

    return {
        "analysisStatus": "completed",
        "algorithmVersion": analysis["algorithmVersion"],
        "quality": quality,
        "confidence": confidence,
        "landmarkCount": ctx["landmark_count"],
        "overallScore": analysis["overallScore"],
        "metrics": analysis["metrics"],
        "strongestMetric": analysis["strongestMetric"],
        "weakestMetric": analysis["weakestMetric"],
        "scoringWeights": analysis["scoringWeights"],
        "zones": analysis["zones"],
        "tZone": analysis["zones"]["tZone"],
        "uZone": analysis["zones"]["uZone"],
        "heatmapGrid": hm["heatmapGrid"],
        "heatmapFaceMask": hm["heatmapFaceMask"],
        "faceOvalPolygon": ctx["face_oval_res"].polygon_norm,
        "zonePolygons": zone_polygons,
        "landmarksSummary": landmarks_summary,
        "observations": analysis["observations"],
        "processingMs": elapsed_ms,
        "disclaimer": analysis["disclaimer"],
    }


@app.post("/analyze/poc")
async def analyze_poc(
    file: UploadFile = File(...),
    x_cv_service_key: Optional[str] = Header(default=None, alias="X-CV-Service-Key"),
) -> Dict[str, Any]:
    _verify_service_key(x_cv_service_key)
    ctx = await _read_and_detect(file)
    elapsed_ms = round((time.perf_counter() - ctx["t0"]) * 1000.0, 2)
    return {
        "landmarkCount": ctx["landmark_count"],
        "quality": ctx["quality"],
        "confidence": ctx["confidence"],
        "zones": ctx["zones_meta"],
        "tZone": ctx["t_zone_summary"],
        "uZone": ctx["u_zone_summary"],
        "processingMs": elapsed_ms,
        "note": "PoC only — cosmetic landmark/quality pipeline; no skin scoring yet",
    }
