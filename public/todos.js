/* HM Hub · Aufgabenliste (für Übersicht, Aufgaben-Seite und Aufträge).
   HMTodos.mount(element, {limit, jobId, compact}) zeigt die Liste; HMTodos.edit(todo|null, defaults) öffnet den Editor. */
(function(){
  if (window.HMTodos) return;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var STATUS = ['Offen', 'In Arbeit', 'Wartet', 'Erledigt'], PRIO = ['Hoch', 'Mittel', 'Niedrig'], SOURCES = ['Manuell', 'E-Mail', 'Kalender', 'Anruf', 'Assistent'];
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
    '.td-t small{display:block;color:#56636A;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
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
    '.td-box{width:min(560px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);font:15px/1.5 Manrope,system-ui,sans-serif;color:#1F2A2E}',
    '.td-box h3{margin:0;padding:16px 20px;border-bottom:1px solid #ECEFF2;font-size:17px}',
    '.td-box form{padding:16px 20px;display:grid;grid-template-columns:1fr 1fr;gap:12px}',
    '.td-box label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:700;color:#56636A}',
    '.td-box label.full{grid-column:1 / -1}',
    '.td-box input,.td-box select,.td-box textarea{font:15px Manrope,sans-serif;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;width:100%}',
    '.td-box textarea{min-height:90px;resize:vertical}',
    '.td-box input:focus,.td-box select:focus,.td-box textarea:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.td-foot{grid-column:1 / -1;display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:4px}',
    '.td-foot .meta{font-size:12px;color:#8C979E}',
    '.td-btn{border:1px solid #E1E5EA;background:#fff;border-radius:9px;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer;color:#1C2B36}',
    '.td-btn.pri{background:#1C2B36;border-color:#1C2B36;color:#fff}',
    '.td-btn.del{color:#B3261E;border-color:transparent}',
    '@media (max-width:520px){.td-box form{grid-template-columns:1fr}}'
  ].join('\n');
  document.head.appendChild(css);

  function api(path, method, payload){
    return fetch(path, {method: method || 'GET', credentials:'same-origin', headers:{'content-type':'application/json'}, body: payload ? JSON.stringify(payload) : undefined})
      .then(function(r){ if (r.status === 401){ location.replace('/login'); throw new Error('Nicht angemeldet'); } return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status); return j; }); });
  }
  var changed = function(){ window.dispatchEvent(new CustomEvent('hm:changed')); };
  var ck = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4 10-10"/></svg>';

  /* Editor */
  var dlg = document.createElement('div');
  dlg.className = 'td-dlg';
  dlg.innerHTML = '<div class="td-box" role="dialog" aria-modal="true" aria-labelledby="td-h"><h3 id="td-h">Aufgabe</h3><form>' +
    '<label class="full">Aufgabe<input name="title" required maxlength="300"></label>' +
    '<label>Fällig<input name="due" type="date"></label>' +
    '<label>Priorität<select name="priority">' + PRIO.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
    '<label>Status<select name="status">' + STATUS.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
    '<label>Quelle<select name="source">' + SOURCES.map(function(p){ return '<option>' + p + '</option>'; }).join('') + '</select></label>' +
    '<label class="full">Kunde / Kontakt<input name="contact" maxlength="200"></label>' +
    '<label class="full">Notiz<textarea name="note" maxlength="4000"></textarea></label>' +
    '<div class="td-foot"><button type="button" class="td-btn del" data-del>Löschen</button><span class="meta" data-meta></span><span style="display:flex;gap:8px"><button type="button" class="td-btn" data-cancel>Abbrechen</button><button class="td-btn pri" type="submit">Speichern</button></span></div>' +
    '</form></div>';
  var mount = function(){ document.body.appendChild(dlg); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  var form = dlg.querySelector('form'), cur = null, defaults = {};
  function edit(t, def){
    cur = t; defaults = def || {};
    var v = t || Object.assign({title:'', due:'', priority:'Mittel', status:'Offen', source:'Manuell', contact:'', note:''}, defaults);
    ['title', 'due', 'priority', 'status', 'source', 'contact', 'note'].forEach(function(k){ form.elements[k].value = v[k] || (k === 'source' ? 'Manuell' : ''); });
    dlg.querySelector('#td-h').textContent = t ? 'Aufgabe bearbeiten' : 'Neue Aufgabe';
    dlg.querySelector('[data-del]').hidden = !t;
    dlg.querySelector('[data-meta]').textContent = t ? 'Erstellt ' + new Date(t.created_at + 'Z').toLocaleDateString('de-DE') + (t.updated_by ? ' · zuletzt ' + t.updated_by : '') : '';
    dlg.classList.add('open');
    setTimeout(function(){ form.elements.title.focus(); }, 30);
  }
  var closeDlg = function(){ dlg.classList.remove('open'); };
  dlg.addEventListener('mousedown', function(e){ if (e.target === dlg) closeDlg(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && dlg.classList.contains('open')) closeDlg(); });
  dlg.querySelector('[data-cancel]').addEventListener('click', closeDlg);
  dlg.querySelector('[data-del]').addEventListener('click', function(){
    if (!cur) return;
    api('/api/todos/' + encodeURIComponent(cur.id), 'DELETE').then(function(){ closeDlg(); changed(); }).catch(function(e){ alertBox(e.message); });
  });
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var p = {};
    ['title', 'due', 'priority', 'status', 'source', 'contact', 'note'].forEach(function(k){ p[k] = form.elements[k].value; });
    if (!cur && defaults.job_id) p.job_id = defaults.job_id;
    (cur ? api('/api/todos/' + encodeURIComponent(cur.id), 'PATCH', p) : api('/api/todos', 'POST', p))
      .then(function(){ closeDlg(); changed(); }).catch(function(e){ alertBox(e.message); });
  });
  function alertBox(msg){ var m = dlg.querySelector('[data-meta]'); m.textContent = msg; m.style.color = '#B3261E'; }

  /* Liste */
  function mountList(el, opts){
    opts = opts || {};
    var state = {todos: []};
    function render(){
      var list = state.todos.slice();
      if (opts.filter) list = list.filter(opts.filter);
      var shown = opts.limit ? list.slice(0, opts.limit) : list;
      el.innerHTML = '<ul class="td-list">' + (shown.length ? shown.map(function(t){
        var d = dueLabel(t.due), sub = [t.contact, t.status !== 'Offen' && t.status !== 'Erledigt' ? null : null, t.note ? t.note.replace(/\s+/g, ' ').slice(0, 90) : null].filter(Boolean).join(' · ');
        return '<li><div class="td-row' + (t.status === 'Erledigt' ? ' td-done' : '') + '" data-id="' + esc(t.id) + '">' +
          '<button type="button" class="td-ck" data-ck title="' + (t.status === 'Erledigt' ? 'Wieder öffnen' : 'Erledigt') + '" aria-label="Erledigt">' + ck + '</button>' +
          '<span class="td-t"><b>' + esc(t.title) + (t.status === 'In Arbeit' || t.status === 'Wartet' ? '<span class="td-st">' + esc(t.status) + '</span>' : '') + '</b><small>' + esc(sub || t.source) + '</small></span>' +
          '<span class="td-due ' + d.c + '">' + esc(d.t) + '</span>' +
          '<span class="td-p ' + esc(t.priority) + '">' + esc(t.priority) + '</span></div></li>';
      }).join('') : '<li class="td-empty">' + (opts.emptyText || 'Keine offenen Aufgaben.') + '</li>') + '</ul>' +
      (opts.quickAdd === false ? '' : '<form class="td-add"><input placeholder="Neue Aufgabe … (Enter)" aria-label="Neue Aufgabe" maxlength="300"><button type="submit">Hinzufügen</button></form>');
      if (opts.onCount) opts.onCount(list.length, list);
    }
    el.addEventListener('click', function(e){
      var row = e.target.closest('.td-row'); if (!row) return;
      var t = state.todos.find(function(x){ return x.id === row.dataset.id; }); if (!t) return;
      if (e.target.closest('[data-ck]')){
        var ns = t.status === 'Erledigt' ? 'Offen' : 'Erledigt';
        t.status = ns; render();
        api('/api/todos/' + encodeURIComponent(t.id), 'PATCH', {status: ns}).then(changed).catch(function(){ load(); });
        return;
      }
      edit(t, {job_id: opts.jobId});
    });
    el.addEventListener('submit', function(e){
      if (!e.target.classList.contains('td-add')) return;
      e.preventDefault();
      var inp = e.target.querySelector('input'), title = inp.value.trim(); if (!title) return;
      inp.value = '';
      api('/api/todos', 'POST', {title: title, source: 'Manuell', job_id: opts.jobId || undefined}).then(changed).catch(function(err){ inp.value = title; inp.placeholder = err.message; });
    });
    function load(){
      return api('/api/todos' + (opts.jobId ? '?alle=1&auftrag=' + encodeURIComponent(opts.jobId) : opts.all ? '?alle=1' : ''))
        .then(function(j){ state.todos = j.todos || []; render(); })
        .catch(function(){ el.innerHTML = '<div class="td-empty">Aufgaben konnten nicht geladen werden.</div>'; });
    }
    window.addEventListener('hm:changed', load);
    el.innerHTML = '<div class="td-empty">Aufgaben werden geladen …</div>';
    load();
    return { reload: load, render: render, state: state, setFilter: function(f){ opts.filter = f; render(); } };
  }

  window.HMTodos = { mount: mountList, edit: edit, dueLabel: dueLabel };
})();
