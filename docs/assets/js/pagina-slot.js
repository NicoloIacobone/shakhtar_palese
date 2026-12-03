/* Slot: l'interfaccia del gioco. Gioco gratuito, crediti finti, nessun premio.
   Il gioco vero (chi sta sui rulli, cosa esce, quanto paga) sta in slot-motore.js e i numeri in data/slot.json:
   qui non c'e' nessun numero del gioco e non si decide niente. Questa pagina mostra e basta.

   - Il risultato si decide al tocco: gioco.giro(caso) restituisce griglia, vincite e bonus; il saldo scende subito;
     poi i rulli scorrono fino a QUELLA griglia e si fermano da sinistra a destra. Un secondo tocco li ferma subito
     sullo stesso risultato. Le facce che scorrono prima della fermata sono un riempitivo a rotazione, non un'estrazione.
   - L'attesa del terzo stemma: quando gli stemmi gia' fermi sono uno meno di quelli che servono e resta almeno un
     rullo, i rulli che girano ancora rallentano e si fermano uno alla volta, piano. Il risultato e' sempre quello
     deciso al tocco. Come si muove un rullo dipende solo dai rulli gia' fermi, mai da quello che deve ancora uscire:
     finche' il secondo stemma non e' fermo tutti i giri scorrono uguali, e chi aspetta dietro non cambia passo a
     seconda di cosa sta per uscire davanti. Vedi "come scorrono i rulli".
   - Il caso arriva da un punto solo: caso(), su crypto.getRandomValues. Non c'e' Math.random in questo file.
   - Il saldo riparte da crediti.iniziali a ogni apertura e non si salva. Nella memoria del browser c'e' una sola
     chiave, "sp-slot", con il record (il saldo piu' alto mai raggiunto) e la preferenza dei suoni. Senza memoria
     il gioco funziona lo stesso.
   - Suoni spenti finche' non si accendono; sintetizzati con Web Audio, nessun file. Il contesto audio nasce solo
     dentro un tocco, mai al caricamento.
   - Con "meno movimento" il risultato compare senza che niente scorra, e nei rigori niente vola.
   - I rigori del bonus, SENZA TRUCCHI: gioco.preparaRigore(caso, serie) decide prima che i pallini compaiano dove
     si tuffa Savio e se copre anche un secondo punto; gioco.tira(rigore, scelta) non riceve il caso e non puo'
     estrarre niente. Quanto vale il gol non e' estratto: dipende solo dai gol di fila, e si legge prima del tiro.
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
    if (n.getAnimations) { n.getAnimations().forEach(function (a) { a.onfinish = null; a.cancel(); }); }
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
  /* ev.detail e' 0 quando il bottone e' stato premuto dalla tastiera (Invio, Spazio), 1 o piu' con un tocco o un clic. */
  function premi(ev) {
    if (!bonus) { gira(); }
    else if (bonus.fase === 'attesa') { entraRigori(!!ev && ev.detail === 0); }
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

    if (calmo() || !nastri[0].animate || !nastri[0].getAnimations) { ferma(); return; }   /* "meno movimento", o un browser senza queste animazioni: subito il risultato */
    var t = tempi(), giostra = gioco.simboli.map(function (s) { return s.numero; }).concat(M.STEMMA);
    g.giostra = giostra;
    nastri.forEach(function (n, k) {
      var prima = Array.prototype.map.call(n.children, function (c) { return c.outerHTML; }).join('');
      var dura = t.base + t.passo * k;                                         /* quando si ferma questo rullo */
      var regime = Math.max(1, Math.round(VELOCITA * (dura - t.fermata) / 1000)), mezzo = '', i;
      for (i = 0; i < regime; i++) { mezzo += casella(giostra[(stato.giri * 5 + k * 3 + i) % giostra.length]); }
      n.style.transition = 'none';
      n.innerHTML = g.esito.griglia[k].map(casella).join('') + mezzo + prima;
      Array.prototype.forEach.call(n.querySelectorAll('.slot-casella--vince'), function (c) { c.classList.remove('slot-casella--vince'); });
      corre(g, k, regime + gioco.righe, [
        { caselle: regime, ms: dura - t.fermata, curva: 'linear' },
        { caselle: gioco.righe, ms: t.fermata, curva: frenata(regime / (dura - t.fermata), t.fermata) }
      ]);
    });
  }

  /* ---------- come scorrono i rulli ---------- */
  /* Un nastro e' fatto cosi', dall'alto: le caselle del risultato, il riempitivo, le caselle di prima. Scende finche'
     in finestra resta il risultato. Ogni rullo va a regime (VELOCITA caselle al secondo, uguale per tutti) e frena
     solo nell'ultimo tratto, lungo quanto la finestra: finche' non frena, il suo risultato e' fuori dalla finestra.
     I tempi sono quelli dei token: il primo rullo si ferma dopo --sp-t-striscia, ogni rullo dopo --sp-t-rilascio piu' tardi.
     L'attesa: i rulli scendono a LENTA volte la velocita' e si fermano uno ogni due --sp-t-striscia. */
  var VELOCITA = 25, LENTA = 0.3;
  function tempi() {
    var base = tempo('--sp-t-striscia'), passo = tempo('--sp-t-rilascio');
    return { base: base, passo: passo, fermata: passo * 5 / 6, attesa: 2 * base };   /* la frenata comincia un attimo dopo che il rullo prima si e' fermato */
  }
  /* La curva di una frenata che comincia alla velocita' a cui il nastro stava andando (caselle al millisecondo) e
     finisce da ferma, dopo `ms`, avendo fatto le caselle della finestra: cosi' tra regime e frenata non c'e' scatto. */
  function frenata(velocita, ms) {
    var pendenza = Math.min(3.3, Math.max(0.5, velocita * ms / gioco.righe));
    return 'cubic-bezier(.3,' + (0.3 * pendenza).toFixed(3) + ',.4,1)';
  }
  function sposta(n, restano) { return 'translateY(' + (-100 * restano / n.children.length) + '%)'; }
  /* Quante caselle mancano alla fine, lette da dove il nastro e' adesso sullo schermo. */
  function restano(n) {
    var m = /matrix\(([^)]+)\)/.exec(getComputedStyle(n).transform), y = m ? parseFloat(m[1].split(',')[5]) : 0;
    var alta = n.getBoundingClientRect().height / n.children.length;
    return alta > 0 ? Math.max(0, -y / alta) : 0;
  }
  /* corre(g, k, da, tratti): il nastro k parte a `da` caselle dalla fine e fa i tratti uno dopo l'altro
     ({ caselle, ms, curva }). Se arriva in fondo, il rullo e' fermo. */
  function corre(g, k, da, tratti, senzaFine) {
    var n = nastri[k], tutto = tratti.reduce(function (a, x) { return a + x.ms; }, 0), passati = 0, manca = da;
    var passi = [{ transform: sposta(n, da), offset: 0, easing: tratti[0].curva }];
    tratti.forEach(function (x, i) {
      passati += x.ms; manca -= x.caselle;
      passi.push({ transform: sposta(n, Math.max(0, manca)), offset: i === tratti.length - 1 ? 1 : passati / tutto, easing: tratti[i + 1] ? tratti[i + 1].curva : 'linear' });
    });
    n.getAnimations().forEach(function (a) { a.onfinish = null; a.cancel(); });
    n.style.transform = passi[passi.length - 1].transform;
    var a = n.animate(passi, { duration: Math.max(1, tutto), fill: 'both' });
    if (!senzaFine) { a.onfinish = function () { fermaRullo(g, k); }; }
  }
  /* Porta il nastro k ad avere circa `volute` caselle prima della fine, aggiungendo o togliendo riempitivo SOPRA la
     finestra, dove non si vede: quello che c'e' in finestra non si sposta. Restituisce le caselle che restano davvero. */
  function allunga(g, k, volute) {
    var n = nastri[k], ora = restano(n), d = Math.round(volute - ora), i, html = '';
    n.getAnimations().forEach(function (a) { a.onfinish = null; a.cancel(); });
    if (ora < gioco.righe) { d = 0; }                                           /* il risultato sta gia' entrando in finestra: non si tocca niente */
    else { d = Math.max(d, Math.ceil(gioco.righe - ora)); }                     /* sopra la finestra resta sempre tutto il risultato */
    if (d > 0) {
      for (i = 0; i < d; i++) { html += casella(g.giostra[(stato.giri * 7 + k * 5 + n.children.length + i) % g.giostra.length]); }
      n.children[gioco.righe - 1].insertAdjacentHTML('afterend', html);
    } else if (d < 0) {
      for (i = 0; i < -d; i++) { n.removeChild(n.children[gioco.righe]); }
    }
    n.style.transform = sposta(n, ora + d);
    return ora + d;
  }
  /* Dopo ogni rullo che si ferma da solo: si guarda SOLO quello che e' gia' fermo, e si decide come vanno gli altri. */
  function dopoLaFermata(g, k) {
    var serve = slot.scatter.rulli_per_bonus, fermi = 0, j, t = tempi(), lenta = VELOCITA * LENTA / 1000, veloce = VELOCITA / 1000;
    for (j = 0; j < gioco.rulli; j++) { if (g.fermo[j] && g.esito.griglia[j].indexOf(M.STEMMA) >= 0) { fermi++; } }
    var prima = !!g.attesa, adesso = serve > 1 && fermi === serve - 1 && k < gioco.rulli - 1;
    g.attesa = adesso;
    if (!adesso && !prima) { return; }
    var svela = gioco.righe / lenta > 0 ? Math.min(t.attesa * 2 / 3, 2 * gioco.righe / lenta) : t.attesa / 2;   /* quanto dura l'ultimo tratto, lento */
    for (j = k + 1; j < gioco.rulli; j++) {
      if (g.fermo[j]) { continue; }
      var turno = j - k, da, regime;
      if (adesso && turno === 1) {
        /* il prossimo: ancora un po' piano, poi il risultato entra lentamente in finestra */
        da = allunga(g, j, gioco.righe + lenta * (t.attesa - svela));
        regime = Math.max(0, da - gioco.righe);
        corre(g, j, da, [
          { caselle: regime, ms: Math.max(1, regime / lenta), curva: 'linear' },
          { caselle: Math.min(da, gioco.righe), ms: svela, curva: frenata(lenta, svela) }
        ]);
      } else if (adesso) {
        /* quelli dietro girano piano e aspettano il loro turno: non sanno ancora quando si fermano */
        if (prima) { continue; }                                               /* stanno gia' girando piano */
        da = allunga(g, j, gioco.righe + 1 + lenta * t.attesa * (turno + 0.5));
        corre(g, j, da, [{ caselle: da - gioco.righe - 0.5, ms: (da - gioco.righe - 0.5) / lenta, curva: 'linear' }], true);
      } else {
        /* l'attesa e' finita (il terzo stemma e' uscito): gli altri riprendono e si fermano uno dopo l'altro, come sempre */
        da = allunga(g, j, gioco.righe + veloce * Math.max(0, t.passo * turno - t.fermata));
        regime = Math.max(0, da - gioco.righe);
        corre(g, j, da, [
          { caselle: regime, ms: Math.max(1, regime / veloce), curva: 'linear' },
          { caselle: Math.min(da, gioco.righe), ms: t.fermata, curva: frenata(veloce, t.fermata) }
        ]);
      }
    }
  }
  function fermaRullo(g, k) {
    if (corrente !== g || g.fermo[k]) { return; }
    g.fermo[k] = true;
    fissa(k, g.esito.griglia[k]);
    suono('fermo');
    if (++g.fermi === gioco.rulli) { concludi(g); } else { dopoLaFermata(g, k); }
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
    bonus = { fase: 'attesa', n: 0, rigore: null, serie: 0, esiti: [], gol: 0, crediti: 0, primato: false, occupato: false };
    mostraBottone();
  }
  /* Il focus non deve restare sul bottone grande, che si spegne. Chi e' arrivato dalla tastiera lo trova sul primo
     pallino, con il suo anello. Chi ha toccato o cliccato lo trova sul gruppo dei pallini, che non si vede: altrimenti
     il primo pallino comparirebbe gia' evidenziato, come se fosse scelto (Safari mostra l'anello anche dopo un tocco). */
  function entraRigori(daTastiera) {
    bonus.fase = 'rigori';
    spegniEsito();
    el.segni.innerHTML = '';
    el.riepilogo.hidden = true;
    el.scena.hidden = false;
    prossimoRigore();              /* il primo rigore e' gia' deciso quando la scena compare */
    el.rigori.hidden = false;
    var primo = daTastiera ? el.pallini.querySelector('button') : el.pallini;
    if (primo) { primo.focus(); }  /* prima il focus, poi si spegne il bottone grande: cosi' non si perde */
    mostraBottone();
    di('Scegli dove tirare. Savio ha già deciso dove si tuffa.');
  }
  /* Savio decide QUI dove si tuffa e se copre un secondo punto: prima che i pallini tornino e prima di ogni scelta.
     Da qui al prossimo rigore il caso non viene piu' chiamato. Il gol vale di piu' se arriva dopo altri gol di fila
     (b.serie): lo dice il motore, e si legge sopra la traversa prima di tirare. */
  function prossimoRigore() {
    var b = bonus;
    b.rigore = gioco.preparaRigore(caso, b.serie);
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
    b.serie = esito.serie;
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
    /* quanto vale un gol: il primo, e i successivi se arrivano di fila (i numeri li da' il motore) */
    var gol = function (serie) { return num(gioco.valeGol(serie) * gioco.costo); }, cresce = gioco.rigori > 2 && gioco.valeGol(1) > gioco.valeGol(0);
    el.come.innerHTML =
      '<div class="sp-titolo-sezione"><h2 class="sp-tenda">Come funziona</h2></div>' +
      '<div class="sp-vetro sp-pannello sp-su"><ol class="slot-regole">' +
        '<li>Un giro costa ' + num(gioco.costo) + ' crediti. Si vince con lo stesso giocatore su rulli vicini, partendo dal primo a sinistra: la riga non conta.</li>' +
        '<li>Lo stemma su ' + q(perBonus) + ' rulli vale ' + q(gioco.rigori) + ' rigori contro Savio. Decide dove buttarsi prima che tiri tu' +
          (slot.bonus.secondo_punto > 0 ? ', e a volte copre due punti.' : '.') + '</li>' +
        '<li>Un gol vale ' + gol(0) + ' crediti.' + (cresce ? ' Di fila valgono di più: il secondo ' + gol(1) + ', il terzo ' + gol(2) +
          ' e così via. Dopo una parata si riparte da ' + gol(0) + '.' : '') + '</li>' +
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
  /* Le frecce passano da un pallino all'altro, nell'ordine in cui si leggono; Tab funziona come sempre.
     Se il focus e' ancora sul gruppo (si e' entrati con un tocco), la prima freccia porta al primo pallino, o all'ultimo. */
  el.pallini.addEventListener('keydown', function (ev) {
    unoPerVolta(ev);
    var passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!passo) { return; }
    var tutti = Array.prototype.slice.call(el.pallini.querySelectorAll('.slot-pallino')), i = tutti.indexOf(document.activeElement);
    if (!tutti.length || (i < 0 && document.activeElement !== el.pallini)) { return; }
    ev.preventDefault();
    tutti[i < 0 ? (passo > 0 ? 0 : tutti.length - 1) : (i + passo + tutti.length) % tutti.length].focus();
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
