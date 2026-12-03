/* Shakhtar Palese · il motore della slot (slot.html). Gioco gratuito, crediti finti, nessun premio.
   Qui c'e' solo il gioco: chi sta sui rulli, come si estrae un giro, quanto paga, come vanno i rigori del bonus.
   Niente pagina, niente memoria, niente caso: il caso arriva da fuori, come una funzione rng() che restituisce un numero
   da 0 (compreso) a 1 (escluso). Nel browser la passa pagina-slot.js (crypto.getRandomValues); nella simulazione
   tools/simula_slot.js (un generatore con il seme). Lo stesso file, identico, gira nel browser e in Node.
   Tutti i numeri arrivano da data/slot.json: qui dentro non ce n'e' nessuno.

   Le regole, in breve:
   - Un rullo: tanti giocatori diversi quante sono le righe, pescati senza reinserimento con il peso del loro livello;
     poi, con probabilita' scatter.probabilita_per_rullo, lo stemma prende il posto di una casella scelta a caso.
   - Si vince con lo stesso giocatore su rulli vicini partendo dal primo a sinistra, in qualunque riga.
   - Bonus: stemma su almeno scatter.rulli_per_bonus rulli. Lo stemma da solo non paga.
   - Rigori SENZA TRUCCHI: preparaRigore(rng, serie) estrae PRIMA della scelta di chi tira dove si tuffa il portiere e,
     con probabilita' bonus.secondo_punto, un secondo punto che copre. Quanto vale il gol non si estrae: e' bonus.gol_x,
     e cresce con i gol di fila (il secondo vale il doppio, il terzo il triplo...; dopo una parata si riparte).
     tira(rigore, scelta) non riceve rng: dopo la scelta non puo' estrarre piu' niente. */
