# GwangLab Skin Analysis Specification Summary

> **Authoritative Formula Reference:** See [SKIN_ANALYSIS_FORMULAS.md](SKIN_ANALYSIS_FORMULAS.md) for the complete `kglow-mp478-lab-v2.0.0` D65 CIE `L*a*b*` equations, mask erosion rules, normalization ranges, and scoring weights.

## Active Server-Authoritative Pipeline (`kglow-mp478-lab-v2.0.0`)

`EXIF transpose → in-memory decode → MediaPipe Face Landmarker (478 landmarks) → quality & head-pose gate → capture confidence score → eroded zone masks → D65 CIE L*a*b* float32 conversion → 5 cosmetic metrics + weighted Glass Skin score → 12×12 polygon-masked heatmaps & observations`

- **Runtime:** Python 3.12 FastAPI microservice (`cv-service/`), invoked privately by Express (`POST /api/scans/validate` and `POST /api/scans/analyze`).
- **Standard K-Beauty Zone Grouping:**
  - **`tZone`**: `forehead`, `nose`, `chin` (with `chin` also returned individually).
  - **`uZone`**: `leftCheek`, `rightCheek`.
  - **`underEye`**: combined `underEyeLeft` + `underEyeRight`.
  - Eyes and lips are explicitly excluded from skin sampling masks.
- **Capture Quality Gate (no bypass):** Rejects low resolution, `0` or `>1` faces, extreme framing, severe lighting (`TOO_DARK`, `TOO_BRIGHT`), blur (`BLURRY`), and steep head angles (`WRONG_ORIENTATION`) with HTTP `422 QUALITY_CHECK_FAILED` — never persists rejected scans or fakes scores.
- **Capture Confidence (`0..100`):** Combines sharpness, lighting, head pose, and bilateral cheek symmetry (`high >= 80`, `medium 55..79`, `low < 55`). Mild head turns (`MILD_HEAD_TURN`) or cheek asymmetry (`< 0.60`) cap confidence at `<= 79` (`medium`); failed quality caps at `<= 40` (`low`).
- **Weights:** `hydrationSebumBalance` `0.25`, `luminosity` `0.22`, `poreTexture` `0.20`, `toneEvenness` `0.18`, `barrierRedness` `0.15`.
- **Skin-Tone Fairness:** Replaced legacy fixed `L* = 64` centering and absolute `a* > 16` redness penalties with skin-tone-relative specular shine, intra-zone uniformity, and baseline-relative `a*` elevation.

## Legacy Reference Engine (`mobile/src/engine/skinAnalysis.ts`)
- Retained solely as a reference unit test (`skinAnalysis.test.ts`); **no longer called** by `mobile/app/(tabs)/scan.tsx`.
- Legacy pre-v2 scans stored in MongoDB remain readable in Scan History & Results (using the legacy static-oval `0..100` heatmap fallback in `Charts.tsx`).

## Calibration Status
- Tested cleanly on synthetic negative frames and 2 bundled studio portraits (`hero-analysis-portrait.jpg` → `confidence=94 high`, `hero-scan-portrait.jpg` → `confidence=79 medium`).
- Real-world calibration on personal dim, backlit, turned `>22°`, 2-face, phone EXIF-rotated, and varied skin-tone portraits remains tracked in [ACCEPTANCE_CRITERIA_TRACKER.md](ACCEPTANCE_CRITERIA_TRACKER.md).

## Cosmetic-Only Disclaimer
All metrics, heatmaps, and qualitative labels are **cosmetic image-based indicators** from standard RGB photographs. They do not measure biological corneometer hydration, sebometer output, pore depth, or clinical barrier integrity, and do not constitute a medical diagnosis.
