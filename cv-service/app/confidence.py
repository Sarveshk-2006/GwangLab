"""Deterministic capture confidence scoring for GwangLab CV quality gating.

Weights (sum = 1.0):
- sharpness: 0.25 (Laplacian variance on faceOval skin mask)
- lighting:  0.25 (mid-tone exposure balance + low overexposed ratio)
- headPose:  0.25 (straight-on yaw/pitch/roll penalty blending worst-axis and mean)
- symmetry:  0.25 (bilateral left/right cheek visibility + faceHeightRatio framing)

When `quality["passed"]` is False, `score` is strictly capped at 40 and `level` is forced to `"low"`.
"""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Optional

from app.quality import QualityThresholds, get_thresholds

WEIGHT_SHARPNESS = 0.25
WEIGHT_LIGHTING = 0.25
WEIGHT_POSE = 0.25
WEIGHT_SYMMETRY = 0.25
FAILED_QUALITY_SCORE_CAP = 40
WARNING_QUALITY_SCORE_CAP = 79
ASYMMETRIC_CHEEK_CAP_RATIO = 0.60


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def _compute_sharpness_factor(laplacian_variance: float, t: QualityThresholds) -> float:
    if laplacian_variance <= 0:
        return 0.0
    if laplacian_variance <= t.blur_laplacian_threshold:
        return _clamp01(0.5 * (laplacian_variance / max(t.blur_laplacian_threshold, 1e-6)))
    ideal = max(t.blur_laplacian_threshold * 3.5, 140.0)
    span = max(ideal - t.blur_laplacian_threshold, 1.0)
    return _clamp01(0.5 + 0.5 * ((laplacian_variance - t.blur_laplacian_threshold) / span))


def _compute_lighting_factor(
    brightness: float,
    overexposed_ratio: float,
    t: QualityThresholds,
) -> float:
    ideal_low = 105.0
    ideal_high = 190.0
    if ideal_low <= brightness <= ideal_high:
        bright_score = 1.0
    elif brightness < ideal_low:
        bright_score = _clamp01(
            (brightness - t.dark_gray_threshold) / max(ideal_low - t.dark_gray_threshold, 1.0)
        )
    else:
        bright_score = _clamp01(
            (t.bright_gray_threshold - brightness) / max(t.bright_gray_threshold - ideal_high, 1.0)
        )

    exposure_score = _clamp01(1.0 - (overexposed_ratio / max(t.overexposed_ratio_max, 1e-6)))
    return _clamp01(0.7 * bright_score + 0.3 * exposure_score)


def _compute_pose_factor(
    yaw_deg: Optional[float],
    pitch_deg: Optional[float],
    roll_deg: Optional[float],
) -> float:
    if yaw_deg is None or pitch_deg is None or roll_deg is None:
        return 0.0
    yaw_s = _clamp01(1.0 - abs(yaw_deg) / 25.0)
    pitch_s = _clamp01(1.0 - abs(pitch_deg) / 28.0)
    roll_s = _clamp01(1.0 - abs(roll_deg) / 24.0)
    avg_s = (yaw_s + pitch_s + roll_s) / 3.0
    worst_s = min(yaw_s, pitch_s, roll_s)
    return _clamp01(0.5 * worst_s + 0.5 * avg_s)


def _compute_symmetry_factor(
    zone_pixel_counts: Mapping[str, int],
    face_height_ratio: Optional[float],
) -> tuple[float, float]:
    left_px = max(0, int(zone_pixel_counts.get("leftCheek", 0)))
    right_px = max(0, int(zone_pixel_counts.get("rightCheek", 0)))
    max_px = max(left_px, right_px)
    symmetry = (min(left_px, right_px) / float(max_px)) if max_px > 0 else 0.0

    if face_height_ratio is None:
        coverage = 0.0
    elif 0.28 <= face_height_ratio <= 0.80:
        coverage = 1.0
    elif face_height_ratio < 0.28:
        coverage = _clamp01((face_height_ratio - 0.15) / (0.28 - 0.15))
    else:
        coverage = _clamp01((0.98 - face_height_ratio) / (0.98 - 0.80))

    combined = _clamp01(0.7 * symmetry + 0.3 * coverage)
    return combined, symmetry


def compute_confidence(
    quality: Mapping[str, Any],
    zone_pixel_counts: Mapping[str, int],
    thresholds: Optional[QualityThresholds] = None,
) -> Dict[str, Any]:
    """Compute a transparent, deterministic capture confidence score (`0..100`)."""
    t = thresholds or get_thresholds()
    metrics = quality.get("metrics") or {}
    issues = quality.get("issues") or []
    passed = bool(quality.get("passed", False))

    sharpness = _compute_sharpness_factor(float(metrics.get("laplacianVariance") or 0.0), t)
    lighting = _compute_lighting_factor(
        float(metrics.get("brightness") or 0.0),
        float(metrics.get("overexposedRatio") or 0.0),
        t,
    )
    pose = _compute_pose_factor(
        metrics.get("yawDeg"),
        metrics.get("pitchDeg"),
        metrics.get("rollDeg"),
    )
    sym_factor, cheek_ratio = _compute_symmetry_factor(
        zone_pixel_counts,
        metrics.get("faceHeightRatio"),
    )

    weighted = (
        WEIGHT_SHARPNESS * sharpness
        + WEIGHT_LIGHTING * lighting
        + WEIGHT_POSE * pose
        + WEIGHT_SYMMETRY * sym_factor
    )
    score = int(round(_clamp01(weighted) * 100))

    reasons: List[str] = []
    if not passed:
        score = min(score, FAILED_QUALITY_SCORE_CAP)
        for issue in issues:
            if issue.get("severity") == "error" and issue.get("message"):
                reasons.append(str(issue["message"]))
        if not reasons:
            reasons.append("Image did not pass quality validation.")
    else:
        has_mild_turn = any(issue.get("code") == "MILD_HEAD_TURN" for issue in issues)
        if has_mild_turn or (cheek_ratio < ASYMMETRIC_CHEEK_CAP_RATIO and cheek_ratio > 0):
            score = min(score, WARNING_QUALITY_SCORE_CAP)
        for issue in issues:
            if issue.get("severity") == "warning" and issue.get("message"):
                reasons.append(str(issue["message"]))
        if sharpness < 0.75:
            reasons.append("Slightly soft focus reduced sharpness confidence.")
        if lighting < 0.75:
            reasons.append("Uneven or off-midtone lighting reduced exposure confidence.")
        if pose < 0.70 and not any("yaw" in r.lower() or "head" in r.lower() for r in reasons):
            reasons.append("Slight head angle reduced pose confidence.")
        if cheek_ratio < 0.70:
            reasons.append(
                f"Asymmetric cheek visibility ({round(cheek_ratio * 100)}%) lowered bilateral confidence."
            )
        if not reasons:
            reasons.append("Clear lighting, sharp focus, balanced framing, and straight-on pose.")

    if not passed:
        level = "low"
    elif score >= 80:
        level = "high"
    elif score >= 55:
        level = "medium"
    else:
        level = "low"

    return {
        "score": score,
        "level": level,
        "reasons": reasons,
        "components": {
            "sharpness": round(sharpness, 3),
            "lighting": round(lighting, 3),
            "headPose": round(pose, 3),
            "symmetry": round(sym_factor, 3),
        },
    }

