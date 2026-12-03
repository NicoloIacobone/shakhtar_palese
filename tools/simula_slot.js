#!/usr/bin/env node
/*
 * simula_slot.js — misura la slot giocandola milioni di volte.
 *
 * Usa il motore vero del sito, docs/assets/js/slot-motore.js, cosi' com'e', e i
 * dati veri (docs/data/slot.json, rosa.json, locandine.json, config.json).
 * Non serve installare niente: basta Node.
 *
 *   node tools/simula_slot.js            simula e stampa i numeri
 *   node tools/simula_slot.js --check    in piu' esce con errore se gli obiettivi
 *                                        di slot.json ("obiettivi") non sono rispettati
 *   node tools/simula_slot.js --scrivi   in piu' scrive "taratura" in slot.json
 *                                        (solo se gli obiettivi sono rispettati)
 *   node tools/simula_slot.js --prove    solo le prove su griglie costruite a mano
 *
 *   --giri N     quanti giri (di base 5 milioni; con meno, --scrivi non scrive)
 *   --seme N     il seme del generatore (di base 20261202): stesso seme, stessi numeri
 *
 * Quando rilanciarla: se cambi un numero in slot.json, o se cambia chi sta sui
 * rulli (un busto nuovo, una card pubblicata, un ruolo cambiato in rosa.json).
 * Il gioco funziona lo stesso, ma il ritorno si sposta: check_data.py lo ricorda.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DOCS = path.join(__dirname, '..', 'docs');
const DATA = path.join(DOCS, 'data');
const motore = require(path.join(DOCS, 'assets', 'js', 'slot-motore.js'));

const argomenti = process.argv.slice(2);
const ha = nome => argomenti.includes(nome);
const valore = (nome, base) => { const i = argomenti.indexOf(nome); return i >= 0 ? Number(argomenti[i + 1]) : base; };
const GIRI = valore('--giri', 5000000);
const SEME = valore('--seme', 20261202);
const GIRI_MINIMI = 5000000;     // sotto questi giri la taratura non si scrive: il margine sarebbe troppo largo
const PARTITE = 40000;           // partite simulate per "dopo N giri"
const LUNGHEZZE = [50, 200, 500]; // quanti giri dura una partita

const leggi = nome => JSON.parse(fs.readFileSync(path.join(DATA, nome), 'utf8'));
const slot = leggi('slot.json'), rosa = leggi('rosa.json'), locandine = leggi('locandine.json'), config = leggi('config.json');

/* Chi e' "presentato": la stessa regola di SP.persone in sito.js (card pubblicata, agganciata al numero di maglia).
   sito.js non si puo' caricare qui perche' vuole il browser; chi poi sta sui rulli lo decide il motore. */
const soloPresentati = !(config.rosa && config.rosa.mostra_solo_presentati === false);
const presentati = soloPresentati ? (locandine.locandine || []).filter(l => l.pubblicato && l.numero != null).map(l => l.numero) : null;
const simboli = motore.simboli(rosa, slot, presentati);
const gioco = motore.crea(slot, simboli);

/* Generatore con il seme (sfc32): stesso seme, stessa sequenza. */
function generatore(seme) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seme >>> 0;
  const prossimo = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (a + b | 0) + d | 0;
    d = d + 1 | 0;
    a = b ^ b >>> 9;
    b = c + (c << 3) | 0;
    c = (c << 21 | c >>> 11) + t | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 20; i++) { prossimo(); }
  return prossimo;
}

const it = (n, decimali = 0) => Number(n).toLocaleString('it-IT', { minimumFractionDigits: decimali, maximumFractionDigits: decimali, useGrouping: 'always' });
const pc = (n, decimali = 2) => it(n * 100, decimali) + '%';
const riga = (...celle) => console.log('  ' + celle.map((c, i) => String(c).padEnd([42, 46, 0][i] || 0)).join(''));

