"""Deterministic OpenCV + MediaPipe landmark quality and head-pose checks.

Thresholds are configurable via environment variables with safe PoC defaults.
No random values, no disk writes, and no fabricated fallback scores.
"""

from __future__ import annotations

import math
import os
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np

MIN_DIMENSION_PX = 240
MIN_FACE_HEIGHT_RATIO = 0.20
MAX_FACE_HEIGHT_RATIO = 0.90
MAX_CENTER_OFFSET = 0.22


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        val = float(raw.strip())
        return val if math.isfinite(val) else default
    except ValueError:
        return default


@dataclass(frozen=True)
class QualityThresholds:
    dark_gray_threshold: float = 45.0
    bright_gray_threshold: float = 230.0
    overexposed_ratio_max: float = 0.18
    blur_laplacian_threshold: float = 55.0
    min_face_height_ratio: float = 0.20
    max_abs_yaw: float = 22.0
    max_abs_pitch: float = 20.0
    max_abs_roll: float = 18.0
    soft_yaw_warn: float = 12.0


def get_thresholds() -> QualityThresholds:
    return QualityThresholds(
        dark_gray_threshold=_env_float("CV_DARK_GRAY_THRESHOLD", 45.0),
        bright_gray_threshold=_env_float("CV_BRIGHT_GRAY_THRESHOLD", 230.0),
        overexposed_ratio_max=_env_float("CV_OVEREXPOSED_RATIO_MAX", 0.18),
        blur_laplacian_threshold=_env_float("CV_BLUR_LAPLACIAN_THRESHOLD", 55.0),
        min_face_height_ratio=_env_float("CV_MIN_FACE_HEIGHT_RATIO", 0.20),
        max_abs_yaw=_env_float("CV_MAX_ABS_YAW", 22.0),
        max_abs_pitch=_env_float("CV_MAX_ABS_PITCH", 20.0),
        max_abs_roll=_env_float("CV_MAX_ABS_ROLL", 18.0),
        soft_yaw_warn=_env_float("CV_SOFT_YAW_WARN", 12.0),
    )


def _make_issue(code: str, message: str, severity: str = "error") -> Dict[str, str]:
    return {"code": code, "message": message, "severity": severity}


def rotation_matrix_to_euler_deg(transform_4x4: np.ndarray) -> Tuple[float, float, float]:
    """Extract (yaw_deg, pitch_deg, roll_deg) from MediaPipe's 4x4 facial transform matrix.

    Uses `cv2.RQDecomp3x3` on the orthonormal 3x3 rotation block.
    MediaPipe canonical face frame: +X is subject's left, +Y is up, +Z is toward the camera.
    Returns values rounded to 2 decimals.
    """
    rot = np.asarray(transform_4x4, dtype=np.float64)[:3, :3]
    u, _, vt = np.linalg.svd(rot)
    rot_ortho = u @ vt
    if np.linalg.det(rot_ortho) < 0:
        u[:, -1] *= -1
        rot_ortho = u @ vt

    angles, *_ = cv2.RQDecomp3x3(rot_ortho)
    pitch = float(angles[0])
    yaw = float(angles[1])
    roll = float(angles[2])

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
    thresholds: Optional[QualityThresholds] = None,
) -> Dict[str, Any]:
    """Evaluate resolution, face count, framing, head pose, lighting, and blur.

    `passed` is `True` only when zero `severity == "error"` issues are raised.
    Non-blocking `severity == "warning"` advisories (such as `MILD_HEAD_TURN`) do not fail the gate.
    """
    t = thresholds or get_thresholds()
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

            if face_height_ratio < t.min_face_height_ratio:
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

    yaw_deg: Optional[float] = None
    pitch_deg: Optional[float] = None
    roll_deg: Optional[float] = None

    if face_count == 1 and len(transform_matrices) > 0:
        yaw_deg, pitch_deg, roll_deg = rotation_matrix_to_euler_deg(transform_matrices[0])
        if (
            abs(yaw_deg) > t.max_abs_yaw
            or abs(pitch_deg) > t.max_abs_pitch
            or abs(roll_deg) > t.max_abs_roll
        ):
            issues.append(
                _make_issue(
                    "WRONG_ORIENTATION",
                    f"Look straight at the camera (yaw {yaw_deg}°, pitch {pitch_deg}°, roll {roll_deg}°).",
                )
            )
        elif abs(yaw_deg) > t.soft_yaw_warn:
            issues.append(
                _make_issue(
                    "MILD_HEAD_TURN",
                    f"Head is slightly turned ({yaw_deg}° yaw). Facing straight on improves cheek symmetry.",
                    severity="warning",
                )
            )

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

    if brightness < t.dark_gray_threshold:
        issues.append(
            _make_issue(
                "TOO_DARK",
                "Lighting is too dark. Move to bright, even natural light.",
            )
        )
    elif brightness > t.bright_gray_threshold or overexposed_ratio > t.overexposed_ratio_max:
        issues.append(
            _make_issue(
                "TOO_BRIGHT",
                "Image is overexposed. Avoid harsh direct glare or backlight.",
            )
        )

    if laplacian_variance < t.blur_laplacian_threshold:
        issues.append(
            _make_issue(
                "BLURRY",
                "Image appears blurry. Hold steady and tap to focus.",
            )
        )

    has_error = any(item["severity"] == "error" for item in issues)
    return {
        "passed": not has_error,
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
