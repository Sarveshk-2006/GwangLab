"""Unit & FastAPI integration tests for Phase 6 CIE L*a*b* scoring & polygon heatmaps."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = SERVICE_ROOT.parent
sys.path.insert(0, str(SERVICE_ROOT))

from app.main import app  # noqa: E402
from app.scoring import (  # noqa: E402
    ALGORITHM_VERSION,
    bgr_to_cie_lab_f32,
    score_zone_from_stats,
)


def _synthetic_stats(
    median_L: float,
    std_L: float = 1.5,
    p90_delta: float = 4.0,
    mean_a: float = 12.0,
    face_median_a: float = 12.0,
    elev_red_ratio: float = 0.0,
    local_contrast: float = 0.8,
    specular_ratio: float = 0.04,
) -> dict[str, float]:
    return {
        "pixelCount": 5000,
        "meanL": median_L,
        "medianL": median_L,
        "p90L": median_L + p90_delta,
        "meanA": mean_a,
        "medianA": face_median_a,
        "meanB": 15.0,
        "stdL": std_L,
        "stdA": 1.2,
        "stdB": 1.4,
        "specularRatio": specular_ratio,
        "localContrast": local_contrast,
        "elevatedRedRatio": elev_red_ratio,
    }


class ScoringMathTests(unittest.TestCase):
    def test_d65_bgr_to_cie_lab_reference_values(self) -> None:
        patch = np.array(
            [
                [[0, 0, 0], [255, 255, 255], [128, 128, 128]],
            ],
            dtype=np.uint8,
        )
        lab = bgr_to_cie_lab_f32(patch)
        # Black -> (0, 0, 0)
        self.assertAlmostEqual(float(lab[0, 0, 0]), 0.0, places=2)
        self.assertAlmostEqual(float(lab[0, 0, 1]), 0.0, places=2)
        self.assertAlmostEqual(float(lab[0, 0, 2]), 0.0, places=2)
        # White -> (100, 0, 0)
        self.assertAlmostEqual(float(lab[0, 1, 0]), 100.0, places=1)
        self.assertAlmostEqual(float(lab[0, 1, 1]), 0.0, delta=0.1)
        self.assertAlmostEqual(float(lab[0, 1, 2]), 0.0, delta=0.1)
        # Mid-grey sRGB 128 -> L* ~ 53.59
        self.assertAlmostEqual(float(lab[0, 2, 0]), 53.59, delta=0.15)
        self.assertAlmostEqual(float(lab[0, 2, 1]), 0.0, delta=0.1)
        self.assertAlmostEqual(float(lab[0, 2, 2]), 0.0, delta=0.1)

    def test_skin_tone_fairness_luminosity_across_L_levels(self) -> None:
        deep = score_zone_from_stats(_synthetic_stats(38.0), face_median_a=12.0)
        mid = score_zone_from_stats(_synthetic_stats(62.0), face_median_a=12.0)
        fair = score_zone_from_stats(_synthetic_stats(80.0), face_median_a=12.0)
        spread = max(deep["luminosity"], mid["luminosity"], fair["luminosity"]) - min(
            deep["luminosity"], mid["luminosity"], fair["luminosity"]
        )
        self.assertLessEqual(spread, 5, f"Luminosity spread too wide: deep={deep['luminosity']}, mid={mid['luminosity']}, fair={fair['luminosity']}")

    def test_warm_undertone_not_penalized_vs_localized_redness(self) -> None:
        neutral = score_zone_from_stats(_synthetic_stats(60.0, mean_a=10.0, face_median_a=10.0, elev_red_ratio=0.0), face_median_a=10.0)
        warm_uniform = score_zone_from_stats(_synthetic_stats(60.0, mean_a=22.0, face_median_a=22.0, elev_red_ratio=0.0), face_median_a=22.0)
        localized_red = score_zone_from_stats(_synthetic_stats(60.0, mean_a=16.5, face_median_a=10.0, elev_red_ratio=0.55), face_median_a=10.0)

        self.assertEqual(neutral["barrierRedness"], warm_uniform["barrierRedness"])
        self.assertLess(localized_red["barrierRedness"], neutral["barrierRedness"] - 25)

    def test_texture_drops_with_higher_local_contrast(self) -> None:
        smooth = score_zone_from_stats(_synthetic_stats(60.0, local_contrast=0.5), face_median_a=12.0)
        rough = score_zone_from_stats(_synthetic_stats(60.0, local_contrast=3.5), face_median_a=12.0)
        self.assertLess(rough["poreTexture"], smooth["poreTexture"] - 25)


class AnalyzeEndpointTests(unittest.TestCase):
    def test_dark_image_returns_rejected_quality_with_null_scores(self) -> None:
        dark = np.full((320, 320, 3), 10, dtype=np.uint8)
        ok, buf = cv2.imencode(".jpg", dark)
        self.assertTrue(ok)
        with TestClient(app) as client:
            r = client.post("/v1/analyze", files={"file": ("dark.jpg", buf.tobytes(), "image/jpeg")})
            self.assertEqual(r.status_code, 200)
            body = r.json()
            self.assertEqual(body["analysisStatus"], "rejected_quality")
            self.assertEqual(body["algorithmVersion"], ALGORITHM_VERSION)
            self.assertIsNone(body["metrics"])
            self.assertIsNone(body["overallScore"])
            self.assertIsNone(body["heatmapGrid"])
            self.assertEqual(body["confidence"]["level"], "low")
            self.assertLessEqual(body["confidence"]["score"], 40)

    def test_real_portrait_analyze_is_deterministic_with_polygon_heatmaps(self) -> None:
        portrait_path = REPO_ROOT / "mobile" / "assets" / "images" / "hero-analysis-portrait.jpg"
        if not portrait_path.is_file():
            self.skipTest("Bundled sample portrait not present")
        raw = portrait_path.read_bytes()
        with TestClient(app) as client:
            r1 = client.post("/v1/analyze", files={"file": ("p.jpg", raw, "image/jpeg")})
            r2 = client.post("/v1/analyze", files={"file": ("p.jpg", raw, "image/jpeg")})
            self.assertEqual(r1.status_code, 200)
            b1 = r1.json()
            b2 = r2.json()
            self.assertEqual(b1["analysisStatus"], "completed")
            self.assertEqual(b1["landmarkCount"], 478)
            self.assertEqual(b1["overallScore"], b2["overallScore"])
            self.assertEqual(b1["metrics"], b2["metrics"])
            self.assertEqual(b1["heatmapGrid"], b2["heatmapGrid"])
            self.assertEqual(len(b1["heatmapGrid"]["oiliness"]), 144)
            self.assertEqual(len(b1["heatmapFaceMask"]), 144)
            self.assertTrue(0 < sum(b1["heatmapFaceMask"]) < 144)
            self.assertEqual(len(b1["faceOvalPolygon"]), 36)
            self.assertIn("chin", b1["zones"])
            self.assertIn("underEye", b1["zones"])
            self.assertIn("underEyeLeft", b1["zones"])
            self.assertIn("underEyeRight", b1["zones"])


if __name__ == "__main__":
    unittest.main(verbosity=2)