/* ------------------------------------------------------------ le prove --- */
/* Griglie costruite a mano, passate a valuta(): niente caso. Scelgo i giocatori dai dati, per livello. */
function prove() {
  const S = motore.STEMMA, n = simboli.map(s => s.numero);
  const di = livello => simboli.filter(s => s.livello === livello).map(s => s.numero);
  const livelli = Object.keys(slot.vincite);
  const a = di(livelli[0])[0], b = di(livelli[livelli.length - 1])[0];
  const altri = n.filter(x => x !== a && x !== b);
  const [p, q, r, s, t, u] = altri;
  const paga = (numero, rulli) => { const liv = gioco.perNumero[numero].livello; return slot.vincite[liv][rulli - gioco.minimo(liv)]; };
  const casi = [
    ['tre rulli', [[a, p, q], [r, a, s], [t, u, a], [p, q, r], [s, t, u]], { x: paga(a, 3), bonus: false, vincenti: [[a, 3]] }],
    ['quattro rulli', [[a, p, q], [r, a, s], [t, u, a], [a, q, r], [s, t, u]], { x: paga(a, 4), bonus: false, vincenti: [[a, 4]] }],
    ['cinque rulli', [[a, p, q], [r, a, s], [t, u, a], [a, q, r], [s, a, u]], { x: paga(a, 5), bonus: false, vincenti: [[a, 5]] }],
    ['due giocatori vincono insieme', [[a, b, q], [b, a, s], [t, a, b], [p, q, b], [s, t, u]], { x: paga(a, 3) + paga(b, 4), bonus: false, vincenti: [[a, 3], [b, 4]] }],
    ['tris che non parte dal primo rullo', [[p, q, r], [a, s, t], [u, a, p], [a, q, r], [s, t, u]], { x: 0, bonus: false, vincenti: [] }],
    ['due rulli soli, poi un buco', [[a, p, q], [a, r, s], [t, u, p], [a, q, r], [a, t, u]], { x: 0, bonus: false, vincenti: [] }],
    ['due stemmi: niente bonus', [[S, p, q], [r, s, t], [u, S, p], [q, r, s], [t, u, p]], { x: 0, bonus: false, vincenti: [] }],
    ['tre stemmi: bonus', [[S, p, q], [r, s, t], [u, S, p], [q, r, s], [t, u, S]], { x: 0, bonus: true, vincenti: [] }],
    ['tre stemmi e una vincita insieme', [[a, S, q], [r, a, s], [S, u, a], [p, q, r], [S, t, u]], { x: paga(a, 3), bonus: true, vincenti: [[a, 3]] }]
  ];
  let ok = true;
  console.log('\n  PROVE SU GRIGLIE COSTRUITE (motore vero, niente caso)\n');
  casi.forEach(([nome, griglia, atteso]) => {
    const v = gioco.valuta(griglia);
    const vincenti = v.vincite.map(w => [w.numero, w.rulli]);
    const giusto = v.x === atteso.x && v.bonus === atteso.bonus && JSON.stringify(vincenti) === JSON.stringify(atteso.vincenti) && v.crediti === atteso.x * gioco.costo;
    if (!giusto) { ok = false; }
    console.log('  ' + (giusto ? '✓' : '✗') + ' ' + nome.padEnd(36) + 'paga ' + String(v.x).padStart(3) + '×' + (v.bonus ? ', bonus' : '') +
      (vincenti.length ? '  (' + vincenti.map(w => '#' + w[0] + ' su ' + w[1] + ' rulli').join(', ') + ')' : '') +
      (giusto ? '' : '   ATTESO: ' + JSON.stringify(atteso)));
  });
  /* i rigori: tutto e' deciso prima, e la scelta non cambia niente di quello che era stato estratto */
  const rng = generatore(7);
  let rigoriOk = true;
  for (let i = 0; i < 2000; i++) {
    const serie = i % (gioco.rigori + 1);
    const rigore = gioco.preparaRigore(rng, serie);
    const copia = JSON.stringify(rigore);
    if (!Object.isFrozen(rigore) || !Object.isFrozen(rigore.copre)) { rigoriOk = false; }
    if (rigore.copre[0] !== rigore.tuffo || rigore.copre.length < 1 || rigore.copre.length > 2 || new Set(rigore.copre).size !== rigore.copre.length) { rigoriOk = false; }
    if (rigore.x !== gioco.valeGol(serie) || rigore.x !== slot.bonus.gol_x * (1 + slot.bonus.serie_passo * serie)) { rigoriOk = false; }
    for (const punto of gioco.punti) {
      const e = gioco.tira(rigore, punto), parata = rigore.copre.includes(punto);
      if (e.parata !== parata || e.x !== (parata ? 0 : rigore.x) || e.crediti !== e.x * gioco.costo || e.serie !== (parata ? 0 : serie + 1) ||
          e.tuffo !== (parata ? punto : rigore.tuffo) || JSON.stringify(rigore) !== copia) { rigoriOk = false; }
    }
  }
  console.log('  ' + (rigoriOk ? '✓' : '✗') + ' rigori: 2.000 rigori preparati, tirati in tutti i punti: parata solo sui punti coperti (decisi prima), il gol vale ' + slot.bonus.gol_x + '× per i gol di fila');
  const max = gioco.massimo(), tuttiGol = Array.from({ length: gioco.rigori }, (_, k) => gioco.valeGol(k)).reduce((x, y) => x + y, 0);
  if (max.bonus !== tuttiGol) { rigoriOk = false; }
  console.log('  ' + (max.bonus === tuttiGol ? '✓' : '✗') + ' rigori: ' + gioco.rigori + ' gol su ' + gioco.rigori + ' valgono ' + Array.from({ length: gioco.rigori }, (_, k) => gioco.valeGol(k)).join(' + ') + ' = ' + tuttiGol + '×');
  /* stesso seme, stesso giro */
  const g1 = JSON.stringify(gioco.giro(generatore(99))), g2 = JSON.stringify(gioco.giro(generatore(99)));
  console.log('  ' + (g1 === g2 ? '✓' : '✗') + ' stesso seme, stesso giro');
  /* ogni rullo estratto: giocatori tutti diversi, al massimo uno stemma */
  const r3 = generatore(3);
  let rulliOk = true;
  for (let i = 0; i < 200000; i++) {
    gioco.estrai(r3).forEach(col => {
      if (col.length !== gioco.righe || new Set(col).size !== col.length) { rulliOk = false; }
    });
  }
  console.log('  ' + (rulliOk ? '✓' : '✗') + ' 1.000.000 di rulli estratti: nessun giocatore ripetuto sullo stesso rullo, al massimo uno stemma');
  return ok && rigoriOk && rulliOk && g1 === g2;
}

