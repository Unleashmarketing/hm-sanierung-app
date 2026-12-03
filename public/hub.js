/* HM Hub · gemeinsame Navigation. Wird auf jeder Seite als erstes Skript im <body> geladen. */
(function(){
  var AKADEMIE = 'https://claude.ai/artifact/S7W5N9RGHW3jnabNif6z1c';
  var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  var inOffers = /^\/(app|angebot|bad)$/.test(path);
  var inKatalog = path.indexOf('/katalog') === 0;
  var I = {
    spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5 M12 13v8"/>',
    bath:'<path d="M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M6 12V6a2 2 0 0 1 4 0"/>',
    gear:'<path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2"/>'
  };
  var svg = function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>'; };
  var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  var head = document.createElement('header');
  head.className = 'hn';
  head.innerHTML =
    '<a class="hn-brand" href="/"><img src="/icons/icon-192.png" alt=""><span>HM Hub</span></a>' +
    '<nav class="hn-links" aria-label="Bereiche">' +
      '<a href="/"' + (path === '/' ? ' class="on" aria-current="page"' : '') + '>Übersicht</a>' +
      '<a href="/app.html"' + (inOffers ? ' class="on" aria-current="page"' : '') + '>Angebotstool</a>' +
      '<a href="/katalog/"' + (inKatalog ? ' class="on" aria-current="page"' : '') + '>Produktkatalog</a>' +
      '<a href="' + AKADEMIE + '" target="_blank" rel="noopener">Büro-Akademie <small>↗</small></a>' +
    '</nav>' +
    '<div class="hn-right">' +
      '<a class="hn-ask" href="/#assistent" id="hn-ask">' + svg('spark') + '<span>Assistent</span><kbd>' + (mac ? '⌘K' : 'Strg K') + '</kbd></a>' +
      '<div class="hn-user" id="hn-user"><button class="hn-av" type="button" id="hn-av" aria-haspopup="true" aria-expanded="false" title="Konto">·</button>' +
        '<div class="hn-menu" role="menu"><div class="who">Angemeldet als<b id="hn-name">…</b></div>' +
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
      try { localStorage.removeItem('hm_angebot_drafts'); localStorage.removeItem('hm_settings'); } catch (e) {}
      location.replace('/login');
    });
  });
  fetch('/api/me', {credentials:'same-origin'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(r){
    if (!r || !r.user) return;
    document.getElementById('hn-name').textContent = r.user;
    av.textContent = r.user.trim().split(/\s+/).map(function(w){ return w[0]; }).slice(0, 2).join('').toUpperCase();
  }).catch(function(){});

  // Assistent: auf der Übersicht direkt fokussieren, sonst dorthin springen.
  function openAsk(e){
    var input = document.getElementById('ask-in');
    if (input){ if (e) e.preventDefault(); window.scrollTo({top:0, behavior:'smooth'}); input.focus(); input.select(); }
    else if (!e){ location.href = '/#assistent'; }
  }
  document.getElementById('hn-ask').addEventListener('click', openAsk);
  document.addEventListener('keydown', function(e){
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); openAsk(); }
  });
  if (location.hash === '#einstellungen' || inOffers){
    window.addEventListener('hashchange', function(){
      if (!sub) return;
      var on = location.hash === '#einstellungen';
      sub.querySelectorAll('a').forEach(function(a){ var h = a.getAttribute('href'); a.classList.toggle('on', on ? h === '/app.html#einstellungen' : (h === '/app.html' && path === '/app')); });
    });
  }
})();
