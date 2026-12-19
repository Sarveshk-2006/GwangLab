"""Skin-tone-fair D65 CIE L*a*b* five-metric cosmetic scoring engine.

Algorithm version: `kglow-mp478-lab-v2.0.0`
- Pure vectorized NumPy/OpenCV, fully deterministic (zero randomness).
- Never centers luminosity around a fixed L* target (e.g., 64) or penalizes absolute warm a*.
- All spatial/color indicators are computed strictly over eroded facial zone masks with eyes,
  outer lips, and background excluded.
- Cosmetic image-based indicators only — NOT clinical or medical measurements.
"""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Optional, Tuple

import cv2
import numpy as np

from app.zones import ZONE_GROUPS, ZoneMaskResult

ALGORITHM_VERSION = "kglow-mp478-lab-v2.0.0"

# K-Beauty Chok-Chok (hydrated equilibrium) priority weighting (sum = 1.0)
SCORING_WEIGHTS: Dict[str, float] = {
    "hydrationSebumBalance": 0.25,
    "luminosity": 0.22,
    "poreTexture": 0.20,
    "toneEvenness": 0.18,
    "barrierRedness": 0.15,
}

METRIC_LABELS: Dict[str, str] = {
    "luminosity": "Luminosity",
    "hydrationSebumBalance": "Hydration & Sebum Balance",
    "poreTexture": "Pore Texture",
    "toneEvenness": "Tone Evenness",
    "barrierRedness": "Barrier Redness",
}

CORE_ZONES = ("forehead", "nose", "leftCheek", "rightCheek", "chin")
MIN_ZONE_PIXELS = 40
CANONICAL_FACE_WIDTH_PX = 220.0

DISCLAIMER = (
    "GwangLab provides cosmetic image-based skincare indicators for wellness and educational "
    "purposes only. Results from standard RGB photos do not measure biological hydration, sebum "
    "output, pore depth, or clinical barrier integrity and are not a medical diagnosis."
)

# D65 CIE standard illuminant reference white
_XN = 0.95047
_YN = 1.00000
_ZN = 1.08883
_EPS = 216.0 / 24389.0  # ~0.00885645
_KAPPA = 24389.0 / 27.0  # ~903.2963


class InsufficientPixelsError(ValueError):
    """Raised when a required facial zone lacks sufficient valid skin pixels after masking."""

    def __init__(self, zone: str, pixel_count: int) -> None:
        super().__init__(f"Zone '{zone}' has insufficient valid skin pixels ({pixel_count} < {MIN_ZONE_PIXELS}).")
        self.zone = zone
        self.pixel_count = pixel_count


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _r1(value: float) -> float:
    return round(float(value), 1)


def _r3(value: float) -> float:
    return round(float(value), 3)


def bgr_to_cie_lab_f32(image_bgr: np.ndarray) -> np.ndarray:
    """Convert uint8 BGR image to float32 CIE L*a*b* (D65): L* in [0,100], a*/b* in [-128,127]."""
    rgb = image_bgr[:, :, ::-1].astype(np.float32) / 255.0
    linear = np.where(rgb <= 0.04045, rgb / 12.92, np.power((rgb + 0.055) / 1.055, 2.4)).astype(np.float32)

    r = linear[:, :, 0]
    g = linear[:, :, 1]
    b = linear[:, :, 2]

    xr = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / _XN
    yr = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / _YN
    zr = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / _ZN

    def _f(t: np.ndarray) -> np.ndarray:
        return np.where(t > _EPS, np.cbrt(t), (_KAPPA * t + 16.0) / 116.0)

    fx = _f(xr)
    fy = _f(yr)
    fz = _f(zr)

    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b_ch = 200.0 * (fy - fz)
    return np.stack([L, a, b_ch], axis=-1).astype(np.float32)


def _erode_zone_mask(mask: np.ndarray, face_width: int) -> np.ndarray:
    k = max(3, min(15, int(round(face_width * 0.012))))
    if k % 2 == 0:
        k += 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    eroded = cv2.erode(mask, kernel, iterations=1)
    if int(np.count_nonzero(eroded)) >= MIN_ZONE_PIXELS:
        return eroded
    return mask


