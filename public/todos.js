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
    '.td-dlg{position:fixed;inset:0;z-index:1900;background:rgba(16,26,33,.45);display:none;align-items:center;justify-content:center;padding:16px}',
    '.td-dlg.open{display:flex}',
    '.td-box{width:min(620px,100%);max-height:92vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);font:15px/1.5 Manrope,system-ui,sans-serif;color:#1F2A2E;overflow:hidden}',
    '.td-box.wide{width:min(1040px,100%);height:min(720px,92vh)}',
    '.td-h{display:flex;align-items:center;gap:12px;padding:14px 18px 14px 20px;border-bottom:1px solid #ECEFF2}',
    '.td-h .tt{flex:1;min-width:0}',
    '.td-h h3{margin:0;font-size:17px;font-weight:800;color:#1C2B36}',
    '.td-h small{display:block;font-size:12.5px;font-weight:600;color:#8C979E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.td-x{border:0;background:none;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;color:#56636A;cursor:pointer;flex:none}',
    '.td-x:hover{background:#F4F6F8;color:#1C2B36}.td-x svg{width:18px;height:18px}',
    '.td-tabs{display:none;gap:2px;background:#F4F6F8;border-radius:10px;padding:3px}',
    '.td-tabs button{border:0;background:none;border-radius:7px;padding:6px 12px;font:700 13.5px Manrope,sans-serif;color:#56636A;cursor:pointer}',
    '.td-tabs button.on{background:#fff;color:#1C2B36;box-shadow:0 1px 3px rgba(16,26,33,.12)}',
    '.td-cols{flex:1;min-height:0;display:flex}',
    '.td-main{flex:1;min-width:0;display:flex;flex-direction:column}',
    '.td-scroll{overflow:auto;flex:1;min-height:0}',
    '.td-box form.td-form{padding:18px 20px;display:grid;grid-template-columns:1fr 1fr;gap:14px}',
    '.td-box label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:700;color:#56636A}',
    '.td-box label.full{grid-column:1 / -1}',
    '.td-box input,.td-box select,.td-box textarea{font:15px Manrope,sans-serif;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;width:100%}',
    '.td-box textarea{min-height:96px;resize:vertical}',
    '.td-box input:focus,.td-box select:focus,.td-box textarea:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-box input[name=title]{font-size:17px;font-weight:700}',
    '.td-actions{display:flex;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid #ECEFF2;background:#FAFBFC;flex-wrap:wrap}',
    '.td-actions .meta{flex:1;min-width:120px;font-size:12px;color:#8C979E}',
    '.td-btn{border:1px solid #E1E5EA;background:#fff;border-radius:9px;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer;color:#1C2B36}',
    '.td-btn:hover{border-color:#1C2B36}',
    '.td-btn.pri{background:#1C2B36;border-color:#1C2B36;color:#fff}.td-btn.pri:hover{background:#24384A}',
    '.td-btn.del{color:#B3261E;border-color:transparent;background:none;padding:0 10px}.td-btn.del:hover{background:#FBE9E7}',
    /* Kommentare (rechte Spalte) */
    '.td-side{width:400px;flex:none;display:flex;flex-direction:column;background:#F7F9FA;border-left:1px solid #ECEFF2;min-height:0}',
    '.td-side[hidden]{display:none}',
    '.td-side-h{padding:14px 18px 10px;border-bottom:1px solid #ECEFF2}',
    '.td-side-h h4{margin:0;font-size:14px;font-weight:800;color:#1C2B36;display:flex;align-items:center;gap:8px}',
    '.td-side-h h4 span{font-size:12px;font-weight:800;color:#56636A;background:#ECEFF2;border-radius:999px;padding:0 7px}',
    '.td-mem{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;font-size:12.5px;color:#56636A;font-weight:600}',
    '.td-mem[hidden]{display:none}',
    '.td-chip{display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid #E1E5EA;border-radius:999px;padding:1px 4px 1px 9px;font-weight:700;color:#1C2B36}',
    '.td-chip button{border:0;background:none;color:#8C979E;cursor:pointer;font-size:15px;line-height:1;padding:0 4px;border-radius:50%}',
    '.td-chip button:hover{color:#B3261E}',
    '.td-thread{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:14px 18px}',
    '.td-thread .none{color:#8C979E;font-size:13.5px;margin:auto 0;text-align:center;padding:20px 10px}',
    '.td-msg{display:flex;gap:9px;align-items:flex-end;max-width:92%}',
    '.td-msg .av{flex:none;width:28px;height:28px;border-radius:50%;background:#1C2B36;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center}',
    '.td-msg .bub{background:#fff;border:1px solid #E1E5EA;border-radius:12px 12px 12px 4px;padding:8px 12px;font-size:14px;white-space:pre-wrap;word-break:break-word}',
    '.td-msg .hd{display:flex;gap:8px;align-items:baseline;font-size:11.5px;color:#8C979E;margin-bottom:2px}',
    '.td-msg .hd b{color:#1C2B36;font-size:12px}',
    '.td-msg .x{border:0;background:none;color:#8C979E;font-size:11.5px;cursor:pointer;padding:0;margin-left:auto}',
    '.td-msg .x:hover{color:#B3261E}',
    '.td-msg.me{align-self:flex-end;flex-direction:row-reverse}',
    '.td-msg.me .av{background:#A8834A}',
    '.td-msg.me .bub{background:#1C2B36;border-color:#1C2B36;color:#fff;border-radius:12px 12px 4px 12px}',
    '.td-msg.me .hd b{color:#fff}.td-msg.me .hd{color:#B9C2CA}.td-msg.me .x{color:#B9C2CA}',
    '.td-at{font-weight:800;color:#2F5F7A;background:#E7EFF4;border-radius:5px;padding:0 3px}',
    '.td-msg.me .td-at{color:#fff;background:rgba(255,255,255,.18)}',
    '.td-send{position:relative;padding:12px 14px 14px;border-top:1px solid #ECEFF2;background:#fff}',
    '.td-send .row{display:flex;gap:8px;align-items:flex-end}',
    '.td-send textarea{flex:1;min-height:42px;max-height:140px;resize:none;font:15px Manrope,sans-serif;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px}',
    '.td-send textarea:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-send button[type=submit]{flex:none;border:0;border-radius:9px;background:#A8834A;color:#fff;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer}',
    '.td-send button:disabled{opacity:.5;cursor:default}',
    '.td-send .hint{font-size:11.5px;color:#8C979E;margin-top:6px}',
    '.td-send .hint b{color:#56636A}',
    '.td-ment{position:absolute;left:14px;right:14px;bottom:calc(100% - 6px);background:#fff;border:1px solid #E1E5EA;border-radius:12px;box-shadow:0 12px 32px rgba(16,26,33,.18);list-style:none;margin:0;padding:6px;max-height:220px;overflow:auto;z-index:2}',
    '.td-ment[hidden]{display:none}',
    '.td-ment button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:7px 10px;border-radius:8px;font:600 14px Manrope,sans-serif;color:#1F2A2E;cursor:pointer;text-align:left}',
    '.td-ment button.on,.td-ment button:hover{background:#F4EDE1}',
    '.td-ment .av{width:26px;height:26px;border-radius:50%;background:#1C2B36;color:#fff;font-size:10.5px;font-weight:800;display:grid;place-items:center;flex:none}',
    '.td-ment small{color:#8C979E;font-weight:600;margin-left:auto}',
    /* Projekt-Feld + Auswahl */
    '.td-proj{display:flex;align-items:center;justify-content:space-between;gap:8px;font:15px Manrope,sans-serif;font-weight:500;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;cursor:pointer;text-align:left;width:100%}',
    '.td-proj:hover{border-color:#A8834A}.td-proj.none span{color:#8C979E}',
    '.td-proj svg{width:16px;height:16px;flex:none;color:#8C979E}',
    '.td-pick{position:fixed;inset:0;z-index:2000;background:rgba(16,26,33,.42);display:none;align-items:center;justify-content:center;padding:16px}',
    '.td-pick.open{display:flex}',
    '.td-pbox{width:min(500px,100%);max-height:82vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);font:15px/1.4 Manrope,system-ui,sans-serif;color:#1F2A2E;overflow:hidden}',
    '.td-pbox h3{margin:0;padding:14px 18px;border-bottom:1px solid #ECEFF2;font-size:16px;display:flex;justify-content:space-between;align-items:center}',
    '.td-pbox h3 button{border:0;background:none;font-size:22px;line-height:1;color:#8C979E;cursor:pointer;padding:0 4px}',
    '.td-pbox .srch{padding:12px 16px 4px}',
    '.td-pbox input{font:15px Manrope,sans-serif;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;width:100%}',
    '.td-pbox input:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-pnew{display:flex;align-items:center;gap:12px;width:calc(100% - 32px);margin:10px 16px 6px;padding:14px 16px;border:1.5px dashed #C9B48F;border-radius:12px;background:#FBF8F2;color:#8A6A36;font:800 15px Manrope,sans-serif;cursor:pointer;text-align:left}',
    '.td-pnew:hover{background:#F4EDE1;border-color:#A8834A}',
    '.td-pnew i{flex:none;width:34px;height:34px;border-radius:10px;background:#A8834A;color:#fff;display:grid;place-items:center;font-style:normal;font-size:20px;line-height:1}',
    '.td-pnew small{display:block;font-weight:600;color:#56636A;font-size:12.5px}',
    '.td-plist{overflow:auto;flex:1;min-height:0;list-style:none;margin:0;padding:4px 0 8px}',
    '.td-plist button{display:block;width:100%;text-align:left;border:0;background:none;padding:10px 18px;cursor:pointer;font:15px Manrope,sans-serif;color:#1F2A2E}',
    '.td-plist button:hover,.td-plist button.on{background:#F4EDE1}',
    '.td-plist b{display:block;font-weight:700}.td-plist small{display:block;color:#56636A;font-size:12.5px}',
    '.td-plist .em{padding:14px 18px;color:#8C979E;font-size:13.5px}',
    '@media (max-width:860px){.td-box.wide{height:94vh}.td-side{width:auto;flex:1;border-left:0}.td-tabs{display:flex}.td-box.wide[data-tab=details] .td-side{display:none}.td-box.wide[data-tab=cmts] .td-main{display:none}}',
    '@media (max-width:520px){.td-actions{flex-wrap:nowrap;padding:12px 14px}.td-actions .meta{display:none}.td-actions .td-btn{flex:1;padding:0 10px}.td-actions .td-btn.del{flex:none}}',
    '@media (max-width:520px){.td-dlg{padding:0;align-items:flex-end}.td-box,.td-box.wide{border-radius:16px 16px 0 0;max-height:96vh}.td-box form.td-form{grid-template-columns:1fr}.td-msg{max-width:100%}.td-h small{display:none}}'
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

  /* Editor: links Details mit fester Aktionsleiste, rechts Kommentare (auf dem Handy als Reiter) */
  var nrm = function(x){ return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var X_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var dlg = document.createElement('div');
  dlg.className = 'td-dlg';
  dlg.innerHTML = '<div class="td-box" role="dialog" aria-modal="true" aria-labelledby="td-h" data-tab="details">' +
    '<header class="td-h"><div class="tt"><h3 id="td-h">Aufgabe</h3><small data-who></small></div>' +
      '<nav class="td-tabs" data-tabs hidden><button type="button" data-t="details" class="on">Details</button><button type="button" data-t="cmts">Kommentare <span data-cn></span></button></nav>' +
      '<button type="button" class="td-x" data-cancel aria-label="Schließen">' + X_ICON + '</button></header>' +
    '<div class="td-cols"><section class="td-main"><div class="td-scroll"><form class="td-form" novalidate>' +
      '<label class="full">Aufgabe<input name="title" required maxlength="300" placeholder="Was ist zu tun?"></label>' +
      '<label>Für<select name="assignee"></select></label>' +
      '<label>Fällig<input name="due" type="date"></label>' +
      '<label>Priorität<select name="priority">' + PRIO.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
      '<label>Status<select name="status">' + STATUS.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
      '<label class="full">Projekt<input type="hidden" name="job_id"><button type="button" class="td-proj" data-proj><span data-projname>Kein Projekt</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></label>' +
      '<label class="full">Notiz<textarea name="note" maxlength="4000" placeholder="Details, Absprachen …"></textarea></label>' +
      '<button type="submit" hidden></button></form></div>' +
      '<footer class="td-actions"><button type="button" class="td-btn del" data-del>Löschen</button><span class="meta" data-meta></span><button type="button" class="td-btn" data-cancel>Abbrechen</button><button type="button" class="td-btn pri" data-save>Speichern</button></footer>' +
    '</section>' +
    '<aside class="td-side" data-side hidden><div class="td-side-h"><h4>Kommentare <span data-cn2>0</span></h4><div class="td-mem" data-mem hidden></div></div>' +
      '<div class="td-thread" data-thread></div>' +
      '<form class="td-send" data-send><ul class="td-ment" data-ment hidden role="listbox" aria-label="Person erwähnen"></ul><div class="row"><textarea rows="1" placeholder="Kommentar schreiben … @ erwähnt jemanden" maxlength="2000" aria-label="Kommentar"></textarea><button type="submit">Senden</button></div>' +
      '<div class="hint"><b>Enter</b> sendet · <b>Umschalt+Enter</b> neue Zeile · <b>@</b> erwähnt eine Person (sie wird benachrichtigt und sieht die Aufgabe)</div></form></aside>' +
    '</div></div>';
  var mount = function(){ document.body.appendChild(dlg); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  var box = dlg.querySelector('.td-box'), form = dlg.querySelector('.td-form'), side = dlg.querySelector('[data-side]');
  var sendForm = dlg.querySelector('[data-send]'), sendTa = sendForm.querySelector('textarea'), ment = dlg.querySelector('[data-ment]');
  var thread = dlg.querySelector('[data-thread]'), memBox = dlg.querySelector('[data-mem]');
  var cur = null, defaults = {}, poll = null, dirty = false, mentions = {};
  var FIELDS = ['title', 'assignee', 'due', 'priority', 'status', 'job_id', 'note'];

  function fillPeople(sel){
    var me = ctx.me && ctx.me.uid, opts = ctx.people.slice();
    if (sel && !opts.some(function(p){ return p.uid === sel; })) opts.push({uid: sel, name: nameOf(sel)});
    form.elements.assignee.innerHTML = opts.map(function(p){ return '<option value="' + esc(p.uid) + '">' + esc(p.name) + (p.uid === me ? ' (ich)' : '') + '</option>'; }).join('');
  }
  function setTab(t){
    box.dataset.tab = t;
    dlg.querySelectorAll('[data-tabs] button').forEach(function(b){ b.classList.toggle('on', b.dataset.t === t); });
  }
  dlg.querySelector('[data-tabs]').addEventListener('click', function(e){ var b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); });
  /* @Name im Kommentar hervorheben (Text ist schon maskiert) */
  function withMentions(html){
    ctx.people.slice().sort(function(a, b){ return b.name.length - a.name.length; }).forEach(function(p){
      var n = esc('@' + p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      html = html.replace(new RegExp(n + '(?![\\p{L}\\d])', 'giu'), function(m){ return '<span class="td-at">' + m + '</span>'; });
    });
    return html;
  }
  function renderThread(list, members){
    var me = ctx.me && ctx.me.uid;
    thread.innerHTML = list.length ? list.map(function(c){
      var mine = c.author === me;
      return '<div class="td-msg' + (mine ? ' me' : '') + '"><span class="av" title="' + esc(c.author_name) + '">' + esc(initials(c.author_name)) + '</span><div class="bub"><div class="hd"><b>' + esc(c.author_name) + '</b><span>' + esc(when(c.created_at)) + '</span>' +
        (mine ? '<button type="button" class="x" data-cdel="' + esc(c.id) + '" title="Kommentar löschen">löschen</button>' : '') + '</div>' + withMentions(esc(c.text)) + '</div></div>';
    }).join('') : '<div class="none">Noch keine Kommentare.<br>Schreibt hier Rückfragen oder Absprachen – mit @Name holst du jemanden dazu.</div>';
    dlg.querySelector('[data-cn]').textContent = list.length ? String(list.length) : '';
    dlg.querySelector('[data-cn2]').textContent = String(list.length);
    members = members || [];
    memBox.hidden = !members.length;
    memBox.innerHTML = members.length ? 'Beteiligt: ' + members.map(function(m){ return '<span class="td-chip">' + esc(m.name) + '<button type="button" data-mdel="' + esc(m.uid) + '" title="' + esc(m.name) + ' entfernen" aria-label="' + esc(m.name) + ' entfernen">×</button></span>'; }).join('') : '';
  }
  function loadThread(scroll){
    if (!cur) return;
    var id = cur.id;
    return api('/api/todos/' + encodeURIComponent(id) + '/kommentare').then(function(j){
      if (!cur || cur.id !== id) return;
      var atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
      renderThread(j.kommentare || [], j.beteiligte || []);
      if (scroll || atBottom) thread.scrollTop = thread.scrollHeight;
    }).catch(function(){});
  }
  function edit(t, def){
    ready.then(function(){
      cur = t; defaults = def || {}; dirty = false; mentions = {};
      var me = ctx.me && ctx.me.uid;
      var v = t || Object.assign({title:'', due:'', priority:'Mittel', status:'Offen', note:'', assignee: me}, defaults);
      fillPeople(v.assignee || me);
      FIELDS.forEach(function(k){ form.elements[k].value = v[k] || (k === 'assignee' ? me : ''); });
      setProject(v.job_id || '', v.job_title || '');
      dlg.querySelector('#td-h').textContent = t ? 'Aufgabe' : 'Neue Aufgabe';
      var who = '';
      if (t){
        var from = t.created_by_name || t.created_by, to = t.assignee_name || t.assignee;
        who = (from && to && from !== to ? 'von ' + from + ' für ' + to : to ? 'für ' + to : '') + ' · erstellt ' + new Date(t.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('de-DE');
      }
      dlg.querySelector('[data-who]').textContent = who;
      dlg.querySelector('[data-del]').hidden = !t;
      var meta = dlg.querySelector('[data-meta]'); meta.style.color = '';
      meta.textContent = t && t.updated_by ? 'Zuletzt geändert von ' + t.updated_by : '';
      dlg.querySelector('[data-save]').textContent = t ? 'Speichern' : 'Aufgabe anlegen';
      box.classList.toggle('wide', !!t); side.hidden = !t; dlg.querySelector('[data-tabs]').hidden = !t;
      setTab(t && def && def.focusComments ? 'cmts' : 'details');
      sendTa.value = ''; sendTa.style.height = ''; ment.hidden = true;
      thread.innerHTML = '<div class="none">Kommentare werden geladen …</div>';
      dlg.classList.add('open');
      form.parentElement.scrollTop = 0;
      if (t){
        loadThread(true);
        clearInterval(poll); poll = setInterval(function(){ if (document.visibilityState === 'visible') loadThread(false); }, 15000);
      }
      setTimeout(function(){ (t && def && def.focusComments ? sendTa : form.elements.title).focus(); }, 30);
    });
  }
  var closeDlg = function(){
    dlg.classList.remove('open'); clearInterval(poll); ment.hidden = true;
    if (dirty) changed();
    cur = null;
  };
  dlg.addEventListener('mousedown', function(e){ if (e.target === dlg) closeDlg(); });
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape' || document.querySelector('.ui-back')) return;
    if (!ment.hidden){ e.stopImmediatePropagation(); ment.hidden = true; return; }
    if (pick.classList.contains('open')){ e.stopImmediatePropagation(); closePick(); } else if (dlg.classList.contains('open')) closeDlg();
  }, true);
  dlg.querySelectorAll('[data-cancel]').forEach(function(b){ b.addEventListener('click', closeDlg); });
  dlg.querySelector('[data-del]').addEventListener('click', function(){
    if (!cur) return;
    var b = this;
    if (!b.dataset.sure){ b.dataset.sure = '1'; b.textContent = 'Wirklich löschen?'; setTimeout(function(){ delete b.dataset.sure; b.textContent = 'Löschen'; }, 3000); return; }
    api('/api/todos/' + encodeURIComponent(cur.id), 'DELETE').then(function(){ dirty = true; closeDlg(); }).catch(function(e){ alertBox(e.message); });
  });
  function save(){
    var p = {};
    FIELDS.forEach(function(k){ p[k] = form.elements[k].value; });
    if (!p.title.trim()){ alertBox('Bitte einen Titel eingeben.'); setTab('details'); form.elements.title.focus(); return; }
    var btn = dlg.querySelector('[data-save]'); btn.disabled = true;
    (cur ? api('/api/todos/' + encodeURIComponent(cur.id), 'PATCH', p) : api('/api/todos', 'POST', p))
      .then(function(){ dirty = true; closeDlg(); }).catch(function(e){ alertBox(e.message); }).then(function(){ btn.disabled = false; });
  }
  form.addEventListener('submit', function(e){ e.preventDefault(); save(); });
  dlg.querySelector('[data-save]').addEventListener('click', save);

  /* Kommentar schreiben, mit @-Erwähnung */
  var mIdx = 0, mHits = [], mStart = -1;
  function mentionQuery(){
    var pos = sendTa.selectionStart, before = sendTa.value.slice(0, pos);
    var m = before.match(/(^|\s)@([^\s@]{0,30})$/);
    if (!m) return null;
    return {start: pos - m[2].length - 1, q: m[2]};
  }
  function renderMent(){
    var me = ctx.me && ctx.me.uid;
    ment.innerHTML = mHits.map(function(p, i){ return '<li><button type="button" data-mu="' + esc(p.uid) + '"' + (i === mIdx ? ' class="on"' : '') + ' role="option"><span class="av">' + esc(initials(p.name)) + '</span>' + esc(p.name) + (p.uid === me ? '<small>ich</small>' : '') + '</button></li>'; }).join('');
    ment.hidden = !mHits.length;
  }
  function updateMent(){
    var mq = mentionQuery();
    if (!mq){ ment.hidden = true; mStart = -1; return; }
    var q = nrm(mq.q);
    mHits = ctx.people.filter(function(p){ return !q || nrm(p.name).split(/\s+/).some(function(w){ return w.indexOf(q) === 0; }) || nrm(p.name).indexOf(q) === 0; }).slice(0, 8);
    mStart = mq.start; mIdx = 0; renderMent();
  }
  function pickMention(p){
    var pos = sendTa.selectionStart, txt = sendTa.value;
    var ins = '@' + p.name + ' ';
    sendTa.value = txt.slice(0, mStart) + ins + txt.slice(pos);
    var c = mStart + ins.length; sendTa.setSelectionRange(c, c);
    mentions[p.uid] = p.name; ment.hidden = true; mStart = -1; sendTa.focus();
    sendTa.dispatchEvent(new Event('input'));
  }
  sendTa.addEventListener('input', function(){ sendTa.style.height = 'auto'; sendTa.style.height = Math.min(140, sendTa.scrollHeight) + 'px'; updateMent(); });
  sendTa.addEventListener('click', updateMent);
  sendTa.addEventListener('blur', function(){ setTimeout(function(){ ment.hidden = true; }, 150); });
  sendTa.addEventListener('keydown', function(e){
    if (!ment.hidden && mHits.length){
      if (e.key === 'ArrowDown'){ e.preventDefault(); mIdx = (mIdx + 1) % mHits.length; renderMent(); return; }
      if (e.key === 'ArrowUp'){ e.preventDefault(); mIdx = (mIdx - 1 + mHits.length) % mHits.length; renderMent(); return; }
      if (e.key === 'Enter' || e.key === 'Tab'){ e.preventDefault(); pickMention(mHits[mIdx]); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); sendForm.requestSubmit(); }
  });
  ment.addEventListener('mousedown', function(e){ e.preventDefault(); });
  ment.addEventListener('click', function(e){ var b = e.target.closest('[data-mu]'); if (!b) return; var p = ctx.people.find(function(x){ return x.uid === b.dataset.mu; }); if (p) pickMention(p); });
  sendForm.addEventListener('submit', function(e){
    e.preventDefault();
    var text = sendTa.value.trim(); if (!text || !cur) return;
    /* Auch per Hand getippte @Namen zählen, wenn sie zu einer Person passen */
    var low = text.toLocaleLowerCase('de-DE');
    ctx.people.forEach(function(p){ if (low.indexOf('@' + p.name.toLocaleLowerCase('de-DE')) >= 0) mentions[p.uid] = p.name; });
    var uids = Object.keys(mentions).filter(function(u){ return low.indexOf('@' + mentions[u].toLocaleLowerCase('de-DE')) >= 0; });
    var btn = sendForm.querySelector('button[type=submit]'); btn.disabled = true;
    api('/api/todos/' + encodeURIComponent(cur.id) + '/kommentare', 'POST', {text: text, mentions: uids})
      .then(function(r){ sendTa.value = ''; sendTa.style.height = ''; mentions = {}; dirty = true; if (r.erwaehnt && r.erwaehnt.length) alertBox(r.erwaehnt.join(', ') + ' benachrichtigt', true); return loadThread(true); })
      .catch(function(err){ alertBox(err.message); })
      .then(function(){ btn.disabled = false; sendTa.focus(); });
  });
  thread.addEventListener('click', function(e){
    var x = e.target.closest('[data-cdel]'); if (!x) return;
    api('/api/kommentare/' + encodeURIComponent(x.dataset.cdel), 'DELETE').then(function(){ dirty = true; loadThread(false); }).catch(function(err){ alertBox(err.message); });
  });
  memBox.addEventListener('click', function(e){
    var b = e.target.closest('[data-mdel]'); if (!b || !cur) return;
    api('/api/todos/' + encodeURIComponent(cur.id) + '/beteiligte/' + encodeURIComponent(b.dataset.mdel), 'DELETE').then(function(){ dirty = true; loadThread(false); }).catch(function(err){ alertBox(err.message); });
  });

  /* Projekt-Auswahl: offene Projekte + großes Feld „Neues Projekt anlegen“ (öffnet das komplette Formular) */
  var COLL = {anfrage:'Anfrage', besichtigung:'Besichtigung', angebot:'Angebot', arbeit:'In Arbeit', abrechnung:'Abrechnung', erledigt:'Erledigt'};
  var pick = document.createElement('div');
  pick.className = 'td-pick';
  pick.innerHTML = '<div class="td-pbox" role="dialog" aria-modal="true" aria-label="Projekt wählen"><h3>Projekt wählen<button type="button" data-pclose aria-label="Schließen">×</button></h3>' +
    '<div class="srch"><input type="search" data-psearch placeholder="Projekt suchen …" aria-label="Projekt suchen"></div>' +
    '<button type="button" class="td-pnew" data-pnew><i>+</i><span>Neues Projekt anlegen<small>Titel, Kunde, Adresse und Zeitraum eintragen</small></span></button>' +
    '<ul class="td-plist" data-plist></ul></div>';
  var mountPick = function(){ document.body.appendChild(pick); };
  if (document.body) mountPick(); else document.addEventListener('DOMContentLoaded', mountPick);
  var jobs = [], pSearch = pick.querySelector('[data-psearch]'), pList = pick.querySelector('[data-plist]');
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
      }).join('') : '<li class="em">' + (w.length ? 'Kein offenes Projekt gefunden – oben neu anlegen.' : 'Noch keine offenen Projekte.') + '</li>');
  }
  function openPick(){
    pSearch.value = '';
    pList.innerHTML = '<li class="em">Projekte werden geladen …</li>';
    pick.classList.add('open');
    api('/api/auftraege').then(function(j){ jobs = j.jobs || []; renderPick(); }).catch(function(e){ pList.innerHTML = '<li class="em">' + esc(e.message) + '</li>'; });
    setTimeout(function(){ pSearch.focus(); }, 30);
  }
  var closePick = function(){ pick.classList.remove('open'); };
  form.querySelector('[data-proj]').addEventListener('click', openPick);
  pick.addEventListener('mousedown', function(e){ if (e.target === pick) closePick(); });
  pick.querySelector('[data-pclose]').addEventListener('click', closePick);
  pSearch.addEventListener('input', renderPick);
  pList.addEventListener('click', function(e){
    var b = e.target.closest('[data-pid]'); if (!b) return;
    var id = b.dataset.pid; setProject(id, id ? (jobs.find(function(j){ return j.id === id; }) || {}).title : ''); closePick();
  });
  pick.querySelector('[data-pnew]').addEventListener('click', function(){
    var title = pSearch.value.trim();
    closePick();
    if (!window.HMProject){ alertBox('Einen Moment – das Formular lädt noch.'); return; }
    window.HMProject.create({title: title}).then(function(r){ if (r){ jobs.push(r); setProject(r.id, r.title); } });
  });

  function alertBox(msg, ok){ var m = dlg.querySelector('[data-meta]'); m.textContent = msg; m.style.color = ok ? '#2F6B4F' : '#B3261E'; }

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
        if (t.beteiligt) tags += '<span class="td-who" style="background:#E7EFF4;color:#2F5F7A">@ erwähnt</span>';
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
