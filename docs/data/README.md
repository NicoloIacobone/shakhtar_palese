# I file dati del sito — guida per il me stesso di fra tre mesi

> I percorsi in questa guida (`data/`, `assets/`, `admin/`) partono da `docs/`, la cartella che contiene il sito.

Tutto quello che vedi sul sito viene da questi file. Il sito è statico: non c'è
un database, non c'è un pannello online. Si modifica un file qui, si fa push,
e dopo circa un minuto il sito è aggiornato.

**Tre regole che valgono per tutti i file:**

1. Sono file **JSON**. Le virgolette sono obbligatorie attorno al testo, e
   **non ci va la virgola dopo l'ultimo elemento** di una lista. È l'errore
   che farai il 90% delle volte.
2. Le date si scrivono sempre **`"2026-09-10"`** (anno-mese-giorno), gli orari
   sempre **`"20:30"`**. Mai `10/09/2026`.
3. Quando hai finito, **controlla prima di pubblicare**:
   ```
   ./.venv/bin/python tools/check_data.py
   ```
   Ti dice esattamente cosa è rotto e in quale riga. Se non dice niente, sei a posto.

Se non ti va di scrivere JSON a mano c'è il **pannello locale**: fai partire il
server (`./.venv/bin/python -m http.server --directory docs`), apri
<http://localhost:8000/admin/>, modifica nei form, scarica il file aggiornato e
mettilo qui al posto del vecchio.

---

## `config.json` — i dati della squadra

Nome, email, social, campo di casa. Compaiono nell'header, nel footer e nella
pagina Contatti. **È l'unico posto dove cambiarli**: se cambi l'email qui,
cambia ovunque nel sito.

| campo | cosa contiene |
|---|---|
| `sito.nome` | il nome che compare in alto e nel footer |
| `sito.tagline` | la frase sotto il nome nella home e nel footer. Per andare a capo scrivi `\n` dentro le virgolette: `"Prima frase.\nSeconda frase."` |
| `sito.base_url` | l'indirizzo del sito online. Serve per le anteprime dei link. **Non cambiarlo** a meno che tu non rinomini il repo |
| `social.instagram` / `social.tiktok` | l'handle **senza la @** (es. `shakhtar_palese`) |
| `social.email` | l'indirizzo email della squadra |
| `campo.*` | nome, indirizzo, link Google Maps e Instagram della struttura |
| `rosa.mostra_solo_presentati` | `true` = sul sito ci sono solo le persone gia' presentate con la loro locandina. `false` = ci sono tutti, con il placeholder per chi non ha ancora la foto |

## `rosa.json` — le persone della squadra

Tre liste: `giocatori`, `staff` e `tifosi`.

**Regola importante:** sul sito compaiono **solo le persone gia' presentate**,
cioe' quelle che hanno la loro locandina con `"pubblicato": true` in
`locandine.json`. Le altre restano qui, pronte, e appaiono nel momento in cui
accendi quel flag. Se preferisci mostrarli tutti subito, in `config.json` metti
`"mostra_solo_presentati": false`.

**L'ordine della griglia non si scrive qui: in cima c'è sempre l'ultimo
presentato.** Prima il reparto — attaccanti, centrocampisti, difensori,
portieri, cioè al contrario di come esce la squadra — poi, dentro il reparto, la
locandina più recente. Presentando la squadra da portiere ad attaccante i due
criteri coincidono; se esce qualcuno fuori sequenza, il suo reparto resta
comunque unito invece di spezzarsi. Chi non ha ancora la locandina (si vede solo
con `mostra_solo_presentati: false`) va in coda al suo reparto, per numero di
maglia.

### Un giocatore

| campo | note |
|---|---|
| `numero` | **il numero di maglia. E' la chiave che collega tutto**: statistiche e foto si agganciano a questo numero. Deve essere unico |
| `nome`, `cognome`, `ruolo` | obbligatori. `ruolo` = `Portiere`, `Difensore`, `Centrocampista` o `Attaccante` |
| `ruolo_sigla` | `POR`, `DEF`, `CEN`, `ATT`: e' quello che appare sulla card |
| `soprannome` | e' quello scritto in arancione sotto il nome |

Poi i due gruppi che si vedono nella scheda:

**Dati di base** — `numero`, `ruolo`, `piede`, `provenienza` (il quartiere),
`classe` (l'anno di nascita, es. `1998`).

`piede` è **testo libero**: puoi scrivere `destro`, ma anche
`"destro, ma solo se non guarda nessuno"`. Nessuno ti controlla.

**Segni particolari** — `posizione_preferita`, `frase_preferita`,
`superstizione` (quella pre-partita), `rito_post_allenamento`,
`skill_fuori_campo`.

**Caratteristiche** — il blocco `caratteristiche`, cinque valori interi **da 1 a
10**, che nella scheda diventano lo **spider chart**:

| campo | cosa misura |
|---|---|
| `lunghezza_capelli` | quanti capelli hai in testa. Con `1` finisci anche nel filtro **Pelati** della pagina Rosa: quel filtro prende solo i pelati veri, non i capelli corti |
| `lunghezza_pene` | vedi tu |
| `fame_gol` | quanto vuole segnare |
| `fiducia_presidente` | quanta ne ha nel presidente |
| `fiducia_allenatore` | quanta ne ha nell'allenatore |

Sono numeri **senza virgolette** (`"fame_gol": 9`, non `"9"`). Il modo comodo di
metterli è il pannello locale, scheda **Caratteristiche**: una riga per
giocatore, un cursore per valore, poi *Scarica rosa.json*. Se il blocco manca
del tutto lo spider chart semplicemente non compare nella scheda; se c'è, ci
devono essere **tutti e cinque** i campi — `check_data.py` te lo dice.

**Un campo lasciato vuoto semplicemente non compare nella scheda.** Non ci sono
buchi ne' trattini: meglio una scheda corta che una piena di caselle vuote. Puoi
quindi riempirli con calma, uno alla volta.

### Lo staff

Stessi campi, ma senza `numero` (quindi anche senza `piede` e senza
`caratteristiche`). In piu':

| campo | note |
|---|---|
| `codice` | la sigla: `ALL` allenatore, `PRS` presidente, `SMM` social media manager, `PH` fotografa (ammesse anche `DS`, `PREP`, `MAG`) |
| `ruolo` | il ruolo per esteso, che compare nella scheda |

Lo staff non ha statistiche e non compare nella pagina Statistiche. La sua
locandina si collega **col cognome**, non col numero: vedi sotto.

### I tifosi

La lista `tifosi` funziona **esattamente come lo staff**: stessi campi, stessa
card, stessa scheda, locandina agganciata al cognome. Cambiano solo le sigle
ammesse in `codice`: `TIF` tifoso, `ULT` ultras.

Nella pagina Rosa hanno un blocco tutto loro in fondo, sotto quello dello staff,
e un filtro *Tifosi* fra i chip in alto. Blocco e filtro compaiono **solo quando
c'e' dentro qualcuno gia' presentato**: finche' la lista e' vuota la pagina e'
identica a prima.

Il cognome dev'essere diverso da quelli dello staff: la locandina si aggancia a
quello, e due omonimi si scambierebbero la foto. `check_data.py` te lo dice.

**La foto non si scrive qui.** Si aggancia da sola: vedi `locandine.json`.

`"_placeholder": true` significa "questi dati sono ancora inventati". I nomi, i
numeri e i ruoli sono veri; classe, frase preferita, superstizione, rito, skill
e i cinque valori delle caratteristiche sono segnaposto scritti da Claude:
**falli confermare dai diretti interessati**, poi togli il flag.

## `statistiche.json` — i numeri dei giocatori

Una riga per giocatore, agganciata alla rosa tramite `numero`.

**Si aggiornano tutti da soli**: `tools/sync_torneo.py` li conta partita per
partita dall'archivio `dettagli.json` (più sotto). Se li cambi a mano, al giro
successivo vengono riscritti: un numero sbagliato si corregge nella partita
giusta di `dettagli.json`.

`gol`, `ammonizioni`, `espulsioni`, `mvp` sono tutti numeri interi, mai
negativi, mai fra virgolette: `"gol": 4` va bene, `"gol": "4"` no.

**Il voto del portiere.** Chi ha giocato almeno una partita in porta ha anche
`"voti_portiere": {"somma": 73, "partite": 9}`: la somma dei voti presi da
portiere e in quante partite (dal dettaglio di ogni partita, controllati con la
classifica "portieri" del torneo). Il portiere per regolamento non può essere
MVP, quindi per chi in `rosa.json` ha `"ruolo": "Portiere"` il sito mostra il
**voto medio** al posto degli MVP: nella sua scheda ("voto", es. 8,1) e nella
colonna MVP della tabella Statistiche (dove per l'ordine conta come 0 MVP).
Il voto ha un decimale e la virgola. Chi ha giocato in porta una volta sola
senza essere il portiere (es. Michele De Tullio il 12 ottobre 2026) ha il campo,
ma il sito non lo mostra.

Se aggiungi un giocatore alla rosa, aggiungi anche la sua riga qui (all'inizio
tutta a zero): `check_data.py` te lo ricorda.

## `tornei.json` — classifica e calendario

Contiene **tutti** i tornei: quello in corso e l'archivio. Il campo `corrente`
in cima dice quale mostrare per primo e da quale prendere la prossima partita.

Adesso c'è solo il Torneo Birra Peroni: 6 squadre (noi, Borussia Enziteto,
FC Vision, Jalapeños, La Breda, Midal FC) e le nostre 20 partite dei 4 gironi.
**Classifica e calendario si aggiornano da soli** dal sito del torneo: vedi
*Aggiornamento automatico dal torneo* qui sotto. Finché nessuno ha giocato, la
pagina Tornei mostra la tabella in ordine alfabetico e con un trattino al posto
della posizione; dalla prima giornata in poi comanda il campo `pos`.

**Nel calendario ci sono solo le partite che giochiamo noi.** Le altre del
girone non servono: la classifica arriva già fatta dagli organizzatori.

### Aggiornamento automatico dal torneo

Il torneo usa Quick Tournament (<https://qt.at4s.it>), che pubblica i dati
tramite un'API pubblica. Lo script `tools/sync_torneo.py` li scarica e riscrive:

| file | cosa | cosa resta tuo |
|---|---|---|
| `tornei.json` | `classifica` intera, `calendario` (date, avversari, risultati), `stato` da `in_programma` a `in_corso` | `campo` e `note` di ogni partita, `regolamento`, tutto il resto |
| `dettagli.json` | l'archivio delle nostre partite giocate: le aggiunge, e le rilegge solo nei 3 giorni dopo la partita | le partite più vecchie, che puoi correggere a mano |
| `statistiche.json` | `gol`, `ammonizioni`, `espulsioni`, `mvp`, `voti_portiere`, contati da `dettagli.json` | tutti gli altri campi |

Il collegamento si fa con il campo **`quick_tournament_id`** del torneo: è il
codice lungo nell'indirizzo della pagina pubblica
(`qt.at4s.it/public/standings/`**`08df0e8e-…`**). Un torneo senza quel campo
non viene toccato: per un torneo nuovo basta aggiungerlo. I giocatori si
collegano per nome e cognome, e se non torna per numero di maglia.

**Gira da solo su GitHub** (`.github/workflows/sync-torneo.yml`): ogni ora la
sera e due volte di giorno, e fa commit solo se qualcosa è cambiato. Prima di
pubblicare lancia `check_data.py`: se i dati non tornano, non pubblica.
Per aggiornare subito: GitHub → *Actions* → *Sync torneo* → *Run workflow*,
oppure dal tuo computer `python3 tools/sync_torneo.py` (con `--check` dice
solo cosa cambierebbe).

Visto che anche GitHub fa i suoi commit, **prima di lavorare in locale fai
`git pull`**. `sync.command` lo fa già da solo prima del push.

Ogni torneo ha:

- `id` (senza spazi, es. `birra-peroni-2026`), `nome`, `stagione`,
  `instagram` (l'handle del torneo, senza @: **lascialo vuoto finché non lo sai**),
- `stato`: `in_corso`, `concluso` o `in_programma`,
- `nostra_squadra`: deve essere scritto **identico** al nome che usi in
  classifica e nel calendario, altrimenti la nostra riga non si evidenzia,
- `classifica`: una riga per squadra con `pos`, `squadra`, `punti`, `g` (giocate),
  `v`, `n`, `p`, `gf` (gol fatti), `gs` (gol subiti), `dr` (differenza reti).
  I punti devono valere `3×v + n` e la differenza reti `gf − gs`:
  `check_data.py` fa il conto al posto tuo,
- `calendario`: una riga per partita.

Per ogni partita:

| campo | note |
|---|---|
| `id` | una sigla univoca, es. `bp26-a1g8` (andata 1, giornata 8) |
| `giornata` | numero |
| `girone` | facoltativo, es. `"1º girone di andata"`. I gironi sono 4 e la giornata riparte da 1 in ognuno: senza questo, "Giornata 2" comparirebbe quattro volte |
| `data`, `ora` | `"2026-09-10"` e `"20:30"`. **Vuote solo se lo `stato` è `da_definire`** |
| `casa`, `ospite` | i nomi delle squadre, scritti come in classifica |
| `gol_casa`, `gol_ospite` | `null` finché non si gioca, poi i numeri |
| `stato` | `da_giocare`, `da_definire`, `giocata` o `rinviata` |
| `campo` | dove si gioca |
| `note` | facoltativo, appare sotto il risultato |

**`da_definire` = sappiamo con chi giochiamo, non ancora quando.** La partita
compare in fondo al calendario con scritto "data da definire" e **non** entra
nel countdown della home. Quando i capitani si accordano: riempi `data` e `ora`
e cambia lo `stato` in `da_giocare`. Se tutte le partite sono `da_definire`, in
home al posto del countdown compare "Date da fissare".

### Il regolamento in fondo alla pagina Tornei

Il campo facoltativo `regolamento` fa comparire la sezione **"Come funziona"**:

```json
"regolamento": {
  "gruppi": [
    { "titolo": "Struttura", "voci": ["prima riga", "seconda riga"] }
  ]
}
```

Ogni gruppo è una card, ogni voce un punto elenco. Se il torneo non ha il campo
`regolamento` (l'archivio, per esempio), la sezione non compare proprio.

**La "prossima partita" della home non si scrive da nessuna parte**: è la prima
partita `da_giocare` in ordine di data e ora. Il countdown si calcola da lì.
I risultati li scrive lo script: a mano servirebbe solo per un torneo senza
`quick_tournament_id` (gol nei due campi e `stato` a `giocata`).

## `media.json` — highlights e foto delle partite

⚠️ **Questo file lo scrive `tools/sync_media.py`.** Non modificarlo a mano: al
giro dopo verrebbe riscritto.

Sotto ogni risultato giocato (pagina Partite e home) compaiono due link,
**Highlights** e **Foto**, che aprono in una nuova scheda le cartelle del
Google Drive della squadra
(<https://drive.google.com/drive/folders/1C64yzzXfoCfgGAQxonBHh07CFBoLANvJ>).
Sono link normali: finché nessuno li tocca, il sito non chiede niente a Google.

**Come va organizzato il Drive** (è l'unica cosa che fai tu):

- una cartella per partita, che si chiama `N_BIRRA_PERONI`, dove **N è la
  giornata del torneo**, non l'ordine in cui le partite sono state giocate:
  1–5 = 1º girone di andata, 6–10 = 1º di ritorno, 11–15 = 2º di andata,
  16–20 = 2º di ritorno (la 8, per esempio, è `bp26-r1g3`). Lo script ricava
  la regola dagli `id` di `tornei.json`;
- dentro, le sottocartelle **`HIGHLIGHTS`** (video) e **`FOTO_BELLE`** (foto),
  scritte esattamente così. Le altre cartelle e i file sciolti vengono ignorati.

Un link compare solo se la sua sottocartella esiste e non è vuota; se mancano
tutte e due, la scheda resta com'era. Le partite non ancora giocate non
mostrano link anche se la cartella c'è già.

Il file contiene, per ogni partita (l'`id` del calendario), il nome della
cartella e i due indirizzi:

```json
"bp26-a1g1": {
  "cartella": "1_BIRRA_PERONI",
  "highlights": "https://drive.google.com/drive/folders/…",
  "foto": "https://drive.google.com/drive/folders/…"
}
```

**Gira da solo** nel workflow serale, subito dopo `sync_torneo.py`: le foto
caricate compaiono sul sito al primo giro dopo: ogni ora la sera
(dalle 18 a mezzanotte d'inverno, dalle 19 all'una d'estate) e due volte di
giorno (alle 8 e alle 14 d'inverno, un'ora dopo d'estate). Per farlo subito:
GitHub → *Actions* → *Sync torneo* → *Run workflow*, oppure
`python3 tools/sync_media.py` (con `--check` dice solo cosa cambierebbe).
Legge il Drive da una pagina di Google non documentata: se un giorno smette di
rispondere o cambia forma, lo script avvisa e **lascia il file com'è**, quindi
sul sito restano i link di prima e il resto del workflow va avanti.
`check_data.py` controlla che gli indirizzi siano cartelle di
`drive.google.com` (altrimenti non si pubblica) e avvisa se un `id` non è nel
calendario.

## `dettagli.json` — l'archivio delle partite (marcatori, cartellini, MVP, portieri)

Lo scrive `tools/sync_torneo.py`, ma **è un archivio**: per ogni nostra partita
giocata (l'`id` del calendario) tiene quello che il sito del torneo diceva nei
giorni della partita, e da qui si contano **tutti** i numeri di
`statistiche.json` (gol, cartellini, MVP, voti del portiere).

**Perché un archivio.** Quando un giocatore viene tolto dalla rosa del torneo,
l'app cancella i suoi gol anche dalle partite vecchie: è successo con Laricchia,
sostituito da Ferrareis, il cui gol del 12 ottobre 2026 (`bp26-a1g5`) era
sparito. Per questo:

- una partita si **rilegge dal torneo solo nei 3 giorni dopo la sua data**
  (gli arbitri caricano e correggono i referti); poi resta com'è;
- per rileggere apposta una partita vecchia:
  `python3 tools/sync_torneo.py --rileggi bp26-a1g5` (o `--rileggi tutte`).
  **Attenzione:** sovrascrive le correzioni a mano di quella partita;
- **le partite vecchie si possono correggere a mano** (aggiungere un gol
  cancellato, un autogol che l'app non segna): al giro dopo le statistiche si
  ricalcolano da sole. Nei 3 giorni dopo la partita una correzione a mano
  verrebbe riscritta: aspetta che passino.

```json
"bp26-a1g5": {
  "gol": [{"nome": "Ivan De Tullio", "numero": 9, "casa": true, "quanti": 3},
          {"nome": "Carlo Laricchia", "numero": 3, "casa": true, "quanti": 1},
          {"nome": "Autogol", "casa": true, "quanti": 1, "autogol": true},
          {"nome": "Giorgio Murdaca", "casa": false, "quanti": 1}],
  "ammoniti": [{"nome": "Umberto Esposito", "numero": 29, "casa": false}],
  "espulsi": [{"nome": "…", "casa": true, "doppio_giallo": true}],
  "mvp": {"nome": "Gianluca Tesser", "numero": 8, "casa": true},
  "portieri": {"casa": {"nome": "Michele De Tullio", "numero": 10, "voto": 8},
               "ospite": {"nome": "Luca Colangiuli", "voto": 7}}
}
```

- `casa`: `true` se la persona gioca nella squadra di casa (sul sito sta nella
  colonna di sinistra, come il punteggio).
- `numero`: **solo i nostri**, il numero di maglia di `rosa.json`. È quello che
  fa contare la riga nelle statistiche: un gol senza `numero` (un avversario,
  un autogol) si vede nei dettagli ma non va a nessuno.
- `quanti`: quanti gol (o cartellini) in quella partita; se manca vale 1.
- **I nomi:** i nostri come in `rosa.json`, riconosciuti per nome e cognome e
  poi per numero di maglia (ci sono tre De Tullio); gli avversari "Nome
  Cognome", con le iniziali maiuscole se il torneo li scrive tutti maiuscoli.
  Chi viene dalla panchina ha `"staff": true` e non conta nelle statistiche.
- **Le espulsioni:** il codice del sito del torneo dice rosso diretto = tipo 3,
  doppio giallo = tipo 4 (`"doppio_giallo": true`, che conta anche come
  ammonizione). Al 26 novembre 2026 nel torneo non ce n'è ancora stata
  nessuna. Un tipo di evento sconosciuto viene saltato con un AVVISO.
- **Una voce senza dati non c'è**, e sul sito la sua sezione non compare; una
  partita senza nessun dato non ha il pulsante "Dettagli".

Sul sito: nella pagina Partite il pulsante **Dettagli** sotto ogni risultato
allunga la scheda; in home apre una finestra con la scheda e i dettagli.

Se il dettaglio di una partita non risponde, quella partita resta com'era in
archivio (o arriva al giro dopo, con un AVVISO); il resto si aggiorna lo
stesso. `check_data.py` controlla la forma del file, che i `numero` esistano in
`rosa.json` e avvisa se un `id` non è nel calendario.

## `locandine.json` — le card di presentazione

⚠️ **Questo file lo genera `sync.command`.** Non riscriverlo a mano da capo:
al prossimo lancio dello script le tue modifiche strutturali sparirebbero.

Di ogni locandina esistono **tre versioni**, tutte create dallo script:

| campo | file | quando si vede | peso indicativo |
|---|---|---|---|
| `thumb` | `assets/locandine/thumbs/` | nella griglia e nelle player card | ~55 KB |
| `web` | `assets/locandine/web/` | aprendo la locandina a schermo intero | ~290 KB |
| `file` | `assets/locandine/` | mai mostrata: è l'originale, tenuto come archivio | ~2,7 MB |

Chi visita il sito non scarica mai l'originale. Se vuoi cambiare quanto pesano
le versioni ridotte, i valori stanno in `tools/config.json`
(`web_lato_max`, `web_qualita`, `thumb_lato_max`, `thumb_qualita`): al lancio
successivo lo script se ne accorge e le rigenera tutte da solo.

Ci sono però **quattro campi tuoi, che lo script non tocca mai**, nemmeno
rilanciandolo:

| campo | a cosa serve |
|---|---|
| `pubblicato` | `true` = la card si vede sul sito, `false` = è pronta ma non esce ancora. **È l'interruttore**: sta in cima alla voce, subito dopo l'`id` |
| `data_pubblicazione` | `"2026-09-10"`. **Ha la precedenza su tutto** ed è il modo per correggere l'ordine della griglia se la data del file è sbagliata |
| `giocatore` | il nome da mostrare (se vuoto usa il cognome preso dal nome del file) |
| `didascalia` | una riga di testo che compare nella scheda, sotto il soprannome |

### Carica tutto adesso, pubblica quando vuoi

Le locandine nuove nascono con **`"pubblicato": false`**: l'immagine viene
copiata e ridimensionata subito, ma la persona non compare né nella Rosa, né
nelle Statistiche, né fra gli "ultimi presentati" in home. Puoi quindi mettere
in `foto_presentazione/` tutte le foto che hai, lanciare `sync.command` una volta
sola, e poi far uscire una persona al giorno cambiando **una parola**:

```json
{
  "id": "tedesco-11",
  "pubblicato": true,        ← era false
  ...
}
```

Poi doppio click su `sync.command` e rispondi `s`: entro un minuto è online.

Tre cose da sapere:

- **`true` e `false` vanno scritti senza virgolette.** `"pubblicato": "false"` è
  una stringa, non un valore booleano: `check_data.py` te lo segnala come errore.
- **La data di pubblicazione la timbra lo script**, il giorno in cui accende il
  flag, e da lì in poi non la tocca più. Serve perché le foto le carichi tutte
  insieme: senza timbro l'ordine della griglia seguirebbe il giorno in cui hai
  importato i file, non quello in cui sono uscite le card. Se vuoi un'altra data,
  scrivila a mano in `data_pubblicazione` e vince la tua.
- **Il flag nasconde, non protegge.** L'immagine è comunque nel repo e online:
  chi indovina l'indirizzo (`assets/locandine/web/tedesco-11.jpg`) la vede, ma
  sul sito non c'è nessun link che ci porti. Se una card deve restare segreta
  davvero, tieni la foto fuori da `foto_presentazione/` finché non è il momento.

Le voci ancora spente lo script te le ricorda in fondo al riepilogo, e le tiene
in fondo alla lista nel JSON: sopra ci sono le pubblicate, in ordine di uscita.

### Come si chiamano i file

Metti l'immagine in `foto_presentazione/` e chiamala:

- **`COGNOME_NUMERO.jpg`** per un giocatore — es. `ESPOSITO_29.jpg`. Il numero e'
  quello di **maglia**, non un progressivo.
- **`COGNOME_SIGLA.jpg`** per staff e tifosi — es. `DI_FRANCO_ALL.jpg`,
  `BUONAMICO_PRS.jpg`, `IACOBONE_SMM.jpg`, `ROSSI_TIF.jpg`.
- **Cognome doppio**: con l'underscore, `DE_TULLIO_10.png`.
- **Omonimi**: l'iniziale del nome prima del numero, `DE_TULLIO_C_20.png` e
  `DE_TULLIO_I_9.png`. Sul sito compare comunque "De Tullio": l'iniziale serve
  solo a distinguere i file, e il collegamento al giocatore lo fa il numero.

Poi doppio click su `sync.command`. La locandina entra nel sito **spenta**: per
farla uscire metti `"pubblicato": true`, come spiegato qui sopra.
Se sbagli il nome del file, lo script te lo dice invece di ignorarlo in silenzio.

Tutto il resto (`file`, `thumb`, dimensioni, `ordine`, `_sorgente`) è roba dello
script: se la modifichi, viene ricalcolata.

## `storia.json` — la pagina "La nostra storia"

`titolo`, `sottotitolo`, `paragrafi` (una lista: ogni voce è un capoverso) e
`carosello`, le foto che scorrono in cima alla pagina: una lista di
`{"file": "assets/img/storia/storia-1.jpg", "alt": "…"}`, con il percorso
relativo alla radice del sito e una descrizione di cosa mostra la foto.

### La targa dei fondatori

È il piccone in fondo a ogni pagina, accanto alla riga del copyright: apre la
targa con i nomi. Sta sotto `"targa"`:

| campo | note |
|---|---|
| `attivo` | `false` toglie il piccone |
| `occhiello`, `titolo`, `testo` | i testi in cima. Nel `testo` **`{fondatori}`** diventa quante persone della rosa (giocatori e staff) sono in targa, **`{menzioni}`** quante nella menzione d'onore, **`{persone}`** il totale: i numeri si contano da soli |
| `solo_presentati` | `true` = solo chi ha già la locandina pubblicata |
| `escludi` | numeri di maglia di chi **non** va in targa, es. `[4]`. Resta in rosa e ovunque altrove |
| `menzione` | un gruppo in più, solo nella targa (non in rosa): `{"titolo": "Menzione d'onore", "persone": [{"nome", "cognome", "ruolo"}]}`. Il `ruolo` è la riga sotto il nome |

I nomi della rosa la targa li legge da `rosa.json`: non si scrivono qui.

Il campo **`"_da_rivedere": true`** segna il testo come bozza: il sito non
mostra niente, ma `check_data.py` lo ricorda tra i dati segnaposto finché non
metti `false`.

---

## `slot.json` — i numeri della slot

Tutto quello che nel gioco di `slot.html` è un numero sta qui: nel codice non ce
n'è nessuno. Il gioco è gratuito e i crediti sono finti; questi numeri decidono
solo quanto spesso si vince e quanto dura una partita.

**Prima regola:** dopo aver cambiato un numero qui, rilancia la simulazione.

```
node tools/simula_slot.js --check
```

Gioca cinque milioni di giri con il motore vero del sito e ti dice se il gioco
rispetta ancora gli `obiettivi` scritti più sotto. Se li rispetta,
`node tools/simula_slot.js --scrivi` aggiorna anche `taratura`. Il resto (come
si aggiunge un busto) è nel `README.md` principale, sezione "La slot".

| campo | note |
|---|---|
| `crediti.iniziali` | i crediti con cui si parte, ogni volta che si apre la pagina. È anche il record di chi non ha mai giocato |
| `crediti.costo_giro` | quanto costa un giro. Tutte le vincite sono scritte in **multipli di questo numero** (le `×` qui sotto) |
| `griglia` | `rulli` e `righe`: 5 per 3. **Non cambiarla da sola**: la pagina è disegnata per 5×3, e in cima a `assets/css/slot.css` è scritto quali misure vanno cambiate insieme |
| `simboli.busti` | i numeri di maglia che hanno il busto in `assets/slot/giocatori/<numero>.webp`. **Non si scrive a mano**: la aggiorna `tools/importa_slot.py` |
| `simboli.portiere_bonus` | il numero di maglia di chi para i rigori. Non va sui rulli |
| `simboli.livelli` | per ogni ruolo di `rosa.json`, il livello del simbolo: `basso`, `medio` o `alto`. Un ruolo che qui non c'è non va sui rulli |
| `simboli.pesi` | quanto spesso esce un giocatore di quel livello. Sono pesi, non percentuali: con `basso` 5 e `alto` 1.5, un difensore esce circa tre volte più spesso di un attaccante |
| `scatter.probabilita_per_rullo` | la probabilità (tra 0 e 1) che su un rullo compaia lo stemma. Al massimo uno stemma per rullo |
| `scatter.rulli_per_bonus` | su quanti rulli deve esserci lo stemma perché partano i rigori |
| `vincite` | per ogni livello, quante `×` paga un giocatore: l'ultima voce vale per tutti e 5 i rulli, quella prima per 4, e così via. Con tre voci si vince da 3 rulli in su |
| `bonus.rigori` | quanti rigori si tirano |
| `bonus.tuffo` | i pesi dei cinque punti in cui Savio può tuffarsi. **Tienili uguali**: se un punto pesa meno, tirare lì conviene, e chi gioca tanto se ne accorge |
| `bonus.secondo_punto` | la probabilità (tra 0 e 1) che Savio, oltre al suo punto, ne copra un secondo, scelto alla pari tra gli altri quattro. Con 0 para un rigore su cinque; con 0.5 ne para il 30%; con 1 il 40% |
| `bonus.gol_x` | quante `×` vale un gol |
| `bonus.serie_passo` | quanto cresce il gol quando ne arrivano di fila: con 1 il secondo gol di fila vale il doppio, il terzo il triplo, e così via; dopo una parata si riparte. Con 0 ogni gol vale uguale |
| `condivisione.vincita_minima_x` | da quante `×` in su, dopo un giro, compare il bottone per condividere |
| `obiettivi` | quello che la simulazione deve trovare: `ritorno` (quanta parte dei crediti giocati torna indietro: 0.95 = il 95%, 2.18 = più del doppio, cioè in media il saldo sale) con la sua `tolleranza`, `frequenza_vincita` (minimo e massimo dei giri in cui si vince qualcosa, tra 0 e 1) e `bonus_ogni_giri` (minimo e massimo: ogni quanti giri arrivano i rigori) |
| `taratura` | l'ultima simulazione riuscita: data, giri, seme, chi c'era sui rulli (`rosa`) e i numeri usciti. **La scrive `simula_slot.js --scrivi`**, non tu |

**Come si vince.** Su ogni rullo escono tre giocatori diversi. Un giocatore
paga se compare sul primo rullo e poi, senza buchi, sui rulli accanto, su
qualsiasi riga: su tre, quattro o tutti e cinque. Un tris che non parte dal
primo rullo non paga. Due giocatori possono pagare nello stesso giro.

**Come vanno i rigori.** Prima che compaiano i pallini il gioco ha già estratto
dove si tufferà Savio (`bonus.tuffo`) e se coprirà anche un secondo punto
(`bonus.secondo_punto`): dopo la tua scelta non estrae più niente. Se tiri in un
punto coperto, parata; altrimenti gol. Con i cinque pesi uguali para lo stesso
numero di rigori ovunque tiri. Quanto vale il gol non si estrae: è
`bonus.gol_x` volte il costo del giro, e sale con i gol di fila
(`bonus.serie_passo`). Il valore si legge sopra la traversa prima di tirare.

**Chi sta sui rulli** lo decide il sito da solo: i giocatori di `rosa.json` che
sono stati presentati, hanno il numero in `simboli.busti` e un ruolo con un
livello. Quando la lista cambia (un busto nuovo, una card pubblicata) il gioco
va avanti lo stesso, ma i suoi numeri si spostano un po': `check_data.py` se ne
accorge confrontandola con `taratura.rosa` e ti scrive *"rilancia la
simulazione"*.

`check_data.py` su questo file dà **errore** solo se il JSON è rotto, se un campo
è del tipo sbagliato (un testo dove ci vuole un numero, o un campo che manca),
se una probabilità esce da 0–1, o se in `simboli.busti` c'è un numero che non è
in rosa o non ha il suo file. Tutto il resto — un giocatore senza busto, la
simulazione da rilanciare, i pesi del tuffo diversi — è un **avviso**: questo
controllo gira anche su GitHub prima di pubblicare i risultati del torneo, e la
slot non deve mai fermarli.
