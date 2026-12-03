/* Slot: l'interfaccia del gioco. Gioco gratuito, crediti finti, nessun premio.
   Il gioco vero (chi sta sui rulli, cosa esce, quanto paga) sta in slot-motore.js e i numeri in data/slot.json:
   qui non c'e' nessun numero del gioco e non si decide niente. Questa pagina mostra e basta.

   - Il risultato si decide al tocco: gioco.giro(caso) restituisce griglia, vincite e bonus; il saldo scende subito;
     poi i rulli scorrono fino a QUELLA griglia e si fermano da sinistra a destra. Un secondo tocco li ferma subito
     sullo stesso risultato. Le facce che scorrono prima della fermata sono un riempitivo a rotazione, non un'estrazione.
   - Il caso arriva da un punto solo: caso(), su crypto.getRandomValues. Non c'e' Math.random in questo file.
   - Il saldo riparte da crediti.iniziali a ogni apertura e non si salva. Nella memoria del browser c'e' una sola
     chiave, "sp-slot", con il record (il saldo piu' alto mai raggiunto) e la preferenza dei suoni. Senza memoria
     il gioco funziona lo stesso.
   - Suoni spenti finche' non si accendono; sintetizzati con Web Audio, nessun file. Il contesto audio nasce solo
     dentro un tocco, mai al caricamento.
   - Con "meno movimento" il risultato compare senza che niente scorra, e nei rigori niente vola.
   - I rigori del bonus, SENZA TRUCCHI: gioco.preparaRigore(caso) decide dove si tuffa Savio e quanto vale il gol
     prima che i pallini compaiano; gioco.tira(rigore, scelta) non riceve il caso e non puo' estrarre niente.
     Il bonus parte da un punto solo, rigori(), e il bottone grande lo accompagna: "Ai rigori", poi "Torna ai rulli".
   - Chi sta sui rulli lo decide SlotMotore.simboli(): qui gli si passano i presentati presi da SP.persone. */