/* ------------------------------------------------- il conto di controllo --- */
/* Un conto esatto, scritto apposta in un altro modo: serve solo a vedere se la simulazione torna.
   I numeri che contano sono quelli simulati con il motore. */
function contoEsatto() {
  const pesi = simboli.map(s => s.peso), n = pesi.length, righe = gioco.righe, rulli = gioco.rulli;
  const q = slot.scatter.probabilita_per_rullo;
  const dentro = new Array(n).fill(0);
  (function scegli(presi, prob, resto) {
    if (presi.length === righe) { presi.forEach(i => { dentro[i] += prob; }); return; }
    for (let i = 0; i < n; i++) {
      if (presi.includes(i) || !(pesi[i] > 0)) { continue; }
      scegli(presi.concat(i), prob * pesi[i] / resto, resto - pesi[i]);
    }
  })([], 1, pesi.reduce((a, b) => a + b, 0));
  const p = dentro.map(x => x * (1 - q / righe));
  let base = 0;
  simboli.forEach((s, i) => {
    const t = slot.vincite[s.livello], min = gioco.minimo(s.livello);
    t.forEach((x, j) => { const k = min + j; base += x * Math.pow(p[i], k) * (k < rulli ? 1 - p[i] : 1); });
  });
  const comb = (a, b) => { let c = 1; for (let i = 0; i < b; i++) { c = c * (a - i) / (i + 1); } return c; };
  let pBonus = 0;
  for (let k = slot.scatter.rulli_per_bonus; k <= rulli; k++) { pBonus += comb(rulli, k) * Math.pow(q, k) * Math.pow(1 - q, rulli - k); }
  const tuffo = slot.bonus.tuffo, totTuffo = Object.values(tuffo).reduce((a, b) => a + b, 0);
  /* Parata tirando in un punto: e' il punto di Savio, oppure (con probabilita' secondo_punto) e' il secondo che copre,
     scelto alla pari tra gli altri. Poi quanto vale in media un bonus se ogni tiro e' parato con probabilita' P:
     si segue quanti gol di fila ci sono prima di ogni tiro. */
  const nPunti = gioco.punti.length, secondo = slot.bonus.secondo_punto;
  const parataIn = k => { const w = tuffo[k] / totTuffo; return w + (nPunti > 1 ? secondo * (1 - w) / (nPunti - 1) : 0); };
  const valeBonus = P => {
    let fila = [1], x = 0;
    for (let i = 0; i < slot.bonus.rigori; i++) {
      const dopo = [0];
      fila.forEach((pr, j) => { x += pr * (1 - P) * slot.bonus.gol_x * (1 + slot.bonus.serie_passo * j); dopo[j + 1] = (dopo[j + 1] || 0) + pr * (1 - P); dopo[0] += pr * P; });
      fila = dopo;
    }
    return x;
  };
  const perPunto = {};
  gioco.punti.forEach(k => { perPunto[k] = { parata: parataIn(k), ritorno: pBonus * valeBonus(parataIn(k)) }; });
  const parataMedia = gioco.punti.reduce((a, k) => a + parataIn(k), 0) / nPunti;
  const aCaso = pBonus * valeBonus(parataMedia);
  const perLivello = {};
  simboli.forEach((s, i) => { perLivello[s.livello] = perLivello[s.livello] || { uno: 0, tutti: 0 }; perLivello[s.livello].uno = Math.pow(p[i], gioco.minimo(s.livello)); perLivello[s.livello].tutti += Math.pow(p[i], gioco.minimo(s.livello)); });
  return { base, pBonus, aCaso, perPunto, perLivello, pRullo: p };
}

