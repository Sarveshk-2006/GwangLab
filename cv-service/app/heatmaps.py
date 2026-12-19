"""Polygon-masked 12x12 spatial heatmaps & landmark-derived overlay geometry.

Never averages background, hair, eyes, or lips into heatmap cells.
Output layers use normalized `0.0..1.0` floats with an explicit binary `faceMask` (`0` or `1`).
"""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Sequence

import numpy as np

from app.zones import ZoneMaskResult

GRID_SIZE = 12
MIN_CELL_COVERAGE = 0.10


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def _r3(value: float) -> float:
    return round(float(value), 3)


def generate_polygon_heatmaps(
    lab_f32: np.ndarray,
    grad_map: np.ndarray,
    face_oval_mask: np.ndarray,
    face_median_a: float,
    face_median_chroma: float,
    grid_size: int = GRID_SIZE,
) -> Dict[str, Any]:
    """Generate 12x12 normalized (0..1) cosmetic heatmaps strictly inside `faceOval \\ exclusions`."""
    h, w = lab_f32.shape[:2]
    skin_bin = face_oval_mask > 0
    face_median_L = float(np.median(lab_f32[skin_bin, 0])) if np.any(skin_bin) else 50.0

    oiliness: List[float] = []
    redness: List[float] = []
    texture: List[float] = []
    hydration: List[float] = []
    face_mask: List[int] = []

    for r in range(grid_size):
        y0 = int(round(r * h / grid_size))
        y1 = max(y0 + 1, int(round((r + 1) * h / grid_size)))
        for c in range(grid_size):
            x0 = int(round(c * w / grid_size))
            x1 = max(x0 + 1, int(round((c + 1) * w / grid_size)))

            cell_area = max(1, (y1 - y0) * (x1 - x0))
            cell_sel = skin_bin[y0:y1, x0:x1]
            valid_count = int(np.count_nonzero(cell_sel))
            coverage = valid_count / float(cell_area)

            if coverage < MIN_CELL_COVERAGE or valid_count == 0:
                face_mask.append(0)
                oiliness.append(0.0)
                redness.append(0.0)
                texture.append(0.0)
                hydration.append(0.0)
                continue

            px = lab_f32[y0:y1, x0:x1][cell_sel]
            L = px[:, 0]
            a = px[:, 1]
            b = px[:, 2]
            chroma = np.hypot(a, b)

            # Relative specular shine proxy (oiliness)
            spec = ((L > (face_median_L + 12.0)) & (chroma < (face_median_chroma + 5.0))) | (L > 92.0)
            oil_val = _clamp01(float(np.mean(spec)) * 3.5)

            # Relative localized a* elevation proxy (redness)
            mean_rel_a = max(0.0, float(np.mean(a)) - face_median_a)
            red_val = _clamp01(mean_rel_a / 9.0)

            # Scale-normalized micro-contrast proxy (texture)
            g_mean = float(np.mean(grad_map[y0:y1, x0:x1][cell_sel]))
            tex_val = _clamp01(g_mean / 5.5)

            # Image-based hydration indicator proxy: smooth micro-contrast + balanced non-harsh glow
            # Clearly cosmetic only — RGB cannot directly measure biological skin moisture.
            smooth_proxy = 1.0 - tex_val
            shine_balance = 1.0 - min(1.0, abs(oil_val - 0.18) * 1.4)
            hyd_val = _clamp01(0.65 * smooth_proxy + 0.35 * shine_balance)

            face_mask.append(1)
            oiliness.append(_r3(oil_val))
            redness.append(_r3(red_val))
            texture.append(_r3(tex_val))
            hydration.append(_r3(hyd_val))

    return {
        "heatmapGrid": {
            "rows": grid_size,
            "cols": grid_size,
            "oiliness": oiliness,
            "redness": redness,
            "texture": texture,
            "hydration": hydration,
        },
        "heatmapFaceMask": face_mask,
    }


def _zone_centroid_norm(zr: ZoneMaskResult, width: int, height: int) -> Dict[str, float]:
    ys, xs = np.where(zr.mask > 0)
    if xs.size == 0 or ys.size == 0:
        bx, by, bw, bh = zr.bbox
        cx = (bx + bw / 2.0) / float(max(width, 1))
        cy = (by + bh / 2.0) / float(max(height, 1))
        return {"x": round(cx, 4), "y": round(cy, 4)}
    return {
        "x": round(float(np.mean(xs)) / float(max(width - 1, 1)), 4),
        "y": round(float(np.mean(ys)) / float(max(height - 1, 1)), 4),
    }


def build_landmarks_summary(
    landmarks: Sequence[object],
    face_oval_res: ZoneMaskResult,
    zone_results: Mapping[str, ZoneMaskResult],
    width: int,
    height: int,
) -> Dict[str, Any]:
    """Derive real anchor points from detected 478 MediaPipe landmarks & zone centroids."""
    def _pt(idx: int) -> Dict[str, float]:
        lm = landmarks[idx]
        return {
            "x": round(float(np.clip(lm.x, 0.0, 1.0)), 4),  # type: ignore[attr-defined]
            "y": round(float(np.clip(lm.y, 0.0, 1.0)), 4),  # type: ignore[attr-defined]
        }

    return {
        "foreheadCenter": _zone_centroid_norm(zone_results["forehead"], width, height),
        "noseCenter": _pt(4),  # Nose tip landmark
        "leftCheekCenter": _zone_centroid_norm(zone_results["leftCheek"], width, height),
        "rightCheekCenter": _zone_centroid_norm(zone_results["rightCheek"], width, height),
        "chinCenter": _zone_centroid_norm(zone_results["chin"], width, height),
        "leftUnderEye": _zone_centroid_norm(zone_results["underEyeLeft"], width, height),
        "rightUnderEye": _zone_centroid_norm(zone_results["underEyeRight"], width, height),
        "faceOvalBboxNorm": {
            "x": round(face_oval_res.bbox[0] / float(max(width, 1)), 4),
            "y": round(face_oval_res.bbox[1] / float(max(height, 1)), 4),
            "w": round(face_oval_res.bbox[2] / float(max(width, 1)), 4),
            "h": round(face_oval_res.bbox[3] / float(max(height, 1)), 4),
        },
        "anchors": {
            "noseTip": _pt(4),
            "chinBottom": _pt(152),
            "leftEyeOuter": _pt(263),
            "rightEyeOuter": _pt(33),
            "mouthCenter": _pt(13),
        },
    }

