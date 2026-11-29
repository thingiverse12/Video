# Speltestagent — rapport

Genererad: 2026-11-29T18:20:44.052Z

**Resultat:** 26/26 godkända (0 fel, 0 varningar)

## Kontroller

- ✅ startGame sätter state=playing
- ✅ Styringång ändrar yaw — Δyaw 0.15
- ✅ Farten överstiger 90 km/h med gas — topp 158 km/h
- ✅ Framsteg: > 300 m — 1017 m
- ✅ Krasch inträffade (backen har faror)
- ✅ Game over-flödet triggade — dist 1017 m, 0 portar
- ✅ Inga fel under 60 s spel
- ✅ Logiktid < 6 ms/frame — 0.54 ms
- ✅ HUD-poäng = meter + portar×100 — HUD 1017 ≈ 1017
- ✅ Restart nollställer dist/fart/portar/krasch — dist 0, speed 4.0
- ✅ Restart nollställer positionen — x 0, z 0
- ✅ Efter restart rullar spelet vidare (dist ökar, fart byggs) — dist 5.1 m
- ✅ Totalt passiva spelare kraschar förr eller senare — dist 199 m
- ✅ Game over-skärmen renderas (overlay synlig)
- ✅ Game over-panelen innehåller statistik
- ✅ Kraschen spawade partiklar (effekt)
- ✅ Full gas rakt fram: krasch inom 60 s (banan kräver styrsel) — krasch vid frame 367
- ✅ Chunkströmning: no Mindre än 9 chunkar i minnet — 7 chunkar
- ✅ Chunkar strömmar framåt (inga bakom spelaren kvar) — spelare 3, äldst 2
- ✅ Fysiktillstånd NaN-säkert efter krasch
- ✅ Broms sänker farten markant — 135 → 0 km/h
- ✅ Farten går inte under 0 — 0.00
- ✅ Teleport in i träd ger krasch — trädmål hittat
- ✅ Efter krasch visas game over
- ✅ Rekord sparas i localStorage — best=2
- ✅ Ljudknapp togglar utan fel
