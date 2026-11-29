# Visuell agent — rapport

Genererad: 2026-11-29T18:20:41.649Z

![Projicerad vy från spelets kamera](scene-preview.png)

**Pixelregioner:** topp `rgb(31,57,97`) · mid `rgb(195,193,199`) · botten `rgb(223,214,199)`

**Renderer:** 59 draw calls, 18434 tri/frame · logik 2.13 ms/frame

## Kontroller

- ✅ Import + 10 frames utan fel
- ✅ Renderer ritar content — 59 draw calls, 18434 tri/frame
- ✅ Logiktid per frame < 6 ms (FPS-proxy) — 2.13 ms/frame
- ✅ Ljussättning: hemisfär + sol + strålkastare — hemi 1, dir 1, spot/point 1
- ✅ Dimma matchar skymningshorisonten — #a9b9cf
- ✅ Granar + snökapor + stenar instansierade — 88 granar (88 kapor), 33 stenar
- ✅ Minst 8 hinder på kommande 150 m — 30 hinder
- ✅ Skotern på marken — Δy = 0.00
- ✅ Kamera bakom skotern — dist 12.6, dot 0.94
- ✅ Inga NaN/Infinity i speltillståndet
- ✅ Projektorn ritar primitiver (ingen tom vy) — 784 primitiver projicerade
- ✅ Himmel: blå dominant i toppen — rgb(31,57,97)
- ✅ Horisont: varm ton (bärnsten) — rgb(195,193,199)
- ✅ Snöfält: ljust nere i bild — luma 215
- ✅ Kontrast topp ↔ botten (djup i kompositionen) — Δ160
- ✅ UI: Glaspanel (backdrop-filter)
- ✅ UI: Fredoka-typografi
- ✅ UI: Viewport för mobil
- ✅ UI: Isblå palett (--ice)
- ✅ UI: Bärnsten-accent (--amber)
- ✅ UI: Vinjett för djup
- ✅ UI: Fartmätare
- ✅ WCAG: HUD-text mot glaspanel ≥ 4.5 — ratio 5.66
- ✅ WCAG: knapptext ≥ 3.0 (stor text) — ratio 3.30
