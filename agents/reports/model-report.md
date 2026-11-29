# Modellagent — rapport

Genererad: 2026-11-29T18:20:41.289Z

Fil: `src/models.js`

## Modellstatistik

| Mått | Värde |
|---|---|
| Trianglar | 1064 |
| Meshar | 31 |
| Material | 13 |
| Bredd × Höjd × Längd | 1.20 × 1.57 × 3.14 |

## Kontroller

- ✅ Skotern har rimlig polybudget (< 1200 tri) — 1064 triangeln, 31 meshar
- ✅ Alla vertexpositioner är ändliga (ingen NaN)
- ✅ Bredd 0.9–1.4 — 1.20
- ✅ Höjd 1.4–2.1 — 1.57
- ✅ Längd 2.3–3.4 — 3.14
- ✅ Skotern vilar vid marken (bbox-min y ≈ 0–0.3) — 0.14
- ✅ Materialantal ≤ 14 (instansvänligt) — 13 material
- ✅ Strålkastare (Spot/PointLight) finns
- ✅ Emissiv lykta finns
- ✅ Förare (kropp+hjälm+armar) finns — 4 delar
- ✅ Spelet startar med agentgenererade modeller (30 frames, 0 fel) — ok
- ✅ Granar instansierade — 88 granar, 88 stammar
- ✅ Stenar instansierade — 33 stenar
- ✅ Snökapor == antal granar — 88 kapor mot 88 granar
- ✅ Renderer ritar (draw calls > 0) — 60 calls, 18436 tri/frame
