/* HM Hub · gemeinsame Navigation. Wird auf jeder Seite als erstes Skript im <body> geladen. */
(function(){
  var AKADEMIE = 'https://claude.ai/artifact/S7W5N9RGHW3jnabNif6z1c';
  var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  // App-Modus fürs Handy: Stil sofort, damit nichts springt; Logik in mobile.js
  if (window.matchMedia && matchMedia('(max-width:760px)').matches) document.documentElement.classList.add('m');
  if (!document.querySelector('link[href="/mobile.css"]')){ var mcss = document.createElement('link'); mcss.rel = 'stylesheet'; mcss.href = '/mobile.css'; document.head.appendChild(mcss); }
  var inOffers = /^\/(app|angebot|bad)$/.test(path);
  var inKatalog = path.indexOf('/katalog') === 0;
  var I = {
    spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5 M12 13v8"/>',
    bath:'<path d="M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M6 12V6a2 2 0 0 1 4 0"/>',
    bell:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8 M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    gear:'<path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2"/>'
  };
  var svg = function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>'; };

  /* Spalten des Projekte-Boards (umbenennbar, erweiterbar), für alle Seiten:
     HMSpalten.list = [{key, label, color, art, fest}] in Board-Reihenfolge, HMSpalten.map = {key: [Name, Farbe, art]}.
     Beide bleiben dieselben Objekte und werden nur neu befüllt. Ändert sich etwas: Ereignis "hm:spalten". */
  window.HMSpalten = (function(){
    var S = {list: [], map: {}}, sig = '';
    S.set = function(cols, quiet){
      if (!cols || !cols.length) return;
      var n = JSON.stringify(cols); if (n === sig) return; sig = n;
      S.list.splice.apply(S.list, [0, S.list.length].concat(cols));
      Object.keys(S.map).forEach(function(k){ delete S.map[k]; });
      cols.forEach(function(c){ S.map[c.key] = [c.label, c.color, c.art]; });
      if (quiet) return;
      try { localStorage.setItem('hm_spalten', n); } catch (e) {}
      window.dispatchEvent(new CustomEvent('hm:spalten'));
    };
    S.set([{key:'anfrage', label:'Anfrage', color:'#A8834A', art:'vor', fest:true}, {key:'besichtigung', label:'Besichtigung', color:'#2F5F7A', art:'vor', fest:true}, {key:'angebot', label:'Angebot', color:'#6B5B95', art:'vor', fest:true},
      {key:'arbeit', label:'In Arbeit', color:'#1C2B36', art:'laufend', fest:true}, {key:'abrechnung', label:'Abrechnung', color:'#B3261E', art:'laufend', fest:true}, {key:'erledigt', label:'Erledigt', color:'#2F6B4F', art:'fertig', fest:true}], true);
    try { S.set(JSON.parse(localStorage.getItem('hm_spalten')), true); } catch (e) {}
    S.load = function(){ return fetch('/api/spalten', {credentials:'same-origin'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ if (j) S.set(j.spalten); }).catch(function(){}); };
    if (path !== '/projekte' && path !== '/') S.load();       // Board und Übersicht bekommen die Spalten mit den Projekten
    window.addEventListener('hm:changed', function(){ if (path !== '/projekte' && path !== '/') S.load(); });
    return S;
  })();

  // „Finanzen“ sehen nur Jonas und Sascha. Der Server entscheidet (/api/me); hier nur gemerkt, damit die Leiste nicht springt.
  function seesFin(){ try { return localStorage.getItem('hm_finanzen') === '1'; } catch (e) { return false; } }
  function setFin(on){
    try { if (on) localStorage.setItem('hm_finanzen', '1'); else localStorage.removeItem('hm_finanzen'); } catch (e) {}
    window.HMFinanzenErlaubt = on;
    var a = document.getElementById('hn-fin'); if (a) a.hidden = !on;
  }
  window.HMFinanzenErlaubt = seesFin();

  var head = document.createElement('header');
  head.className = 'hn';
  head.innerHTML =
    '<a class="hn-brand" href="/"><img src="/icons/icon-192.png" alt=""><span>HM Hub</span></a>' +
    '<nav class="hn-links" aria-label="Bereiche">' +
      '<a href="/"' + (path === '/' ? ' class="on" aria-current="page"' : '') + '>Übersicht</a>' +
      '<a href="/projekte.html"' + (path === '/projekte' ? ' class="on" aria-current="page"' : '') + '>Projekte</a>' +
      '<a href="/kunden.html"' + (path === '/kunden' ? ' class="on" aria-current="page"' : '') + '>Kunden</a>' +
      '<a href="/aufgaben.html"' + (path === '/aufgaben' ? ' class="on" aria-current="page"' : '') + '>Aufgaben</a>' +
      '<a href="/kalender.html"' + (path === '/kalender' ? ' class="on" aria-current="page"' : '') + '>Kalender</a>' +
      '<a href="/finanzen.html" id="hn-fin"' + (seesFin() ? '' : ' hidden') + (path === '/finanzen' ? ' class="on" aria-current="page"' : '') + '>Finanzen</a>' +
      '<a href="/app.html"' + (inOffers ? ' class="on" aria-current="page"' : '') + '>Angebotstool</a>' +
      '<a href="/katalog/"' + (inKatalog ? ' class="on" aria-current="page"' : '') + '>Produktkatalog</a>' +
      '<a href="' + AKADEMIE + '" target="_blank" rel="noopener">Büro-Akademie <small>↗</small></a>' +
    '</nav>' +
    '<div class="hn-right">' +
      '<button class="hn-ask" type="button" id="hn-ask" aria-haspopup="dialog">' + svg('spark') + '<span>Assistent</span></button>' +
      '<div class="hn-bell" id="hn-bell"><button class="hn-bell-btn" type="button" id="hn-bell-btn" aria-haspopup="true" aria-expanded="false" aria-label="Benachrichtigungen" title="Benachrichtigungen">' + svg('bell') + '<i id="hn-bell-n" hidden></i></button>' +
        '<div class="hn-bell-pop" role="region" aria-label="Benachrichtigungen"><div class="hn-bell-h"><b>Neuigkeiten</b><button type="button" id="hn-bell-all">Alle gelesen</button></div><div class="hn-bell-list" id="hn-bell-list"><p class="hn-bell-empty">Wird geladen …</p></div></div></div>' +
      '<div class="hn-user" id="hn-user"><button class="hn-av" type="button" id="hn-av" aria-haspopup="true" aria-expanded="false" title="Konto">·</button>' +
        '<div class="hn-menu" role="menu"><div class="who">Angemeldet als<b id="hn-name">…</b></div>' +
        '<a href="/widget.html">Widget fürs Handy</a>' +
        '<button type="button" data-install hidden>Als App installieren</button>' +
        '<button type="button" id="hn-logout">Abmelden</button></div></div>' +
    '</div>';

  var sub = null;
  if (inOffers){
    sub = document.createElement('nav');
    sub.className = 'hn-sub';
    sub.setAttribute('aria-label', 'Angebotstool');
    var settingsOn = path === '/app' && location.hash === '#einstellungen';
    var items = [
      ['/app.html', 'list', 'Alle Angebote', path === '/app' && !settingsOn],
      ['/angebot.html', 'box', 'Entrümpelung & Sanierung', path === '/angebot'],
      ['/bad.html', 'bath', 'Badsanierung', path === '/bad'],
      ['/app.html#einstellungen', 'gear', 'Preise & Einstellungen', settingsOn]
    ];
    sub.innerHTML = items.map(function(i){ return '<a href="' + i[0] + '"' + (i[3] ? ' class="on" aria-current="page"' : '') + '>' + svg(i[1]) + i[2] + '</a>'; }).join('');
  }

  var body = document.body;
  if (sub) body.insertBefore(sub, body.firstChild);
  body.insertBefore(head, body.firstChild);
  if (body.dataset.hnLayout === 'calc'){
    // Rechner-Seiten: Arbeitsfläche (Eingabe + Vorschau) in eine Zeile unter die Navigation packen,
    // sobald die Seite vollständig eingelesen ist.
    var wrap = function(){
      var row = document.createElement('div');
      row.className = 'hn-row';
      (sub || head).after(row);
      Array.prototype.slice.call(body.children).forEach(function(el){
        if (/^(ASIDE|MAIN)$/.test(el.tagName)) row.appendChild(el);
      });
      body.classList.add('hn-calc');
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wrap); else wrap();
  }

  // Konto-Menü
  var user = document.getElementById('hn-user'), av = document.getElementById('hn-av');
  av.addEventListener('click', function(e){ e.stopPropagation(); var o = !user.classList.contains('open'); user.classList.toggle('open', o); av.setAttribute('aria-expanded', String(o)); });
  document.addEventListener('click', function(e){ if (!user.contains(e.target)) { user.classList.remove('open'); av.setAttribute('aria-expanded', 'false'); } });
  document.getElementById('hn-logout').addEventListener('click', function(){
    fetch('/api/logout', {method:'POST', credentials:'same-origin'}).catch(function(){}).then(function(){
      try { localStorage.removeItem('hm_angebot_drafts'); localStorage.removeItem('hm_settings'); localStorage.removeItem('hm_finanzen'); } catch (e) {}
      location.replace('/login');
    });
  });
  fetch('/api/me', {credentials:'same-origin'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(r){
    if (!r || !r.user) return;
    setFin(!!r.finanzen);
    document.getElementById('hn-name').textContent = r.user;
    av.textContent = r.user.trim().split(/\s+/).map(function(w){ return w[0]; }).slice(0, 2).join('').toUpperCase();
  }).catch(function(){});

  // Glocke: Benachrichtigungen (Aufgaben, Kommentare, Erledigt, neue Anfragen, Ben-Berichte)
  (function(){
    var bell = document.getElementById('hn-bell'), btn = document.getElementById('hn-bell-btn'), badge = document.getElementById('hn-bell-n'), list = document.getElementById('hn-bell-list');
    var items = [], lastUnread = -1;
    var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
    var ICON = {aufgabe:'📋', kommentar:'💬', erwaehnung:'@', erledigt:'✅', auftrag:'📥', ben:'🤖'};
    function ago(ts){
      var d = new Date(String(ts).replace(' ', 'T') + 'Z'), m = Math.round((Date.now() - d) / 60000);
      if (m < 1) return 'gerade eben'; if (m < 60) return 'vor ' + m + ' Min.';
      var h = Math.round(m / 60); if (h < 24) return 'vor ' + h + ' Std.';
      var t = Math.round(h / 24); return t === 1 ? 'gestern' : t < 7 ? 'vor ' + t + ' Tagen' : d.toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit'});
    }
    function render(){
      list.innerHTML = items.length ? items.map(function(n){
        return '<a class="hn-bell-it' + (n.read_at ? '' : ' new') + '" href="' + esc(n.link || '/') + '" data-id="' + esc(n.id) + '"><span class="ic" aria-hidden="true">' + (ICON[n.kind] || '•') + '</span><span class="tx">' + esc(n.text) + '<small>' + esc(ago(n.created_at)) + '</small></span></a>';
      }).join('') : '<p class="hn-bell-empty">Keine Benachrichtigungen.</p>';
    }
    function setCount(n){
      badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n);
      btn.setAttribute('aria-label', n ? n + ' neue Benachrichtigungen' : 'Benachrichtigungen');
      if (lastUnread >= 0 && n > lastUnread){ btn.classList.remove('ring'); void btn.offsetWidth; btn.classList.add('ring'); }
      lastUnread = n;
    }
    function load(){
      return fetch('/api/benachrichtigungen', {credentials:'same-origin'}).then(function(r){ return r.ok ? r.json() : null; })
        .then(function(j){ if (!j) return; items = j.eintraege || []; setCount(j.ungelesen || 0); render(); }).catch(function(){});
    }
    function markRead(body){ return fetch('/api/benachrichtigungen/gelesen', {method:'POST', credentials:'same-origin', headers:{'content-type':'application/json'}, body: JSON.stringify(body)}).catch(function(){}); }
    btn.addEventListener('click', function(e){
      e.stopPropagation();
      var o = !bell.classList.contains('open');
      bell.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o));
      if (o) load();
    });
    document.addEventListener('click', function(e){ if (!bell.contains(e.target)){ bell.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && bell.classList.contains('open')){ bell.classList.remove('open'); btn.focus(); } });
    document.getElementById('hn-bell-all').addEventListener('click', function(){
      items.forEach(function(n){ n.read_at = n.read_at || 'jetzt'; }); setCount(0); render(); markRead({alle:true});
    });
    list.addEventListener('click', function(e){
      var a = e.target.closest('.hn-bell-it'); if (!a) return;
      var n = items.find(function(x){ return x.id === a.dataset.id; });
      if (n && !n.read_at){
        e.preventDefault(); n.read_at = 'jetzt';
        var href = a.getAttribute('href');
        markRead({ids:[n.id]}).then(function(){ location.href = href; });
      }
    });
    load();
    setInterval(function(){ if (document.visibilityState === 'visible') load(); }, 60000);
    document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') load(); });
    window.addEventListener('hm:changed', function(){ setTimeout(load, 800); });
  })();

  // Assistent: öffnet überall ein Fenster über der Seite (kein Seitenwechsel).
  var sc = document.createElement('script'); sc.src = '/assistant.js'; document.head.appendChild(sc);
  var sm = document.createElement('script'); sm.src = '/mobile.js'; document.head.appendChild(sm);
  var sl = document.createElement('script'); sl.src = '/live.js'; document.head.appendChild(sl);
  if (!window.HMUI && !document.querySelector('script[src="/hm-ui.js"]')){ var su = document.createElement('script'); su.src = '/hm-ui.js'; document.head.appendChild(su); }
  document.getElementById('hn-ask').addEventListener('click', function(){ if (window.HMAssistant) window.HMAssistant.open(); });
  if (location.hash === '#einstellungen' || inOffers){
    window.addEventListener('hashchange', function(){
      if (!sub) return;
      var on = location.hash === '#einstellungen';
      sub.querySelectorAll('a').forEach(function(a){ var h = a.getAttribute('href'); a.classList.toggle('on', on ? h === '/app.html#einstellungen' : (h === '/app.html' && path === '/app')); });
    });
  }
})();