/* ------------------------------------------------------- la simulazione --- */
function simula() {
  const rng = generatore(SEME);          // il caso del gioco
  const dito = generatore(SEME + 1);     // dove tira chi gioca: un punto a caso, con un generatore suo
  const punti = gioco.punti;
  let sBase = 0, qBase = 0, sBonus = 0, qBonus = 0, sTot = 0, qTot = 0;
  let vincenti = 0, conBonus = 0, vincentiOBonus = 0, massimoVisto = 0, piuVincitori = 0;
  let filaSenza = 0, filaPiuLunga = 0, blocchi = 0, blocchiASecco = 0, inBlocco = 0, seccoBlocco = true;
  const perLivello = {}, perPunto = {};
  Object.keys(slot.vincite).forEach(l => { perLivello[l] = { giri: 0, x: 0, perRulli: {} }; });
  punti.forEach(p => { perPunto[p] = { tiri: 0, parate: 0, x: 0 }; });
  const golPerBonus = new Array(gioco.rigori + 1).fill(0);
  let bonusGiocati = 0, bonusPiuRicco = 0;

  function bonus() {
    let x = 0, serie = 0, gol = 0;
    for (let i = 0; i < gioco.rigori; i++) {
      const rigore = gioco.preparaRigore(rng, serie);                  // prima il portiere...
      const scelta = punti[Math.floor(dito() * punti.length)];         // ...poi chi tira
      const esito = gioco.tira(rigore, scelta);
      perPunto[scelta].tiri++;
      if (esito.parata) { perPunto[scelta].parate++; }
      perPunto[scelta].x += esito.x;
      x += esito.x;
      serie = esito.serie;
      if (!esito.parata) { gol++; }
    }
    golPerBonus[gol]++; bonusGiocati++;
    if (x > bonusPiuRicco) { bonusPiuRicco = x; }
    return x;
  }

  for (let g = 0; g < GIRI; g++) {
    const giro = gioco.giro(rng);
    const xb = giro.x, xr = giro.bonus ? bonus() : 0, xt = xb + xr;
    sBase += xb; qBase += xb * xb; sBonus += xr; qBonus += xr * xr; sTot += xt; qTot += xt * xt;
    if (xb > 0) { vincenti++; }
    if (giro.bonus) { conBonus++; }
    if (xb > 0 || giro.bonus) { vincentiOBonus++; }
    if (xb > massimoVisto) { massimoVisto = xb; }
    if (giro.vincite.length > 1) { piuVincitori++; }
    const visti = {};
    giro.vincite.forEach(v => {
      const L = perLivello[v.livello];
      L.x += v.x; L.perRulli[v.rulli] = (L.perRulli[v.rulli] || 0) + 1;
      if (!visti[v.livello]) { visti[v.livello] = true; L.giri++; }
    });
    if (xb > 0) { filaSenza = 0; seccoBlocco = false; } else { filaSenza++; if (filaSenza > filaPiuLunga) { filaPiuLunga = filaSenza; } }
    if (++inBlocco === 10) { blocchi++; if (seccoBlocco) { blocchiASecco++; } inBlocco = 0; seccoBlocco = true; }
  }

  /* partite: si parte dal saldo iniziale e si gira finche' ci sono crediti, per al massimo N giri */
  const partite = LUNGHEZZE.map(lunghezza => {
    let sopra = 0, pari = 0, finite = 0, saldi = 0;
    for (let i = 0; i < PARTITE; i++) {
      let saldo = gioco.iniziali, giri = 0;
      while (giri < lunghezza && saldo >= gioco.costo) {
        saldo -= gioco.costo;
        const giro = gioco.giro(rng);
        saldo += giro.crediti + (giro.bonus ? bonus() * gioco.costo : 0);
        giri++;
      }
      if (saldo < gioco.costo) { finite++; }
      if (saldo > gioco.iniziali) { sopra++; } else if (saldo === gioco.iniziali) { pari++; }
      saldi += saldo;
    }
    return { lunghezza, sopra: sopra / PARTITE, pari: pari / PARTITE, finite: finite / PARTITE, saldoMedio: saldi / PARTITE };
  });

  const errore = (s, q2) => 1.96 * Math.sqrt((q2 / GIRI - (s / GIRI) * (s / GIRI)) / GIRI);
  const errP = p => 1.96 * Math.sqrt(p * (1 - p) / GIRI);
  const fv = vincenti / GIRI, fb = conBonus / GIRI;
  return {
    ritorno: sTot / GIRI, eRitorno: errore(sTot, qTot), base: sBase / GIRI, eBase: errore(sBase, qBase), bonus: sBonus / GIRI, eBonus: errore(sBonus, qBonus),
    fv, eFv: errP(fv), fb, eFb: errP(fb), vincentiOBonus: vincentiOBonus / GIRI, massimoVisto, piuVincitori: piuVincitori / GIRI,
    perLivello, perPunto, filaPiuLunga, dieciASecco: blocchiASecco / blocchi, partite, conBonus, golPerBonus, bonusGiocati, bonusPiuRicco
  };
}