(function (radice) {
  'use strict';

  var M = {};
  M.STEMMA = 'stemma';

  /* Chi sta sui rulli: e' l'unico posto dove sta scritta la regola.
     Un giocatore e' un simbolo se: sta in rosa.json, il suo numero e' in slot.simboli.busti (ha il busto), non e' il
     portiere del bonus, il suo ruolo ha un livello, e (se "presentati" non e' null) il suo numero e' tra i presentati.
     presentati: lista di numeri di maglia con la card pubblicata, oppure null = tutti (mostra_solo_presentati: false).
     Ordinati per numero di maglia, cosi' la stessa estrazione da' sempre lo stesso giro. */
  M.simboli = function (rosa, slot, presentati) {
    var s = slot.simboli;
    return ((rosa && rosa.giocatori) || []).filter(function (g) {
      return s.busti.indexOf(g.numero) >= 0 && g.numero !== s.portiere_bonus && s.livelli[g.ruolo] &&
        (presentati == null || presentati.indexOf(g.numero) >= 0);
    }).map(function (g) {
      var livello = s.livelli[g.ruolo];
      return { numero: g.numero, nome: g.nome, cognome: g.cognome, ruolo: g.ruolo, livello: livello, peso: s.pesi[livello] };
    }).sort(function (a, b) { return a.numero - b.numero; });
  };

  /* Pesca una posizione con probabilita' proporzionale al peso. */
  function pesca(pesi, totale, rng) {
    var x = rng() * totale, i;
    for (i = 0; i < pesi.length - 1; i++) {
      if (x < pesi[i]) { break; }
      x -= pesi[i];
    }
    while (i > 0 && !(pesi[i] > 0)) { i--; }   /* arrotondamenti: mai una voce con peso zero */
    return i;
  }
  function somma(lista) { return lista.reduce(function (a, b) { return a + b; }, 0); }

  /* crea(slot, simboli) -> il gioco. simboli = M.simboli(...). Se i dati non bastano per giocare lancia un errore. */
  M.crea = function (slot, simboli) {
    var rulli = slot.griglia.rulli, righe = slot.griglia.righe, costo = slot.crediti.costo_giro;
    var pesi = simboli.map(function (s) { return s.peso; }), totale = somma(pesi);
    var perNumero = {};
    simboli.forEach(function (s) { perNumero[s.numero] = s; });
    if (pesi.filter(function (p) { return p > 0; }).length < righe) { throw new Error('slot: sui rulli ci sono meno giocatori delle righe'); }

    var punti = Object.keys(slot.bonus.tuffo);
    var pesiTuffo = punti.map(function (p) { return slot.bonus.tuffo[p]; }), totaleTuffo = somma(pesiTuffo);
    var rigoriBonus = slot.bonus.rigori;

    /* Quante volte il costo vale il prossimo gol, dopo `serie` gol di fila: gol_x al primo, poi ogni gol di fila
       aggiunge serie_passo volte gol_x (con serie_passo 1: per 2, per 3, per 4...). */
    function valeGol(serie) { return slot.bonus.gol_x * (1 + slot.bonus.serie_passo * serie); }

    /* Quanti rulli servono per vincere con quel livello: la tabella "vincite" finisce sempre a tutti i rulli. */
    function minimo(livello) { return rulli - slot.vincite[livello].length + 1; }

    function rullo(rng) {
      var p = pesi.slice(), tot = totale, colonna = [], r, i;
      for (r = 0; r < righe; r++) {
        i = pesca(p, tot, rng);
        colonna.push(simboli[i].numero);
        tot -= p[i];
        p[i] = 0;
      }
      if (rng() < slot.scatter.probabilita_per_rullo) { colonna[Math.floor(rng() * righe)] = M.STEMMA; }
      return colonna;
    }

    /* estrai(rng) -> la griglia: una lista di rulli, ogni rullo una lista di caselle dall'alto in basso.
       Una casella e' il numero di maglia di un giocatore oppure M.STEMMA. */
    function estrai(rng) {
      var griglia = [], k;
      for (k = 0; k < rulli; k++) { griglia.push(rullo(rng)); }
      return griglia;
    }

    /* valuta(griglia) -> cosa paga quella griglia. Non estrae niente.
       vincite: una voce per giocatore vincente { numero, livello, rulli, x, caselle: [[rullo, riga], ...] }
       x: quante volte il costo del giro, in tutto. crediti: x per il costo. bonus: true se partono i rigori. */
    function valuta(griglia) {
      var vincite = [], x = 0, stemmi = [], conStemma = 0, r, k, n, riga, caselle, tabella, min;
      for (r = 0; r < righe; r++) {
        n = griglia[0][r];
        if (n === M.STEMMA) { continue; }
        caselle = [[0, r]];
        for (k = 1; k < rulli; k++) {
          riga = griglia[k].indexOf(n);
          if (riga < 0) { break; }
          caselle.push([k, riga]);
        }
        tabella = slot.vincite[perNumero[n].livello];
        min = minimo(perNumero[n].livello);
        if (k >= min) {
          vincite.push({ numero: n, livello: perNumero[n].livello, rulli: k, x: tabella[k - min], caselle: caselle });
          x += tabella[k - min];
        }
      }
      for (k = 0; k < rulli; k++) {
        riga = griglia[k].indexOf(M.STEMMA);
        if (riga >= 0) { conStemma++; stemmi.push([k, riga]); }
      }
      return { griglia: griglia, vincite: vincite, x: x, crediti: x * costo, stemmi: stemmi, bonus: conStemma >= slot.scatter.rulli_per_bonus };
    }

    /* giro(rng) -> il risultato intero di un giro, deciso tutto qui. L'animazione lo mostra e basta. */
    function giro(rng) { return valuta(estrai(rng)); }

    /* preparaRigore(rng, serie) -> { tuffo, copre, serie, x }: il rigore, deciso tutto PRIMA che chi tira scelga.
       tuffo: il punto del portiere. copre: i punti in cui para (il suo, e a volte un secondo, estratto qui).
       serie: i gol di fila fatti fin qui in questo bonus (lo dice chi chiama: 0 al primo rigore e dopo una parata).
       x: quante volte il costo vale il gol. L'oggetto non si puo' piu' cambiare, e nemmeno la lista dei punti. */
    function preparaRigore(rng, serie) {
      serie = serie > 0 ? Math.floor(serie) : 0;
      var i = pesca(pesiTuffo, totaleTuffo, rng), copre = [punti[i]], altri;
      if (rng() < slot.bonus.secondo_punto) {
        altri = punti.filter(function (p, j) { return j !== i; });
        if (altri.length) { copre.push(altri[Math.floor(rng() * altri.length)]); }
      }
      return Object.freeze({ tuffo: punti[i], copre: Object.freeze(copre), serie: serie, x: valeGol(serie) });
    }

    /* tira(rigore, scelta) -> l'esito. Non riceve rng: qui non si estrae niente.
       Parata se la scelta e' uno dei punti coperti, altrimenti gol e si incassa quello che il rigore valeva.
       tuffo: dove va il portiere (sul pallone se para, sul suo punto se no). serie: i gol di fila dopo questo tiro. */
    function tira(rigore, scelta) {
      if (punti.indexOf(scelta) < 0) { throw new Error('slot: punto sconosciuto: ' + scelta); }
      var parata = rigore.copre.indexOf(scelta) >= 0, x = parata ? 0 : rigore.x;
      return { parata: parata, scelta: scelta, tuffo: parata ? scelta : rigore.tuffo, x: x, crediti: x * costo, serie: parata ? 0 : rigore.serie + 1 };
    }

    /* La vincita piu' alta possibile, ricavata dai dati (in multipli del costo).
       Un giro: i giocatori del primo rullo sono diversi e possono vincere tutti insieme su tutti i rulli; in quel caso
       la griglia e' piena e il bonus non parte. Il bonus: tutti gol, uno di fila all'altro. */
    function massimo() {
      var migliori = simboli.filter(function (s) { return s.peso > 0; }).map(function (s) {
        var t = slot.vincite[s.livello];
        return t[t.length - 1];
      }).sort(function (a, b) { return b - a; }).slice(0, righe), tuttiGol = 0, k;
      for (k = 0; k < rigoriBonus; k++) { tuttiGol += valeGol(k); }
      return { giro: somma(migliori), bonus: tuttiGol };
    }

    return {
      simboli: simboli, perNumero: perNumero, rulli: rulli, righe: righe, costo: costo, iniziali: slot.crediti.iniziali,
      punti: punti, rigori: rigoriBonus, minimo: minimo, valeGol: valeGol,
      estrai: estrai, valuta: valuta, giro: giro, preparaRigore: preparaRigore, tira: tira, massimo: massimo
    };
  };

  if (typeof module === 'object' && module && module.exports) { module.exports = M; } else { radice.SlotMotore = M; }
})(typeof self !== 'undefined' ? self : this);
