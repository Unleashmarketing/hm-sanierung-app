/* HM Hub · App-Modus fürs Handy. Wird von hub.js geladen und schaltet sich unter 760 px Breite ein (html.m).
   - App-Leiste oben (Titel, Zurück-Pfeil auf Unterseiten), Tab-Leiste unten, Plus-Knopf
   - Blätter von unten (Neu …, Mehr, Projekt verschieben)
   - Zurück-Taste/-Geste des Handys schließt offene Fenster (Akte, Aufgabe, Assistent, Pop-ups)
   - Projekte als Liste, Auswahl der Spalte und Status per Blatt
   - Aufgaben wischen: rechts = erledigt, links = öffnen
   - In der installierten App: nach unten ziehen zum Aktualisieren */
(function(){
  if (window.HMMobile) return;
  var mq = window.matchMedia('(max-width:760px)');
  var root = document.documentElement;
  var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var api = function(p, method, body){
    return fetch(p, {method: method || 'GET', credentials:'same-origin', headers:{'content-type':'application/json'}, body: body ? JSON.stringify(body) : undefined})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; }); });
  };
  var P = {
    home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    board:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    check:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 12l3 3 5-6"/>',
    cal:'<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    plus:'<path d="M12 5v14M5 12h14"/>', back:'<path d="M15 5l-7 7 7 7"/>', chev:'<path d="M6 9l6 6 6-6"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    doc:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z M3 8l9 5 9-5 M12 13v8"/>', bath:'<path d="M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M6 12V6a2 2 0 0 1 4 0"/>',
    book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    out:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', dl:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M9 7h6M9 11h6M9 15h3"/>', edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    euro:'<path d="M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10"/>',
    refresh:'<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>'
  };
  var svg = function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[k] + '</svg>'; };
  var AKADEMIE = 'https://claude.ai/artifact/S7W5N9RGHW3jnabNif6z1c';
  // Spalten des Boards [Schlüssel, Name, Farbe, art], siehe HMSpalten in hub.js
  var STATUS = function(){ return window.HMSpalten.list.map(function(c){ return [c.key, c.label, c.color, c.art]; }); };
  var stOf = function(k){ return STATUS().find(function(s){ return s[0] === k; }) || [k, k, '#8C979E', 'vor']; };

  var TITLES = {'/':'Übersicht', '/projekte':'Projekte', '/aufgaben':'Aufgaben', '/kalender':'Kalender', '/kunden':'Kunden', '/finanzen':'Finanzen', '/app':'Angebote', '/angebot':'Angebot Entrümpelung', '/bad':'Angebot Bad', '/umzug':'Umzug', '/widget':'Handy-Widget'};
  var TABS = [['/', 'home', 'Start'], ['/projekte', 'board', 'Projekte'], ['/aufgaben', 'check', 'Aufgaben'], ['/kalender', 'cal', 'Kalender']];
  var PUSHED = /^\/(angebot|bad|umzug|widget)$|^\/katalog\/./.test(path);      // Unterseiten mit Zurück-Pfeil, ohne Tab-Leiste
  var NOFAB = /^\/(app|kalender)$|^\/katalog/.test(path);
  var MORE_ACTIVE = /^\/(kunden|finanzen|app|katalog)/.test(path);
  var on = false, built = false;

  function haptic(ms){ try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} }
  var toastEl;
  function toast(t){
    if (!toastEl){ toastEl = document.createElement('div'); toastEl.className = 'm-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function(){ toastEl.classList.remove('on'); }, 2200);
  }

  /* ---------- Zurück-Taste schließt Fenster ---------- */
  var OVERLAYS = '.akte.open, .td-dlg.open, .ha-back.open, .ui-back, .m-sheet-back:not(.closing), .td-pick.open';
  var CLOSERS = '.m-akback, #a-close, .ak-x, .td-x, [data-cancel], #ha-x, .ha-x, [data-pclose], .ui-h .ui-ib, [data-m-close]';
  var depth = 0, skipPop = 0;
  function openOverlays(){ return Array.prototype.slice.call(document.querySelectorAll(OVERLAYS)); }
  function closeTop(){
    var list = openOverlays(); if (!list.length) return false;
    var top = list.sort(function(a, b){ return (parseInt(getComputedStyle(b).zIndex) || 0) - (parseInt(getComputedStyle(a).zIndex) || 0); })[0];
    if (top.classList.contains('m-sheet-back')){ top._close && top._close(true); return true; }
    var btn = top.querySelector(CLOSERS);
    if (btn) btn.click(); else document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
    return true;
  }
  function syncHistory(){
    if (!on) return;
    var n = openOverlays().length;
    while (depth < n){ history.pushState({mOverlay: ++depth}, ''); }
    if (depth > n){ var k = depth - n; depth = n; skipPop += k; history.go(-k); }
  }
  window.addEventListener('popstate', function(){
    if (skipPop > 0){ skipPop--; return; }
    if (!on) return;
    if (depth > 0){ depth--; closeTop(); setTimeout(function(){ depth = Math.min(depth, openOverlays().length); }, 50); }
  });
  /* Erst weitermachen, wenn der Verlaufseintrag des geschlossenen Blatts weg ist. Sonst bricht history.go()
     bei langsamer Verbindung das Öffnen der nächsten Seite ab. */
  function afterClose(fn){
    var t0 = Date.now();
    (function wait(){
      if (Date.now() - t0 > 1000 || (Date.now() - t0 > 60 && !skipPop && depth === openOverlays().length)) return fn();
      setTimeout(wait, 20);
    })();
  }
  var syncT;
  new MutationObserver(function(){ clearTimeout(syncT); syncT = setTimeout(syncHistory, 30); })
    .observe(document.documentElement, {subtree:true, childList:true, attributes:true, attributeFilter:['class']});

  /* Ist ein Fenster offen, bewegt Wischen nur dessen Inhalt, nie die Seite dahinter */
  function scrollable(el, top, dyMove, dxMove){
    for (; el && el !== top.parentNode; el = el.parentElement){
      if (el.nodeType !== 1) continue;
      var s = getComputedStyle(el);
      if (Math.abs(dxMove) > Math.abs(dyMove)){ if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return true; }
      else if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1){
        if (dyMove > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      } else if (el.tagName === 'TEXTAREA' && el.scrollHeight > el.clientHeight + 1) return true;
    }
    return false;
  }
  var lx = 0, ly = 0;
  document.addEventListener('touchstart', function(e){ lx = e.touches[0].clientX; ly = e.touches[0].clientY; }, {passive:true});
  document.addEventListener('touchmove', function(e){
    if (!on || !e.cancelable || e.touches.length > 1 || e.defaultPrevented) return;
    var t = e.target, top = t.closest && t.closest(OVERLAYS);
    if (!top && !openOverlays().length) return;
    if (t.closest('input[type=range], canvas')) return;
    if (!top || !scrollable(t, top, e.touches[0].clientY - ly, e.touches[0].clientX - lx)) e.preventDefault();
  }, {passive:false});

  /* ---------- Blatt von unten ---------- */
  function sheet(html, onClick){
    var back = document.createElement('div');
    back.className = 'm-sheet-back';
    back.innerHTML = '<div class="m-sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
    document.body.appendChild(back);
    var sh = back.firstChild, done = false;
    requestAnimationFrame(function(){ back.classList.add('open'); });
    back._close = function(){ if (done) return; done = true; back.classList.add('closing'); back.classList.remove('open'); setTimeout(function(){ back.remove(); }, 220); };
    back.addEventListener('click', function(e){
      if (e.target === back){ back._close(); return; }
      if (e.target.closest('a[target=_blank]')){ haptic(6); back._close(); return; }   // echter Link: der Browser öffnet ihn selbst
      var it = e.target.closest('[data-act]'); if (!it) return;
      e.preventDefault(); haptic(6);
      var act = it.dataset.act; back._close();
      afterClose(function(){ onClick(act, it); });
    });
    // Nach unten ziehen schließt: am Griff immer, im Inhalt sobald er ganz oben steht. Der Hintergrund bleibt stehen.
    var y0 = null, x0 = 0, dy = 0, t0 = 0, drag = false, grab = false;
    sh.addEventListener('touchstart', function(e){
      if (e.touches.length > 1){ y0 = null; return; }
      grab = !!e.target.closest('.grab'); y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; drag = false; t0 = Date.now();
    }, {passive:true});
    sh.addEventListener('touchmove', function(e){
      if (y0 == null) return;
      var y = e.touches[0].clientY;
      if (!drag){
        if (Math.abs(y - y0) < 5 && !grab) return;
        if (!grab && (y < y0 || sh.scrollTop > 0 || Math.abs(e.touches[0].clientX - x0) > Math.abs(y - y0))){ y0 = sh.scrollTop > 0 ? y : null; return; }
        drag = true; sh.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      dy = Math.max(0, y - y0);
      sh.style.transform = 'translateY(' + dy + 'px)'; back.style.opacity = String(Math.max(.35, 1 - dy / 600));
    }, {passive:false});
    var end = function(){
      if (!drag){ y0 = null; return; }
      var fast = Date.now() - t0 < 300;   // kurzer, schneller Wisch
      y0 = null; drag = false; sh.style.transition = ''; sh.style.transform = ''; back.style.opacity = '';
      if (dy > 60 || (fast && dy > 20)) back._close();
    };
    sh.addEventListener('touchend', end); sh.addEventListener('touchcancel', end);
    sh.querySelector('.grab').addEventListener('click', function(){ back._close(); });
    return back;
  }
  var item = function(act, icon, title, sub, cls){ return '<button type="button" class="it" data-act="' + act + '"><span class="ic' + (cls ? ' ' + cls : '') + '">' + svg(icon) + '</span><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>'; };

  function loadScript(src){ return new Promise(function(res){ if (document.querySelector('script[src="' + src + '"]')) return res(); var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = res; document.head.appendChild(s); }); }
  function newTodo(){
    var go = function(){ var T = window.HMTodos; if (!T) return; var r = T.ready; Promise.resolve(typeof r === 'function' ? r() : r).then(function(){ T.edit(null, {}); }); };
    if (window.HMTodos) go(); else loadScript('/todos.js').then(go);
  }
  function newProject(){
    if (path === '/projekte' && document.getElementById('add')) return document.getElementById('add').click();
    location.href = '/projekte.html?neu=1';
  }
  function newCustomer(){
    if (path === '/kunden' && document.getElementById('new')) return document.getElementById('new').click();
    if (window.HMKunden && window.HMKunden.edit) window.HMKunden.edit(null).then(function(k){ if (k){ toast('Kunde angelegt'); window.dispatchEvent(new CustomEvent('hm:changed')); } });
    else location.href = '/kunden.html';
  }
  function newSheet(){
    sheet('<h3>Neu anlegen</h3>' +
      item('todo', 'check', 'Aufgabe', 'Mit Fälligkeit, Priorität und Projekt', 'acc') +
      item('projekt', 'board', 'Projekt', 'Neue Anfrage oder neuer Auftrag') +
      item('kunde', 'users', 'Kunde', 'Privat- oder Firmenkunde') +
      item('entr', 'box', 'Angebot Entrümpelung & Sanierung', 'Entrümpelung, Maler, Boden, Trockenbau') +
      item('bad', 'bath', 'Angebot Badsanierung', 'Pakete plus Zusatzleistungen') +
      '<div class="sep"></div>' + item('ask', 'spark', 'Assistent fragen', 'Einfach sagen, was du brauchst', 'acc'),
      function(a){
        if (a === 'todo') newTodo(); else if (a === 'projekt') newProject(); else if (a === 'kunde') newCustomer();
        else if (a === 'entr') location.href = '/angebot.html'; else if (a === 'bad') location.href = '/bad.html';
        else if (a === 'ask' && window.HMAssistant) window.HMAssistant.open();
      });
  }
  function fab(){
    // Auf Listen-Seiten legt der Plus-Knopf direkt das Passende an, sonst Auswahl
    if (path === '/aufgaben') return newTodo();
    if (path === '/projekte') return newProject();
    if (path === '/kunden') return newCustomer();
    if (path === '/finanzen' && window.HMFinanzen) return window.HMFinanzen.upload();
    newSheet();
  }
  function moreSheet(){
    var name = (document.getElementById('hn-name') || {}).textContent || '';
    var inst = document.querySelector('.hn-menu [data-install]');
    sheet((name && name !== '…' ? '<div class="who">Angemeldet als<b>' + esc(name) + '</b></div><div class="sep"></div>' : '') +
      item('kunden', 'users', 'Kunden', 'Kundenakten mit Projekten und Rechnungen') +
      (window.HMFinanzenErlaubt ? item('finanzen', 'euro', 'Finanzen', 'Rechnungen an Kunden und an uns, Umsatz und Kosten') : '') +
      item('angebote', 'doc', 'Angebote', 'Alle Angebote, Entwürfe und PDFs') +
      item('katalog', 'grid', 'Produktkatalog', '') +
      '<a class="it" href="' + AKADEMIE + '" target="_blank" rel="noopener"><span class="ic">' + svg('book') + '</span><span><b>Büro-Akademie</b><small>Schulungen für das Büro</small></span></a>' +
      item('preise', 'gear', 'Preise & Einstellungen', 'Für das Angebotstool') +
      '<div class="sep"></div>' +
      item('widget', 'phone', 'Widget fürs Handy', 'Zusammenfassung und Aufgaben auf dem Home-Bildschirm', 'acc') +
      (inst && !inst.hidden ? item('install', 'dl', 'Als App installieren', 'Mit eigenem Symbol auf dem Startbildschirm') : '') +
      item('logout', 'out', 'Abmelden', ''),
      function(a){
        if (a === 'kunden') location.href = '/kunden.html'; else if (a === 'finanzen') location.href = '/finanzen.html'; else if (a === 'angebote') location.href = '/app.html';
        else if (a === 'katalog') location.href = '/katalog/';
        else if (a === 'preise') location.href = '/app.html#einstellungen';
        else if (a === 'widget') location.href = '/widget.html';
        else if (a === 'install' && inst) inst.click();
        else if (a === 'logout'){ var b = document.getElementById('hn-logout'); if (b) b.click(); }
      });
  }

  /* ---------- Gerüst ---------- */
  function build(){
    if (built) return; built = true;
    var hn = document.querySelector('.hn');
    if (hn){
      var t = document.createElement('div');
      t.className = 'm-title';
      var title = TITLES[path] || (path.indexOf('/katalog') === 0 ? 'Produktkatalog' : (document.title.split('·')[0] || 'HM Hub').trim());
      t.innerHTML = (PUSHED ? '' : '<img src="/icons/icon-192.png" alt="">') + '<span>' + esc(title) + '</span>';
      hn.insertBefore(t, hn.firstChild);
      if (PUSHED){
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'm-back'; b.setAttribute('aria-label', 'Zurück'); b.innerHTML = svg('back');
        b.addEventListener('click', function(){
          var home = path.indexOf('/katalog') === 0 ? '/katalog/' : path === '/widget' ? '/' : '/app.html', ref = null;
          try { ref = new URL(document.referrer); } catch (e) {}
          // Nur zurück, wenn man wirklich von einer anderen Hub-Seite kommt (nicht z. B. von dieser Seite selbst)
          var other = ref && ref.origin === location.origin && ref.pathname.replace(/\.html$/, '') !== path && !/^\/login/.test(ref.pathname);
          if (!other || history.length < 2){ location.replace(home); return; }
          var t = setTimeout(function(){ location.replace(home); }, 1500);
          window.addEventListener('pagehide', function(){ clearTimeout(t); }, {once: true});
          history.back();
        });
        hn.insertBefore(b, hn.firstChild);
      }
    }
    var tabs = document.createElement('nav');
    tabs.className = 'm-tabs'; tabs.setAttribute('aria-label', 'Hauptbereiche');
    tabs.innerHTML = TABS.map(function(x){
      var act = x[0] === path;
      return '<a href="' + (x[0] === '/' ? '/' : x[0] + '.html') + '"' + (act ? ' class="on" aria-current="page"' : '') + '>' + svg(x[1]) + '<span>' + x[2] + '</span>' + (x[0] === '/aufgaben' ? '<i id="m-due" hidden></i>' : '') + '</a>';
    }).join('') + '<button type="button" id="m-more"' + (MORE_ACTIVE ? ' class="on"' : '') + '>' + svg('more') + '<span>Mehr</span></button>';
    document.body.appendChild(tabs);
    tabs.querySelector('#m-more').addEventListener('click', moreSheet);
    tabs.addEventListener('click', function(e){ var a = e.target.closest('a.on'); if (a){ e.preventDefault(); window.scrollTo({top:0, behavior:'smooth'}); } });

    var f = document.createElement('button');
    f.type = 'button'; f.className = 'm-fab'; f.setAttribute('aria-label', 'Neu anlegen'); f.innerHTML = svg('plus');
    f.addEventListener('click', function(){ haptic(); fab(); });
    document.body.appendChild(f);

    // Platzhalter, die am Handy sonst abgeschnitten wären
    var ph = {'ask-in':'Assistent fragen …', 'ov-search':'Angebot suchen …'};
    document.querySelectorAll('.hn ~ * input[type=search], .hn ~ input[type=search], #ask-in, #ov-search').forEach(function(i){ i.placeholder = ph[i.id] || (path === '/projekte' ? 'Projekt suchen …' : path === '/kunden' ? 'Kunde suchen …' : path === '/aufgaben' ? 'Aufgabe suchen …' : 'Suchen …'); });
    enhanceAkten(); enhanceBoard(); enhanceTodos(); pullToRefresh();

    // Plus-Knopf beim Runterscrollen ausblenden, beim Hochscrollen wieder zeigen
    var lastY = window.scrollY;
    window.addEventListener('scroll', function(){
      var y = window.scrollY, nearEnd = y + innerHeight > document.documentElement.scrollHeight - 140;
      if (Math.abs(y - lastY) < 6) return;
      root.classList.toggle('m-fabhide', y > lastY && y > 80 && !nearEnd);
      lastY = y;
    }, {passive:true});

    // Fällige Aufgaben als Zahl am Tab
    dueBadge(); window.addEventListener('hm:changed', function(){ setTimeout(dueBadge, 600); });
  }
  function dueBadge(){
    api('/api/todos?fuer=ich').then(function(j){
      var today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
      var d = today.toISOString().slice(0, 10);
      var n = (j.todos || []).filter(function(t){ return t.status !== 'Erledigt' && t.due && t.due <= d; }).length;
      var el = document.getElementById('m-due'); if (el){ el.hidden = !n; el.textContent = n > 9 ? '9+' : n; }
    }).catch(function(){});
  }

  /* ---------- Akten: Zurück-Pfeil statt X ---------- */
  function enhanceAkten(){
    document.querySelectorAll('.akte .ak-h').forEach(function(h){
      if (h.querySelector('.m-akback')) return;
      var close = h.querySelector('#a-close, .ak-x, .ib');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'm-akback'; b.setAttribute('aria-label', 'Zurück'); b.innerHTML = svg('back');
      b.addEventListener('click', function(){ if (close) close.click(); });
      h.insertBefore(b, h.firstChild);
    });
  }

  /* ---------- Projekte: Liste mit Status-Filter ---------- */
  function enhanceBoard(){
    var board = document.getElementById('board'); if (!board || path !== '/projekte') return;
    var key = 'hm-m-col', sel = 'aktiv';
    try { sel = sessionStorage.getItem(key) || 'aktiv'; } catch (e) {}
    var chips = document.createElement('div');
    chips.className = 'm-chips'; chips.setAttribute('role', 'tablist');
    board.parentNode.insertBefore(chips, board);
    function apply(){
      var cols = Array.prototype.slice.call(board.querySelectorAll('.col'));
      var count = {}, active = 0;
      cols.forEach(function(c){ var n = c.querySelectorAll('.kc').length; count[c.dataset.col] = n; if (stOf(c.dataset.col)[3] !== 'fertig') active += n; });
      if (sel !== 'aktiv' && !cols.some(function(c){ return c.dataset.col === sel; })) sel = 'aktiv';
      var cur = sel === 'aktiv' ? null : stOf(sel);
      chips.innerHTML = '<button type="button" class="pick" data-pick aria-haspopup="dialog">' + (cur ? '<i style="background:' + cur[2] + '"></i>' : '') + '<em>' + (cur ? esc(cur[1]) : 'Alle offenen') + '</em> <span>' + (cur ? count[sel] || 0 : active) + '</span>' + svg('chev') + '</button>' +
        '<button type="button" class="ed" data-cols>' + svg('edit') + 'Spalten</button>';
      apply.count = count; apply.active = active;
      board.classList.toggle('m-one', sel !== 'aktiv');
      var shown = 0;
      cols.forEach(function(c){
        var n = count[c.dataset.col] || 0;
        var vis = sel === 'aktiv' ? (stOf(c.dataset.col)[3] !== 'fertig' && n > 0) : c.dataset.col === sel;
        c.classList.toggle('m-on', vis); if (vis) shown += n;
        c.querySelectorAll('.kc').forEach(function(k){
          if (k.querySelector('.m-st')) return;
          var s = stOf(c.dataset.col);
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'm-st'; b.dataset.mst = c.dataset.col; b.setAttribute('aria-label', 'Status ändern, jetzt ' + s[1]);
          b.innerHTML = '<i style="background:' + s[2] + '"></i><span>' + esc(s[1]) + '</span>' + svg('chev');
          k.appendChild(b);
          k.removeAttribute('draggable');
        });
        var h = c.querySelector('.col-h'); if (h) h.removeAttribute('draggable');
      });
      var em = board.querySelector('.m-empty');
      if (!shown){ if (!em){ em = document.createElement('div'); em.className = 'm-empty'; board.appendChild(em); } em.textContent = sel === 'aktiv' ? 'Keine offenen Projekte. Mit + legst du eins an.' : 'Keine Projekte in „' + stOf(sel)[1] + '“.'; }
      else if (em) em.remove();
    }
    function pickSheet(){
      var row = function(k, name, color, n){ return '<button type="button" class="it' + (sel === k ? ' on' : '') + '" data-act="' + esc(k) + '"><span class="dot" style="background:' + color + '"></span><span><b>' + esc(name) + '</b></span><span class="num">' + n + '</span></button>'; };
      sheet('<h3>Projekte anzeigen</h3>' + row('aktiv', 'Alle offenen', '#C3CBD2', apply.active) + STATUS().map(function(s){ return row(s[0], s[1], s[2], apply.count[s[0]] || 0); }).join(''),
        function(k){ sel = k; try { sessionStorage.setItem(key, sel); } catch (x) {} apply(); window.scrollTo({top:0}); });
    }
    // Spalten umbenennen, Farbe, Reihenfolge, neu anlegen
    function colSheet(){
      sheet('<h3>Spalten bearbeiten</h3>' + STATUS().map(function(s){ return '<button type="button" class="it" data-act="' + esc(s[0]) + '"><span class="dot" style="background:' + s[2] + '"></span><span><b>' + esc(s[1]) + '</b></span><span class="pen">' + svg('edit') + '</span></button>'; }).join('') +
        '<div class="sep"></div>' + item('+', 'plus', 'Neue Spalte', 'Zum Beispiel „Material bestellt“', 'acc'),
        function(a){ if (window.HMBoard) window.HMBoard.editCol(a === '+' ? null : a); });
    }
    chips.addEventListener('click', function(e){ if (e.target.closest('[data-cols]')){ haptic(5); colSheet(); return; } if (e.target.closest('[data-pick]')){ haptic(5); pickSheet(); } });
    board.addEventListener('click', function(e){
      var b = e.target.closest('.m-st'); if (!b) return;
      e.stopPropagation(); e.preventDefault();
      var card = b.closest('.kc'), id = card.dataset.id, cur = b.dataset.mst;
      sheet('<h3>Verschieben nach</h3>' + STATUS().map(function(s){ return '<button type="button" class="it' + (s[0] === cur ? ' on' : '') + '" data-act="' + esc(s[0]) + '"><span class="dot" style="background:' + s[2] + '"></span><span><b>' + esc(s[1]) + '</b></span></button>'; }).join(''),
        function(to){
          if (to === cur) return;
          api('/api/auftraege/' + encodeURIComponent(id), 'PATCH', {status: to}).then(function(){ haptic(12); toast('Verschoben nach „' + stOf(to)[1] + '“'); window.dispatchEvent(new CustomEvent('hm:changed')); })
            .catch(function(err){ toast(err.message); });
        });
    }, true);
    new MutationObserver(function(){ clearTimeout(apply.t); apply.t = setTimeout(apply, 20); }).observe(board, {childList:true, subtree:true});
    apply();
  }

  /* ---------- Aufgaben: wischen ---------- */
  function enhanceTodos(){
    var x0, y0, row, dx, mode, bg;
    document.addEventListener('touchstart', function(e){
      if (!on) return;
      var r = e.target.closest('.td-row'); if (!r || e.target.closest('.td-ck')) return;
      row = r; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; mode = null;
    }, {passive:true});
    document.addEventListener('touchmove', function(e){
      if (!row) return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!mode){ if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.4) mode = 'x'; else if (Math.abs(my) > 10) { row = null; return; } else return; }
      dx = Math.max(-140, Math.min(140, mx));
      if (!bg){ bg = document.createElement('div'); row.parentNode.insertBefore(bg, row); }
      var done = row.classList.contains('td-done');
      bg.className = 'm-swipe-bg ' + (dx > 0 ? 'ok' : 'open');
      bg.textContent = dx > 0 ? (done ? 'Wieder öffnen' : '✓ Erledigt') : 'Öffnen';
      row.style.transition = 'none'; row.style.transform = 'translateX(' + dx + 'px)';
    }, {passive:true});
    document.addEventListener('touchend', function(){
      if (!row) return;
      var r = row, d = dx, b = bg; row = null; bg = null;
      r.style.transition = ''; r.style.transform = '';
      setTimeout(function(){ if (b) b.remove(); }, 200);
      if (mode !== 'x') return;
      if (d > 90){ haptic(14); var ck = r.querySelector('.td-ck'); if (ck) ck.click(); }
      else if (d < -90){ r.click(); }
    });
  }

  /* ---------- Ziehen zum Aktualisieren (nur installierte App) ---------- */
  function pullToRefresh(){
    if (!standalone || PUSHED) return;
    var ptr = document.createElement('div'); ptr.className = 'm-ptr'; ptr.innerHTML = svg('refresh'); document.body.appendChild(ptr);
    var y0 = null, d = 0;
    document.addEventListener('touchstart', function(e){ if (!on || window.scrollY > 0 || openOverlays().length) { y0 = null; return; } y0 = e.touches[0].clientY; d = 0; }, {passive:true});
    document.addEventListener('touchmove', function(e){
      if (y0 == null) return; d = e.touches[0].clientY - y0;
      if (d <= 0) { ptr.style.opacity = 0; return; }
      var p = Math.min(1, d / 90);
      ptr.style.opacity = p; ptr.style.transform = 'translateY(' + (Math.min(d, 110) * .6 - 50) + 'px) rotate(' + (p * 270) + 'deg)';
    }, {passive:true});
    document.addEventListener('touchend', function(){
      if (y0 == null) return; y0 = null;
      if (d > 90){ ptr.classList.add('go'); haptic(10); setTimeout(function(){ location.reload(); }, 250); }
      else { ptr.style.opacity = 0; ptr.style.transform = ''; }
    });
  }

  /* ---------- Ein/Aus je nach Breite ---------- */
  function set(){
    on = mq.matches;
    root.classList.toggle('m', on);
    root.classList.toggle('m-notabs', on && PUSHED);
    root.classList.toggle('m-nofab', on && NOFAB);
    root.classList.toggle('m-standalone', standalone);
    if (on) build();
  }
  if (mq.addEventListener) mq.addEventListener('change', set); else mq.addListener(set);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', set); else set();
  // Akten können nachträglich entstehen
  document.addEventListener('DOMContentLoaded', function(){ if (on) enhanceAkten(); });

  window.HMMobile = { sheet: sheet, toast: toast };
})();
