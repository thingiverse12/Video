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
