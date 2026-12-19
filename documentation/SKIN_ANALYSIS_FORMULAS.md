# GwangLab Skin Analysis Formulas (`kglow-mp478-lab-v2.0.0`)

> **Cosmetic-Only Disclaimer:** All metrics and heatmaps are **cosmetic, image-based visual indicators** computed from standard RGB photographs. They do **not** measure biological hydration (corneometer), sebum secretion (sebometer), pore depth, or clinical skin barrier integrity, and they are **not** a medical diagnosis.

---

## 1. Pipeline Overview
1. EXIF transpose (`PIL.ImageOps.exif_transpose`) in memory — zero disk writes.
2. MediaPipe Face Landmarker (`face_landmarker.task` float16, **478 landmarks**: 468 mesh + 10 iris).
3. Quality & head-pose gate (`app/quality.py`) + capture confidence (`app/confidence.py`). If `quality.passed == False`, scoring aborts with `analysisStatus = "rejected_quality"` and `metrics = null`.
4. Facial zone polygon masks (`app/zones.py`) clipped inside `faceOval`, excluding `leftEye`, `rightEye`, and outer `lips`.
5. Proportional mask erosion (`k = odd(clamp(round(faceW * 0.012), 3, 15))`, fallback to un-eroded clipped mask if `< 40 px`). Core zones (`forehead`, `nose`, `leftCheek`, `rightCheek`, `chin`) require `>= 40` valid pixels or return `rejected_quality` (`INSUFFICIENT_ZONE_PIXELS`).
6. D65 sRGB → float32 CIE `L*a*b*`, per-zone metrics, weighted Glass Skin score, and `12×12` polygon-masked heatmaps.

---

## 2. Standard K-Beauty Zone Grouping
| Group | Member Zones | Notes |
|---|---|---|
| **`tZone`** | `forehead`, `nose`, `chin` | Standard K-Beauty T-zone (`chin` also returned individually) |
| **`uZone`** | `leftCheek`, `rightCheek` | Subject-anatomical left/right cheeks |
| **`underEye`** | `underEyeLeft`, `underEyeRight` | Combined mask + individual left/right records |

---

## 3. D65 sRGB → CIE `L*a*b*` Conversion (Float32)
Normalized RGB `c ∈ [0, 1]`:
- Linearization: `c_lin = c / 12.92` if `c ≤ 0.04045`, else `((c + 0.055) / 1.055)^2.4`
- XYZ (D65 reference white `Xn = 0.95047, Yn = 1.00000, Zn = 1.08883`):
  - `X = (0.4124564 R + 0.3575761 G + 0.1804375 B) / Xn`
  - `Y = (0.2126729 R + 0.7151522 G + 0.0721750 B) / Yn`
  - `Z = (0.0193339 R + 0.1191920 G + 0.9503041 B) / Zn`
- `f(t) = cbrt(t)` if `t > 216/24389`, else `((24389/27)·t + 16) / 116`
- `L* = 116·f(Y) − 16` (`0..100`), `a* = 500·(f(X) − f(Y))` (`-128..127`), `b* = 200·(f(Y) − f(Z))` (`-128..127`).

---

## 4. Five Cosmetic Metrics (`15..98`, Integer Clamped)

All features are computed strictly inside masked skin pixels. Texture gradient is scale-normalized by downscaling `L*` to a canonical face width of `220 px` (`cv2.INTER_AREA`).

| Metric | Weight | Skin-Tone-Fair Formula |
|---|---|---|
| **Hydration & Sebum Balance** | `0.25` | `specular = ((L* > medianL + 14) ∧ (chroma < faceMedianChroma + 4)) ∨ (L* > 92)`. `score = 94 − |specularRatio − 0.05|·260 − |tZoneSpec − uZoneSpec|·140`. |
| **Luminosity** | `0.22` | `smooth = 100 − stdL·3.0`; `lift = p90L − medianL` (`100` in `[3, 12]`, gentle flat/harsh taper outside); extreme clip penalty only if `medianL < 18` or `> 93`. `score = 0.65·smooth + 0.35·liftScore − clipPenalty`. |
| **Pore Texture** | `0.20` | `localContrast = mean((|dL/dx| + |dL/dy|) / 2)` on canonical scale inside eroded mask. `score = 98 − localContrast·13.5`. |
| **Tone Evenness** | `0.18` | `dispersion = 0.6·stdL + 1.8·stdA + 1.1·stdB`. `score = 98 − dispersion·2.5`. |
| **Barrier Redness** | `0.15` | `relElev = max(0, meanA − faceMedianA)`; `elevatedRedRatio = frac(a* − faceMedianA > 4.5)`. `score = 96 − relElev·6.5 − elevatedRedRatio·48`. |

