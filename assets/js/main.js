/* Opificio storie di calici e fornelli — script del sito (nessun cookie, nessun tracciamento) */
(function () {
  'use strict';

  var WA_NUMBER = '393394970729';
  var GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  var GIORNI_BREVI = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  var MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto',
    'settembre', 'ottobre', 'novembre', 'dicembre'];
  var MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

  // Orari in minuti dalla mezzanotte (fonte: scheda Google, ottobre 2026).
  // 11:30 = 690; l'una di notte del giorno dopo = 24:00 + 1:00 = 1500.
  var SERVIZIO = [690, 1500];
  var ORARI = { 0: [SERVIZIO], 1: [], 2: [SERVIZIO], 3: [SERVIZIO], 4: [SERVIZIO], 5: [SERVIZIO], 6: [SERVIZIO] };

  // Orari proponibili per la prenotazione (ogni mezz'ora, dalle 11:30 alle 23:30)
  var PRIMA_ORA = 690, ULTIMA_ORA = 1410, PASSO = 30, PREAVVISO = 30;
  var MAX_PERSONE = 30;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- ora italiana (Europe/Rome) ---------- */
  function oraDiRoma() {
    var d = new Date();
    try {
      var parti = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Rome', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', weekday: 'short', hourCycle: 'h23'
      }).formatToParts(d);
      var p = {};
      parti.forEach(function (x) { p[x.type] = x.value; });
      var wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
      if (wd >= 0) {
        return { y: +p.year, m: +p.month, d: +p.day, h: parseInt(p.hour, 10) % 24, min: +p.minute, wd: wd };
      }
    } catch (e) { /* browser senza fusi orari: uso l'ora del dispositivo */ }
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), min: d.getMinutes(), wd: d.getDay() };
  }

  // giorno di calendario spostato di k giorni (calcolo in UTC: niente sorprese col cambio d'ora)
  function spostaGiorno(y, m, d, k) {
    var dt = new Date(Date.UTC(y, m - 1, d + k));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), wd: dt.getUTCDay() };
  }

  /* ---------- festività nazionali (orari da verificare) ---------- */
  function pasqua(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return { m: Math.floor((h + l - 7 * m + 114) / 31), d: ((h + l - 7 * m + 114) % 31) + 1 };
  }

  var FESTE = {
    '1-1': 'Capodanno', '1-6': 'Epifania', '4-25': 'Festa della Liberazione', '5-1': 'Festa del lavoro',
    '6-2': 'Festa della Repubblica', '8-15': 'Ferragosto', '10-4': 'San Francesco, patrono d’Italia',
    '11-1': 'Ognissanti', '12-8': 'Immacolata', '12-25': 'Natale', '12-26': 'Santo Stefano'
  };

  function festa(y, m, d) {
    if (FESTE[m + '-' + d]) return FESTE[m + '-' + d];
    var p = pasqua(y);
    if (p.m === m && p.d === d) return 'Pasqua';
    var lun = spostaGiorno(y, p.m, p.d, 1);
    if (lun.m === m && lun.d === d) return 'Lunedì dell’Angelo';
    return null;
  }

  function hhmm(min) {
    min = ((min % 1440) + 1440) % 1440;
    var h = Math.floor(min / 60), m = min % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  // "all'una di notte" per le 01:00, altrimenti "alle 23:30"
  function allOra(min) {
    var t = ((min % 1440) + 1440) % 1440;
    if (t === 60) return 'all’una di notte';
    if (t === 0) return 'a mezzanotte';
    return 'alle ' + hhmm(min);
  }

  /* ---------- aperto / chiuso ---------- */
  function statoApertura(now) {
    var t = now.h * 60 + now.min;
    var nomeFesta = festa(now.y, now.m, now.d);
    if (nomeFesta) {
      return {
        state: 'holiday', short: 'Oggi festivo', title: 'Oggi è festivo',
        sub: nomeFesta + ': gli orari possono cambiare, meglio chiamare prima.',
        line: 'Oggi è festivo: meglio chiamare prima'
      };
    }
    var ieri = spostaGiorno(now.y, now.m, now.d, -1);
    var candidati = [];
    ORARI[now.wd].forEach(function (iv) { candidati.push([iv[0], iv[1]]); });
    ORARI[ieri.wd].forEach(function (iv) { if (iv[1] > 1440) candidati.push([iv[0] - 1440, iv[1] - 1440]); });
    for (var i = 0; i < candidati.length; i++) {
      if (t >= candidati[i][0] && t < candidati[i][1]) {
        var resta = candidati[i][1] - t;
        var sub = resta <= 30
          ? 'Chiude tra ' + resta + (resta === 1 ? ' minuto' : ' minuti') + ', ' + allOra(candidati[i][1]) + '.'
          : 'Chiude ' + allOra(candidati[i][1]) + '.';
        return { state: 'open', short: 'Aperto ora', title: 'Aperto ora', sub: sub, line: 'Aperto ora · ' + sub.charAt(0).toLowerCase() + sub.slice(1, -1) };
      }
    }
    var quando = null;
    ORARI[now.wd].forEach(function (iv) { if (!quando && iv[0] > t) quando = 'oggi alle ' + hhmm(iv[0]); });
    for (var k = 1; !quando && k <= 8; k++) {
      var g = spostaGiorno(now.y, now.m, now.d, k);
      if (ORARI[g.wd].length) quando = (k === 1 ? 'domani' : GIORNI[g.wd]) + ' alle ' + hhmm(ORARI[g.wd][0][0]);
    }
    return {
      state: 'closed', short: 'Chiuso ora', title: 'Chiuso ora',
      sub: 'Riapre ' + (quando || 'presto') + '.', line: 'Chiuso ora · riapre ' + (quando || 'presto')
    };
  }

  function aggiornaStato() {
    var now = oraDiRoma();
    var s = statoApertura(now);
    $$('[data-status]').forEach(function (el) {
      el.setAttribute('data-state', s.state);
      var a = $('[data-status-short]', el); if (a) a.textContent = s.short;
      var b = $('[data-status-title]', el); if (b) b.textContent = s.title;
      var c = $('[data-status-line]', el); if (c) c.textContent = s.line;
    });
    var pill = $('.status-pill');
    if (pill) pill.setAttribute('aria-label', s.title + '. ' + s.sub + ' Vai agli orari.');
    var sub = $('[data-status-sub]'); if (sub) sub.textContent = s.sub;
    $$('.hours tr').forEach(function (tr) {
      tr.classList.toggle('is-today', +tr.getAttribute('data-day') === now.wd);
    });
    return now;
  }

  /* ---------- prenotazione con messaggio WhatsApp ---------- */
  function pulisci(s) {
    return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function isoDi(g) { return g.y + '-' + (g.m < 10 ? '0' : '') + g.m + '-' + (g.d < 10 ? '0' : '') + g.d; }
  function daIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    return spostaGiorno(+m[1], +m[2], +m[3], 0);
  }
  function confronta(a, b) { return (a.y - b.y) * 400 + (a.m - b.m) * 32 + (a.d - b.d); }

  function initPrenotazione() {
    var box = $('[data-composer]');
    if (!box) return;
    var daysBox = $('[data-days]', box);
    var dateInput = $('[data-date]', box);
    var warn = $('[data-day-warn]', box);
    var timeSel = $('[data-time]', box);
    var peopleOut = $('[data-people]', box);
    var nameIn = $('[data-name]', box);
    var notesIn = $('[data-notes]', box);
    var preview = $('[data-preview]', box);
    var link = $('[data-wa-link]', box);
    var persone = 2;
    var scelto = null;     // giorno scelto {y,m,d,wd}
    var now = oraDiRoma();

    // orari della tendina
    for (var t = PRIMA_ORA; t <= ULTIMA_ORA; t += PASSO) {
      var o = document.createElement('option');
      o.value = hhmm(t); o.textContent = hhmm(t);
      timeSel.appendChild(o);
    }

    function oggi() { return { y: now.y, m: now.m, d: now.d, wd: now.wd }; }
    function minutiOra() { return now.h * 60 + now.min; }
    function oggiPrenotabile() {
      return ORARI[now.wd].length > 0 && minutiOra() + PREAVVISO <= ULTIMA_ORA;
    }

    function creaGiorni() {
      daysBox.textContent = '';
      for (var k = 0; k < 8; k++) {
        var g = spostaGiorno(now.y, now.m, now.d, k);
        var chiuso = ORARI[g.wd].length === 0;
        var tardi = k === 0 && !oggiPrenotabile();
        var lab = document.createElement('label');
        lab.className = 'day';
        var inp = document.createElement('input');
        inp.type = 'radio'; inp.name = 'giorno'; inp.value = isoDi(g);
        inp.disabled = chiuso || tardi;
        var sp = document.createElement('span');
        var b = document.createElement('b');
        b.textContent = k === 0 ? 'Oggi' : k === 1 ? 'Domani' : GIORNI_BREVI[g.wd];
        var i = document.createElement('i');
        i.textContent = chiuso ? 'chiuso' : g.d + ' ' + MESI_BREVI[g.m - 1];
        sp.appendChild(b); sp.appendChild(i);
        var testo = (k === 0 ? 'oggi, ' : k === 1 ? 'domani, ' : '') + GIORNI[g.wd] + ' ' + g.d + ' ' + MESI[g.m - 1] +
          (chiuso ? ' (chiuso)' : tardi ? ' (non più prenotabile)' : '');
        inp.setAttribute('aria-label', testo);
        lab.appendChild(inp); lab.appendChild(sp);
        daysBox.appendChild(lab);
      }
    }

    function primoLibero() {
      var r = $$('input[name="giorno"]', daysBox).filter(function (x) { return !x.disabled; })[0];
      return r || null;
    }

    function aggiornaOrari() {
      var isOggi = scelto && confronta(scelto, oggi()) === 0;
      var limite = minutiOra() + PREAVVISO;
      $$('option', timeSel).forEach(function (op) {
        if (!op.value) return;
        var p = op.value.split(':');
        var min = +p[0] * 60 + +p[1];
        op.disabled = !!isOggi && min < limite;
      });
      if (timeSel.selectedOptions[0] && timeSel.selectedOptions[0].disabled) timeSel.value = '';
    }

    function etichettaGiorno(g) {
      var diff = confronta(g, oggi());
      var base = GIORNI[g.wd] + ' ' + g.d + ' ' + MESI[g.m - 1];
      if (diff === 0) return 'oggi, ' + base;
      var dom = spostaGiorno(now.y, now.m, now.d, 1);
      if (confronta(g, dom) === 0) return 'domani, ' + base;
      return base + (g.y !== now.y ? ' ' + g.y : '');
    }

    function componi() {
      var problema = '';
      if (!scelto) problema = 'Scegli il giorno.';
      else if (confronta(scelto, oggi()) < 0) problema = 'Questa data è già passata: scegline un’altra.';
      else if (!ORARI[scelto.wd].length) problema = 'Il lunedì Opificio è chiuso: scegli un altro giorno.';
      else if (confronta(scelto, oggi()) === 0 && !oggiPrenotabile()) problema = 'Per oggi è tardi: scegli un altro giorno o chiama.';
      var avviso = problema;
      if (!problema && scelto && festa(scelto.y, scelto.m, scelto.d)) {
        avviso = festa(scelto.y, scelto.m, scelto.d) + ': è un giorno festivo, gli orari potrebbero cambiare.';
      }
      warn.textContent = avviso;
      warn.hidden = !avviso;
      warn.classList.toggle('is-info', !problema && !!avviso);

      var saluto = now.h >= 5 && now.h < 13 ? 'Buongiorno' : 'Buonasera';
      var righe = [saluto + '! Vorrei prenotare un tavolo da Opificio.'];
      if (scelto && !problema) righe.push('Giorno: ' + etichettaGiorno(scelto));
      if (timeSel.value) righe.push('Ora: ' + timeSel.value);
      righe.push('Persone: ' + persone);
      var nome = pulisci(nameIn.value);
      var note = pulisci(notesIn.value);
      if (nome) righe.push('A nome di: ' + nome);
      if (note) righe.push('Note: ' + note);
      righe.push('Grazie!');
      var testo = righe.join('\n');
      preview.textContent = testo;
      link.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(testo);
      link.classList.toggle('is-disabled', !!problema);
      if (problema) link.setAttribute('aria-disabled', 'true'); else link.removeAttribute('aria-disabled');
      $('[data-step="-1"]', box).disabled = persone <= 1;
      $('[data-step="1"]', box).disabled = persone >= MAX_PERSONE;
    }

    function scegliGiorno(g, daData) {
      scelto = g;
      if (!daData) dateInput.value = '';
      aggiornaOrari();
      componi();
    }

    daysBox.addEventListener('change', function (ev) {
      if (ev.target.name === 'giorno') scegliGiorno(daIso(ev.target.value), false);
    });
    dateInput.addEventListener('change', function () {
      var g = daIso(dateInput.value);
      $$('input[name="giorno"]', daysBox).forEach(function (r) {
        r.checked = !!g && r.value === dateInput.value && !r.disabled;
      });
      scegliGiorno(g, true);
    });
    $$('[data-step]', box).forEach(function (btn) {
      btn.addEventListener('click', function () {
        persone = Math.min(MAX_PERSONE, Math.max(1, persone + +btn.getAttribute('data-step')));
        peopleOut.textContent = String(persone);
        componi();
      });
    });
    [timeSel, nameIn, notesIn].forEach(function (el) {
      el.addEventListener('input', componi);
      el.addEventListener('change', componi);
    });
    link.addEventListener('click', function (ev) {
      if (link.classList.contains('is-disabled')) ev.preventDefault();
    });

    function prepara() {
      now = oraDiRoma();
      var prima = scelto ? isoDi(scelto) : null;
      creaGiorni();
      dateInput.min = isoDi(oggi());
      dateInput.max = isoDi(spostaGiorno(now.y, now.m, now.d, 365));
      var r = prima && $('input[name="giorno"][value="' + prima + '"]', daysBox);
      if (r && !r.disabled) { r.checked = true; scelto = daIso(prima); }
      else if (!dateInput.value) {
        var libero = primoLibero();
        if (libero) { libero.checked = true; scelto = daIso(libero.value); }
      }
      aggiornaOrari();
      componi();
    }

    prepara();
    box.setAttribute('data-ready', '');
    return prepara;
  }

  /* ---------- menu del telefono ---------- */
  function initMenu() {
    var dlg = $('#menu');
    var apri = $('[data-menu-open]');
    if (!dlg || !apri) return;
    if (typeof dlg.showModal !== 'function') {
      apri.addEventListener('click', function () { location.hash = '#orari'; });
      return;
    }
    apri.addEventListener('click', function () {
      dlg.showModal();
      apri.setAttribute('aria-expanded', 'true');
    });
    dlg.addEventListener('close', function () { apri.setAttribute('aria-expanded', 'false'); });
    $('[data-menu-close]', dlg).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    $$('a[href^="#"]', dlg).forEach(function (a) {
      a.addEventListener('click', function () { dlg.close(); });
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1100 && dlg.open) dlg.close();
    });
  }

  /* ---------- intestazione al primo scorrimento ---------- */
  function initHeader() {
    var header = $('[data-header]');
    if (!header) return;
    var ticking = false;
    function check() {
      header.classList.toggle('is-scrolled', window.scrollY > 16);
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(check); }
    }, { passive: true });
    check();
  }

  /* ---------- comparsa dei blocchi ---------- */
  function initReveal() {
    var items = $$('[data-reveal]');
    var ridotto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ridotto || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    items.forEach(function (el) { io.observe(el); });
  }

  function init() {
    var now = aggiornaStato();
    var anno = $('[data-year]'); if (anno) anno.textContent = String(now.y);
    var aggiornaPrenotazione = initPrenotazione();
    initMenu();
    initHeader();
    initReveal();
    function giro() {
      aggiornaStato();
      if (aggiornaPrenotazione) aggiornaPrenotazione();
    }
    window.setInterval(giro, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) giro(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
