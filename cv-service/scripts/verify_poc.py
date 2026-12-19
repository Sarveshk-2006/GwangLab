"""Phase 4 verification script for GwangLab MediaPipe Face Landmarker PoC.

Usage:
  # Test A — automated synthetic + FastAPI HTTP endpoint checks (no real photos required):
  cv-service\\.venv\\Scripts\\python.exe cv-service\\scripts\\verify_poc.py

  # Test B — real local portrait mode (writes overlay to cv-service/tmp_output/overlay_<name>.jpg):
  cv-service\\.venv\\Scripts\\python.exe cv-service\\scripts\\verify_poc.py --image C:\\path\\to\\photo.jpg
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import mediapipe as mp
import numpy as np
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SERVICE_ROOT))

from app.confidence import compute_confidence  # noqa: E402
from app.main import MAX_UPLOAD_BYTES, MODEL_PATH, app, decode_image_in_memory  # noqa: E402
from app.quality import evaluate_quality  # noqa: E402
from app.zones import ZONE_GROUPS, extract_zone_masks  # noqa: E402
from mediapipe.tasks import python as mp_python  # noqa: E402
from mediapipe.tasks.python import vision as mp_vision  # noqa: E402


def _encode_jpg(img_bgr: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".jpg", img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    if not ok:
        raise RuntimeError("Failed to encode synthetic JPEG")
    return buf.tobytes()


def _issue_codes(payload: Dict) -> List[str]:
    return [item["code"] for item in payload["quality"]["issues"]]


def run_test_a() -> int:
    print("=== Test A: Synthetic Quality & FastAPI Endpoint Verification ===")
    passed = 0
    failed = 0

    def check(label: str, condition: bool, detail: str = "") -> None:
        nonlocal passed, failed
        status = "PASS" if condition else "FAIL"
        if condition:
            passed += 1
        else:
            failed += 1
        print(f"  [{status}] {label}" + (f" -> {detail}" if detail else ""))

    with TestClient(app) as client:
        # 0. GET /health
        h = client.get("/health")
        h_json = h.json()
        check(
            "GET /health returns 200 & modelLoaded=True",
            h.status_code == 200 and h_json.get("modelLoaded") is True and h_json.get("expectedMinLandmarks") == 468,
            json.dumps(h_json),
        )

        # 1. Tiny image (100x100) -> LOW_RESOLUTION
        tiny = np.full((100, 100, 3), 128, dtype=np.uint8)
        r1 = client.post("/analyze/poc", files={"file": ("tiny.jpg", _encode_jpg(tiny), "image/jpeg")})
        c1 = _issue_codes(r1.json())
        check(
            "Tiny 100x100 image -> 200, passed=False, LOW_RESOLUTION + NO_FACE",
            r1.status_code == 200 and r1.json()["quality"]["passed"] is False and "LOW_RESOLUTION" in c1 and "NO_FACE" in c1,
            f"status={r1.status_code}, codes={c1}",
        )

        # 2. Dark image (mean ~10) -> TOO_DARK + NO_FACE
        dark = np.full((320, 320, 3), 10, dtype=np.uint8)
        r2 = client.post("/analyze/poc", files={"file": ("dark.jpg", _encode_jpg(dark), "image/jpeg")})
        c2 = _issue_codes(r2.json())
        check(
            "Dark image (mean ~10) -> 200, passed=False, TOO_DARK + NO_FACE",
            r2.status_code == 200 and r2.json()["quality"]["passed"] is False and "TOO_DARK" in c2 and "NO_FACE" in c2,
            f"status={r2.status_code}, codes={c2}, brightness={r2.json()['quality']['metrics']['brightness']}",
        )

        # 3. Overexposed white image (mean ~250) -> TOO_BRIGHT + NO_FACE
        bright = np.full((320, 320, 3), 250, dtype=np.uint8)
        r3 = client.post("/analyze/poc", files={"file": ("bright.jpg", _encode_jpg(bright), "image/jpeg")})
        c3 = _issue_codes(r3.json())
        check(
            "Bright image (mean ~250) -> 200, passed=False, TOO_BRIGHT + NO_FACE",
            r3.status_code == 200 and r3.json()["quality"]["passed"] is False and "TOO_BRIGHT" in c3 and "NO_FACE" in c3,
            f"status={r3.status_code}, codes={c3}, brightness={r3.json()['quality']['metrics']['brightness']}",
        )

        # 4. Gaussian-blurred noise image -> BLURRY + NO_FACE
        rng = np.random.default_rng(42)
        noise = rng.integers(80, 180, size=(320, 320, 3), dtype=np.uint8)
        blurred = cv2.GaussianBlur(noise, (31, 31), 10)
        r4 = client.post("/analyze/poc", files={"file": ("blur.jpg", _encode_jpg(blurred), "image/jpeg")})
        c4 = _issue_codes(r4.json())
        check(
            "Blurred noise image -> 200, passed=False, BLURRY + NO_FACE",
            r4.status_code == 200 and r4.json()["quality"]["passed"] is False and "BLURRY" in c4 and "NO_FACE" in c4,
            f"status={r4.status_code}, codes={c4}, laplacianVar={r4.json()['quality']['metrics']['laplacianVariance']}",
        )

        # 5. Corrupt bytes -> 400
        r5 = client.post("/analyze/poc", files={"file": ("bad.jpg", b"not-a-real-jpeg", "image/jpeg")})
        check(
            "Corrupt JPEG bytes -> 400",
            r5.status_code == 400,
            f"status={r5.status_code}, body={r5.text}",
        )

        # 6. Unsupported MIME type -> 400
        r6 = client.post("/analyze/poc", files={"file": ("doc.txt", b"hello", "text/plain")})
        check(
            "Unsupported MIME type -> 400",
            r6.status_code == 400,
            f"status={r6.status_code}, body={r6.text}",
        )

        # 7. Oversized upload (>10 MB) -> 413
        oversized = b"\x00" * (MAX_UPLOAD_BYTES + 1024)
        r7 = client.post("/analyze/poc", files={"file": ("huge.jpg", oversized, "image/jpeg")})
        check(
            "Oversized upload (>10 MB) -> 413",
            r7.status_code == 413,
            f"status={r7.status_code}, body={r7.text}",
        )

    print(f"\nTest A summary: {passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


def run_test_b(image_path: Path) -> int:
    print(f"=== Test B: Local Portrait Verification ({image_path}) ===")
    if not image_path.is_file():
        print(f"ERROR: Image not found: {image_path}")
        return 1

    try:
        image_bgr = decode_image_in_memory(image_path.read_bytes())
    except Exception as exc:
        print(f"ERROR: Could not decode image ({image_path}): {exc}")
        return 1

    height, width = image_bgr.shape[:2]
    image_rgb = np.ascontiguousarray(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB))

    options = mp_vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(MODEL_PATH)),
        running_mode=mp_vision.RunningMode.IMAGE,
        num_faces=3,
        output_facial_transformation_matrixes=True,
        output_face_blendshapes=False,
    )
    with mp_vision.FaceLandmarker.create_from_options(options) as landmarker:
        res = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb))

    faces = res.face_landmarks or []
    matrices = res.facial_transformation_matrixes or []
    print(f"faces_detected: {len(faces)}")

    overlay = image_bgr.copy()
    zone_counts: Dict[str, int] = {}
    face_oval_mask = None
    face_bbox = None

    zone_colors: Dict[str, Tuple[int, int, int]] = {
        "forehead": (193, 119, 145),   # blush/rose
        "nose": (169, 185, 161),       # sage
        "leftCheek": (221, 212, 232),  # lavender
        "rightCheek": (221, 212, 232), # lavender
        "chin": (237, 225, 213),       # warm beige
        "underEyeLeft": (255, 200, 130),
        "underEyeRight": (255, 200, 130),
    }

    if len(faces) == 1:
        landmarks = faces[0]
        print(f"landmarkCount: {len(landmarks)}")
        face_oval_res, zone_results, _ = extract_zone_masks(landmarks, width, height)
        face_oval_mask = face_oval_res.mask
        face_bbox = face_oval_res.bbox
        zone_counts["faceOval"] = face_oval_res.pixel_count

        tint = overlay.copy()
        for name, zr in zone_results.items():
            zone_counts[name] = zr.pixel_count
            color = zone_colors.get(name, (200, 200, 200))
            tint[zr.mask > 0] = color
        cv2.addWeighted(tint, 0.38, overlay, 0.62, 0, overlay)

        for lm in landmarks:
            px = int(round(lm.x * (width - 1)))
            py = int(round(lm.y * (height - 1)))
            cv2.circle(overlay, (px, py), 1, (255, 249, 245), -1)

        print("tZone pixels:", sum(zone_results[m].pixel_count for m in ZONE_GROUPS["tZone"]))
        print("uZone pixels:", sum(zone_results[m].pixel_count for m in ZONE_GROUPS["uZone"]))
        print("zone_pixel_counts:", json.dumps(zone_counts, indent=2))
    elif len(faces) > 1:
        print(f"landmarkCount (face 0): {len(faces[0])}")

    quality = evaluate_quality(
        image_bgr=image_bgr,
        face_landmarks_list=faces,
        transform_matrices=matrices,
        face_oval_mask=face_oval_mask,
        face_bbox=face_bbox,
    )
    confidence = compute_confidence(quality, zone_counts)
    print("quality:", json.dumps(quality, indent=2))
    print("confidence:", json.dumps(confidence, indent=2))

    out_dir = SERVICE_ROOT / "tmp_output"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"overlay_{image_path.stem}.jpg"
    cv2.imwrite(str(out_path), overlay)
    print(f"Saved annotated overlay to: {out_path}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify GwangLab MediaPipe Face Landmarker PoC")
    parser.add_argument("--image", type=Path, help="Optional local portrait path for Test B")
    args = parser.parse_args()

    if args.image is not None:
        return run_test_b(args.image)
    return run_test_a()


if __name__ == "__main__":
    raise SystemExit(main())