def compute_scale_normalized_gradient(lab_f32: np.ndarray, face_width: int) -> np.ndarray:
    """Compute interior L* high-frequency gradient normalized for face pixel scale."""
    h, w = lab_f32.shape[:2]
    L = lab_f32[:, :, 0]
    scale = CANONICAL_FACE_WIDTH_PX / float(max(face_width, 1))

    if scale < 0.95:
        sw = max(32, int(round(w * scale)))
        sh = max(32, int(round(h * scale)))
        l_small = cv2.resize(L, (sw, sh), interpolation=cv2.INTER_AREA)
        dx = np.abs(np.diff(l_small, axis=1, append=l_small[:, -1:]))
        dy = np.abs(np.diff(l_small, axis=0, append=l_small[-1:, :]))
        grad_small = (dx + dy) * 0.5
        return cv2.resize(grad_small, (w, h), interpolation=cv2.INTER_LINEAR).astype(np.float32)

    dx = np.abs(np.diff(L, axis=1, append=L[:, -1:]))
    dy = np.abs(np.diff(L, axis=0, append=L[-1:, :]))
    return ((dx + dy) * 0.5).astype(np.float32)


def _level_from_0_100(val: int) -> str:
    if val >= 67:
        return "elevated"
    if val >= 34:
        return "moderate"
    return "low"


def _compute_zone_stats(
    lab_f32: np.ndarray,
    grad_map: np.ndarray,
    mask: np.ndarray,
    face_median_a: float,
    face_median_chroma: float,
    zone_name: str,
) -> Dict[str, float]:
    sel = mask > 0
    pixel_count = int(np.count_nonzero(sel))
    if pixel_count < MIN_ZONE_PIXELS:
        raise InsufficientPixelsError(zone_name, pixel_count)

    px = lab_f32[sel]
    L = px[:, 0]
    a = px[:, 1]
    b = px[:, 2]
    chroma = np.hypot(a, b)

    mean_L = float(np.mean(L))
    median_L = float(np.median(L))
    p90_L = float(np.percentile(L, 90))
    mean_a = float(np.mean(a))
    median_a = float(np.median(a))
    mean_b = float(np.mean(b))
    std_L = float(np.std(L))
    std_a = float(np.std(a))
    std_b = float(np.std(b))

    # Skin-tone-relative specular shine (avoids penalizing naturally fair/deep skin)
    specular_mask = ((L > (median_L + 14.0)) & (chroma < (face_median_chroma + 4.0))) | (L > 92.0)
    specular_ratio = float(np.mean(specular_mask))

    local_contrast = float(np.mean(grad_map[sel]))
    elevated_red_ratio = float(np.mean((a - face_median_a) > 4.5))

    return {
        "pixelCount": pixel_count,
        "meanL": mean_L,
        "medianL": median_L,
        "p90L": p90_L,
        "meanA": mean_a,
        "medianA": median_a,
        "meanB": mean_b,
        "stdL": std_L,
        "stdA": std_a,
        "stdB": std_b,
        "specularRatio": specular_ratio,
        "localContrast": local_contrast,
        "elevatedRedRatio": elevated_red_ratio,
    }


def score_zone_from_stats(
    stats: Mapping[str, float],
    face_median_a: float,
    t_zone_specular: Optional[float] = None,
    u_zone_specular: Optional[float] = None,
) -> Dict[str, Any]:
    """Compute the 5 skin-tone-fair cosmetic metrics (15..98) from extracted zone stats."""
    # 1. Luminosity: intra-zone smoothness + healthy highlight lift (NO fixed meanL=64 target)
    smoothness = 100.0 - stats["stdL"] * 3.0
    lift = stats["p90L"] - stats["medianL"]
    if 3.0 <= lift <= 12.0:
        lift_score = 100.0
    elif lift < 3.0:
        lift_score = 84.0 + (lift / 3.0) * 16.0  # gentle mild deduction for completely flat light
    else:
        lift_score = max(40.0, 100.0 - (lift - 12.0) * 3.0)

    clip_penalty = 0.0
    if stats["medianL"] < 18.0:
        clip_penalty = min(20.0, (18.0 - stats["medianL"]) * 1.4)
    elif stats["medianL"] > 93.0:
        clip_penalty = min(20.0, (stats["medianL"] - 93.0) * 3.0)

    luminosity = int(round(_clamp(smoothness * 0.65 + lift_score * 0.35 - clip_penalty, 15.0, 98.0)))

    # 2. Hydration & Sebum Balance: modest cosmetic sheen + T-zone vs U-zone equilibrium
    shine_penalty = abs(stats["specularRatio"] - 0.05) * 260.0
    tu_diff_penalty = (
        abs(t_zone_specular - u_zone_specular) * 140.0
        if t_zone_specular is not None and u_zone_specular is not None
        else 0.0
    )
    hydration_sebum = int(round(_clamp(94.0 - shine_penalty - tu_diff_penalty, 15.0, 98.0)))

    # 3. Pore Texture: inverse of scale-normalized interior local L* contrast
    pore_texture = int(round(_clamp(98.0 - stats["localContrast"] * 13.5, 15.0, 98.0)))

    # 4. Tone Evenness: inverse of composite intra-zone chromatic + lightness dispersion
    dispersion = stats["stdL"] * 0.6 + stats["stdA"] * 1.8 + stats["stdB"] * 1.1
    tone_evenness = int(round(_clamp(98.0 - dispersion * 2.5, 15.0, 98.0)))

    # 5. Barrier Redness: localized a* elevation vs the face's own median baseline (warmth-fair)
    rel_elev = max(0.0, stats["meanA"] - face_median_a)
    barrier_redness = int(
        round(_clamp(96.0 - rel_elev * 6.5 - stats["elevatedRedRatio"] * 48.0, 15.0, 98.0))
    )

    # Derived 0..100 visual intensity levels (higher = stronger visible signal)
    oiliness_level = int(round(_clamp(stats["specularRatio"] * 380.0, 5.0, 95.0)))
    redness_level = int(round(_clamp(100.0 - barrier_redness, 5.0, 95.0)))
    texture_level = int(round(_clamp(100.0 - pore_texture, 5.0, 95.0)))
    hydration_level = int(round(_clamp(hydration_sebum * 0.78 + luminosity * 0.22, 10.0, 95.0)))
    dehydration_level = int(round(_clamp(100.0 - hydration_level, 5.0, 95.0)))

    return {
        "luminosity": luminosity,
        "hydrationSebumBalance": hydration_sebum,
        "poreTexture": pore_texture,
        "toneEvenness": tone_evenness,
        "barrierRedness": barrier_redness,
        "oilinessLevel": oiliness_level,
        "rednessLevel": redness_level,
        "textureLevel": texture_level,
        "hydrationLevel": hydration_level,
        "levels": {
            "oiliness": _level_from_0_100(oiliness_level),
            "redness": _level_from_0_100(redness_level),
            "texture": _level_from_0_100(texture_level),
            "dehydration": _level_from_0_100(dehydration_level),
        },
    }


