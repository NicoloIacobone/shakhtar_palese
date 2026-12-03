#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
importa_slot.py — porta nel sito le immagini della slot (slot.html).

Legge una cartella di scontorni (PNG con lo sfondo trasparente) e scrive in
docs/assets/slot/ le copie convertite: gli originali non entrano nel repo.
La cartella si passa come argomento e non viene scritta da nessuna parte.

    ./.venv/bin/python tools/importa_slot.py <cartella>
    ./.venv/bin/python tools/importa_slot.py <cartella> --dry-run

Cosa prende:

  COGNOME_NUMERO_BUSTO.png   il busto di un giocatore. Il NUMERO e' quello di
                             maglia (l'ultimo numero nel nome del file:
                             DE_TULLIO_M_10_BUSTO -> 10) e deve esistere in
                             docs/data/rosa.json: e' lui che collega la foto
                             al giocatore, non il cognome.

Cosa scrive:

  docs/assets/slot/giocatori/<numero>.webp   i simboli dei rulli, 240x240
  docs/assets/slot/savio-busto.webp          il portiere del bonus, 160x160
  docs/assets/slot/savio-testa.webp          la sua testa, per il portiere
                                             disegnato dei rigori

Il portiere del bonus e' il numero scritto in docs/data/slot.json
("simboli.portiere_bonus"): il suo busto non va sui rulli.

Le foto non si ritoccano. Ogni busto viene convertito INTERO: cambiano solo il
formato (WebP con trasparenza) e la misura, in scala uniforme. L'unica eccezione
e' la testa del portiere del bonus (scelte di Nicolo' del 2 dicembre 2026): un
rettangolo ritagliato dai capelli alla base del collo e scurito un poco, tutto
allo stesso modo (TESTA_LUMINOSITA). Nessun altro ritocco: niente sulla faccia.

Alla fine aggiorna "simboli.busti" in docs/data/slot.json con i numeri che hanno
il busto. Un file gia' uguale non viene riscritto. Con --dry-run dice cosa
farebbe e non scrive niente.

Poi: node tools/simula_slot.js --check   (se sono cambiati i giocatori sui rulli
il ritorno del gioco si sposta) e ./.venv/bin/python tools/check_data.py
"""
from __future__ import annotations

import io
import json
import re
import sys
from pathlib import Path

try:
    from PIL import Image, ImageEnhance
except ImportError:
    sys.exit("Manca Pillow: usa ./.venv/bin/python (vedi README, \"Comandi utili\").")

ROOT = Path(__file__).resolve().parent.parent / "docs"
DATA = ROOT / "data"
DEST = ROOT / "assets" / "slot"

# --- misure (pixel) e qualita' del WebP -------------------------------------
LATO_SIMBOLO = 240      # i busti sui rulli: a 64-80 px sullo schermo bastano anche a 3x
LATO_BUSTO_BONUS = 160  # il busto del portiere nel riepilogo dei rigori
QUALITA = 82

# --- la testa del portiere del bonus ----------------------------------------
# Rettangolo (sinistra, alto, destra, basso) misurato sul busto originale, che
# deve essere 400x400. Parte sopra i capelli (che cominciano a y=76), sta largo
# 10 px oltre le orecchie (x=118 e x=286) e si ferma a y=316, alla base del
# collo: le spalle e la maglia cominciano a y=318. Il taglio dritto in basso,
# sulla pagina, sta dietro il colletto del portiere disegnato.
# Se il busto del portiere cambia, questo rettangolo va rimisurato.
MISURA_BUSTO_ATTESA = (400, 400)
TESTA_RETTANGOLO = (108, 70, 296, 316)
# Quanto e' scurita la testa: 1 = com'e' nella foto, 0.82 = il 18% piu' scura.
# E' una regolazione unica su tutta l'immagine (i colori moltiplicati per questo
# numero, la trasparenza intatta), chiesta e scelta da Nicolo' su un'anteprima
# (tra 0, 10 e 18%) il 2 dicembre 2026 perche'
# sopra la divisa nera del portiere disegnato la foto risultava troppo chiara.
TESTA_LUMINOSITA = 0.82

BUSTO = re.compile(r"^(?P<cognome>.+?)_(?P<numero>\d+)_BUSTO\.png$", re.IGNORECASE)


def webp(im: Image.Image) -> bytes:
    """L'immagine in WebP con trasparenza. Stessa immagine, stessi byte."""
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=QUALITA, method=6)
    return buf.getvalue()


def ridotta(im: Image.Image, lato: int) -> Image.Image:
    """Scala uniforme: il lato piu' lungo diventa 'lato'. Mai ingrandita."""
    w, h = im.size
    k = min(1.0, lato / max(w, h))
    if k == 1.0:
        return im
    return im.resize((round(w * k), round(h * k)), Image.LANCZOS)


def scurita(im: Image.Image, k: float) -> Image.Image:
    """Tutta l'immagine piu' scura allo stesso modo; la trasparenza non cambia."""
    if k == 1:
        return im
    r, g, b, a = im.split()
    rgb = ImageEnhance.Brightness(Image.merge("RGB", (r, g, b))).enhance(k)
    return Image.merge("RGBA", (*rgb.split(), a))


def scrivi(percorso: Path, dati: bytes, dry: bool, fatti: list[str], uguali: list[str]) -> None:
    rel = percorso.relative_to(ROOT).as_posix()
    if percorso.exists() and percorso.read_bytes() == dati:
        uguali.append(rel)
        return
    fatti.append(f"{rel} ({len(dati) / 1024:.1f} KB)")
    if not dry:
        percorso.parent.mkdir(parents=True, exist_ok=True)
        percorso.write_bytes(dati)


