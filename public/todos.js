/* HM Hub · Aufgabenliste (für Übersicht, Aufgaben-Seite und Aufträge).
   Jede Person hat ihre eigene Liste; Aufgaben können anderen zugewiesen werden („von wem für wen“).
   HMTodos.mount(element, {scope, limit, jobId, filter, all, quickAdd, emptyText, onCount}) zeigt die Liste.
     scope: 'ich' (Standard) | 'vergeben' (von mir an andere) | 'alle' | uid einer Person
   HMTodos.edit(todo|null, defaults) öffnet den Editor mit Kommentar-Verlauf unten. */
(function(){
  if (window.HMTodos) return;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var STATUS = ['Offen', 'In Arbeit', 'Wartet', 'Erledigt'], PRIO = ['Hoch', 'Mittel', 'Niedrig'];
  var today = function(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function dueLabel(due){
    if (!due) return {t:'ohne Datum', c:'none'};
    var t = today(), d0 = new Date(t + 'T12:00:00'), d1 = new Date(due + 'T12:00:00'), diff = Math.round((d1 - d0) / 864e5);
    if (diff < 0) return {t: diff === -1 ? 'gestern' : 'seit ' + (-diff) + ' Tagen', c:'over'};
    if (diff === 0) return {t:'heute', c:'today'};
    if (diff === 1) return {t:'morgen', c:'soon'};
    if (diff < 7) return {t: d1.toLocaleDateString('de-DE', {weekday:'long'}), c:'soon'};
    return {t: d1.toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit', year:'2-digit'}), c:''};
  }
  function when(ts){
    var d = new Date(String(ts).replace(' ', 'T') + 'Z'), now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    var y = new Date(now); y.setDate(now.getDate() - 1);
    var time = d.toLocaleTimeString('de-DE', {hour:'2-digit', minute:'2-digit'});
    if (sameDay) return 'heute ' + time;
    if (d.toDateString() === y.toDateString()) return 'gestern ' + time;
    return d.toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit'}) + ' ' + time;
  }
  var initials = function(n){ return String(n || '?').trim().split(/\s+/).map(function(w){ return w[0]; }).slice(0, 2).join('').toUpperCase(); };

  var css = document.createElement('style');
  css.textContent = [
    '.td-list{list-style:none;margin:0;padding:0}',
    '.td-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:4px 12px;align-items:center;padding:11px 16px;border-top:1px solid #ECEFF2;cursor:pointer}',
    '.td-list li:first-child .td-row{border-top:0}',
    '.td-row:hover{background:#FAFBFC}',
    '.td-ck{width:22px;height:22px;border-radius:7px;border:1.5px solid #B9C2CA;background:#fff;display:grid;place-items:center;cursor:pointer;padding:0;flex:none}',
    '.td-ck:hover{border-color:#2F6B4F}',
    '.td-ck svg{width:14px;height:14px;color:#fff;opacity:0}',
    '.td-done .td-ck{background:#2F6B4F;border-color:#2F6B4F}.td-done .td-ck svg{opacity:1}',
    '.td-done .td-t b{text-decoration:line-through;color:#8C979E}',
    '.td-t{min-width:0}',
    '.td-t b{display:block;font-weight:700;color:#1F2A2E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.td-t small{display:flex;gap:6px;align-items:center;color:#56636A;font-size:12.5px;white-space:nowrap;overflow:hidden}',
    '.td-t small span.tx{overflow:hidden;text-overflow:ellipsis}',
    '.td-who{flex:none;font-size:11.5px;font-weight:700;border-radius:999px;padding:1px 8px;background:#EEF1F4;color:#1C2B36}',
    '.td-who.from{background:#F4EDE1;color:#8A6A36}',
    '.td-cm{flex:none;display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-weight:700;color:#2F5F7A}',
    '.td-cm svg{width:13px;height:13px}',
    '.td-due{font-size:12.5px;font-weight:700;color:#56636A;white-space:nowrap;text-align:right}',
    '.td-due.over{color:#B3261E}.td-due.today{color:#A8834A}.td-due.none{color:#B9C2CA;font-weight:500}',
    '.td-p{font-size:11.5px;font-weight:800;padding:3px 8px;border-radius:999px;white-space:nowrap}',
    '.td-p.Hoch{background:#FBE9E7;color:#B3261E}.td-p.Mittel{background:#F4EDE1;color:#8A6A36}.td-p.Niedrig{background:#ECEFF2;color:#56636A}',
    '.td-st{font-size:11.5px;font-weight:700;color:#2F5F7A;background:#E7EFF4;border-radius:999px;padding:2px 8px;margin-left:6px}',
    '.td-empty{padding:28px 16px;text-align:center;color:#56636A}',
    '.td-add{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #ECEFF2}',
    '.td-add input{flex:1;min-width:0;border:1px solid #E1E5EA;border-radius:9px;padding:9px 12px;font:15px Manrope,sans-serif;min-height:42px}',
    '.td-add input:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-add button{border:0;border-radius:9px;background:#1C2B36;color:#fff;font:700 14px Manrope,sans-serif;padding:0 14px;cursor:pointer;min-height:42px}',
    '@media (max-width:600px){.td-row{grid-template-columns:auto minmax(0,1fr) auto}.td-p{display:none}}',
    '.td-dlg{position:fixed;inset:0;z-index:1900;background:rgba(16,26,33,.42);display:none;align-items:center;justify-content:center;padding:16px}',
    '.td-dlg.open{display:flex}',
    '.td-box{width:min(600px,100%);max-height:94vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);font:15px/1.5 Manrope,system-ui,sans-serif;color:#1F2A2E;overflow:hidden}',
    '.td-box h3{margin:0;padding:16px 20px;border-bottom:1px solid #ECEFF2;font-size:17px;display:flex;justify-content:space-between;align-items:center;gap:10px}',
    '.td-box h3 small{font-size:12.5px;font-weight:600;color:#8C979E}',
    '.td-scroll{overflow:auto;flex:1;min-height:0}',
    '.td-box form{padding:16px 20px;display:grid;grid-template-columns:1fr 1fr;gap:12px}',
    '.td-box label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:700;color:#56636A}',
    '.td-box label.full{grid-column:1 / -1}',
    '.td-box input,.td-box select,.td-box textarea{font:15px Manrope,sans-serif;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;width:100%}',
    '.td-box textarea{min-height:80px;resize:vertical}',
    '.td-box input:focus,.td-box select:focus,.td-box textarea:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-foot{grid-column:1 / -1;display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:4px;flex-wrap:wrap}',
    '.td-foot .meta{font-size:12px;color:#8C979E}',
    '.td-btn{border:1px solid #E1E5EA;background:#fff;border-radius:9px;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer;color:#1C2B36}',
    '.td-btn.pri{background:#1C2B36;border-color:#1C2B36;color:#fff}',
    '.td-btn.del{color:#B3261E;border-color:transparent}',
    /* Kommentare */
    '.td-cmts{border-top:1px solid #ECEFF2;background:#F7F9FA;padding:14px 20px 0}',
    '.td-cmts h4{margin:0 0 10px;font-size:13px;font-weight:800;color:#56636A;text-transform:none;letter-spacing:0}',
    '.td-thread{display:flex;flex-direction:column;gap:10px;padding-bottom:12px}',
    '.td-thread .none{color:#8C979E;font-size:13.5px}',
    '.td-msg{display:flex;gap:9px;align-items:flex-end;max-width:88%}',
    '.td-msg .av{flex:none;width:28px;height:28px;border-radius:50%;background:#1C2B36;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center}',
    '.td-msg .bub{background:#fff;border:1px solid #E1E5EA;border-radius:12px 12px 12px 4px;padding:8px 12px;font-size:14px;white-space:pre-wrap;word-break:break-word}',
    '.td-msg .hd{display:flex;gap:8px;align-items:baseline;font-size:11.5px;color:#8C979E;margin-bottom:2px}',
    '.td-msg .hd b{color:#1C2B36;font-size:12px}',
    '.td-msg .x{border:0;background:none;color:#8C979E;font-size:11.5px;cursor:pointer;padding:0;margin-left:auto}',
    '.td-msg .x:hover{color:#B3261E}',
    '.td-msg.me{align-self:flex-end;flex-direction:row-reverse}',
    '.td-msg.me .av{background:#A8834A}',
    '.td-msg.me .bub{background:#1C2B36;border-color:#1C2B36;color:#fff;border-radius:12px 12px 4px 12px}',
    '.td-msg.me .hd b{color:#fff}.td-msg.me .hd{color:#B9C2CA}',
    '.td-msg.me .x{color:#B9C2CA}',
    '.td-box form.td-send{display:flex;grid-template-columns:none;gap:8px;align-items:flex-end;padding:12px 20px 16px;border-top:1px solid #ECEFF2;background:#fff}',
    '.td-box form.td-send[hidden]{display:none}',
    '.td-send textarea{flex:1;min-height:42px;max-height:140px;resize:none;font:15px Manrope,sans-serif;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px}',
    '.td-send textarea:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-send button{flex:none;border:0;border-radius:9px;background:#A8834A;color:#fff;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer}',
    '.td-send button:disabled{opacity:.5;cursor:default}',
    '.td-proj{display:flex;align-items:center;justify-content:space-between;gap:8px;font:15px Manrope,sans-serif;font-weight:500;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;cursor:pointer;text-align:left;width:100%}',
    '.td-proj:hover{border-color:#A8834A}.td-proj.none span{color:#8C979E}',
    '.td-proj svg{width:16px;height:16px;flex:none;color:#8C979E}',
    '.td-pick{position:fixed;inset:0;z-index:2000;background:rgba(16,26,33,.42);display:none;align-items:center;justify-content:center;padding:16px}',
    '.td-pick.open{display:flex}',
    '.td-pbox{width:min(460px,100%);max-height:80vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);font:15px/1.4 Manrope,system-ui,sans-serif;color:#1F2A2E;overflow:hidden}',
    '.td-pbox h3{margin:0;padding:14px 18px;border-bottom:1px solid #ECEFF2;font-size:16px;display:flex;justify-content:space-between;align-items:center}',
    '.td-pbox h3 button{border:0;background:none;font-size:22px;line-height:1;color:#8C979E;cursor:pointer;padding:0 4px}',
    '.td-pbox .srch{padding:10px 14px;border-bottom:1px solid #ECEFF2}',
    '.td-pbox input{font:15px Manrope,sans-serif;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;width:100%}',
    '.td-pbox input:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-plist{overflow:auto;flex:1;min-height:0;list-style:none;margin:0;padding:6px 0}',
    '.td-plist button{display:block;width:100%;text-align:left;border:0;background:none;padding:10px 18px;cursor:pointer;font:15px Manrope,sans-serif;color:#1F2A2E}',
    '.td-plist button:hover,.td-plist button.on{background:#F4EDE1}',
    '.td-plist b{display:block;font-weight:700}.td-plist small{display:block;color:#56636A;font-size:12.5px}',
    '.td-plist .em{padding:14px 18px;color:#8C979E;font-size:13.5px}',
    '.td-pnew{border-top:1px solid #ECEFF2;padding:12px 14px;display:flex;gap:8px}',
    '.td-pnew button{flex:none;border:0;border-radius:9px;background:#1C2B36;color:#fff;font:700 14px Manrope,sans-serif;padding:0 14px;min-height:42px;cursor:pointer}',
    '.td-pnew button:disabled{opacity:.5;cursor:default}',
    '@media (max-width:520px){.td-box form{grid-template-columns:1fr}.td-msg{max-width:100%}}'
  ].join('\n');
  document.head.appendChild(css);

  function api(path, method, payload){
    return fetch(path, {method: method || 'GET', credentials:'same-origin', headers:{'content-type':'application/json'}, body: payload ? JSON.stringify(payload) : undefined})
      .then(function(r){ if (r.status === 401){ location.replace('/login'); throw new Error('Nicht angemeldet'); } return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; }); });
  }
  var changed = function(){ window.dispatchEvent(new CustomEvent('hm:changed')); };
  var ck = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4 10-10"/></svg>';
  var bubble = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';

  /* Ich + Personenliste (einmal laden, für alle Listen und den Editor) */
  var ctx = {me: null, people: []};
  var ready = Promise.all([
    api('/api/me').then(function(j){ ctx.me = j; }).catch(function(){ ctx.me = {uid:'', user:''}; }),
    api('/api/personen').then(function(j){ ctx.people = j.personen || []; }).catch(function(){})
  ]);
  var nameOf = function(uid){ var p = ctx.people.find(function(x){ return x.uid === uid; }); return p ? p.name : uid; };

  /* Editor mit Kommentaren */
  var dlg = document.createElement('div');
  dlg.className = 'td-dlg';
  dlg.innerHTML = '<div class="td-box" role="dialog" aria-modal="true" aria-labelledby="td-h"><h3><span id="td-h">Aufgabe</span><small data-who></small></h3><div class="td-scroll"><form>' +
    '<label class="full">Aufgabe<input name="title" required maxlength="300"></label>' +
    '<label>Für<select name="assignee"></select></label>' +
    '<label>Fällig<input name="due" type="date"></label>' +
    '<label>Priorität<select name="priority">' + PRIO.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
    '<label>Status<select name="status">' + STATUS.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
    '<label class="full">Projekt<input type="hidden" name="job_id"><button type="button" class="td-proj" data-proj><span data-projname>Kein Projekt</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></label>' +
    '<label class="full">Notiz<textarea name="note" maxlength="4000"></textarea></label>' +
    '<div class="td-foot"><button type="button" class="td-btn del" data-del>Löschen</button><span class="meta" data-meta></span><span style="display:flex;gap:8px"><button type="button" class="td-btn" data-cancel>Schließen</button><button class="td-btn pri" type="submit">Speichern</button></span></div>' +
    '</form><div class="td-cmts" data-cmts hidden><h4>Kommentare</h4><div class="td-thread" data-thread></div></div></div>' +
    '<form class="td-send" data-send hidden><textarea rows="1" placeholder="Kommentar schreiben …" title="Enter sendet, Umschalt+Enter macht eine neue Zeile" maxlength="2000" aria-label="Kommentar"></textarea><button type="submit">Senden</button></form>' +
    '</div>';
  var mount = function(){ document.body.appendChild(dlg); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  var form = dlg.querySelector('form'), sendForm = dlg.querySelector('[data-send]'), sendTa = sendForm.querySelector('textarea');
  var thread = dlg.querySelector('[data-thread]'), cmtBox = dlg.querySelector('[data-cmts]'), scroller = dlg.querySelector('.td-scroll');
  var cur = null, defaults = {}, poll = null, dirty = false;
  var FIELDS = ['title', 'assignee', 'due', 'priority', 'status', 'job_id', 'note'];

  function fillPeople(sel){
    var me = ctx.me && ctx.me.uid, opts = ctx.people.slice();
    if (sel && !opts.some(function(p){ return p.uid === sel; })) opts.push({uid: sel, name: nameOf(sel)});
    form.elements.assignee.innerHTML = opts.map(function(p){ return '<option value="' + esc(p.uid) + '">' + esc(p.name) + (p.uid === me ? ' (ich)' : '') + '</option>'; }).join('');
  }
  function renderThread(list){
    var me = ctx.me && ctx.me.uid;
    thread.innerHTML = list.length ? list.map(function(c){
      var mine = c.author === me;
      return '<div class="td-msg' + (mine ? ' me' : '') + '"><span class="av" title="' + esc(c.author_name) + '">' + esc(initials(c.author_name)) + '</span><div class="bub"><div class="hd"><b>' + esc(c.author_name) + '</b><span>' + esc(when(c.created_at)) + '</span>' +
        (mine ? '<button type="button" class="x" data-cdel="' + esc(c.id) + '" title="Kommentar löschen">löschen</button>' : '') + '</div>' + esc(c.text) + '</div></div>';
    }).join('') : '<div class="none">Noch keine Kommentare. Schreibt hier Rückfragen oder Absprachen zur Aufgabe.</div>';
  }
  function loadThread(scroll){
    if (!cur) return;
    var id = cur.id;
    return api('/api/todos/' + encodeURIComponent(id) + '/kommentare').then(function(j){
      if (!cur || cur.id !== id) return;
      var atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40;
      renderThread(j.kommentare || []);
      if (scroll || atBottom) scroller.scrollTop = scroller.scrollHeight;
    }).catch(function(){});
  }
  function edit(t, def){
    ready.then(function(){
      cur = t; defaults = def || {}; dirty = false;
      var me = ctx.me && ctx.me.uid;
      var v = t || Object.assign({title:'', due:'', priority:'Mittel', status:'Offen', note:'', assignee: me}, defaults);
      fillPeople(v.assignee || me);
      FIELDS.forEach(function(k){ form.elements[k].value = v[k] || (k === 'assignee' ? me : ''); });
      setProject(v.job_id || '', v.job_title || '');
      dlg.querySelector('#td-h').textContent = t ? 'Aufgabe' : 'Neue Aufgabe';
      var who = '';
      if (t){
        var from = t.created_by_name || t.created_by, to = t.assignee_name || t.assignee;
        who = from && to && from !== to ? 'von ' + from + ' für ' + to : to ? 'für ' + to : '';
      }
      dlg.querySelector('[data-who]').textContent = who;
      dlg.querySelector('[data-del]').hidden = !t;
      var meta = dlg.querySelector('[data-meta]'); meta.style.color = '';
      meta.textContent = t ? 'Erstellt ' + new Date(t.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('de-DE') + (t.updated_by ? ' · zuletzt ' + t.updated_by : '') : '';
      cmtBox.hidden = !t; sendForm.hidden = !t; sendTa.value = '';
      thread.innerHTML = '<div class="none">Kommentare werden geladen …</div>';
      dlg.classList.add('open');
      scroller.scrollTop = 0;
      if (t){
        loadThread(!!def && def.focusComments);
        clearInterval(poll); poll = setInterval(function(){ if (document.visibilityState === 'visible') loadThread(false); }, 15000);
      }
      setTimeout(function(){ (t && def && def.focusComments ? sendTa : form.elements.title).focus(); }, 30);
    });
  }
  var closeDlg = function(){
    dlg.classList.remove('open'); clearInterval(poll);
    if (dirty) changed();
    cur = null;
  };
  dlg.addEventListener('mousedown', function(e){ if (e.target === dlg) closeDlg(); });
  document.addEventListener('keydown', function(e){ if (e.key !== 'Escape') return; if (pick.classList.contains('open')){ e.stopImmediatePropagation(); closePick(); } else if (dlg.classList.contains('open')) closeDlg(); }, true);
  dlg.querySelector('[data-cancel]').addEventListener('click', closeDlg);
  dlg.querySelector('[data-del]').addEventListener('click', function(){
    if (!cur) return;
    var b = this;
    if (!b.dataset.sure){ b.dataset.sure = '1'; b.textContent = 'Wirklich löschen?'; setTimeout(function(){ delete b.dataset.sure; b.textContent = 'Löschen'; }, 3000); return; }
    api('/api/todos/' + encodeURIComponent(cur.id), 'DELETE').then(function(){ dirty = true; closeDlg(); }).catch(function(e){ alertBox(e.message); });
  });
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var p = {};
    FIELDS.forEach(function(k){ p[k] = form.elements[k].value; });
    (cur ? api('/api/todos/' + encodeURIComponent(cur.id), 'PATCH', p) : api('/api/todos', 'POST', p))
      .then(function(){ dirty = true; closeDlg(); }).catch(function(e){ alertBox(e.message); });
  });
  sendTa.addEventListener('input', function(){ sendTa.style.height = 'auto'; sendTa.style.height = Math.min(140, sendTa.scrollHeight) + 'px'; });
  sendTa.addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); sendForm.requestSubmit(); } });
  sendForm.addEventListener('submit', function(e){
    e.preventDefault();
    var text = sendTa.value.trim(); if (!text || !cur) return;
    var btn = sendForm.querySelector('button'); btn.disabled = true;
    api('/api/todos/' + encodeURIComponent(cur.id) + '/kommentare', 'POST', {text: text})
      .then(function(){ sendTa.value = ''; sendTa.style.height = ''; dirty = true; return loadThread(true); })
      .catch(function(err){ alertBox(err.message); })
      .then(function(){ btn.disabled = false; sendTa.focus(); });
  });
  thread.addEventListener('click', function(e){
    var x = e.target.closest('[data-cdel]'); if (!x) return;
    api('/api/kommentare/' + encodeURIComponent(x.dataset.cdel), 'DELETE').then(function(){ dirty = true; loadThread(false); }).catch(function(err){ alertBox(err.message); });
  });
  /* Projekt-Auswahl: offene Projekte (alles außer Erledigt) + neues Projekt anlegen */
  var COLL = {anfrage:'Anfrage', besichtigung:'Besichtigung', angebot:'Angebot', arbeit:'In Arbeit', abrechnung:'Abrechnung', erledigt:'Erledigt'};
  var pick = document.createElement('div');
  pick.className = 'td-pick';
  pick.innerHTML = '<div class="td-pbox" role="dialog" aria-modal="true" aria-label="Projekt wählen"><h3>Projekt wählen<button type="button" data-pclose aria-label="Schließen">×</button></h3>' +
    '<div class="srch"><input type="search" data-psearch placeholder="Projekt suchen …" aria-label="Projekt suchen"></div>' +
    '<ul class="td-plist" data-plist></ul>' +
    '<form class="td-pnew" data-pnew><input data-pnewt placeholder="Neues Projekt, z. B. Entrümpelung – Frau Becker" maxlength="300" aria-label="Neues Projekt"><button type="submit">Anlegen</button></form></div>';
  var mountPick = function(){ document.body.appendChild(pick); };
  if (document.body) mountPick(); else document.addEventListener('DOMContentLoaded', mountPick);
  var jobs = [], pSearch = pick.querySelector('[data-psearch]'), pList = pick.querySelector('[data-plist]');
  var nrm = function(x){ return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  function setProject(id, title){
    form.elements.job_id.value = id || '';
    var b = form.querySelector('[data-proj]');
    b.classList.toggle('none', !id);
    var known = id ? (title || (jobs.find(function(j){ return j.id === id; }) || {}).title) : '';
    b.querySelector('[data-projname]').textContent = id ? (known || 'Projekt …') : 'Kein Projekt';
    if (id && !known) api('/api/auftraege/' + encodeURIComponent(id)).then(function(r){ if (form.elements.job_id.value === id) b.querySelector('[data-projname]').textContent = r.job.title; }).catch(function(){});
  }
  function renderPick(){
    var w = nrm(pSearch.value).split(/\s+/).filter(Boolean), sel = form.elements.job_id.value;
    var list = jobs.filter(function(j){ return j.status !== 'erledigt' && w.every(function(x){ return nrm([j.title, j.customer, j.address].join(' ')).indexOf(x) >= 0; }); });
    pList.innerHTML = (w.length ? '' : '<li><button type="button" data-pid=""' + (sel ? '' : ' class="on"') + '><b>Kein Projekt</b></button></li>') +
      (list.length ? list.map(function(j){
        return '<li><button type="button" data-pid="' + esc(j.id) + '"' + (j.id === sel ? ' class="on"' : '') + '><b>' + esc(j.title) + '</b><small>' + esc([COLL[j.status] || j.status, j.customer, j.address].filter(Boolean).join(' · ')) + '</small></button></li>';
      }).join('') : '<li class="em">' + (w.length ? 'Kein offenes Projekt gefunden – unten neu anlegen.' : 'Noch keine offenen Projekte.') + '</li>');
  }
  function openPick(){
    pSearch.value = ''; pick.querySelector('[data-pnewt]').value = '';
    pList.innerHTML = '<li class="em">Projekte werden geladen …</li>';
    pick.classList.add('open');
    api('/api/auftraege').then(function(j){ jobs = j.jobs || []; renderPick(); }).catch(function(e){ pList.innerHTML = '<li class="em">' + esc(e.message) + '</li>'; });
    setTimeout(function(){ pSearch.focus(); }, 30);
  }
  var closePick = function(){ pick.classList.remove('open'); };
  form.querySelector('[data-proj]').addEventListener('click', openPick);
  pick.addEventListener('mousedown', function(e){ if (e.target === pick) closePick(); });
  pick.querySelector('[data-pclose]').addEventListener('click', closePick);
  pSearch.addEventListener('input', function(){ pick.querySelector('[data-pnewt]').value = pSearch.value; renderPick(); });
  pList.addEventListener('click', function(e){
    var b = e.target.closest('[data-pid]'); if (!b) return;
    var id = b.dataset.pid; setProject(id, id ? (jobs.find(function(j){ return j.id === id; }) || {}).title : ''); closePick();
  });
  pick.querySelector('[data-pnew]').addEventListener('submit', function(e){
    e.preventDefault();
    var inp = pick.querySelector('[data-pnewt]'), title = inp.value.trim(), btn = this.querySelector('button'); if (!title) { inp.focus(); return; }
    btn.disabled = true;
    api('/api/auftraege', 'POST', {title: title, status: 'anfrage'}).then(function(r){ jobs.push({id: r.id, title: title, status: 'anfrage'}); setProject(r.id, title); closePick(); })
      .catch(function(err){ inp.value = title; inp.placeholder = err.message; }).then(function(){ btn.disabled = false; });
  });

  function alertBox(msg){ var m = dlg.querySelector('[data-meta]'); m.textContent = msg; m.style.color = '#B3261E'; }

  /* Liste */
  function mountList(el, opts){
    opts = opts || {};
    var state = {todos: []};
    function render(){
      var me = ctx.me && ctx.me.uid;
      var list = state.todos.slice();
      if (opts.filter) list = list.filter(opts.filter);
      var shown = opts.limit ? list.slice(0, opts.limit) : list;
      el.innerHTML = '<ul class="td-list">' + (shown.length ? shown.map(function(t){
        var d = dueLabel(t.due), tags = '';
        if (t.assignee && t.assignee !== me) tags += '<span class="td-who">für ' + esc(t.assignee_name || t.assignee) + '</span>';
        if (t.created_by && t.created_by !== t.assignee) tags += '<span class="td-who from">von ' + esc(t.created_by_name || t.created_by) + '</span>';
        if (t.comments) tags += '<span class="td-cm" title="' + t.comments + ' Kommentar' + (t.comments === 1 ? '' : 'e') + '">' + bubble + t.comments + '</span>';
        var sub = [t.job_title || t.contact, t.note ? t.note.replace(/\s+/g, ' ').slice(0, 90) : null].filter(Boolean).join(' · ');
        return '<li><div class="td-row' + (t.status === 'Erledigt' ? ' td-done' : '') + '" data-id="' + esc(t.id) + '">' +
          '<button type="button" class="td-ck" data-ck title="' + (t.status === 'Erledigt' ? 'Wieder öffnen' : 'Erledigt') + '" aria-label="Erledigt">' + ck + '</button>' +
          '<span class="td-t"><b>' + esc(t.title) + (t.status === 'In Arbeit' || t.status === 'Wartet' ? '<span class="td-st">' + esc(t.status) + '</span>' : '') + '</b><small>' + tags + '<span class="tx">' + esc(sub) + '</span></small></span>' +
          '<span class="td-due ' + d.c + '">' + esc(d.t) + '</span>' +
          '<span class="td-p ' + esc(t.priority) + '">' + esc(t.priority) + '</span></div></li>';
      }).join('') : '<li class="td-empty">' + (opts.emptyText || 'Keine offenen Aufgaben.') + '</li>') + '</ul>' +
      (opts.quickAdd === false ? '' : '<form class="td-add"><input placeholder="' + esc(addHint()) + '" aria-label="Neue Aufgabe" maxlength="300"><button type="submit">Hinzufügen</button></form>');
      if (opts.onCount) opts.onCount(list.length, list);
    }
    function scopeUid(){ var s = opts.scope || 'ich'; return s === 'ich' || s === 'vergeben' || s === 'alle' ? null : s; }
    function addHint(){ var u = scopeUid(); return u && u !== (ctx.me && ctx.me.uid) ? 'Neue Aufgabe für ' + nameOf(u) + ' … (Enter)' : 'Neue Aufgabe … (Enter)'; }
    el.addEventListener('click', function(e){
      var row = e.target.closest('.td-row'); if (!row) return;
      var t = state.todos.find(function(x){ return x.id === row.dataset.id; }); if (!t) return;
      if (e.target.closest('[data-ck]')){
        var ns = t.status === 'Erledigt' ? 'Offen' : 'Erledigt';
        t.status = ns; render();
        api('/api/todos/' + encodeURIComponent(t.id), 'PATCH', {status: ns}).then(changed).catch(function(){ load(); });
        return;
      }
      edit(t, {job_id: opts.jobId, focusComments: !!e.target.closest('.td-cm')});
    });
    el.addEventListener('submit', function(e){
      if (!e.target.classList.contains('td-add')) return;
      e.preventDefault();
      var inp = e.target.querySelector('input'), title = inp.value.trim(); if (!title) return;
      inp.value = '';
      var p = {title: title, job_id: opts.jobId || undefined};
      if (scopeUid()) p.assignee = scopeUid();
      api('/api/todos', 'POST', p).then(changed).catch(function(err){ inp.value = title; inp.placeholder = err.message; });
    });
    function query(){
      if (opts.jobId) return '?alle=1&auftrag=' + encodeURIComponent(opts.jobId);
      var s = opts.scope || 'ich', q = [];
      if (s === 'vergeben') q.push('von=ich'); else q.push('fuer=' + encodeURIComponent(s));
      if (opts.all) q.push('alle=1');
      return '?' + q.join('&');
    }
    function load(){
      return ready.then(function(){ return api('/api/todos' + query()); })
        .then(function(j){ state.todos = j.todos || []; render(); })
        .catch(function(){ el.innerHTML = '<div class="td-empty">Aufgaben konnten nicht geladen werden.</div>'; });
    }
    window.addEventListener('hm:changed', load);
    el.innerHTML = '<div class="td-empty">Aufgaben werden geladen …</div>';
    load();
    return { reload: load, render: render, state: state,
      setFilter: function(f){ opts.filter = f; render(); },
      setScope: function(s){ opts.scope = s; el.innerHTML = '<div class="td-empty">Aufgaben werden geladen …</div>'; return load(); } };
  }

  /* Link aus einer Benachrichtigung: ?aufgabe=<id>[&kommentare=1] öffnet die Aufgabe direkt */
  (function(){
    var q = new URLSearchParams(location.search), id = q.get('aufgabe'), focus = q.get('kommentare') === '1';
    if (!id) return;
    var go = function(){
      api('/api/todos/' + encodeURIComponent(id)).then(function(j){ edit(j.todo, {focusComments: focus}); })
        .catch(function(){});
      q.delete('aufgabe'); q.delete('kommentare');
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  })();

  window.HMTodos = { mount: mountList, edit: edit, dueLabel: dueLabel, ready: ready, ctx: ctx };
})();
