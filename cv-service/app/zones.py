"""Canonical MediaPipe Face Landmarker zone polygons and mask extraction.

Landmark indices are verified against `mediapipe.tasks.python.vision.FaceLandmarksConnections`
from MediaPipe 1.5.0 using the official `face_landmarker.task` float16 model (478 landmarks:
468 canonical face mesh points + 10 iris landmarks).

Note on anatomical left/right:
- `leftEye`, `leftCheek`, `underEyeLeft` refer to the **subject's** left side (right side of an
  unmirrored portrait).
- `rightEye`, `rightCheek`, `underEyeRight` refer to the **subject's** right side (left side of an
  unmirrored portrait).

Zone grouping (standard K-Beauty convention):
- `tZone`: `["forehead", "nose", "chin"]` (`chin` is also returned individually so downstream
  analytics can inspect it independently.)
- `uZone`: `["leftCheek", "rightCheek"]`
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

import cv2
import numpy as np

# Exact closed outer contour from FaceLandmarksConnections.FACE_LANDMARKS_FACE_OVAL (36 vertices)
FACE_OVAL_INDICES: List[int] = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
    397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
    172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]

# Exclusion contours derived from FaceLandmarksConnections (eyes & outer lips)
LEFT_EYE_INDICES: List[int] = [
    263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466,
]
RIGHT_EYE_INDICES: List[int] = [
    33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246,
]
LIPS_OUTER_INDICES: List[int] = [
    61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185,
]

EXCLUSION_POLYGONS: Dict[str, List[int]] = {
    "leftEye": LEFT_EYE_INDICES,
    "rightEye": RIGHT_EYE_INDICES,
    "lips": LIPS_OUTER_INDICES,
}

# Skin analysis zone polygons (468 canonical topology, ordered around perimeter)
ZONE_POLYGONS: Dict[str, List[int]] = {
    # Forehead strip staying above eyebrows (69/104/108, 299/333/337) and inside top oval
    "forehead": [
        10, 338, 297, 332, 284, 298, 333, 299, 337, 151, 108, 69, 104, 68, 54, 103, 67, 109,
    ],
    # Nasal bridge and tip, excluding nostrils (98/97/2/326/327)
    "nose": [
        168, 417, 351, 419, 248, 281, 275, 4, 45, 51, 3, 196, 122, 193,
    ],
    # Subject's left cheek (avoiding eye socket, nasolabial fold, and outer edge)
    "leftCheek": [
        329, 348, 347, 346, 352, 411, 425, 266, 371, 355,
    ],
    # Subject's right cheek (bilateral mirror of leftCheek)
    "rightCheek": [
        100, 119, 118, 117, 123, 187, 205, 36, 142, 126,
    ],
    # Chin pad below lower lip and above jaw edge (smooth concave top contour below lower lip)
    "chin": [
        204, 194, 201, 200, 421, 418, 424, 378, 400, 377, 152, 148, 176, 149,
    ],
    # Soft crescent below subject's left lower eyelid, above cheekbone
    "underEyeLeft": [
        263, 249, 390, 373, 374, 380, 381, 382, 362, 453, 350, 349, 348, 347, 346,
    ],
    # Soft crescent below subject's right lower eyelid, above cheekbone
    "underEyeRight": [
        33, 7, 163, 144, 145, 153, 154, 155, 133, 233, 121, 120, 119, 118, 117,
    ],
}

# Standard K-Beauty grouping (chin remains individually accessible in ZONE_POLYGONS)
ZONE_GROUPS: Dict[str, List[str]] = {
    "tZone": ["forehead", "nose", "chin"],
    "uZone": ["leftCheek", "rightCheek"],
}


@dataclass
class ZoneMaskResult:
    name: str
    mask: np.ndarray  # uint8 binary mask (0 or 255), shape (height, width)
    pixel_count: int
    bbox: Tuple[int, int, int, int]  # (x, y, w, h) in pixels
    polygon_norm: List[List[float]]  # [[x_norm, y_norm], ...]


def _indices_to_points(
    landmarks: Sequence[object],
    indices: Sequence[int],
    width: int,
    height: int,
) -> Tuple[np.ndarray, List[List[float]]]:
    px_pts: List[List[int]] = []
    norm_pts: List[List[float]] = []
    for idx in indices:
        lm = landmarks[idx]
        nx = float(np.clip(lm.x, 0.0, 1.0))  # type: ignore[attr-defined]
        ny = float(np.clip(lm.y, 0.0, 1.0))  # type: ignore[attr-defined]
        px_pts.append([int(round(nx * (width - 1))), int(round(ny * (height - 1)))])
        norm_pts.append([round(nx, 5), round(ny, 5)])
    return np.array(px_pts, dtype=np.int32), norm_pts


def _mask_bbox(mask: np.ndarray) -> Tuple[int, int, int, int]:
    ys, xs = np.where(mask > 0)
    if xs.size == 0 or ys.size == 0:
        return (0, 0, 0, 0)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    return (x0, y0, x1 - x0 + 1, y1 - y0 + 1)


def extract_zone_masks(
    landmarks: Sequence[object],
    width: int,
    height: int,
) -> Tuple[ZoneMaskResult, Dict[str, ZoneMaskResult], np.ndarray]:
    """Build binary skin-sampling masks for `faceOval` and all canonical zones.

    Returns:
        (face_oval_result, zone_results_dict, exclusion_mask)
    """
    if len(landmarks) < 468:
        raise ValueError(f"Expected at least 468 landmarks, received {len(landmarks)}")

    # Build exclusion mask (eyes + outer lips interior)
    exclusion_mask = np.zeros((height, width), dtype=np.uint8)
    for indices in EXCLUSION_POLYGONS.values():
        pts, _ = _indices_to_points(landmarks, indices, width, height)
        cv2.fillPoly(exclusion_mask, [pts], 255)

    # Build face oval mask (with eyes & mouth excluded for skin-only lighting/blur checks)
    oval_pts, oval_norm = _indices_to_points(landmarks, FACE_OVAL_INDICES, width, height)
    oval_raw = np.zeros((height, width), dtype=np.uint8)
    cv2.fillPoly(oval_raw, [oval_pts], 255)
    oval_skin = cv2.bitwise_and(oval_raw, cv2.bitwise_not(exclusion_mask))

    face_oval_result = ZoneMaskResult(
        name="faceOval",
        mask=oval_skin,
        pixel_count=int(np.count_nonzero(oval_skin)),
        bbox=_mask_bbox(oval_raw),
        polygon_norm=oval_norm,
    )

    zone_results: Dict[str, ZoneMaskResult] = {}
    for zone_name, indices in ZONE_POLYGONS.items():
        pts, norm_pts = _indices_to_points(landmarks, indices, width, height)
        raw_mask = np.zeros((height, width), dtype=np.uint8)
        cv2.fillPoly(raw_mask, [pts], 255)
        # Clip inside face oval and strip eyes/lips interiors
        clean_mask = cv2.bitwise_and(raw_mask, oval_raw)
        clean_mask = cv2.bitwise_and(clean_mask, cv2.bitwise_not(exclusion_mask))

        zone_results[zone_name] = ZoneMaskResult(
            name=zone_name,
            mask=clean_mask,
            pixel_count=int(np.count_nonzero(clean_mask)),
            bbox=_mask_bbox(clean_mask),
            polygon_norm=norm_pts,
        )

    return face_oval_result, zone_results, exclusion_mask