/* ------------------------------------------------------------- stampa --- */
function scriviTaratura(r) {
  const p = path.join(DATA, 'slot.json'), testo = fs.readFileSync(p, 'utf8');
  const oggi = new Date(), data = oggi.getFullYear() + '-' + String(oggi.getMonth() + 1).padStart(2, '0') + '-' + String(oggi.getDate()).padStart(2, '0');
  const t = { data, giri: GIRI, seme: SEME, rosa: simboli.map(s => s.numero), ritorno: +r.ritorno.toFixed(4), ritorno_base: +r.base.toFixed(4),
    ritorno_bonus: +r.bonus.toFixed(4), frequenza_vincita: +r.fv.toFixed(4), bonus_ogni_giri: +(1 / r.fb).toFixed(2) };
  const nuova = '"taratura": { ' + Object.keys(t).map(k => JSON.stringify(k) + ': ' + JSON.stringify(t[k]).replace(/,/g, ', ')).join(', ') + ' }';
  const riscritto = testo.replace(/"taratura"\s*:\s*\{[^}]*\}/, nuova);
  JSON.parse(riscritto);
  if (riscritto === testo) { console.log('\n  · slot.json: "taratura" era gia\' questa.'); return; }
  fs.writeFileSync(p, riscritto);
  console.log('\n  ✓ slot.json: "taratura" aggiornata.');
}