def aggiorna_busti(numeri: list[int], dry: bool) -> str:
    """Riscrive solo la lista "busti" di slot.json, lasciando il resto del file com'e'."""
    p = DATA / "slot.json"
    testo = p.read_text(encoding="utf-8")
    nuova = '"busti": [' + ", ".join(str(n) for n in numeri) + "]"
    riscritto, quante = re.subn(r'"busti"\s*:\s*\[[^\]]*\]', nuova, testo, count=1)
    if quante != 1:
        return "  ⚠ in slot.json non trovo la lista \"busti\": non l'ho aggiornata."
    if riscritto == testo:
        return "  · slot.json: \"busti\" gia' aggiornata."
    json.loads(riscritto)      # se non e' piu' JSON valido si ferma qui, prima di scrivere
    if not dry:
        p.write_text(riscritto, encoding="utf-8")
    return "  ✓ slot.json: \"busti\" = " + ", ".join(str(n) for n in numeri)


def main(argv: list[str]) -> int:
    dry = "--dry-run" in argv
    cartelle = [a for a in argv if not a.startswith("--")]
    if len(cartelle) != 1:
        print(__doc__)
        return 2
    sorgente = Path(cartelle[0]).expanduser()
    if not sorgente.is_dir():
        print(f"  ✗ '{cartelle[0]}' non e' una cartella.")
        return 2

    try:
        rosa = json.loads((DATA / "rosa.json").read_text(encoding="utf-8"))
        slot = json.loads((DATA / "slot.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        print(f"  ✗ non riesco a leggere rosa.json o slot.json: {e}")
        return 1
    in_rosa = {g.get("numero"): g for g in rosa.get("giocatori") or []}
    portiere = (slot.get("simboli") or {}).get("portiere_bonus")

    fatti: list[str] = []
    uguali: list[str] = []
    avvisi: list[str] = []
    saltati: list[str] = []
    numeri: list[int] = []
    visti: dict[int, str] = {}
    testa_fatta = False

    for f in sorted(sorgente.iterdir()):
        if f.name.startswith(".") or not f.is_file():
            continue
        m = BUSTO.match(f.name)
        if not m:
            saltati.append(f.name)
            continue
        n = int(m.group("numero"))
        if n not in in_rosa:
            avvisi.append(f"{f.name}: il numero {n} non e' in rosa.json, il file non entra nel sito.")
            continue
        if n in visti:
            avvisi.append(f"{f.name}: il numero {n} ce l'ha gia' {visti[n]}, tengo il primo.")
            continue
        visti[n] = f.name
        try:
            im = Image.open(f).convert("RGBA")
        except OSError as e:
            avvisi.append(f"{f.name}: non si apre ({e}).")
            continue
        if im.width != im.height:
            avvisi.append(f"{f.name}: non e' quadrato ({im.width}x{im.height}); lo converto intero, "
                          f"ma nella casella restera' dello spazio vuoto.")
        if im.getchannel("A").getextrema()[0] == 255:
            avvisi.append(f"{f.name}: non ha lo sfondo trasparente.")

        if n == portiere:
            scrivi(DEST / "savio-busto.webp", webp(ridotta(im, LATO_BUSTO_BONUS)), dry, fatti, uguali)
            if im.size != MISURA_BUSTO_ATTESA:
                avvisi.append(f"{f.name}: e' {im.width}x{im.height}, non {MISURA_BUSTO_ATTESA[0]}x"
                              f"{MISURA_BUSTO_ATTESA[1]}: il rettangolo della testa (TESTA_RETTANGOLO, in cima "
                              f"a questo script) va rimisurato. La testa non l'ho toccata.")
            else:
                scrivi(DEST / "savio-testa.webp", webp(scurita(im.crop(TESTA_RETTANGOLO), TESTA_LUMINOSITA)), dry, fatti, uguali)
                testa_fatta = True
        else:
            scrivi(DEST / "giocatori" / f"{n}.webp", webp(ridotta(im, LATO_SIMBOLO)), dry, fatti, uguali)
            numeri.append(n)

    numeri.sort()
    print(f"\n  IMPORTA SLOT{' (prova: non scrivo niente)' if dry else ''}\n")
    for r in fatti:
        print(f"  {'→' if dry else '✓'} {r}")
    if uguali:
        print(f"  · gia' uguali, non riscritti: {len(uguali)}")
    if numeri:
        print(aggiorna_busti(numeri, dry))
    else:
        avvisi.append("nessun busto trovato: slot.json non l'ho toccato.")

    if portiere is not None and not testa_fatta and portiere not in visti:
        avvisi.append(f"manca il busto del portiere del bonus (numero {portiere}).")
    senza = sorted(n for n in in_rosa if isinstance(n, int) and n != portiere and n not in numeri)
    if senza:
        avvisi.append("in rosa ma senza busto (non vanno sui rulli): " + ", ".join(f"#{n}" for n in senza))
    orfani = sorted(p.name for p in (DEST / "giocatori").glob("*.webp")
                    if not (p.stem.isdigit() and int(p.stem) in numeri)) if (DEST / "giocatori").is_dir() else []
    if orfani:
        avvisi.append("in docs/assets/slot/giocatori/ ci sono file senza piu' il loro busto: "
                      + ", ".join(orfani) + " (non li cancello io).")
    if saltati:
        print("  · non sono busti, lasciati stare: " + ", ".join(saltati))
    for a in avvisi:
        print(f"  ⚠ {a}")

    peso = sum(p.stat().st_size for p in DEST.rglob("*.webp")) if DEST.is_dir() else 0
    if peso:
        print(f"\n  Immagini della slot sul sito: {peso / 1024:.0f} KB in tutto.")
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
