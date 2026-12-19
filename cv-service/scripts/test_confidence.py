"""Unit & API auth tests for the Phase 5 confidence engine and CV service key."""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SERVICE_ROOT))

from app.confidence import compute_confidence  # noqa: E402
from app.main import app  # noqa: E402


def _make_sample_jpeg() -> bytes:
    img = np.full((320, 320, 3), 140, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    assert ok
    return buf.tobytes()


class ConfidenceEngineTests(unittest.TestCase):
    def test_straight_well_lit_balanced_cheeks_is_high(self) -> None:
        quality = {
            "passed": True,
            "issues": [],
            "metrics": {
                "laplacianVariance": 168.85,
                "brightness": 171.59,
                "overexposedRatio": 0.0,
                "faceHeightRatio": 0.364,
                "yawDeg": -0.31,
                "pitchDeg": 8.87,
                "rollDeg": 0.01,
            },
        }
        res = compute_confidence(quality, {"leftCheek": 4920, "rightCheek": 4863})
        self.assertEqual(res["level"], "high")
        self.assertGreaterEqual(res["score"], 80)
        self.assertIn("components", res)

    def test_mild_yaw_asymmetric_cheeks_lower_with_advisory(self) -> None:
        straight_quality = {
            "passed": True,
            "issues": [],
            "metrics": {
                "laplacianVariance": 180.0,
                "brightness": 168.0,
                "overexposedRatio": 0.0,
                "faceHeightRatio": 0.35,
                "yawDeg": -0.3,
                "pitchDeg": 4.5,
                "rollDeg": -0.2,
            },
        }
        turned_quality = {
            "passed": True,
            "issues": [
                {
                    "code": "MILD_HEAD_TURN",
                    "severity": "warning",
                    "message": "Head is slightly turned (-15.5° yaw). Facing straight on improves cheek symmetry.",
                }
            ],
            "metrics": {
                "laplacianVariance": 217.8,
                "brightness": 166.9,
                "overexposedRatio": 0.0,
                "faceHeightRatio": 0.294,
                "yawDeg": -15.5,
                "pitchDeg": 4.58,
                "rollDeg": -0.27,
            },
        }
        straight = compute_confidence(straight_quality, {"leftCheek": 4900, "rightCheek": 4850})
        turned = compute_confidence(turned_quality, {"leftCheek": 4289, "rightCheek": 2067})
        self.assertLess(turned["score"], straight["score"])
        self.assertLessEqual(turned["score"], 79)
        self.assertEqual(turned["level"], "medium")
        self.assertTrue(any("yaw" in r.lower() or "cheek" in r.lower() for r in turned["reasons"]))

    def test_failed_quality_capped_at_40_and_low(self) -> None:
        failed_quality = {
            "passed": False,
            "issues": [
                {"code": "TOO_DARK", "severity": "error", "message": "Lighting is too dark."}
            ],
            "metrics": {
                "laplacianVariance": 200.0,
                "brightness": 30.0,
                "overexposedRatio": 0.0,
                "faceHeightRatio": 0.45,
                "yawDeg": 0.0,
                "pitchDeg": 0.0,
                "rollDeg": 0.0,
            },
        }
        res = compute_confidence(failed_quality, {"leftCheek": 4000, "rightCheek": 4000})
        self.assertLessEqual(res["score"], 40)
        self.assertEqual(res["level"], "low")
        self.assertIn("Lighting is too dark.", res["reasons"])


class ServiceKeyAuthTests(unittest.TestCase):
    def test_api_key_enforced_when_configured(self) -> None:
        prev = os.environ.get("CV_SERVICE_API_KEY")
        os.environ["CV_SERVICE_API_KEY"] = "test-internal-key-123"
        try:
            payload = _make_sample_jpeg()
            with TestClient(app) as client:
                # /health remains accessible
                h = client.get("/health")
                self.assertEqual(h.status_code, 200)

                # Missing header -> 401
                r_missing = client.post(
                    "/v1/validate-and-extract",
                    files={"file": ("s.jpg", payload, "image/jpeg")},
                )
                self.assertEqual(r_missing.status_code, 401)

                # Wrong header -> 401
                r_wrong = client.post(
                    "/v1/validate-and-extract",
                    headers={"X-CV-Service-Key": "wrong-key"},
                    files={"file": ("s.jpg", payload, "image/jpeg")},
                )
                self.assertEqual(r_wrong.status_code, 401)

                # Valid header -> 200
                r_ok = client.post(
                    "/v1/validate-and-extract",
                    headers={"X-CV-Service-Key": "test-internal-key-123"},
                    files={"file": ("s.jpg", payload, "image/jpeg")},
                )
                self.assertEqual(r_ok.status_code, 200)
                body = r_ok.json()
                self.assertIn("confidence", body)
                self.assertEqual(body["confidence"]["level"], "low")
                self.assertLessEqual(body["confidence"]["score"], 40)
        finally:
            if prev is None:
                os.environ.pop("CV_SERVICE_API_KEY", None)
            else:
                os.environ["CV_SERVICE_API_KEY"] = prev


if __name__ == "__main__":
    unittest.main(verbosity=2)