function main() {
  console.log('\n' + '='.repeat(62) + '\n  SIMULA SLOT — Shakhtar Palese\n' + '='.repeat(62));
  const proveOk = prove();
  if (ha('--prove')) { return proveOk ? 0 : 1; }

  const conta = {};
  simboli.forEach(s => { conta[s.livello] = (conta[s.livello] || []).concat(s.numero); });
  console.log('\n  SUI RULLI: ' + simboli.length + ' giocatori' + (soloPresentati ? ' (solo i presentati)' : ''));
  Object.keys(slot.vincite).forEach(l => console.log('    ' + l.padEnd(7) + (conta[l] || []).map(x => '#' + x).join(' ') + '   peso ' + slot.simboli.pesi[l] + ', paga ' + slot.vincite[l].join(' / ') + '×'));
  const fuori = (rosa.giocatori || []).filter(g => g.numero !== slot.simboli.portiere_bonus && !simboli.some(s => s.numero === g.numero)).map(g => '#' + g.numero);
  if (fuori.length) { console.log('    in rosa ma non sui rulli: ' + fuori.join(' ')); }

  const inizio = Date.now();
  const r = simula(), e = contoEsatto(), ob = slot.obiettivi, max = gioco.massimo();
  console.log('\n  SIMULAZIONE: ' + it(GIRI) + ' giri, seme ' + SEME + ', ' + it(r.conBonus) + ' bonus giocati (' + it((Date.now() - inizio) / 1000, 1) + ' s)');
  console.log('  Margini d\'errore al 95%. Nei rigori chi gioca tira ogni volta in un punto a caso.\n');
  riga('COSA', 'SIMULATO', 'OBIETTIVO');
  const dentro = (v, a, b) => v >= a && v <= b;
  const esiti = [
    ['Ritorno complessivo', pc(r.ritorno) + ' ± ' + pc(r.eRitorno), pc(ob.ritorno, 0) + ' ± ' + pc(ob.tolleranza, 0), dentro(r.ritorno, ob.ritorno - ob.tolleranza, ob.ritorno + ob.tolleranza)],
    ['  di cui dal gioco base', it(r.base * 100, 2) + ' ± ' + it(r.eBase * 100, 2) + ' punti', 'senza obiettivo', null],
    ['  di cui dai rigori', it(r.bonus * 100, 2) + ' ± ' + it(r.eBonus * 100, 2) + ' punti', 'senza obiettivo', null],
    ['Giri con almeno una vincita', pc(r.fv) + ' ± ' + pc(r.eFv), 'tra ' + pc(ob.frequenza_vincita[0], 0) + ' e ' + pc(ob.frequenza_vincita[1], 0), dentro(r.fv, ob.frequenza_vincita[0], ob.frequenza_vincita[1])],
    ['Bonus', 'uno ogni ' + it(1 / r.fb, 2) + ' giri (' + it(1 / (r.fb + r.eFb), 2) + '–' + it(1 / (r.fb - r.eFb), 2) + ')', 'tra ' + ob.bonus_ogni_giri[0] + ' e ' + ob.bonus_ogni_giri[1], dentro(1 / r.fb, ob.bonus_ogni_giri[0], ob.bonus_ogni_giri[1])]
  ];
  esiti.forEach(x => riga(x[0], x[1], x[2] + (x[3] === null ? '' : x[3] ? '  ✓' : '  ✗ FUORI')));

  console.log('\n  RIGORI PARATI, punto per punto (obiettivo: uguale ovunque). Contati tutti i rigori tirati, anche quelli delle partite piu\' sotto.\n  Savio copre il suo punto e, ' + pc(slot.bonus.secondo_punto, 0) + ' delle volte, un secondo.\n');
  const tuffo = slot.bonus.tuffo, pesiUguali = new Set(Object.values(tuffo)).size === 1;
  gioco.punti.forEach(k => {
    const x = r.perPunto[k], f = x.parate / x.tiri;
    riga('  ' + k, pc(f) + ' ± ' + pc(1.96 * Math.sqrt(f * (1 - f) / x.tiri)) + '  (' + it(x.tiri) + ' tiri)', 'atteso ' + pc(e.perPunto[k].parata));
  });
  if (!pesiUguali) {
    const rit = gioco.punti.map(k => e.perPunto[k].ritorno);
    console.log('\n  ⚠ I pesi del tuffo non sono uguali: il ritorno dei rigori dipende da dove si tira.');
    console.log('    Tirando sempre nel punto migliore: ' + it(Math.max(...rit) * 100, 2) + ' punti; nel peggiore: ' + it(Math.min(...rit) * 100, 2) + '; a caso: ' + it(e.aCaso * 100, 2) + '.');
  }

  console.log('\n  CHI VINCE (giri in cui almeno un giocatore di quel livello paga)\n');
  Object.keys(slot.vincite).forEach(l => {
    const L = r.perLivello[l];
    riga('  ' + l + ' (' + (conta[l] || []).length + ' giocatori)', L.giri ? 'un giro ogni ' + it(GIRI / L.giri, L.giri < GIRI / 100 ? 0 : 1) : 'mai visto',
      it(L.x / GIRI * 100, 2) + ' punti · ' + Object.keys(L.perRulli).sort().map(k => k + ' rulli: ' + it(L.perRulli[k])).join(', '));
  });

  console.log('\n  SENZA OBIETTIVO\n');
  riga('Vincita piu\' alta possibile in un giro', it(max.giro) + '× il costo = ' + it(max.giro * gioco.costo) + ' crediti', '(in simulazione: ' + it(r.massimoVisto) + '×)');
  riga('Vincita piu\' alta possibile nei rigori', it(max.bonus) + '× il costo = ' + it(max.bonus * gioco.costo) + ' crediti', '(in simulazione: ' + it(r.bonusPiuRicco) + '×)');
  riga('Gol per bonus (da 0 a ' + gioco.rigori + ')', r.golPerBonus.map((n, g) => g + ': ' + pc(n / r.bonusGiocati, 1)).join(' · '), '');
  riga('Un bonus vale in media', it(r.bonus / r.fb, 1) + '× il costo', '');
  riga('Giri con vincita o bonus', pc(r.vincentiOBonus), '');
  riga('Giri con due o piu\' giocatori vincenti', pc(r.piuVincitori), '');
  riga('Dieci giri di fila senza vincere', pc(Math.pow(1 - r.fv, 10)) + ' (dal conto)', pc(r.dieciASecco) + ' misurato su blocchi di 10');
  riga('Fila piu\' lunga senza vincere', it(r.filaPiuLunga) + ' giri', '');
  console.log('');
  r.partite.forEach(p => riga('Dopo ' + p.lunghezza + ' giri (' + it(PARTITE) + ' partite)', 'sopra il saldo iniziale: ' + pc(p.sopra, 1), '   crediti finiti: ' + pc(p.finite, 1) + ' · saldo medio ' + it(p.saldoMedio)));
  console.log('  (con ' + it(gioco.iniziali) + ' crediti e ' + gioco.costo + ' a giro, prima di ' + it(Math.floor(gioco.iniziali / gioco.costo)) + ' giri i crediti non possono finire)');

  console.log('\n  CONTROLLO INCROCIATO (conto esatto, scritto a parte: non e\' il motore)\n');
  riga('Gioco base', it(e.base * 100, 2) + ' punti', 'simulato ' + it(r.base * 100, 2) + ' ± ' + it(r.eBase * 100, 2));
  riga('Rigori, tirando a caso', it(e.aCaso * 100, 2) + ' punti', 'simulato ' + it(r.bonus * 100, 2) + ' ± ' + it(r.eBonus * 100, 2));
  riga('Bonus', 'uno ogni ' + it(1 / e.pBonus, 2) + ' giri', 'simulato ' + it(1 / r.fb, 2));
  const torna = Math.abs(e.base - r.base) <= 1.5 * r.eBase && Math.abs(e.aCaso - r.bonus) <= 1.5 * r.eBonus && Math.abs(e.pBonus - r.fb) <= 1.5 * r.eFb;
  console.log('  ' + (torna ? '✓ simulazione e conto tornano, dentro il margine.' : '✗ SIMULAZIONE E CONTO NON TORNANO: da guardare.'));

  const obiettiviOk = esiti.every(x => x[3] !== false);
  const prima = (slot.taratura && slot.taratura.rosa) || [];
  const rosaCambiata = prima.length > 0 && JSON.stringify(prima) !== JSON.stringify(simboli.map(s => s.numero));
  if (rosaCambiata) { console.log('\n  ⚠ Sui rulli non ci sono piu\' gli stessi giocatori dell\'ultima taratura (' + prima.map(x => '#' + x).join(' ') + ').'); }
  console.log('\n' + '-'.repeat(62));
  console.log('  ' + (obiettiviOk && proveOk && torna ? '✓ Obiettivi rispettati.' : '✗ OBIETTIVI NON RISPETTATI (o prove fallite).'));
  if (ha('--scrivi')) {
    if (!(GIRI >= GIRI_MINIMI)) { console.log('  "taratura" non l\'ho scritta: servono almeno ' + it(GIRI_MINIMI) + ' giri (qui ' + it(GIRI) + ').'); }
    else if (obiettiviOk && proveOk && torna) { scriviTaratura(r); } else { console.log('  "taratura" non l\'ho scritta: prima vanno sistemati i numeri.'); }
  }
  console.log('');
  return (ha('--check') || ha('--scrivi')) && !(obiettiviOk && proveOk && torna) || (ha('--scrivi') && !(GIRI >= GIRI_MINIMI)) ? 1 : 0;
}

process.exit(main());
