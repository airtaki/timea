# TIMEA

**T**öbbnyelvű **I**nformációs és **Me**netrendi **A**sszisztens

Állomási utastájékoztató demó. GTFS-menetrend alapján lejátssza egy vasútállomás egy napját: kiírja a közelgő vonatokat, és magyarul, majd angolul be is mondja az eseményeket, a megszokottnál modernebb mondatokkal.

> Pécs felé öt perc múlva indul a Mecsek InterCity, a második vágányról. Indulás: tizennyolc óra két perc.

> [!WARNING]
> Ez szimuláció, nem valódi utastájékoztatás. A késések, a vágányváltozások és a kimaradások kitaláltak. Utazáshoz a vasúttársaság hivatalos tájékoztatását használd.

## Állapot

A projekt fejlesztés alatt áll. A mintamenetrenddel már végigjátszható egy nap, a valódi menetrend letöltése (`npm run gtfs:fetch`) még nem készült el.

- [x] 1. Hangpróba
- [x] 2. Menetrend
- [x] 3. Események és mondatok
- [x] 4. Felület és hang
- [ ] 5. Valódi MÁV-adat
- [ ] 6. Kiadás

## Indítás

Node.js 22 vagy újabb LTS-verzió kell hozzá, az ajánlott a 24-es.

```bash
git clone https://github.com/airtaki/timea.git
cd timea
npm install
npm run dev
```

Ezután nyisd meg a <http://localhost:3000> címet, és kattints a „Hang bekapcsolása” gombra.

A tábla sorai is kattinthatók: a kattintás lejátssza az adott vonat érvényes bemondását. Ha még nem volt ilyen, az óra a vonat következő bemondására ugrik.

Kulcs és beállítás nélkül is működik: ilyenkor a kitalált mintamenetrend fut, és a böngésző beépített hangja szól. A magyar hang megléte és minősége a gépeden múlik.

## Beállítások

Másold az `.env.example` fájlt `.env` néven. Minden sor elhagyható.

| Változó | Mire való | Nélküle |
| --- | --- | --- |
| `PORT` | A szerver portja | `3000` |
| `MAV_API_KEY` | Valódi menetrend letöltése | Mintamenetrend |
| `ELEVENLABS_API_KEY` | Természetes hang | A böngésző hangja |
| `ELEVENLABS_VOICE_ID` | A választott hang azonosítója | A böngésző hangja |
| `ELEVENLABS_MODEL` | Hangmodell | `eleven_v4_turbo` |
| `SIM_SEED` | A szimuláció magja: azonos érték, azonos nap | `1` |

Az ElevenLabs fizetős szolgáltatás. Az elkészült hang a `.cache/tts/` mappába kerül, így ugyanaz a mondat csak egyszer kerül pénzbe. Hangfájl csak akkor készül, ha a hang be van kapcsolva, és előre mindig csak a következő bemondásé.

### Valódi menetrend

1. Kérj saját kulcsot a [MÁV fejlesztői felületén](https://nap.mavcsoport.hu/igenybejelento.php).
2. Írd be a `.env` fájlba, a `MAV_API_KEY` sorba.
3. Futtasd az `npm run gtfs:fetch` parancsot.

A letöltött adat a `data/gtfs/` mappába kerül, és ott is marad. A [felhasználási feltételek](https://www.mavcsoport.hu/sites/default/files/gtfs_zip_gtfs-rt_felhasznalasi_feltetelek_v1_0.pdf) szerint harmadik félnek nem adható tovább, és engedély nélkül nyilvánosan sem közölhető újra. Ezért a repóban sincs valódi adat, és nyilvános oldalon se futtasd vele a programot.

## Parancsok

| Parancs | Feladat |
| --- | --- |
| `npm run dev` | Indítás fejlesztéshez |
| `npm run build`, `npm start` | Éles build és indítás |
| `npm test`, `npm run typecheck` | Tesztek és típusellenőrzés, együtt: `npm run check` |
| `npm run day -- --station "<név>" --date <dátum>` | Egy állomás napja szövegként. Dátum nélkül a mai nap |
| `npm run voice:test` | Hangminták készítése ElevenLabs-szal, fizetős. A `-- --dry-run` csak a karaktereket számolja meg |
| `npm run sample:gtfs` | A mintamenetrend újragenerálása a `data/sample/` mappába |
| `npm run gtfs:fetch` | A MÁV-menetrend letöltése |

## Hogyan működik

1. A program beolvassa a menetrendet, és összeállítja a kiválasztott állomás napját. Adatbázis nincs.
2. A szimuláció vágányt, késést és zavart ad hozzá. A véletlen megismételhető, ezért az időcsúszkát visszahúzva ugyanaz történik.
3. Sablonokból elkészülnek a magyar és az angol mondatok. Nyelvi modell nem vesz részt benne.
4. A felület kiírja, a hangmotor felolvassa őket. Ha az ElevenLabs nem elérhető, a böngésző hangja szól, ha az sincs, a felirat akkor is látszik.

**Tudatos egyszerűsítések**

- Egy nap a menetrendi napot jelenti. Az előző napról éjfél után áthúzódó vonatok nem látszanak.
- A megállás nélkül áthaladó vonatok hiányoznak, mert a GTFS nem tartalmazza őket.
- Ha a menetrendben nincs vágány, azt is a szimuláció adja. A vágányok száma a `config/stations.json` fájlban állomásonként megadható, alapértelmezés szerint 6.
- Minden állomás napja külön szimuláció: ugyanaz a vonat az egyik állomáson késhet, a másikon pontos lehet.
- A 3–4 perces késés csak a táblán látszik, bemondás nem szól róla.
- Ha az időcsúszkát elhúzod, a kihagyott bemondások utólag nem hangzanak el.
- Hang csak normál sebességnél szól, gyorsításkor csak a felirat változik.

## Hálózat

Az alkalmazás csak a saját gépről és a `192.168.0.0/16` helyi hálózatból érhető el, például telefonról a gép `192.168.x.x` címén. Minden más kapcsolatot bont. Nyilvános üzemeltetésre nem készült.

## Fejlesztés és kiadás

A fejlesztés a `develop` ágon folyik. A `main` ágra csak kiadás kerül, a `develop` ágról nyitott pull requesttel:

1. `npm run release:prepare minor` (vagy `patch`, `major`): megemeli a verziót, és commitolja a `develop` ágra.
2. Pull request a `main` ágra. A címe a kiadás alcíme, a leírása a kiadási jegyzet.
3. Egyesítés után a GitHub Actions elkészíti a taget és a kiadást.

Új bemondási nyelvhez egy fájl kell a `lib/announce/languages/` mappába, és egy sor az ottani `index.ts` listájába.

## In English

TIMEA is a local demo of a railway station passenger information system. It plays back one day at a station from a GTFS timetable, with captions and spoken announcements in Hungarian and English. Delays, platform changes and cancellations are simulated. It runs without any keys, using an invented sample timetable and the browser's built-in voice. For real Hungarian timetable data, request your own key from MÁV. The data must not be redistributed, so it is not included here. This is a learning project under development, not a source of real travel information.

## Licenc

A kód [MIT licencű](LICENSE). A licenc nem terjed ki a MÁV menetrendi adataira és az ElevenLabs szolgáltatására, ezekre a saját feltételeik érvényesek. A projekt nem áll kapcsolatban a MÁV-csoporttal.
