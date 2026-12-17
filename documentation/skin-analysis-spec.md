# GwangLab Skin Analysis Specification (`algorithmVersion: 1.0.0`)

## Pipeline
`quality check -> landmarks / zone masks -> CIE L*a*b* conversion -> per-zone features -> normalised scores (0-100) -> insights & 12x12 heatmap`

## Quality Gate
- **Resolution**: Minimum `120x120` px.
- **Skin Coverage**: Central facial oval must contain `>= 22%` skin-chrominance pixels.
- **Exposure**: Mean CIE `L*` must be between `22` and `91`.
- **Sharpness**: Mean local Laplacian gradient must be `>= 1.8`.

## Five-Axis Glass Skin Metrics (0–100, higher = more favourable visual appearance)
1. **Luminosity**: Weighted blend of `L*` proximity to balanced target (`64`) and `L*` uniformity (`stdL`).
2. **Hydration & Sebum Balance**: Evaluates specular shine ratio (`L* > 76` with low chroma) and T-zone vs U-zone specular balance.
3. **Pore Texture**: Inverse of high-frequency local `L*` neighbor contrast.
4. **Tone Evenness**: Inverse of combined `stdL`, `stdA`, and `stdB` across the zone.
5. **Barrier Redness**: Inverse of elevated `a*` relative to the face baseline.

**Overall Score**: Equal-weighted arithmetic mean of the 5 metrics, rounded to the nearest integer.

## Disclaimer
All results are cosmetic estimates from RGB images and do not measure biological hydration, sebum production, pore depth, or barrier integrity.
