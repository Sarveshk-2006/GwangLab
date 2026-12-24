"""Verify deterministic repeat inference and invalid/non-face image rejection on cv-service."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import app.main as main_mod  # noqa: E402

HERO_PATH = ROOT.parent / "mobile" / "assets" / "images" / "hero-analysis-portrait.jpg"


def main() -> int:
    os.environ.pop("CV_SERVICE_API_KEY", None)
    hero_bytes = HERO_PATH.read_bytes()

    with TestClient(main_mod.app) as client:
        # (a) Deterministic repeat scans on identical input
        r1 = client.post("/v1/analyze", files={"file": ("hero.jpg", hero_bytes, "image/jpeg")})
        r2 = client.post("/v1/analyze", files={"file": ("hero.jpg", hero_bytes, "image/jpeg")})
        assert r1.status_code == 200 and r2.status_code == 200
        d1, d2 = r1.json(), r2.json()
        assert d1["analysisStatus"] == "completed" and d2["analysisStatus"] == "completed"
        assert d1["overallScore"] == d2["overallScore"], "overallScore drifted across repeat scans"
        assert d1["metrics"] == d2["metrics"], "metrics drifted across repeat scans"
        assert d1["confidence"] == d2["confidence"], "confidence drifted across repeat scans"
        assert d1["tZone"]["pixelCount"] == d2["tZone"]["pixelCount"]
        assert d1["uZone"]["pixelCount"] == d2["uZone"]["pixelCount"]
        print(f"DETERMINISM_OK score={d1['overallScore']} conf={d1['confidence']['score']} {d1['confidence']['level']}")

        # (b) Invalid / non-face image handling (must reject, never emit fake scores)
        blank = np.full((640, 480, 3), 120, dtype=np.uint8)
        rng = np.random.default_rng(7)
        blurry = cv2.GaussianBlur(rng.integers(0, 255, (640, 480, 3), dtype=np.uint8), (31, 31), 10)
        overexposed = np.full((640, 480, 3), 252, dtype=np.uint8)

        for label, img in (("blank", blank), ("blurry", blurry), ("overexposed", overexposed)):
            ok, buf = cv2.imencode(".jpg", img)
            assert ok
            res = client.post("/v1/analyze", files={"file": (f"{label}.jpg", buf.tobytes(), "image/jpeg")})
            assert res.status_code == 200
            body = res.json()
            assert body["analysisStatus"] == "rejected_quality", f"{label} was not rejected"
            assert body["metrics"] is None and body["overallScore"] is None
            codes = [i["code"] for i in body["quality"]["issues"]]
            assert "NO_FACE" in codes, f"{label} missing NO_FACE"
            print(f"REJECT_OK {label}: {codes}")

    print("ALL_DETERMINISM_TESTS_PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

