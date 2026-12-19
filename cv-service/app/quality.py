"""Deterministic OpenCV + MediaPipe landmark quality and head-pose checks.

No random values, no disk writes, and no fabricated fallback scores.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np

MIN_DIMENSION_PX = 240
DARK_GRAY_THRESHOLD = 45.0
BRIGHT_GRAY_THRESHOLD = 215.0
OVEREXPOSED_RATIO_THRESHOLD = 0.25
BLUR_LAPLACIAN_THRESHOLD = 40.0

MAX_ABS_YAW_DEG = 22.0
MAX_ABS_PITCH_DEG = 20.0
MAX_ABS_ROLL_DEG = 18.0

MIN_FACE_HEIGHT_RATIO = 0.25
MAX_FACE_HEIGHT_RATIO = 0.90
MAX_CENTER_OFFSET = 0.22


def _make_issue(code: str, message: str, severity: str = "error") -> Dict[str, str]:
    return {"code": code, "message": message, "severity": severity}


def rotation_matrix_to_euler_deg(transform_4x4: np.ndarray) -> Tuple[float, float, float]:
    """Extract (yaw_deg, pitch_deg, roll_deg) from MediaPipe's 4x4 facial transform matrix.

    Uses `cv2.RQDecomp3x3` on the orthonormal 3x3 rotation block.
    MediaPipe canonical face frame: +X is subject's left, +Y is up, +Z is toward the camera.
    Returns values rounded to 2 decimals.
    """
    rot = np.asarray(transform_4x4, dtype=np.float64)[:3, :3]
    # Re-orthonormalize via SVD to guard against mild scale/numerical drift
    u, _, vt = np.linalg.svd(rot)
    rot_ortho = u @ vt
    if np.linalg.det(rot_ortho) < 0:
        u[:, -1] *= -1
        rot_ortho = u @ vt

    angles, *_ = cv2.RQDecomp3x3(rot_ortho)
    pitch = float(angles[0])
    yaw = float(angles[1])
    roll = float(angles[2])

    # Normalize into (-180, 180]
    def _wrap(deg: float) -> float:
        d = (deg + 180.0) % 360.0 - 180.0
        return round(d, 2)

    return _wrap(yaw), _wrap(pitch), _wrap(roll)


def evaluate_quality(
    image_bgr: np.ndarray,
    face_landmarks_list: Sequence[Sequence[object]],
    transform_matrices: Sequence[np.ndarray],
    face_oval_mask: Optional[np.ndarray] = None,
    face_bbox: Optional[Tuple[int, int, int, int]] = None,
) -> Dict[str, Any]:
    """Evaluate resolution, face count, framing, head pose, lighting, and blur."""
    height, width = image_bgr.shape[:2]
    issues: List[Dict[str, str]] = []

    if width < MIN_DIMENSION_PX or height < MIN_DIMENSION_PX:
        issues.append(
            _make_issue(
                "LOW_RESOLUTION",
                f"Image is too small ({width}x{height}). Minimum required is {MIN_DIMENSION_PX}x{MIN_DIMENSION_PX}.",
            )
        )

    face_count = len(face_landmarks_list)
    if face_count == 0:
        issues.append(
            _make_issue(
                "NO_FACE",
                "No clear face detected. Center your bare face in even lighting and try again.",
            )
        )
    elif face_count > 1:
        issues.append(
            _make_issue(
                "MULTIPLE_FACES",
                f"Detected {face_count} faces. Please take a photo with only one face in frame.",
            )
        )

    # Framing checks (only when exactly 1 face bbox is available)
    face_height_ratio: Optional[float] = None
    center_offset_x: Optional[float] = None
    center_offset_y: Optional[float] = None

    if face_count == 1 and face_bbox is not None:
        fx, fy, fw, fh = face_bbox
        if fw > 0 and fh > 0:
            face_height_ratio = round(fh / float(height), 3)
            cx = (fx + fw / 2.0) / float(width)
            cy = (fy + fh / 2.0) / float(height)
            center_offset_x = round(cx - 0.5, 3)
            center_offset_y = round(cy - 0.5, 3)

            if face_height_ratio < MIN_FACE_HEIGHT_RATIO:
                issues.append(
                    _make_issue(
                        "FACE_TOO_SMALL",
                        "Move closer so your face fills more of the frame.",
                    )
                )
            elif face_height_ratio > MAX_FACE_HEIGHT_RATIO:
                issues.append(
                    _make_issue(
                        "FACE_TOO_CLOSE",
                        "Move slightly back so your full face fits inside the guide.",
                    )
                )

            if abs(center_offset_x) > MAX_CENTER_OFFSET or abs(center_offset_y) > MAX_CENTER_OFFSET:
                issues.append(
                    _make_issue(
                        "FACE_OFF_CENTER",
                        "Center your face inside the alignment guide.",
                    )
                )

    # Head pose from MediaPipe 4x4 facial transformation matrix
    yaw_deg: Optional[float] = None
    pitch_deg: Optional[float] = None
    roll_deg: Optional[float] = None

    if face_count == 1 and len(transform_matrices) > 0:
        yaw_deg, pitch_deg, roll_deg = rotation_matrix_to_euler_deg(transform_matrices[0])
        if (
            abs(yaw_deg) > MAX_ABS_YAW_DEG
            or abs(pitch_deg) > MAX_ABS_PITCH_DEG
            or abs(roll_deg) > MAX_ABS_ROLL_DEG
        ):
            issues.append(
                _make_issue(
                    "WRONG_ORIENTATION",
                    f"Look straight at the camera (yaw {yaw_deg}°, pitch {pitch_deg}°, roll {roll_deg}°).",
                )
            )

    # Grayscale lighting & blur checks (on faceOval mask if available, else whole frame)
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    has_mask = face_oval_mask is not None and int(np.count_nonzero(face_oval_mask)) > 100
    region_pixels = gray[face_oval_mask > 0] if has_mask else gray.reshape(-1)  # type: ignore[index]

    brightness = round(float(np.mean(region_pixels)), 2)
    overexposed_ratio = round(float(np.mean(region_pixels >= 245)), 4)

    lap = cv2.Laplacian(gray, cv2.CV_64F)
    lap_pixels = lap[face_oval_mask > 0] if has_mask else lap.reshape(-1)  # type: ignore[index]
    laplacian_var = float(np.var(lap_pixels))
    if not math.isfinite(laplacian_var):
        laplacian_var = 0.0
    laplacian_variance = round(laplacian_var, 2)

    if brightness < DARK_GRAY_THRESHOLD:
        issues.append(
            _make_issue(
                "TOO_DARK",
                "Lighting is too dark. Move to bright, even natural light.",
            )
        )
    elif brightness > BRIGHT_GRAY_THRESHOLD or overexposed_ratio > OVEREXPOSED_RATIO_THRESHOLD:
        issues.append(
            _make_issue(
                "TOO_BRIGHT",
                "Image is overexposed. Avoid harsh direct glare or backlight.",
            )
        )

    if laplacian_variance < BLUR_LAPLACIAN_THRESHOLD:
        issues.append(
            _make_issue(
                "BLURRY",
                "Image appears blurry. Hold steady and tap to focus.",
            )
        )

    return {
        "passed": len(issues) == 0,
        "issues": issues,
        "metrics": {
            "width": width,
            "height": height,
            "faceCount": face_count,
            "brightness": brightness,
            "overexposedRatio": overexposed_ratio,
            "laplacianVariance": laplacian_variance,
            "faceHeightRatio": face_height_ratio,
            "centerOffsetX": center_offset_x,
            "centerOffsetY": center_offset_y,
            "yawDeg": yaw_deg,
            "pitchDeg": pitch_deg,
            "rollDeg": roll_deg,
        },
    }

