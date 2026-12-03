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
   - Rigori SENZA TRUCCHI: preparaRigore(rng) estrae dove si tuffa il portiere e quanto vale il gol PRIMA della scelta
     di chi tira. tira(rigore, scelta) non riceve rng: dopo la scelta non puo' estrarre piu' niente. */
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
    var premi = slot.bonus.premi, pesiPremi = premi.map(function (p) { return p.peso; }), totalePremi = somma(pesiPremi);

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

    /* preparaRigore(rng) -> { tuffo, x }: dove si tuffera' il portiere e quante volte il costo vale il gol.
       Si chiama PRIMA che chi tira scelga. L'oggetto non si puo' piu' cambiare. */
    function preparaRigore(rng) {
      var tuffo = punti[pesca(pesiTuffo, totaleTuffo, rng)];
      var premio = premi[pesca(pesiPremi, totalePremi, rng)];
      return Object.freeze({ tuffo: tuffo, x: premio.x });
    }

    /* tira(rigore, scelta) -> l'esito. Non riceve rng: qui non si estrae niente.
       Parata se la scelta e' il punto del tuffo, altrimenti gol e si incassa il premio. */
    function tira(rigore, scelta) {
      if (punti.indexOf(scelta) < 0) { throw new Error('slot: punto sconosciuto: ' + scelta); }
      var parata = scelta === rigore.tuffo, x = parata ? 0 : rigore.x;
      return { parata: parata, scelta: scelta, tuffo: rigore.tuffo, x: x, crediti: x * costo };
    }

    /* La vincita piu' alta possibile, ricavata dai dati (in multipli del costo).
       Un giro: i giocatori del primo rullo sono diversi e possono vincere tutti insieme su tutti i rulli; in quel caso
       la griglia e' piena e il bonus non parte. Il bonus: tutti gol, ognuno con il premio piu' alto. */
    function massimo() {
      var migliori = simboli.filter(function (s) { return s.peso > 0; }).map(function (s) {
        var t = slot.vincite[s.livello];
        return t[t.length - 1];
      }).sort(function (a, b) { return b - a; }).slice(0, righe);
      return { giro: somma(migliori), bonus: slot.bonus.rigori * Math.max.apply(null, premi.map(function (p) { return p.x; })) };
    }

    return {
      simboli: simboli, perNumero: perNumero, rulli: rulli, righe: righe, costo: costo, iniziali: slot.crediti.iniziali,
      punti: punti, rigori: slot.bonus.rigori, minimo: minimo,
      estrai: estrai, valuta: valuta, giro: giro, preparaRigore: preparaRigore, tira: tira, massimo: massimo
    };
  };

  if (typeof module === 'object' && module && module.exports) { module.exports = M; } else { radice.SlotMotore = M; }
})(typeof self !== 'undefined' ? self : this);