(function () {
  'use strict';
  var SP = window.SP, M = window.SlotMotore, $ = function (id) { return document.getElementById(id); };
  var CHIAVE = 'sp-slot';
  var STEMMA_FILE = 'assets/img/stemma-colori-512.png';

  var el = {
    rulli: $('rulli'), esito: $('esito'), condividi: $('condividi'), saldo: $('saldo'), vincita: $('vincita'), record: $('record'),
    gira: $('gira'), parola: $('gira-parola'), costo: $('gira-costo'), suoni: $('suoni'),
    finiti: $('finiti'), finitiTesto: $('finiti-testo'), ricomincia: $('ricomincia'), come: $('come'),
    rigori: $('rigori'), scena: $('scena'), pallini: $('pallini'), conto: $('rigore-conto'), vale: $('rigore-vale'), segni: $('rigore-segni'),
    testa: $('savio-testa'), tondo: $('savio-tondo'), riepilogo: $('riepilogo'), riepilogoFoto: $('riepilogo-foto'),
    riepilogoTitolo: $('riepilogo-titolo'), riepilogoTesto: $('riepilogo-testo')
  };
  var TESTA_FILE = 'assets/slot/savio-testa.webp', BUSTO_FILE = 'assets/slot/savio-busto.webp';
  var slot = null, gioco = null, nastri = [], rotti = {}, pronto = false;
  var stato = { saldo: 0, vincita: 0, record: 0, suoni: false, finiti: false, giri: 0 };
  var corrente = null;   /* il giro che sta scorrendo: { esito, timer, fermo, fermi } */
  var bonus = null;      /* i rigori: { fase: 'attesa' | 'rigori' | 'riepilogo', n, rigore, esiti, gol, crediti, primato, occupato } */

  /* ---------- il caso: l'unico punto ---------- */
  function caso() {
    var a = new Uint32Array(1);
    window.crypto.getRandomValues(a);
    return a[0] / 4294967296;
  }

  /* ---------- testi ---------- */
  function num(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }   /* 1000 -> "1.000" */
  var QUANTI = { 2: 'Due', 3: 'Tre', 4: 'Quattro', 5: 'Cinque', 6: 'Sei' };
  var REPARTI = { Portiere: 'Portieri', Difensore: 'Difensori', Centrocampista: 'Centrocampisti', Attaccante: 'Attaccanti' };
  var A_VUOTO = ['Niente da fare.', 'Palo.', 'Fuori di poco.', 'Alta sopra la traversa.'];
  /* I punti della porta: le chiavi sono quelle di bonus.tuffo in slot.json, destra e sinistra sono quelle di chi tira. */
  var PUNTI = { alto_sx: 'in alto a sinistra', alto_dx: 'in alto a destra', centro: 'al centro', basso_sx: 'in basso a sinistra', basso_dx: 'in basso a destra' };
  function dove(punto) { return PUNTI[punto] || punto; }
  /* Il cognome; con il numero di maglia quando sui rulli quel cognome ce l'ha piu' di uno. */
  function nome(numero) {
    var s = gioco.perNumero[numero];
    var doppio = gioco.simboli.filter(function (x) { return x.cognome === s.cognome; }).length > 1;
    return s.cognome + (doppio ? ' numero ' + s.numero : '');
  }
  function elenco(parti) { return parti.length > 1 ? parti.slice(0, -1).join(', ') + ' e ' + parti[parti.length - 1] : parti[0] || ''; }
  function fraseGiro(esito, primato) {
    var testa = '', q;
    if (esito.vincite.length) {
      testa = elenco(esito.vincite.map(function (v, i) {
        var q = QUANTI[v.rulli] || String(v.rulli);
        return (i ? q.toLowerCase() : q) + ' ' + nome(v.numero);
      })) + ': ' + num(esito.crediti) + ' crediti.';
    } else if (!esito.bonus) {
      testa = A_VUOTO[stato.giri % A_VUOTO.length];
    }
    if (esito.bonus) {      /* il saldo qui non si dice: lo dice il riepilogo, a rigori finiti. Dopo una vincita la frase e' corta, per stare in due righe */
      q = (QUANTI[esito.stemmi.length] || String(esito.stemmi.length)) + ' stemmi: ';
      return testa ? testa + ' ' + q + 'ai rigori.' : q + (QUANTI[gioco.rigori] || String(gioco.rigori)).toLowerCase() + ' rigori contro Savio.';
    }
    return testa + ' Saldo ' + num(stato.saldo) + '.' + (primato ? ' Nuovo record.' : '');
  }
  function fraseGriglia(griglia) {
    return 'Sui rulli. ' + griglia.map(function (colonna, k) {
      return 'Rullo ' + (k + 1) + ': ' + colonna.map(function (c) { return c === M.STEMMA ? 'stemma' : nome(c); }).join(', ');
    }).join('. ') + '.';
  }
  function di(testo) { el.esito.textContent = testo; }

  /* ---------- memoria: una chiave sola, e si puo' anche farne a meno ---------- */
  function ricorda() {
    try {
      var m = JSON.parse(window.localStorage.getItem(CHIAVE) || 'null');
      if (m && typeof m.record === 'number' && isFinite(m.record) && m.record > stato.record) { stato.record = m.record; }
      if (m && m.suoni === true) { stato.suoni = true; }
    } catch (e) { /* senza memoria: record e suoni valgono per questa apertura */ }
  }
  function salva() {
    try { window.localStorage.setItem(CHIAVE, JSON.stringify({ record: stato.record, suoni: stato.suoni })); } catch (e) { /* niente */ }
  }

  /* ---------- suoni ---------- */
  var audio = null;
  function contesto() {
    if (!audio) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) { return null; }
      audio = new C();
    }
    if (audio.state === 'suspended') { audio.resume(); }
    return audio;
  }
  function nota(c, frequenza, dopo, durata, forma, volume) {
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + dopo;
    o.type = forma; o.frequency.value = frequenza;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + durata);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + durata + 0.02);
  }
  function suono(quale) {
    if (!stato.suoni || !audio) { return; }
    var c = audio;
    if (quale === 'fermo') { nota(c, 150, 0, 0.09, 'triangle', 0.16); }
    else if (quale === 'vince') { nota(c, 523, 0, 0.14, 'triangle', 0.14); nota(c, 659, 0.11, 0.14, 'triangle', 0.14); nota(c, 784, 0.22, 0.26, 'triangle', 0.14); }
    else if (quale === 'acceso') { nota(c, 659, 0, 0.12, 'triangle', 0.12); }
    else if (quale === 'tiro') { nota(c, 110, 0, 0.12, 'triangle', 0.2); }
    else if (quale === 'gol') { nota(c, 587, 0, 0.12, 'triangle', 0.14); nota(c, 880, 0.1, 0.3, 'triangle', 0.14); }
    else if (quale === 'parata') { nota(c, 196, 0, 0.1, 'triangle', 0.16); nota(c, 147, 0.09, 0.22, 'triangle', 0.16); }
  }
  function mostraSuoni() { el.suoni.setAttribute('aria-pressed', stato.suoni ? 'true' : 'false'); }

  /* ---------- caselle e rulli ---------- */
  function casella(c) {
    if (c === M.STEMMA) {
      return '<div class="slot-casella slot-casella--stemma" data-c="' + M.STEMMA + '"><div class="slot-casella__in"><img src="' + STEMMA_FILE + '" alt="" width="467" height="512" decoding="sync"></div></div>';
    }
    var n = SP.esc(c);
    return '<div class="slot-casella" data-c="' + n + '"><div class="slot-casella__in">' + (rotti[c] ?
      '<span class="slot-casella__tondo">' + n + '</span>' :
      '<img src="assets/slot/giocatori/' + n + '.webp" alt="" width="240" height="240" decoding="sync"><span class="slot-casella__numero">' + n + '</span>') +
      '</div></div>';
  }
  function fissa(k, colonna) {
    var n = nastri[k];
    n.style.transition = 'none';
    n.style.transform = 'none';
    n.innerHTML = colonna.map(casella).join('');
  }
  /* La griglia che si vede quando la pagina si apre: tutta la rosa in fila, lo stemma al centro. Non e' un'estrazione. */
  function vetrina() {
    var s = gioco.simboli, griglia = [], i = 0, k, r, colonna, centro = Math.floor(gioco.rulli / 2), mezzo = Math.floor(gioco.righe / 2);
    for (k = 0; k < gioco.rulli; k++) {
      colonna = [];
      for (r = 0; r < gioco.righe; r++) { colonna.push(k === centro && r === mezzo ? M.STEMMA : s[i++ % s.length].numero); }
      griglia.push(colonna);
    }
    return griglia;
  }
  function calmo() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function tempo(token) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token)) || 0; }

  /* ---------- quello che si legge ---------- */
  function scrivi(b, n) {
    var t = num(n);
    b.textContent = t;
    b.classList.toggle('slot-lungo', t.length > 6);
  }
  function mostraConti() { scrivi(el.saldo, stato.saldo); scrivi(el.vincita, stato.vincita); scrivi(el.record, stato.record); }
  /* Il bottone grande fa sempre il passo dopo: Gira, Ferma, Ai rigori, Torna ai rulli. Durante i rigori e' spento. */
  function mostraBottone() {
    var fase = bonus && bonus.fase;
    var parola = corrente ? 'Ferma' : fase === 'attesa' ? 'Ai rigori' : fase === 'riepilogo' ? 'Torna ai rulli' : 'Gira';
    el.parola.textContent = parola;
    el.costo.hidden = parola !== 'Gira';
    el.gira.disabled = !pronto || stato.finiti || fase === 'rigori';
  }
  function premi() {
    if (!bonus) { gira(); }
    else if (bonus.fase === 'attesa') { entraRigori(); }
    else if (bonus.fase === 'riepilogo') { tornaAiRulli(); }
  }
  function spegniEsito() {
    el.rulli.classList.remove('slot-rulli--esito');
    Array.prototype.forEach.call(el.rulli.querySelectorAll('.slot-casella--vince'), function (c) { c.classList.remove('slot-casella--vince'); });
    el.condividi.hidden = true;
  }
  function accendi(caselle) {
    caselle.forEach(function (p) { var c = nastri[p[0]].children[p[1]]; if (c) { c.classList.add('slot-casella--vince'); } });
    if (caselle.length) { el.rulli.classList.add('slot-rulli--esito'); }
  }
  function daCondividere(testo) {
    el.condividi.setAttribute('data-testo', testo);
    el.condividi.setAttribute('data-url', window.location.origin + window.location.pathname);
    el.condividi.hidden = false;
  }

  /* ---------- un giro ---------- */
  function gira() {
    if (!pronto || stato.finiti || bonus) { return; }
    if (corrente) { ferma(); return; }
    if (stato.saldo < gioco.costo) { return; }
    if (stato.suoni) { contesto(); }

    var esito = gioco.giro(caso);          /* deciso qui, tutto: da adesso si mostra e basta */
    stato.saldo -= gioco.costo;
    stato.giri++;
    var g = corrente = { esito: esito, timer: [], fermo: [], fermi: 0 };
    spegniEsito();
    di('');
    mostraConti();
    mostraBottone();

    if (calmo()) { ferma(); return; }
    var base = tempo('--sp-t-striscia'), passo = tempo('--sp-t-rilascio');
    var curva = getComputedStyle(document.documentElement).getPropertyValue('--sp-curva').trim() || 'ease-out';
    var giostra = gioco.simboli.map(function (s) { return s.numero; }).concat(M.STEMMA);
    nastri.forEach(function (n, k) {
      var prima = Array.prototype.map.call(n.children, function (c) { return c.outerHTML; }).join('');
      var mezzo = '', quante = 3 * gioco.righe + 2 * gioco.righe * k, i;
      for (i = 0; i < quante; i++) { mezzo += casella(giostra[(stato.giri * 5 + k * 3 + i) % giostra.length]); }
      var lunghezza = gioco.righe + quante + n.children.length;
      n.style.transition = 'none';
      n.innerHTML = esito.griglia[k].map(casella).join('') + mezzo + prima;
      Array.prototype.forEach.call(n.querySelectorAll('.slot-casella--vince'), function (c) { c.classList.remove('slot-casella--vince'); });
      n.style.transform = 'translateY(' + (-100 * (lunghezza - gioco.righe) / lunghezza) + '%)';
      void n.offsetHeight;
      var ms = base + passo * k;
      n.style.transition = 'transform ' + ms + 'ms ' + curva;
      n.style.transform = 'translateY(0)';
      g.timer.push(setTimeout(function () { fermaRullo(g, k); }, ms + 30));
    });
  }
  function fermaRullo(g, k) {
    if (corrente !== g || g.fermo[k]) { return; }
    g.fermo[k] = true;
    fissa(k, g.esito.griglia[k]);
    suono('fermo');
    if (++g.fermi === gioco.rulli) { concludi(g); }
  }
  /* Secondo tocco, o "meno movimento": tutti i rulli subito sul risultato gia' deciso. */
  function ferma() {
    var g = corrente, k;
    if (!g) { return; }
    g.timer.forEach(clearTimeout);
    for (k = 0; k < gioco.rulli; k++) {
      if (!g.fermo[k]) { g.fermo[k] = true; g.fermi++; fissa(k, g.esito.griglia[k]); }
    }
    suono('fermo');
    concludi(g);
  }
  /* Ogni giro arriva qui una volta sola, da qualunque strada. */
  function concludi(g) {
    if (corrente !== g) { return; }
    corrente = null;
    var esito = g.esito, primato = false;
    stato.saldo += esito.crediti;
    stato.vincita = esito.crediti;
    if (stato.saldo > stato.record) { stato.record = stato.saldo; primato = true; salva(); }
    accendi(esito.vincite.reduce(function (tutte, v) { return tutte.concat(v.caselle); }, []).concat(esito.bonus ? esito.stemmi : []));
    el.rulli.setAttribute('aria-label', fraseGriglia(esito.griglia));
    mostraConti();
    if (esito.x > 0) { suono('vince'); }
    if (esito.x >= slot.condivisione.vincita_minima_x) {
      daCondividere('Ho vinto ' + num(esito.crediti) + ' crediti finti in un giro alla slot dello Shakhtar Palese.');
    } else if (primato) {
      daCondividere('Nuovo record alla slot dello Shakhtar Palese: ' + num(stato.record) + ' crediti finti.');
    }
    di(fraseGiro(esito, primato));
    if (esito.bonus) { rigori(esito); }     /* prima la vincita del giro, poi il bonus */
    else { dopoIlGiro(); }
  }
  function dopoIlGiro() {
    if (stato.saldo < gioco.costo) { finiti(); }
    mostraBottone();
  }

  /* ---------- il bonus: i rigori ---------- */
  /* L'unico punto da cui parte. La vincita del giro e' gia' nel saldo; qui si aspetta il tocco su "Ai rigori".
     Se il giro ha speso gli ultimi crediti i rigori si tirano lo stesso: "crediti finiti" si guarda al ritorno. */
  function rigori() {
    bonus = { fase: 'attesa', n: 0, rigore: null, esiti: [], gol: 0, crediti: 0, primato: false, occupato: false };
    mostraBottone();
  }
  function entraRigori() {
    bonus.fase = 'rigori';
    spegniEsito();
    el.segni.innerHTML = '';
    el.riepilogo.hidden = true;
    el.scena.hidden = false;
    prossimoRigore();              /* il primo rigore e' gia' deciso quando la scena compare */
    el.rigori.hidden = false;
    var primo = el.pallini.querySelector('button');
    if (primo) { primo.focus(); }  /* prima il focus, poi si spegne il bottone grande: cosi' non si perde */
    mostraBottone();
    di('Scegli dove tirare. Savio ha già deciso dove si tuffa.');
  }
  /* Savio decide QUI dove si tuffa e quanto vale il gol: prima che i pallini tornino e prima di ogni scelta.
     Da qui al prossimo rigore il caso non viene piu' chiamato. */
  function prossimoRigore() {
    var b = bonus;
    b.rigore = gioco.preparaRigore(caso);
    b.n++;
    el.rigori.removeAttribute('data-tiro');
    el.rigori.removeAttribute('data-tuffo');
    el.rigori.classList.remove('slot-rigori--tiro');   /* Savio e il pallone tornano al loro posto, i pallini ricompaiono */
    el.conto.textContent = 'Rigore ' + b.n + ' di ' + gioco.rigori;
    el.vale.textContent = 'vale ' + num(b.rigore.x * gioco.costo);
    mostraSegni();
    b.occupato = false;
  }
  function mostraSegni() {
    var b = bonus, html = '', detti = [], i;
    for (i = 0; i < gioco.rigori; i++) {
      html += '<span class="slot-segno' + (i < b.esiti.length ? (b.esiti[i] ? ' slot-segno--gol' : ' slot-segno--parata') : '') + '"></span>';
      if (i < b.esiti.length) { detti.push(b.esiti[i] ? 'gol' : 'parata'); }
    }
    el.segni.innerHTML = html;
    el.segni.setAttribute('aria-label', detti.length ? 'Finora: ' + detti.join(', ') : 'Nessun rigore tirato');
  }
  /* Il tiro: la scelta di chi gioca incontra un rigore gia' deciso. tira() non riceve il caso. */
  function tira(punto) {
    var b = bonus;
    if (!b || b.fase !== 'rigori' || b.occupato) { return; }
    b.occupato = true;
    if (stato.suoni) { contesto(); }
    var esito = gioco.tira(b.rigore, punto);
    el.rigori.setAttribute('data-tiro', punto);
    el.rigori.setAttribute('data-tuffo', esito.tuffo);
    el.rigori.classList.add('slot-rigori--tiro');
    suono('tiro');
    if (calmo()) { esitoRigore(b, esito); }     /* niente vola: Savio e il pallone sono gia' al loro posto */
    else { setTimeout(function () { esitoRigore(b, esito); }, tempo('--sp-t-comparsa')); }
  }
  function esitoRigore(b, esito) {
    if (bonus !== b) { return; }
    b.esiti.push(!esito.parata);
    if (!esito.parata) {
      b.gol++;
      b.crediti += esito.crediti;
      stato.saldo += esito.crediti;
      if (stato.saldo > stato.record) { stato.record = stato.saldo; b.primato = true; salva(); }
    }
    stato.vincita = b.crediti;
    mostraConti();
    mostraSegni();
    suono(esito.parata ? 'parata' : 'gol');
    di('Rigore ' + b.n + ' di ' + gioco.rigori + ': ' + (esito.parata ? 'parata.' : 'gol, ' + num(esito.crediti) + ' crediti.') + ' Savio era ' + dove(esito.tuffo) + '.');
    /* il tempo di leggere, poi il rigore dopo o il riepilogo */
    setTimeout(function () {
      if (bonus !== b) { return; }
      if (b.n < gioco.rigori) { prossimoRigore(); } else { riepilogo(); }
    }, 2 * tempo('--sp-t-striscia'));
  }
  function riepilogo() {
    var b = bonus, parati = gioco.rigori - b.gol;
    b.fase = 'riepilogo';
    el.scena.hidden = true;
    el.riepilogoTitolo.textContent = b.gol + ' gol su ' + gioco.rigori;
    el.riepilogoTesto.textContent = (b.gol ? num(b.crediti) + ' crediti vinti. ' : '') +
      (parati === 0 ? 'Savio non ne ha presa una.' : b.gol === 0 ? 'Savio le ha parate tutte.' : 'Savio ne ha ' + (parati === 1 ? 'parato 1.' : 'parati ' + parati + '.'));
    el.riepilogo.hidden = false;
    if (b.crediti > 0) {
      daCondividere('Ho segnato ' + b.gol + (b.gol === 1 ? ' rigore' : ' rigori') + ' su ' + gioco.rigori + ' a Savio e vinto ' + num(b.crediti) + ' crediti finti alla slot dello Shakhtar Palese.');
    }
    mostraBottone();
    el.gira.focus();
    di('Rigori finiti: ' + (b.gol ? b.gol + ' gol su ' + gioco.rigori + ', ' + num(b.crediti) + ' crediti.' : 'nessun gol su ' + gioco.rigori + '.') +
      ' Saldo ' + num(stato.saldo) + '.' + (b.primato ? ' Nuovo record.' : ''));
  }
  function tornaAiRulli() {
    bonus = null;
    el.rigori.hidden = true;
    spegniEsito();
    di('Si torna ai rulli.');
    dopoIlGiro();
  }
  function pallini() {
    el.pallini.innerHTML = gioco.punti.map(function (p) {
      var n = dove(p);
      return '<button type="button" class="slot-pallino" data-punto="' + SP.esc(p) + '" aria-label="' + SP.esc(n.charAt(0).toUpperCase() + n.slice(1)) + '"></button>';
    }).join('');
  }

  /* ---------- crediti finiti ---------- */
  function finiti() {
    stato.finiti = true;
    el.finitiTesto.textContent = 'Erano finti: ce ne sono altri ' + num(gioco.iniziali) + '.';
    el.finiti.hidden = false;
    mostraBottone();
    di(el.esito.textContent + ' Crediti finiti: si può ricominciare da ' + num(gioco.iniziali) + '.');
    el.ricomincia.focus();
  }
  function ricomincia() {
    stato.finiti = false;
    stato.saldo = gioco.iniziali;
    stato.vincita = 0;
    el.finiti.hidden = true;
    spegniEsito();
    mostraConti();
    mostraBottone();
    di('Si riparte da ' + num(gioco.iniziali) + ' crediti.');
    el.gira.focus();
  }

  /* ---------- come funziona: regole e tabella, tutto da slot.json ---------- */
  function comeFunziona() {
    var livelli = Object.keys(slot.vincite).filter(function (l) { return gioco.simboli.some(function (s) { return s.livello === l; }); })
      .sort(function (a, b) { return slot.vincite[b][0] - slot.vincite[a][0]; });
    var daRulli = Math.min.apply(null, livelli.map(gioco.minimo)), colonne = [], k;
    for (k = daRulli; k <= gioco.rulli; k++) { colonne.push(k); }
    var righe = livelli.map(function (l) {
      var suoi = gioco.simboli.filter(function (s) { return s.livello === l; });
      var reparti = suoi.map(function (s) { return REPARTI[s.ruolo] || s.ruolo; }).filter(function (r, i, a) { return a.indexOf(r) === i; });
      return '<tr><td><span class="sp-forte">' + SP.esc(elenco(reparti)) + '</span><span class="sp-tenue">' +
        suoi.map(function (s) { return SP.esc(s.numero + ' ' + s.cognome); }).join(', ') + '</span></td>' +
        colonne.map(function (c) {
          var x = slot.vincite[l][c - gioco.minimo(l)];
          return '<td>' + (x != null ? num(x * gioco.costo) : '') + '</td>';
        }).join('') + '</tr>';
    }).join('');
    var perBonus = slot.scatter.rulli_per_bonus, q = function (n) { return (QUANTI[n] || String(n)).toLowerCase(); };
    el.come.innerHTML =
      '<div class="sp-titolo-sezione"><h2 class="sp-tenda">Come funziona</h2></div>' +
      '<div class="sp-vetro sp-pannello sp-su"><ol class="slot-regole">' +
        '<li>Un giro costa ' + num(gioco.costo) + ' crediti. Si vince con lo stesso giocatore su rulli vicini, partendo dal primo a sinistra: la riga non conta.</li>' +
        '<li>Lo stemma su ' + q(perBonus) + ' rulli vale ' + q(gioco.rigori) + ' rigori contro Savio. Para dove gli pare, e lo decide prima che tiri tu.</li>' +
        '<li>Si parte da ' + num(gioco.iniziali) + ' crediti a ogni apertura. Sono finti: non si comprano e non valgono niente. Resta solo il record.</li>' +
      '</ol></div>' +
      '<div class="sp-vetro sp-pannello sp-su"><table class="slot-tabella"><caption class="sp-nascosto">Quanti crediti paga ogni giocatore</caption>' +
        '<thead><tr><th scope="col">Giocatore</th>' + colonne.map(function (c) { return '<th scope="col">' + c + ' rulli</th>'; }).join('') + '</tr></thead>' +
        '<tbody>' + righe + '<tr><td><span class="sp-forte">Stemma</span><span class="sp-tenue">su ' + q(perBonus) + ' rulli o più</span></td>' +
        '<td class="slot-tabella__testo" colspan="' + colonne.length + '">' + q(gioco.rigori) + ' rigori</td></tr></tbody></table></div>';
  }

  /* ---------- immagini: prima si caricano e si decodificano, poi si accende il bottone ---------- */
  function carica(indirizzo) {
    return new Promise(function (fatto) {
      var img = new Image(), finito = false;
      function fine(ok) { if (!finito) { finito = true; fatto(ok); } }
      img.onload = function () { if (img.decode) { img.decode().then(function () { fine(true); }, function () { fine(true); }); } else { fine(true); } };
      img.onerror = function () { fine(false); };
      img.src = indirizzo;
    });
  }
  function precarica() {
    var attese = gioco.simboli.map(function (s) {
      return carica('assets/slot/giocatori/' + s.numero + '.webp').then(function (ok) { if (!ok) { rotti[s.numero] = true; } });
    });
    attese.push(carica(STEMMA_FILE));
    /* una rete che non risponde non deve tenere il gioco spento per sempre */
    var limite = new Promise(function (fatto) { setTimeout(fatto, 8000); });
    return Promise.race([Promise.all(attese), limite]);
  }

  /* Le immagini del bonus, subito dopo i simboli. Se la testa non si carica, al suo posto il numero in un tondo. */
  function precaricaBonus() {
    carica(TESTA_FILE).then(function (ok) {
      if (ok) { el.testa.setAttribute('href', TESTA_FILE); return; }
      el.testa.setAttribute('hidden', '');
      el.tondo.querySelector('text').textContent = slot.simboli.portiere_bonus;
      el.tondo.removeAttribute('hidden');
    });
    carica(BUSTO_FILE).then(function (ok) {
      if (ok) { el.riepilogoFoto.innerHTML = '<img src="' + BUSTO_FILE + '" alt="" width="160" height="160">'; } else { el.riepilogoFoto.hidden = true; }
    });
  }

  /* ---------- montaggio ---------- */
  function prepara(d) {
    slot = d.slot;
    var presentati = SP.persone(d.rosa, d.locandine, d.config).filter(function (x) { return !x.staff; }).map(function (x) { return x.p.numero; });
    gioco = M.crea(slot, M.simboli(d.rosa, slot, presentati));
    stato.saldo = gioco.iniziali;
    stato.record = gioco.iniziali;
    ricorda();
    var k, html = '';
    for (k = 0; k < gioco.rulli; k++) { html += '<div class="slot-rullo"><div class="slot-nastro"></div></div>'; }
    el.rulli.innerHTML = html;
    nastri = Array.prototype.slice.call(el.rulli.querySelectorAll('.slot-nastro'));
    var prima = vetrina();
    prima.forEach(function (colonna, i) { fissa(i, colonna); });
    el.costo.textContent = num(gioco.costo) + ' crediti';
    mostraConti();
    mostraSuoni();
    comeFunziona();
    pallini();
    precarica().then(function () {
      prima.forEach(function (colonna, i) { if (!corrente) { fissa(i, colonna); } });   /* chi non si e' caricato diventa un tondo */
      pronto = true;
      mostraBottone();
      di('Si parte da ' + num(gioco.iniziali) + ' crediti.');
      precaricaBonus();
    });
  }

  el.gira.addEventListener('click', premi);
  /* Un tasto tenuto premuto non deve fare da solo il passo dopo (girare ancora, entrare nei rigori, tirare). */
  function unoPerVolta(ev) { if (ev.repeat && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); } }
  el.gira.addEventListener('keydown', unoPerVolta);
  el.pallini.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.slot-pallino') : null;
    if (b) { tira(b.getAttribute('data-punto')); }
  });
  /* Le frecce passano da un pallino all'altro, nell'ordine in cui si leggono; Tab funziona come sempre. */
  el.pallini.addEventListener('keydown', function (ev) {
    unoPerVolta(ev);
    var passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!passo) { return; }
    var tutti = Array.prototype.slice.call(el.pallini.querySelectorAll('.slot-pallino')), i = tutti.indexOf(document.activeElement);
    if (i < 0) { return; }
    ev.preventDefault();
    tutti[(i + passo + tutti.length) % tutti.length].focus();
  });
  el.ricomincia.addEventListener('click', ricomincia);
  el.suoni.addEventListener('click', function () {
    stato.suoni = !stato.suoni;
    if (stato.suoni) { contesto(); suono('acceso'); }
    mostraSuoni();
    salva();
  });

  SP.pagina(['rosa', 'locandine', 'slot'], function (d) {
    try { prepara(d); } catch (e) { gioco = null; if (window.console) { console.error(e); } }
  }, function () {
    if (!gioco) { di('La slot non si è caricata. Ricarica la pagina.'); }
  });
})();