- **Overall Metric Aggregation:** `overallMetric[k] = round(0.5 · tZone[k] + 0.5 · uZone[k])` (prevents larger cheeks from drowning out the T-zone).
- **Overall Glass Skin Score:** `round(∑ overallMetric[k] · weight[k])`.
- **Weight Rationale:** Prioritizes K-Beauty *Chok-Chok* hydration-sebum equilibrium (`0.25`), followed by healthy light bounce (`0.22`), surface smoothness (`0.20`), tone uniformity (`0.18`), and localized calm/redness (`0.15`).
- **Sok-Geonjo Observation Cue:** Triggered when `tZone.oilinessLevel > uZone.oilinessLevel + 10` **and** `uZone.poreTexture < tZone.poreTexture − 4`.

---

## 5. Legacy Comparison (`skinAnalysis.ts` vs. `kglow-mp478-lab-v2.0.0`)

| Dimension | Legacy `skinAnalysis.ts` (`1.0.0`) | New `cv-service` (`kglow-mp478-lab-v2.0.0`) |
|---|---|---|
| Face geometry | Hardcoded rectangular boxes + static `landmarksSummary` | Real **478-pt** MediaPipe landmarks + eroded polygons |
| Exclusions | None (could include eyes, lips, brows, hair) | Eyes, outer lips & oval boundary masked out |
| Luminosity bias | Centered at fixed `meanL = 64` (penalizes deep & fair tones) | Smoothness + relative highlight lift (skin-tone-fair) |
| Redness bias | Penalized absolute `meanA > 16` (penalizes warm undertones) | Relative `meanA − faceMedianA` + elevated fraction |
| T-zone / U-zone | `chin` inside `uZone` | Standard K-Beauty: `chin` inside `tZone` (also individual) |
| Quality gating | Bypassable heuristic skin-color ratio | Hard gate: pose, face count, blur, exposure, framing |
| Confidence score | Missing | Deterministic `0..100` (`high`/`medium`/`low`) with hard caps |
| Heatmaps | Whole-image grid masked by static ellipse | Polygon-masked `12×12` (`0..1`) + binary `heatmapFaceMask` |

---

## 6. Confidence Score & Caps (`app/confidence.py`)
Equal weights (`0.25` each): `sharpness`, `lighting`, `headPose`, `symmetry` (`min/max` cheek visibility + framing).
- `high`: `≥ 80` | `medium`: `55..79` | `low`: `< 55`
- **Hard failure cap:** `quality.passed == False` → `score ≤ 40`, `level = "low"`.
- **Advisory/symmetry cap:** Any `severity == "warning"` issue (e.g., `MILD_HEAD_TURN`) or cheek ratio `< 0.60` → `score ≤ 79`, `level = "medium"`.

---

## 7. Polygon-Masked `12×12` Heatmaps (`app/heatmaps.py`)
- Grid: `144` row-major cells over `faceOval \ exclusions`.
- Cells with `< 10%` valid skin coverage output `heatmapFaceMask[i] = 0` and `0.0` in all 4 layers.
- Normalized `0.0..1.0` layers:
  - `oiliness`: relative specular fraction × `3.5`
  - `redness`: `max(0, cellMeanA − faceMedianA) / 9.0`
  - `texture`: scale-normalized local `L*` gradient / `5.5`
  - `hydration`: `0.65·(1 − texture) + 0.35·(1 − min(1, |oiliness − 0.18|·1.4))` *(image-based proxy only)*

---

## 8. Scientific Limitations
1. Ambient lighting color temperature (warm tungsten vs. cool daylight) can shift `a*`/`b*` and `specularRatio`.
2. Camera HDR, auto-white-balance, beauty filters, or makeup distort surface contrast and shine.
3. RGB imaging cannot detect sub-surface hydration, sebum chemistry, barrier lipids, or medical dermatologic conditions.

