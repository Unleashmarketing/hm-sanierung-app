/* HM Hub · Assistent als Fenster über jeder Seite, mit Spracheingabe.
   Öffnen: HMAssistant.open() oder HMAssistant.open('Frage'). */
(function(){
  if (window.HMAssistant) return;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var norm = function(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  var eur = function(n){ return new Intl.NumberFormat('de-DE', {style:'currency', currency:'EUR'}).format(Number(n) || 0); };
  var I = {
    spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>',
    mic:'<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3"/>',
    send:'<path d="M5 12h14M13 6l6 6-6 6"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>',
    open:'<path d="M7 17L17 7 M9 7h8v8"/>', plus:'<path d="M12 5v14M5 12h14"/>', check:'<path d="M5 12l4 4 10-10"/>',
    speaker:'<path d="M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11"/>'
  };
  var svg = function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>'; };

  var css = document.createElement('style');
  css.textContent = [
    '.ha-back{position:fixed;inset:0;z-index:2000;background:rgba(16,26,33,.42);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);display:none;align-items:flex-start;justify-content:center;padding:min(9vh,90px) 16px 16px}',
    '.ha-back.open{display:flex}',
    '.ha{width:min(720px,100%);max-height:min(78vh,760px);display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);overflow:hidden;font:15px/1.5 Manrope,system-ui,sans-serif;color:#1F2A2E;animation:haIn .16s ease-out}',
    '@keyframes haIn{from{opacity:0;transform:translateY(8px) scale(.99)}to{opacity:1;transform:none}}',
    '@media (prefers-reduced-motion:reduce){.ha{animation:none}}',
    '.ha *{box-sizing:border-box}',
    '.ha button{font:inherit;cursor:pointer}',
    '.ha :focus-visible{outline:2px solid #A8834A;outline-offset:2px;border-radius:8px}',
    '.ha-bar{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 18px;border-bottom:1px solid #ECEFF2}',
    '.ha-bar>svg{width:22px;height:22px;color:#A8834A;flex:none}',
    '.ha-bar input{flex:1;min-width:0;border:0;outline:0;font:600 17px Manrope,sans-serif;color:#1F2A2E;background:transparent;min-height:44px}',
    '.ha-bar input::placeholder{color:#8C979E;font-weight:500}',
    '.ha-ib{width:42px;height:42px;border-radius:10px;border:1px solid #E1E5EA;background:#fff;color:#1C2B36;display:grid;place-items:center;flex:none}',
    '.ha-ib svg{width:19px;height:19px}',
    '.ha-ib:hover{border-color:#1C2B36}',
    '.ha-ib.on{background:#A8834A;border-color:#A8834A;color:#fff;animation:haPulse 1.2s infinite}',
    '@keyframes haPulse{0%,100%{box-shadow:0 0 0 0 rgba(168,131,74,.45)}50%{box-shadow:0 0 0 8px rgba(168,131,74,0)}}',
    '.ha-go{background:#1C2B36;border-color:#1C2B36;color:#fff}',
    '.ha-go:hover{background:#24384A}',
    '.ha-x{border:0;width:36px}',
    '.ha-body{flex:1;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:14px}',
    '.ha-empty h3{margin:0 0 4px;font-size:16px}',
    '.ha-empty p{margin:0 0 12px;color:#56636A;font-size:14px}',
    '.ha-chips{display:flex;flex-wrap:wrap;gap:8px}',
    '.ha-chip{border:1px solid #E1E5EA;background:#F4F6F8;border-radius:999px;padding:7px 13px;font-size:13.5px;color:#1F2A2E}',
    '.ha-chip:hover{border-color:#A8834A;background:#fff}',
    '.ha-q{align-self:flex-end;max-width:85%;background:#1C2B36;color:#fff;border-radius:14px 14px 4px 14px;padding:9px 14px}',
    '.ha-a p{margin:0;white-space:pre-wrap}',
    '.ha-a .mut{color:#56636A;font-size:13.5px;margin-top:6px}',
    '.ha-a.err p{color:#B3261E}',
    '.ha-list{list-style:none;margin:10px 0 0;padding:0;border:1px solid #ECEFF2;border-radius:12px;overflow:hidden}',
    '.ha-list a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:10px 14px;border-top:1px solid #ECEFF2;text-decoration:none;color:inherit}',
    '.ha-list li:first-child a{border-top:0}',
    '.ha-list a:hover{background:#FAFBFC}',
    '.ha-list b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ha-list small{grid-column:1;color:#56636A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ha-list span{grid-row:1 / span 2;grid-column:2;align-self:center;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.ha-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '.ha-act{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 13px;border-radius:9px;border:1px solid #E1E5EA;background:#fff;font-weight:700;font-size:13.5px;color:#1C2B36;text-decoration:none}',
    '.ha-act:hover{border-color:#1C2B36}',
    '.ha-act.main{background:#A8834A;border-color:#A8834A;color:#fff}',
    '.ha-act.main:hover{background:#8A6A36}',
    '.ha-act.ok{border-color:#2F6B4F;color:#2F6B4F;cursor:default}',
    '.ha-act svg{width:16px;height:16px}',
    '.ha-dots{display:inline-flex;gap:4px;padding:8px 0}',
    '.ha-dots i{width:6px;height:6px;border-radius:50%;background:#8C979E;animation:haB 1s infinite}',
    '.ha-dots i:nth-child(2){animation-delay:.15s}.ha-dots i:nth-child(3){animation-delay:.3s}',
    '@keyframes haB{0%,80%,100%{opacity:.25}40%{opacity:1}}',
    '.ha-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 18px;border-top:1px solid #ECEFF2;font-size:12.5px;color:#8C979E}',
    '.ha-foot label{display:inline-flex;align-items:center;gap:6px;color:#56636A;cursor:pointer}',
    '.ha-foot button{border:0;background:none;color:#56636A;font-weight:700;font-size:12.5px}',
    '.ha-foot button:hover{color:#1C2B36}',
    '.ha-live{color:#A8834A;font-weight:700}',
    '@media (max-width:600px){.ha-back{padding:0;align-items:stretch}.ha{max-height:none;height:100%;border-radius:0}.ha-bar{padding-top:max(12px,env(safe-area-inset-top))}}'
  ].join('\n');
  document.head.appendChild(css);

  var back = document.createElement('div');
  back.className = 'ha-back';
  back.innerHTML =
    '<section class="ha" role="dialog" aria-modal="true" aria-label="Assistent">' +
      '<form class="ha-bar" autocomplete="off">' + svg('spark') +
        '<input type="text" id="ha-in" placeholder="Frag etwas oder sag, was zu tun ist …" aria-label="Frage an den Assistenten">' +
        '<button type="button" class="ha-ib" id="ha-mic" title="Sprechen" aria-label="Spracheingabe" hidden>' + svg('mic') + '</button>' +
        '<button type="submit" class="ha-ib ha-go" title="Senden" aria-label="Senden">' + svg('send') + '</button>' +
        '<button type="button" class="ha-ib ha-x" id="ha-x" title="Schließen" aria-label="Schließen">' + svg('x') + '</button>' +
      '</form>' +
      '<div class="ha-body" id="ha-body"></div>' +
      '<div class="ha-foot"><span id="ha-status">Der Assistent schlägt vor – ändern tust du per Knopf.</span>' +
        '<span style="display:flex;gap:14px;align-items:center"><label id="ha-tts-l" hidden><input type="checkbox" id="ha-tts"> Antworten vorlesen</label><button type="button" id="ha-new">Neues Gespräch</button></span></div>' +
    '</section>';
  var mount = function(){ document.body.appendChild(back); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  var $ = function(id){ return back.querySelector('#' + id); };
  var input = $('ha-in'), body = $('ha-body'), status = $('ha-status');
  var history = [], busy = false, drafts = null, lastFocus = null, spoken = false;

  var CHIPS = ['Was steht heute an?', 'Welche Angebote sind noch offen?', 'Neue Aufgabe: Frau Becker morgen zurückrufen', 'Neues Angebot: Entrümpelung 3-Zimmer-Wohnung', 'Welche Aufträge sind in Arbeit?'];
  function empty(){
    body.innerHTML = '<div class="ha-empty"><h3>Wie kann ich helfen?</h3><p>Angebote, Aufgaben und Aufträge finden oder neu anlegen. Du kannst auch sprechen.</p><div class="ha-chips">' +
      CHIPS.map(function(c){ return '<button type="button" class="ha-chip">' + esc(c) + '</button>'; }).join('') + '</div></div>';
  }
  empty();
  body.addEventListener('click', function(e){
    var c = e.target.closest('.ha-chip'); if (c){ input.value = c.textContent; send(); return; }
    var b = e.target.closest('[data-do]'); if (b) doAction(b);
  });

  function loadDrafts(){
    if (drafts) return Promise.resolve(drafts);
    return fetch('/api/state', {credentials:'same-origin'}).then(function(r){ return r.ok ? r.json() : {drafts: []}; })
      .then(function(j){ drafts = j.drafts || []; return drafts; }).catch(function(){ return (drafts = []); });
  }
  var byId = function(id){ return (drafts || []).find(function(d){ return norm(d.offerId) === norm(id); }); };
  var offerHref = function(d){ return (d.type === 'bad' ? '/bad.html' : '/angebot.html') + '?nr=' + encodeURIComponent(d.offerId || ''); };
  var firstLine = function(s){ return String(s || '').split('\n').map(function(x){ return x.trim(); }).filter(Boolean)[0] || ''; };
  function offersHtml(list){
    if (!list.length) return '';
    return '<ul class="ha-list">' + list.map(function(d){
      return '<li><a href="' + offerHref(d) + '"><b>' + esc(firstLine(d.recipient) || 'Ohne Empfänger') + '</b><span>' + esc(eur(d.totalBrutto)) + '</span><small>' + esc([d.offerId, d.event, d.done ? 'erledigt' : ''].filter(Boolean).join(' · ')) + '</small></a></li>';
    }).join('') + '</ul>';
  }

  var PAGES = {angebote:['/app.html','Angebote öffnen'], einstellungen:['/app.html#einstellungen','Einstellungen öffnen'], entruempelung:['/angebot.html','Entrümpelung öffnen'], bad:['/bad.html','Badsanierung öffnen'], projekte:['/projekte.html','Projekte öffnen'], aufgaben:['/aufgaben.html','Aufgaben öffnen'], katalog:['/katalog/','Produktkatalog öffnen']};
  function actionHtml(a){
    if (!a || typeof a !== 'object') return '';
    var data = function(o){ return ' data-a="' + esc(JSON.stringify(o)) + '"'; };
    switch (a.kind){
      case 'open_offer': var d = byId(a.offerId); return d ? '<a class="ha-act" href="' + offerHref(d) + '">' + svg('open') + esc(d.offerId) + ' öffnen</a>' : '';
      case 'new_offer':
        if (a.offerType === 'bad') return '<a class="ha-act main" href="/bad.html">' + svg('plus') + 'Bad-Angebot starten</a>';
        return '<a class="ha-act main" href="/angebot.html' + (a.description ? '?ki=' + encodeURIComponent(String(a.description).slice(0, 1500)) : '') + '">' + svg('plus') + 'Angebot mit KI ausfüllen</a>';
      case 'mark_done': case 'mark_open':
        var o = byId(a.offerId); if (!o) return '';
        return '<button type="button" class="ha-act" data-do="mark"' + data({offerId: o.offerId, done: a.kind === 'mark_done'}) + '>' + svg('check') + esc(o.offerId) + (a.kind === 'mark_done' ? ' als erledigt markieren' : ' wieder öffnen') + '</button>';
      case 'open_page': var p = PAGES[a.page]; return p ? '<a class="ha-act" href="' + p[0] + '">' + svg('open') + p[1] + '</a>' : '';
      case 'new_todo':
        if (!a.title) return '';
        return '<button type="button" class="ha-act main" data-do="todo"' + data({title: a.title, due: a.due || '', priority: a.priority || 'Mittel', contact: a.contact || '', note: a.note || '', assignee: a.assignee || ''}) + '>' + svg('plus') + 'Aufgabe anlegen: ' + esc(a.title) + (a.assignee ? ' für ' + esc(a.assignee) : '') + (a.due ? ' (' + esc(a.due.split('-').reverse().join('.')) + ')' : '') + '</button>';
      case 'todo_done':
        return a.todoId ? '<button type="button" class="ha-act" data-do="tododone"' + data({id: a.todoId}) + '>' + svg('check') + 'Erledigt: ' + esc(a.label || 'Aufgabe') + '</button>' : '';
      case 'open_job':
        return a.jobId ? '<a class="ha-act" href="/projekte.html?auftrag=' + encodeURIComponent(a.jobId) + '">' + svg('open') + esc(a.label || 'Auftrag') + ' öffnen</a>' : '';
      case 'new_job':
        if (!a.title) return '';
        return '<button type="button" class="ha-act main" data-do="job"' + data({title: a.title, customer: a.contact || '', address: a.address || '', notes: a.note || ''}) + '>' + svg('plus') + 'Auftrag anlegen: ' + esc(a.title) + '</button>';
    }
    return '';
  }

  function api(path, method, payload){
    return fetch(path, {method: method, credentials:'same-origin', headers:{'content-type':'application/json'}, body: payload ? JSON.stringify(payload) : undefined})
      .then(function(r){ if (r.status === 401){ location.replace('/login'); throw new Error('Nicht angemeldet'); } return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; }); });
  }
  function done(btn, text){ btn.outerHTML = '<span class="ha-act ok">' + svg('check') + esc(text) + '</span>'; window.dispatchEvent(new CustomEvent('hm:changed')); }
  function doAction(btn){
    var a = JSON.parse(btn.dataset.a || '{}'); btn.disabled = true;
    var fail = function(e){ btn.disabled = false; status.textContent = e.message || 'Das hat nicht geklappt.'; };
    if (btn.dataset.do === 'mark'){
      var d = byId(a.offerId); if (!d) return;
      var nd = Object.assign({}, d, {done: a.done});
      api('/api/offers/' + encodeURIComponent(String(d.offerId || '') + '|' + String(d.type || 'entr')), 'PUT', nd)
        .then(function(){ Object.assign(d, nd); try { localStorage.removeItem('hm_angebot_drafts'); } catch (e) {} done(btn, a.done ? 'Als erledigt markiert' : 'Wieder offen'); }).catch(fail);
    } else if (btn.dataset.do === 'todo'){
      api('/api/todos', 'POST', Object.assign({source:'Assistent'}, a)).then(function(){ done(btn, 'Aufgabe angelegt'); }).catch(fail);
    } else if (btn.dataset.do === 'tododone'){
      api('/api/todos/' + encodeURIComponent(a.id), 'PATCH', {status:'Erledigt'}).then(function(){ done(btn, 'Erledigt'); }).catch(fail);
    } else if (btn.dataset.do === 'job'){
      api('/api/auftraege', 'POST', Object.assign({status:'anfrage', source:'Assistent'}, a)).then(function(r){
        btn.outerHTML = '<a class="ha-act" href="/projekte.html?auftrag=' + encodeURIComponent(r.id) + '">' + svg('open') + 'Auftrag öffnen</a>';
        window.dispatchEvent(new CustomEvent('hm:changed'));
      }).catch(fail);
    }
  }

  function bubble(cls, html){ var d = document.createElement('div'); d.className = cls; d.innerHTML = html; body.appendChild(d); body.scrollTop = body.scrollHeight; return d; }
  function localMatches(q){
    var words = norm(q).split(/\s+/).filter(function(w){ return w.length > 2; });
    if (!words.length) return [];
    return (drafts || []).filter(function(d){ var h = norm([d.offerId, d.recipient, d.event, d.location].join(' ')); return words.every(function(w){ return h.indexOf(w) >= 0; }); }).slice(0, 5);
  }

  function send(){
    var q = input.value.trim();
    if (!q || busy) return;
    if (!history.length) body.innerHTML = '';
    busy = true; input.value = '';
    var viaVoice = spoken; spoken = false;
    bubble('ha-q', esc(q));
    var pending = bubble('ha-a', '<span class="ha-dots"><i></i><i></i><i></i></span>');
    history.push({role:'user', content:q});
    loadDrafts().then(function(){
      var local = localMatches(q);
      if (local.length) pending.innerHTML = '<span class="ha-dots"><i></i><i></i><i></i></span><p class="mut">Sofort gefunden:</p>' + offersHtml(local);
      return fetch('/api/assistant', {method:'POST', credentials:'same-origin', headers:{'content-type':'application/json'}, body: JSON.stringify({messages: history})})
        .then(function(res){
          if (res.status === 401){ location.replace('/login'); return; }
          return res.json().catch(function(){ return {}; }).then(function(r){
            if (!res.ok){
              if (r.code === 'no_key'){ pending.innerHTML = '<p class="mut">Der KI-Assistent ist noch nicht eingerichtet (API-Schlüssel fehlt).' + (local.length ? ' Das hier passt zu deiner Suche:' : '') + '</p>' + offersHtml(local); history.pop(); return; }
              throw new Error(r.error || 'Fehler ' + res.status);
            }
            var offers = (r.offers || []).map(function(o){ return byId(o.offerId); }).filter(Boolean);
            var acts = (r.actions || []).map(actionHtml).filter(Boolean).join('');
            pending.innerHTML = '<p>' + esc(r.reply || '') + '</p>' + offersHtml(offers) + (acts ? '<div class="ha-acts">' + acts + '</div>' : '');
            history.push({role:'assistant', content: (r.reply || '') + (offers.length ? '\n[Angezeigt: ' + offers.map(function(d){ return d.offerId; }).join(', ') + ']' : '')});
            if (viaVoice || ($('ha-tts') && $('ha-tts').checked)) speak(r.reply || '');
          });
        });
    }).catch(function(err){
      pending.className = 'ha-a err';
      pending.innerHTML = '<p>' + esc(err.message || 'Der Assistent konnte nicht antworten.') + '</p>';
      history.pop();
    }).then(function(){ busy = false; body.scrollTop = body.scrollHeight; if (matchMedia('(min-width: 601px)').matches) input.focus(); });
  }

  /* Sprache: Eingabe per Mikrofon (Web Speech API), Antworten vorlesen */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, listening = false;
  var mic = $('ha-mic');
  if (SR){
    mic.hidden = false;
    mic.addEventListener('click', function(){
      if (listening){ rec && rec.stop(); return; }
      rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
      var finalText = '';
      rec.onstart = function(){ listening = true; mic.classList.add('on'); status.innerHTML = '<span class="ha-live">Ich höre zu …</span> Sprich einfach, ich sende automatisch.'; };
      rec.onresult = function(e){
        var interim = ''; finalText = '';
        for (var i = 0; i < e.results.length; i++){ if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript; }
        input.value = (finalText + interim).trim();
      };
      rec.onerror = function(e){ status.textContent = e.error === 'not-allowed' ? 'Mikrofon ist blockiert – bitte im Browser erlauben.' : 'Spracheingabe abgebrochen.'; };
      rec.onend = function(){
        listening = false; mic.classList.remove('on');
        if (status.querySelector('.ha-live')) status.textContent = 'Der Assistent schlägt vor – ändern tust du per Knopf.';
        if (input.value.trim()){ spoken = true; send(); }
      };
      try { rec.start(); } catch (e) { status.textContent = 'Spracheingabe nicht möglich.'; }
    });
  }
  var canSpeak = 'speechSynthesis' in window;
  if (canSpeak){
    $('ha-tts-l').hidden = false;
    try { $('ha-tts').checked = localStorage.getItem('hm_tts') === '1'; } catch (e) {}
    $('ha-tts').addEventListener('change', function(){ try { localStorage.setItem('hm_tts', this.checked ? '1' : '0'); } catch (e) {} if (!this.checked) speechSynthesis.cancel(); });
  }
  function speak(text){
    if (!canSpeak || !text) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 1.05;
    var v = speechSynthesis.getVoices().find(function(v){ return /^de/i.test(v.lang); }); if (v) u.voice = v;
    speechSynthesis.speak(u);
  }

  back.querySelector('form').addEventListener('submit', function(e){ e.preventDefault(); send(); });
  $('ha-x').addEventListener('click', close);
  $('ha-new').addEventListener('click', function(){ history = []; empty(); input.focus(); });
  back.addEventListener('mousedown', function(e){ if (e.target === back) close(); });
  document.addEventListener('keydown', function(e){
    if (!back.classList.contains('open')) return;
    if (e.key === 'Escape'){ e.preventDefault(); close(); }
    if (e.key === 'Tab'){
      var f = back.querySelectorAll('a[href],button:not([disabled]):not([hidden]),input:not([type=hidden])');
      var vis = Array.prototype.filter.call(f, function(el){ return el.offsetParent !== null; });
      if (!vis.length) return;
      if (e.shiftKey && document.activeElement === vis[0]){ e.preventDefault(); vis[vis.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === vis[vis.length - 1]){ e.preventDefault(); vis[0].focus(); }
    }
  });

  function open(q, opts){
    lastFocus = document.activeElement;
    back.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
    loadDrafts();
    if (q){ input.value = q; send(); } else setTimeout(function(){ input.focus(); }, 30);
    if (opts && opts.listen && SR) setTimeout(function(){ mic.click(); }, 120);
  }
  function close(){
    back.classList.remove('open');
    document.documentElement.style.overflow = '';
    if (listening && rec) rec.abort();
    if (canSpeak) speechSynthesis.cancel();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.addEventListener('hm:changed', function(){ drafts = null; });
  window.HMAssistant = { open: open, close: close, voice: !!SR };
})();
