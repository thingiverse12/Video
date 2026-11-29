# 🛷 Skoterbacken

Ett 3D-spel byggt med Three.js: åk skoter ner för en oändlig, snöig backe!

## Så spelar du

- **Styr:** `A`/`D` eller `←`/`→`
- **Gas:** `W` (håll inne för toppfart)
- **Broms:** `S`
- **Pekskärm:** håll inne vänster/höger halva av skärmen för att svänga — gasen går automatiskt

Undvik träd och stenar, hoppa från kullarna och ta de röda **slalomportarna** för +100 poäng.
Poängen räknas som meter + portbonus. Bästa poäng sparas lokalt.

## Kör spelet

Det är en helt statisk webbsida — servera mappen med vilken webbserver som helst:

```bash
python3 -m http.server 8000
# öppna http://localhost:8000
```

## Teknik

- **Three.js r160** (ESM, inkopierad i `lib/` — inga externa CDN-hämtningar)
- Proceduralterräng: oändlig backe genererad i bitar (chunks) med value noise — mogler att hoppa från, dalväggar på sidorna
- Instansierade meshar för träd och stenar, partiklar för snöfall och snösim från bandet
- Jukat motorsound via WebAudio (frekvensen följer farten)
- Mobilstöd via touch-styrning

## Agenterna 🤖

Tre headless-agenter bygger, "ser" och spelar spelet (kör `npm run agents`):

| Agent | Fil | Uppgift | Senaste resultat |
|---|---|---|---|
| **Modellagenten** | `agents/model-agent.mjs` | Äger mallen till 3D-modellerna — genererar `src/models.js`, validerar geometri, material, proportioner och att spelet ritar dem | 15/15 |
| **Visuella agenten** | `agents/visual-agent.mjs` | "Ser" spelet: projicerar hela scenen med spelkamerans matriser till en PNG (`agents/reports/scene-preview.png`), analyserar pixlar (palett, kontrast), scengraf och WCAG i UI:t | 24/24 |
| **Speltestaren** | `agents/playtest-agent.mjs` | Spelar spelet med 4 profiler (gap-sökande AI, passiv, fullgas, bromsare) och kräver affärsreglerna: scoring, portar, rekord, restart, chunkströmning, NaN-säkerhet | 26/26 |

Rapporter skrivs till `agents/reports/*.md`. Modellagenten skriver om modellfilen med
`node agents/model-agent.mjs --write`.

Agenterna kör i ren Node utan GPU: renderern stubbas via en semantisk
WebGL-mock (`agents/helpers/fake-gl.mjs`), DOM/canvas/tid mockas i
`agents/helpers/env.mjs` (virtuell klocka → deterministiska frames), och den
visuella agenten ritar en riktig PNG med en egen mjukvaru-projektor.

**Fynd agenterna redan gjort:**
- `PointLight` har ingen `.target` i Three.js — strålkastaren kraschade spelet; bytt till `SpotLight`
- Skymningens varma horisontband låg under terrängens dimma och var osynligt — flyttat till synlig höjd
- Svårighetsgraden kalibrerad: blind AI dör ~200 m, gap-sökande AI når >1000 m