def _zone_summary_text(label: str, scored: Mapping[str, Any]) -> str:
    if scored["barrierRedness"] < 68:
        return f"{label} shows slightly elevated localized warmth/redness relative to baseline; soothing care recommended."
    if scored["hydrationSebumBalance"] < 70:
        return f"{label} shows mild shine-hydration imbalance; lightweight balancing layers can help."
    if scored["poreTexture"] < 68:
        return f"{label} shows slightly higher surface micro-contrast; gentle smoothing hydration can help."
    return f"{label} appears visually balanced and calm."


def analyze_skin_zones(
    image_bgr: np.ndarray,
    face_oval_res: ZoneMaskResult,
    zone_results: Mapping[str, ZoneMaskResult],
) -> Dict[str, Any]:
    """Run full D65 CIE L*a*b* 5-metric analysis across eroded zone masks."""
    lab_f32 = bgr_to_cie_lab_f32(image_bgr)
    face_width = max(face_oval_res.bbox[2], 1)
    grad_map = compute_scale_normalized_gradient(lab_f32, face_width)

    # Whole-face skin baseline (eyes/lips excluded)
    oval_eroded = _erode_zone_mask(face_oval_res.mask, face_width)
    oval_px = lab_f32[oval_eroded > 0]
    if oval_px.shape[0] < MIN_ZONE_PIXELS:
        raise InsufficientPixelsError("faceOval", int(oval_px.shape[0]))

    face_median_a = float(np.median(oval_px[:, 1]))
    face_median_chroma = float(np.median(np.hypot(oval_px[:, 1], oval_px[:, 2])))

    # Erode each individual zone mask & validate core zones
    eroded_masks: Dict[str, np.ndarray] = {}
    for name, zr in zone_results.items():
        eroded = _erode_zone_mask(zr.mask, face_width)
        if name in CORE_ZONES and int(np.count_nonzero(eroded)) < MIN_ZONE_PIXELS:
            raise InsufficientPixelsError(name, int(np.count_nonzero(eroded)))
        eroded_masks[name] = eroded

    # Build combined group masks (standard K-Beauty T-zone = forehead+nose+chin, U-zone = cheeks)
    t_mask = np.zeros_like(face_oval_res.mask)
    for m in ZONE_GROUPS["tZone"]:
        t_mask = cv2.bitwise_or(t_mask, eroded_masks[m])

    u_mask = np.zeros_like(face_oval_res.mask)
    for m in ZONE_GROUPS["uZone"]:
        u_mask = cv2.bitwise_or(u_mask, eroded_masks[m])

    under_eye_mask = cv2.bitwise_or(eroded_masks["underEyeLeft"], eroded_masks["underEyeRight"])

    # Compute raw zone stats first so T/U specular differential is shared across zones
    raw_stats: Dict[str, Dict[str, float]] = {}
    for zname in ("forehead", "nose", "leftCheek", "rightCheek", "chin", "underEyeLeft", "underEyeRight"):
        raw_stats[zname] = _compute_zone_stats(
            lab_f32, grad_map, eroded_masks[zname], face_median_a, face_median_chroma, zname
        )
    raw_stats["underEye"] = _compute_zone_stats(
        lab_f32, grad_map, under_eye_mask, face_median_a, face_median_chroma, "underEye"
    )
    raw_stats["tZone"] = _compute_zone_stats(
        lab_f32, grad_map, t_mask, face_median_a, face_median_chroma, "tZone"
    )
    raw_stats["uZone"] = _compute_zone_stats(
        lab_f32, grad_map, u_mask, face_median_a, face_median_chroma, "uZone"
    )

    t_spec = raw_stats["tZone"]["specularRatio"]
    u_spec = raw_stats["uZone"]["specularRatio"]

    display_names = {
        "tZone": "T-Zone",
        "uZone": "U-Zone",
        "underEye": "Under-Eye",
        "underEyeLeft": "Under-Eye (Left)",
        "underEyeRight": "Under-Eye (Right)",
        "forehead": "Forehead",
        "nose": "Nose",
        "leftCheek": "Left Cheek",
        "rightCheek": "Right Cheek",
        "chin": "Chin",
    }

    zones_out: Dict[str, Dict[str, Any]] = {}
    for zname, stats in raw_stats.items():
        scored = score_zone_from_stats(stats, face_median_a, t_spec, u_spec)
        zones_out[zname] = {
            "zone": zname,
            "pixelCount": int(stats["pixelCount"]),
            "meanL": _r1(stats["meanL"]),
            "medianL": _r1(stats["medianL"]),
            "p90L": _r1(stats["p90L"]),
            "meanA": _r1(stats["meanA"]),
            "medianA": _r1(stats["medianA"]),
            "meanB": _r1(stats["meanB"]),
            "stdL": _r1(stats["stdL"]),
            "stdA": _r1(stats["stdA"]),
            "stdB": _r1(stats["stdB"]),
            "specularRatio": _r3(stats["specularRatio"]),
            "localContrast": _r3(stats["localContrast"]),
            "elevatedRedRatio": _r3(stats["elevatedRedRatio"]),
            **scored,
            "summary": _zone_summary_text(display_names[zname], scored),
        }

    t_zone = zones_out["tZone"]
    u_zone = zones_out["uZone"]

    # Equal T-zone / U-zone contribution so larger cheeks do not drown out forehead/nose/chin
    overall_metrics: Dict[str, int] = {
        k: int(round(0.5 * t_zone[k] + 0.5 * u_zone[k]))
        for k in SCORING_WEIGHTS
    }
    overall_score = int(
        round(sum(overall_metrics[k] * w for k, w in SCORING_WEIGHTS.items()))
    )

    ranked = sorted(overall_metrics.items(), key=lambda kv: kv[1], reverse=True)
    strongest_key, strongest_val = ranked[0]
    weakest_key, weakest_val = ranked[-1]

    observations: List[str] = [
        f"Strongest visual indicator: {METRIC_LABELS[strongest_key]} ({strongest_val}/100).",
        f"Primary focus area: {METRIC_LABELS[weakest_key]} ({weakest_val}/100).",
    ]

    if t_zone["oilinessLevel"] > u_zone["oilinessLevel"] + 10:
        if u_zone["poreTexture"] < t_zone["poreTexture"] - 4:
            observations.append(
                "Possible Sok-Geonjo (surface shine / inner dryness) cue: T-zone shows higher relative shine while cheeks show slightly rougher micro-contrast."
            )
        else:
            observations.append(
                "T-zone shows higher relative surface shine than your U-zone."
            )
    else:
        observations.append("T-zone and U-zone visual shine balance looks fairly consistent.")

    if u_zone["barrierRedness"] < 70 or t_zone["barrierRedness"] < 70:
        observations.append(
            "Mild localized redness detected relative to your baseline tone; gentle soothing ingredients (e.g., Centella Asiatica, Panthenol) may help."
        )

    return {
        "algorithmVersion": ALGORITHM_VERSION,
        "scoringWeights": SCORING_WEIGHTS,
        "overallScore": overall_score,
        "metrics": overall_metrics,
        "strongestMetric": METRIC_LABELS[strongest_key],
        "weakestMetric": METRIC_LABELS[weakest_key],
        "zones": zones_out,
        "observations": observations,
        "baseline": {
            "faceMedianA": _r1(face_median_a),
            "faceMedianChroma": _r1(face_median_chroma),
        },
        "disclaimer": DISCLAIMER,
        "_lab_f32": lab_f32,
        "_grad_map": grad_map,
        "_oval_eroded": oval_eroded,
        "_face_median_a": face_median_a,
        "_face_median_chroma": face_median_chroma,
    }

