/* HM Hub · gemeinsame Pop-ups (wird von hub.js auf jeder Seite geladen)
   HMUI.modal({title, width, body, foot})         → einfaches Fenster
   HMKunden.pick({selectedId})                    → Kunde wählen / neu anlegen. Promise: Kunde | null (keiner) | undefined (abgebrochen)
   HMKunden.edit(kunde|null)                      → Kunde anlegen/bearbeiten. Promise: Kunde | undefined
   HMProject.open(id)                             → Projekt-Vorschau mit „Projekt öffnen“
   HMProject.create(vorgaben)                     → Formular für ein neues Projekt. Promise: {id, title} | undefined */
(function(){
  if (window.HMUI) return;
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var nrm = function(x){ return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  var eur = function(n){ return (Number(n) || 0).toLocaleString('de-DE', {style:'currency', currency:'EUR'}); };
  var dmy = function(s){ return s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : ''; };
  function api(path, method, payload){
    return fetch(path, {method: method || 'GET', credentials:'same-origin', headers:{'content-type':'application/json'}, body: payload ? JSON.stringify(payload) : undefined})
      .then(function(r){ if (r.status === 401){ location.replace('/login'); throw new Error('Nicht angemeldet'); } return r.json().then(function(j){ if (!r.ok){ var e = new Error(j.error || 'Fehler ' + r.status); e.data = j; e.status = r.status; throw e; } return j; }); });
  }
  var STATUS = {anfrage:['Anfrage','#A8834A'], besichtigung:['Besichtigung','#2F5F7A'], angebot:['Angebot','#6B5B95'], arbeit:['In Arbeit','#1C2B36'], abrechnung:['Abrechnung','#B3261E'], erledigt:['Erledigt','#2F6B4F']};
  var KSTATUS = {aktiv:['Aktiv','#2F6B4F','#E6F0EA'], interessent:['Interessent','#8A6A36','#F4EDE1'], ehemalig:['Ehemalig','#56636A','#ECEFF2'], kontakt:['Kontakt','#2F5F7A','#E7EFF4']};
  var ic = {
    x:'<path d="M6 6l12 12M18 6L6 18"/>', plus:'<path d="M12 5v14M5 12h14"/>', user:'<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/>',
    pin:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', cal:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    back:'<path d="M15 6l-6 6 6 6"/>', chev:'<path d="M6 9l6 6 6-6"/>', arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  var svg = function(k){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ic[k] + '</svg>'; };

  var css = document.createElement('style');
  css.textContent = [
    '.ui-back{position:fixed;inset:0;background:rgba(16,26,33,.45);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.5 Manrope,system-ui,sans-serif;color:#1F2A2E;animation:ui-fade .12s ease}',
    '@keyframes ui-fade{from{opacity:0}to{opacity:1}}',
    '.ui-box{width:min(var(--w,560px),100%);max-height:92vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(16,26,33,.35);overflow:hidden}',
    '.ui-h{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #ECEFF2}',
    '.ui-h h3{margin:0;font-size:17px;font-weight:800;flex:1;min-width:0;color:#1C2B36;text-transform:none;letter-spacing:0;display:block}',
    '.ui-ib{border:0;background:none;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;color:#56636A;cursor:pointer;flex:none}',
    '.ui-ib:hover{background:#F4F6F8;color:#1C2B36}.ui-ib svg{width:18px;height:18px}',
    '.ui-b{overflow:auto;flex:1;min-height:0;padding:16px 18px}',
    '.ui-f{display:flex;gap:8px;justify-content:flex-end;align-items:center;padding:12px 18px;border-top:1px solid #ECEFF2;background:#FAFBFC;flex-wrap:wrap}',
    '.ui-f .sp{flex:1}',
    '.ui-f[hidden]{display:none}',
    '.ui-btn{border:1px solid #E1E5EA;background:#fff;border-radius:9px;min-height:42px;padding:0 16px;font:700 14px Manrope,sans-serif;cursor:pointer;color:#1C2B36;display:inline-flex;align-items:center;gap:7px;text-decoration:none}',
    '.ui-btn:hover{border-color:#1C2B36}.ui-btn svg{width:16px;height:16px}',
    '.ui-btn.pri{background:#1C2B36;border-color:#1C2B36;color:#fff}.ui-btn.pri:hover{background:#24384A}',
    '.ui-btn.acc{background:#A8834A;border-color:#A8834A;color:#fff}',
    '.ui-btn:disabled{opacity:.55;cursor:default}',
    '.ui-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
    '.ui-grid label{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:700;color:#56636A}',
    '.ui-grid .full{grid-column:1 / -1}',
    '.ui-grid input,.ui-grid select,.ui-grid textarea{font:15px Manrope,sans-serif;color:#1F2A2E;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;background:#fff;width:100%}',
    '.ui-grid textarea{min-height:76px;resize:vertical}',
    '.ui-grid input:focus,.ui-grid select:focus,.ui-grid textarea:focus,.ui-search:focus{outline:none;border-color:#A8834A;box-shadow:0 0 0 3px rgba(168,131,74,.15)}',
    '.ui-req{color:#B3261E}',
    '.ui-err{color:#B3261E;font-size:13.5px;margin-top:10px}',
    '.ui-search{font:15px Manrope,sans-serif;border:1px solid #E1E5EA;border-radius:9px;padding:9px 11px;min-height:42px;width:100%}',
    '.ui-list{list-style:none;margin:10px -18px 0;padding:0}',
    '.ui-list button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;background:none;padding:10px 18px;cursor:pointer;font:15px Manrope,sans-serif;color:#1F2A2E}',
    '.ui-list button:hover,.ui-list button.on{background:#F4EDE1}',
    '.ui-list .t{flex:1;min-width:0}.ui-list b{display:block;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ui-list small{display:block;color:#56636A;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ui-list .em{padding:14px 18px;color:#8C979E;font-size:13.5px}',
    '.ui-av{flex:none;width:34px;height:34px;border-radius:50%;background:#EEF1F4;color:#1C2B36;font-weight:800;font-size:12.5px;display:grid;place-items:center}',
    '.ui-pill{flex:none;font-size:11.5px;font-weight:800;border-radius:999px;padding:2px 9px;white-space:nowrap}',
    '.ui-new{display:flex;align-items:center;gap:12px;width:100%;margin-top:12px;padding:14px 16px;border:1.5px dashed #C9B48F;border-radius:12px;background:#FBF8F2;color:#8A6A36;font:800 15px Manrope,sans-serif;cursor:pointer;text-align:left}',
    '.ui-new:hover{background:#F4EDE1;border-color:#A8834A}',
    '.ui-new i{flex:none;width:34px;height:34px;border-radius:10px;background:#A8834A;color:#fff;display:grid;place-items:center}.ui-new i svg{width:18px;height:18px}',
    '.ui-new small{display:block;font-weight:600;color:#56636A;font-size:12.5px}',
    '.ui-sel{display:flex;align-items:center;gap:10px;width:100%;border:1px solid #E1E5EA;border-radius:9px;padding:8px 11px;min-height:42px;background:#fff;cursor:pointer;font:15px Manrope,sans-serif;color:#1F2A2E;text-align:left}',
    '.ui-sel:hover{border-color:#A8834A}.ui-sel .t{flex:1;min-width:0}.ui-sel .t small{display:block;color:#56636A;font-size:12.5px;font-weight:500}',
    '.ui-sel.none .t{color:#8C979E}.ui-sel svg{width:16px;height:16px;flex:none;color:#8C979E}',
    /* Projekt-Vorschau */
    '.pv-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}',
    '.pv-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:14px}',
    '.pv-facts div{background:#F7F9FA;border-radius:10px;padding:9px 12px}.pv-facts small{display:block;font-size:12px;color:#56636A;font-weight:700}.pv-facts b{font-size:16px;color:#1C2B36}',
    '.pv-row{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid #F0F2F4;font-size:14.5px}',
    '.pv-row:first-of-type{border-top:0}.pv-row svg{width:17px;height:17px;color:#8C979E;flex:none;margin-top:2px}.pv-row a{color:#2F5F7A;font-weight:700;text-decoration:none}',
    '.pv-h{font-size:12.5px;font-weight:800;color:#56636A;text-transform:uppercase;letter-spacing:.04em;margin:16px 0 6px}',
    '.pv-notes{white-space:pre-wrap;font-size:14px;color:#1F2A2E;background:#F7F9FA;border-radius:10px;padding:10px 12px;max-height:160px;overflow:auto}',
    '.pv-todo{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:6px 0;border-top:1px solid #F0F2F4}.pv-todo:first-child{border-top:0}.pv-todo small{color:#56636A;white-space:nowrap}',
    '@media (max-width:560px){.ui-grid{grid-template-columns:1fr}.ui-back{padding:0;align-items:flex-end}.ui-box{max-height:94vh;border-radius:16px 16px 0 0}}'
  ].join('\n');
  document.head.appendChild(css);

  /* Fenster-Grundgerüst; Fenster stapeln sich (z-index steigt) */
  var depth = 0;
  function modal(o){
    var back = document.createElement('div');
    back.className = 'ui-back'; back.style.zIndex = String(2100 + (++depth) * 10);
    back.innerHTML = '<div class="ui-box" role="dialog" aria-modal="true" style="--w:' + (o.width || 560) + 'px"><div class="ui-h">' + (o.back ? '<button type="button" class="ui-ib" data-uback aria-label="Zurück">' + svg('back') + '</button>' : '') +
      '<h3>' + esc(o.title || '') + '</h3><button type="button" class="ui-ib" data-uclose aria-label="Schließen">' + svg('x') + '</button></div><div class="ui-b"></div>' + (o.foot === false ? '' : '<div class="ui-f"></div>') + '</div>';
    document.body.appendChild(back);
    var prevFocus = document.activeElement, closed = false;
    var m = {
      el: back, body: back.querySelector('.ui-b'), foot: back.querySelector('.ui-f'), head: back.querySelector('.ui-h h3'),
      q: function(s){ return back.querySelector(s); },
      close: function(val){ if (closed) return; closed = true; depth--; back.remove(); document.removeEventListener('keydown', onKey, true); if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch(e){} if (o.onClose) o.onClose(val); },
      setTitle: function(t){ m.head.textContent = t; }
    };
    if (o.body) m.body.innerHTML = o.body;
    if (o.foot && m.foot) m.foot.innerHTML = o.foot;
    function onKey(e){ if (e.key === 'Escape' && back.style.zIndex === String(2100 + depth * 10)){ e.stopImmediatePropagation(); e.preventDefault(); m.close(); } }
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('mousedown', function(e){ if (e.target === back) m.close(); });
    back.querySelector('[data-uclose]').addEventListener('click', function(){ m.close(); });
    if (o.back) back.querySelector('[data-uback]').addEventListener('click', o.back);
    return m;
  }

  /* ───────── Kunden ───────── */
  var initials = function(n){ var w = String(n || '?').replace(/^(herr|frau|familie)\s+/i, '').trim().split(/\s+/).filter(function(x){ return /^[\p{L}\d]/u.test(x); }); return (w.length ? w : ['?']).map(function(x){ return x[0]; }).slice(0, 2).join('').toUpperCase(); };
  function pill(st){ var s = KSTATUS[st] || KSTATUS.kontakt; return '<span class="ui-pill" style="color:' + s[1] + ';background:' + s[2] + '">' + s[0] + '</span>'; }
  /* Kunde: Unternehmen und/oder Person. Angezeigt wird das Unternehmen, sonst der volle Name. */
  var FIELDS_K = ['company', 'salutation', 'person', 'phone', 'email', 'address', 'notes'];
  function customerFormHtml(k){
    k = k || {};
    var v = function(f){ return esc(k[f] || ''); }, sal = k.salutation || '';
    return '<form class="ui-grid" data-kform novalidate>' +
      '<label class="full"><span>Unternehmen</span><input name="company" maxlength="300" placeholder="leer lassen bei Privatkunden" value="' + v('company') + '"></label>' +
      '<label><span>Anrede</span><select name="salutation"><option value=""' + (sal ? '' : ' selected') + '>–</option><option' + (sal === 'Herr' ? ' selected' : '') + '>Herr</option><option' + (sal === 'Frau' ? ' selected' : '') + '>Frau</option></select></label>' +
      '<label><span>Vor- und Nachname</span><input name="person" maxlength="300" placeholder="bei Firmen: Ansprechpartner" value="' + v('person') + '"></label>' +
      '<label><span>Telefon</span><input name="phone" type="tel" maxlength="300" value="' + v('phone') + '"></label>' +
      '<label><span>E-Mail</span><input name="email" type="email" maxlength="300" value="' + v('email') + '"></label>' +
      '<label class="full"><span>Adresse</span><input name="address" maxlength="300" value="' + v('address') + '"></label>' +
      '<label class="full"><span>Notizen</span><textarea name="notes" maxlength="10000">' + v('notes') + '</textarea></label>' +
      '<p class="full" data-kname style="font-size:13px;color:#56636A;margin:-2px 0 0"></p>' +
      '<p class="ui-err full" data-kerr hidden></p><button type="submit" hidden></button></form>';
  }
  function bindNamePreview(form){
    var out = form.querySelector('[data-kname]');
    function upd(){ var c = form.elements.company.value.trim(), p = form.elements.person.value.trim(); out.innerHTML = c || p ? 'Angezeigt als <b style="color:#1C2B36">' + esc(c || p) + '</b>' + (c && p ? ' · Ansprechpartner ' + esc(p) : '') : 'Unternehmen oder Name eintragen.'; }
    form.addEventListener('input', upd); upd();
  }
  function readCustomerForm(form){ var d = {}; FIELDS_K.forEach(function(f){ d[f] = form.elements[f].value.trim(); }); d.name = d.company || d.person; return d; }
  function saveCustomer(form, existing, force){
    var d = readCustomerForm(form), err = form.querySelector('[data-kerr]');
    err.hidden = true;
    if (!d.name){ form.elements.company.focus(); err.textContent = 'Bitte Unternehmen oder Vor- und Nachname eintragen.'; err.hidden = false; return Promise.reject(new Error('leer')); }
    var req = existing ? api('/api/kunden/' + encodeURIComponent(existing.id), 'PATCH', d) : api('/api/kunden', 'POST', Object.assign(d, force ? {trotzdem: true} : {}));
    return req.then(function(r){ return Object.assign({}, existing || {}, d, {id: existing ? existing.id : r.id}); })
      .catch(function(e){
        if (e.data && e.data.code === 'duplicate'){
          err.innerHTML = esc(e.message) + ' <button type="button" class="ui-btn" data-kdup style="min-height:32px;padding:0 10px;margin-left:6px">Den nehmen</button> <button type="button" class="ui-btn" data-kforce style="min-height:32px;padding:0 10px">Trotzdem neu anlegen</button>';
          err.hidden = false; e.dupId = e.data.id;
        } else { err.textContent = e.message; err.hidden = false; }
        throw e;
      });
  }

  function pickCustomer(opts){
    opts = opts || {};
    return new Promise(function(resolve){
      var list = [], result;
      var m = modal({title:'Kunde wählen', width:520, onClose: function(){ resolve(result); },
        foot: '<button type="button" class="ui-btn" data-knew style="width:100%;justify-content:center"><span style="font-size:18px;line-height:1;color:#8A6A36">+</span> Neuen Kunden anlegen</button>'});
      var newBtn = m.q('[data-knew]');
      newBtn.addEventListener('click', function(){ var sx = m.q('[data-ks]'); showForm({person: sx ? sx.value.trim() : ''}); });
      function showList(){
        m.setTitle('Kunde wählen'); m.foot.hidden = false;
        m.body.innerHTML = '<input class="ui-search" type="search" placeholder="Kunde suchen …" aria-label="Kunde suchen" data-ks>' +
          '<ul class="ui-list" data-kl><li class="em">Kunden werden geladen …</li></ul>';
        var s = m.q('[data-ks]'), ul = m.q('[data-kl]');
        function render(){
          var w = nrm(s.value).split(/\s+/).filter(Boolean);
          var hits = list.filter(function(k){ return w.every(function(x){ return nrm([k.name, k.company, k.person, k.address, k.phone, k.email].join(' ')).indexOf(x) >= 0; }); });
          ul.innerHTML = (opts.selectedId && !w.length ? '<li><button type="button" data-kid=""><span class="ui-av">–</span><span class="t"><b>Kein Kunde</b><small>Zuordnung entfernen</small></span></button></li>' : '') +
            (hits.length ? hits.map(function(k){
              return '<li><button type="button" data-kid="' + esc(k.id) + '"' + (k.id === opts.selectedId ? ' class="on"' : '') + '><span class="ui-av">' + esc(initials(k.name)) + '</span><span class="t"><b>' + esc(k.name) + '</b><small>' + esc([k.company && k.person ? (k.salutation ? k.salutation + ' ' : '') + k.person : '', k.address, k.phone].filter(Boolean).join(' · ') || (k.stats ? k.stats.projekte + (k.stats.projekte === 1 ? ' Projekt' : ' Projekte') : '')) + '</small></span>' + pill(k.status) + '</button></li>';
            }).join('') : '<li class="em">' + (w.length ? 'Kein Kunde gefunden – unten neu anlegen.' : 'Noch keine Kunden.') + '</li>');
        }
        s.addEventListener('input', render);
        s.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ var b = ul.querySelector('[data-kid]:not([data-kid=""])'); if (b){ e.preventDefault(); b.click(); } } });
        ul.addEventListener('click', function(e){
          var b = e.target.closest('[data-kid]'); if (!b) return;
          result = b.dataset.kid ? list.find(function(k){ return k.id === b.dataset.kid; }) : null; m.close(result);
        });
        api('/api/kunden').then(function(j){ list = j.kunden || []; render(); }).catch(function(e){ ul.innerHTML = '<li class="em">' + esc(e.message) + '</li>'; });
        setTimeout(function(){ s.focus(); }, 30);
      }
      function showForm(pre){
        m.setTitle('Neuer Kunde'); m.foot.hidden = true;
        m.body.innerHTML = customerFormHtml(pre) + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button type="button" class="ui-btn" data-kback>' + svg('back') + 'Zurück</button><button type="button" class="ui-btn pri" data-ksave>Kunde anlegen</button></div>';
        var form = m.q('[data-kform]'); bindNamePreview(form);
        function go(force){
          var btn = m.q('[data-ksave]'); btn.disabled = true;
          saveCustomer(form, null, force).then(function(k){ result = k; m.close(k); })
            .catch(function(e){ btn.disabled = false;
              if (e.dupId){ m.q('[data-kdup]').onclick = function(){ api('/api/kunden').then(function(j){ result = (j.kunden || []).find(function(k){ return k.id === e.dupId; }); m.close(result); }); }; m.q('[data-kforce]').onclick = function(){ go(true); }; }
            });
        }
        form.addEventListener('submit', function(e){ e.preventDefault(); go(false); });
        m.q('[data-ksave]').addEventListener('click', function(){ go(false); });
        m.q('[data-kback]').addEventListener('click', showList);
        setTimeout(function(){ (form.elements.person.value ? form.elements.person : form.elements.company).focus(); }, 30);
      }
      showList();
    });
  }

  function editCustomer(k){
    return new Promise(function(resolve){
      var result;
      var m = modal({title: k ? 'Kunde bearbeiten' : 'Neuer Kunde', width:560, onClose: function(){ resolve(result); },
        body: customerFormHtml(k), foot: '<span class="sp"></span><button type="button" class="ui-btn" data-uc>Abbrechen</button><button type="button" class="ui-btn pri" data-us>' + (k ? 'Speichern' : 'Kunde anlegen') + '</button>'});
      var form = m.q('[data-kform]'); bindNamePreview(form);
      function go(force){
        var btn = m.q('[data-us]'); btn.disabled = true;
        saveCustomer(form, k, force).then(function(x){ result = x; m.close(x); }).catch(function(e){
          btn.disabled = false;
          if (e.dupId){ m.q('[data-kdup]').onclick = function(){ result = {id: e.dupId, existing: true}; m.close(result); }; m.q('[data-kforce]').onclick = function(){ go(true); }; }
        });
      }
      form.addEventListener('submit', function(e){ e.preventDefault(); go(false); });
      m.q('[data-us]').addEventListener('click', function(){ go(false); });
      m.q('[data-uc]').addEventListener('click', function(){ m.close(); });
      setTimeout(function(){ form.elements.company.focus(); }, 30);
    });
  }

  /* Knopf „Kunde“ in Formularen: zeigt den gewählten Kunden, Klick öffnet die Auswahl */
  function customerButton(el, state, onChange){
    function paint(){
      var k = state.kunde;
      el.className = 'ui-sel' + (k ? '' : ' none');
      el.innerHTML = '<span class="ui-av" style="width:28px;height:28px;font-size:11px">' + (k ? esc(initials(k.name)) : svg('user')) + '</span><span class="t">' + (k ? '<b style="font-weight:700">' + esc(k.name) + '</b><small>' + esc([k.phone, k.email].filter(Boolean).join(' · ') || k.address || '') + '</small>' : 'Kunde wählen oder neu anlegen') + '</span>' + svg('chev');
    }
    el.type = 'button';
    el.addEventListener('click', function(){
      pickCustomer({selectedId: state.kunde && state.kunde.id}).then(function(k){
        if (k === undefined) return;
        state.kunde = k; paint(); if (onChange) onChange(k);
      });
    });
    paint();
    return {paint: paint};
  }

  /* ───────── Projekte ───────── */
  function statusPill(st){ var s = STATUS[st] || [st, '#56636A']; return '<span class="ui-pill" style="color:#fff;background:' + s[1] + '">' + esc(s[0]) + '</span>'; }

  function openProject(id){
    var m = modal({title:'Projekt', width:600, body:'<p style="color:#56636A">Projekt wird geladen …</p>',
      foot:'<span class="sp"></span><button type="button" class="ui-btn" data-uc>Schließen</button><a class="ui-btn pri" data-uopen href="/projekte.html?auftrag=' + encodeURIComponent(id) + '">Projekt öffnen' + svg('arrow') + '</a>'});
    m.q('[data-uc]').addEventListener('click', function(){ m.close(); });
    Promise.all([api('/api/auftraege/' + encodeURIComponent(id)), api('/api/todos?auftrag=' + encodeURIComponent(id)).catch(function(){ return {todos: []}; })]).then(function(r){
      var j = r[0].job, todos = (r[1].todos || []).filter(function(t){ return t.status !== 'Erledigt'; }), k = j.kunde;
      m.setTitle(j.title || 'Projekt');
      var inv = j.invoices || [], offen = inv.filter(function(i){ return i.status !== 'bezahlt'; }).reduce(function(a, i){ return a + i.amount; }, 0);
      var period = j.start ? (j.start === j.end || !j.end ? dmy(j.start) : dmy(j.start) + ' – ' + dmy(j.end)) : '';
      var phone = (k && k.phone) || j.phone, mail = (k && k.email) || j.email;
      m.body.innerHTML =
        '<div class="pv-top">' + statusPill(j.status) + (period ? '<span class="ui-pill" style="background:#F4F6F8;color:#1C2B36">' + esc(period) + '</span>' : '') + '</div>' +
        '<div class="pv-facts"><div><small>Auftragswert netto</small><b>' + (j.value ? eur(j.value) : '–') + '</b></div><div><small>Rechnungen offen</small><b' + (offen ? ' style="color:#B3261E"' : '') + '>' + eur(offen) + '</b></div><div><small>Angebote · Dokumente</small><b>' + (j.offers || []).length + ' · ' + (j.docs || []).length + '</b></div></div>' +
        (k || j.customer ? '<div class="pv-row">' + svg('user') + '<span>' + (k ? '<a href="/kunden.html?kunde=' + encodeURIComponent(k.id) + '">' + esc(k.name) + '</a>' + (k.company && k.person ? ' · ' + esc((k.salutation ? k.salutation + ' ' : '') + k.person) : '') : esc(j.customer)) + '</span></div>' : '') +
        (j.address ? '<div class="pv-row">' + svg('pin') + '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(j.address) + '" target="_blank" rel="noopener">' + esc(j.address) + '</a></div>' : '') +
        (phone ? '<div class="pv-row">' + svg('phone') + '<a href="tel:' + esc(phone.replace(/[^\d+]/g, '')) + '">' + esc(phone) + '</a></div>' : '') +
        (mail ? '<div class="pv-row">' + svg('mail') + '<a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a></div>' : '') +
        (j.notes ? '<div class="pv-h">Notizen</div><div class="pv-notes">' + esc(j.notes.length > 600 ? j.notes.slice(0, 600) + ' …' : j.notes) + '</div>' : '') +
        '<div class="pv-h">Offene Aufgaben (' + todos.length + ')</div>' + (todos.length ? '<div>' + todos.slice(0, 6).map(function(t){ return '<div class="pv-todo"><span>' + esc(t.title) + '</span><small>' + esc((t.assignee_name || '') + (t.due ? ' · ' + dmy(t.due).slice(0, 6) : '')) + '</small></div>'; }).join('') + (todos.length > 6 ? '<div class="pv-todo"><small>+ ' + (todos.length - 6) + ' weitere</small></div>' : '') + '</div>' : '<p style="color:#8C979E;font-size:14px">Keine offenen Aufgaben.</p>');
    }).catch(function(e){ m.body.innerHTML = '<p class="ui-err">' + esc(e.message) + '</p>'; });
    return m;
  }

  function createProject(pre){
    pre = pre || {};
    return new Promise(function(resolve){
      var result, state = {kunde: pre.kunde || null};
      var opts = Object.keys(STATUS).map(function(k){ return '<option value="' + k + '"' + ((pre.status || 'anfrage') === k ? ' selected' : '') + '>' + STATUS[k][0] + '</option>'; }).join('');
      var m = modal({title:'Neues Projekt', width:620, onClose: function(){ resolve(result); },
        body: '<form class="ui-grid" data-pform novalidate>' +
          '<label class="full"><span>Titel <span class="ui-req">*</span></span><input name="title" maxlength="300" placeholder="z. B. Wohnungsauflösung – Frau Becker" value="' + esc(pre.title || '') + '"></label>' +
          '<label class="full">Kunde<button data-pk></button></label>' +
          '<label class="full">Objekt-Adresse<input name="address" maxlength="300" placeholder="Straße, PLZ Ort" value="' + esc(pre.address || '') + '"></label>' +
          '<label>Zeitraum von<input name="start" type="date"></label><label>bis<input name="end" type="date"></label>' +
          '<label>Spalte<select name="status">' + opts + '</select></label>' +
          '<label>Auftragswert netto (€)<input name="value" type="number" step="0.01" min="0"></label>' +
          '<label class="full">Notizen<textarea name="notes" placeholder="Was ist zu tun, Zugang, Besonderheiten …">' + esc(pre.notes || '') + '</textarea></label>' +
          '<p class="ui-err full" data-perr hidden></p><button type="submit" hidden></button></form>',
        foot: '<span class="sp"></span><button type="button" class="ui-btn" data-uc>Abbrechen</button><button type="button" class="ui-btn pri" data-us>Projekt anlegen</button>'});
      var form = m.q('[data-pform]');
      customerButton(m.q('[data-pk]'), state, function(k){ if (k && k.address && !form.elements.address.value) form.elements.address.value = k.address; });
      function go(){
        var d = {}, err = m.q('[data-perr]');
        ['title', 'address', 'start', 'end', 'status', 'notes'].forEach(function(f){ d[f] = form.elements[f].value.trim(); });
        if (form.elements.value.value !== '') d.value = Number(form.elements.value.value) || 0;
        if (!d.title){ err.textContent = 'Bitte einen Titel eingeben.'; err.hidden = false; form.elements.title.focus(); return; }
        if (state.kunde){ d.customerId = state.kunde.id; d.customer = state.kunde.name; }
        var btn = m.q('[data-us]'); btn.disabled = true;
        api('/api/auftraege', 'POST', d).then(function(r){ result = {id: r.id, title: d.title, status: d.status, customer: d.customer || ''}; m.close(result); window.dispatchEvent(new CustomEvent('hm:changed')); })
          .catch(function(e){ err.textContent = e.message; err.hidden = false; btn.disabled = false; });
      }
      form.addEventListener('submit', function(e){ e.preventDefault(); go(); });
      m.q('[data-us]').addEventListener('click', go);
      m.q('[data-uc]').addEventListener('click', function(){ m.close(); });
      setTimeout(function(){ form.elements.title.focus(); }, 30);
    });
  }

  window.HMUI = {modal: modal, api: api, esc: esc, eur: eur, dmy: dmy, svg: svg, STATUS: STATUS, KSTATUS: KSTATUS, statusPill: statusPill, kundenPill: pill, initials: initials};
  window.HMKunden = {pick: pickCustomer, edit: editCustomer, button: customerButton};
  window.HMProject = {open: openProject, create: createProject};
  window.dispatchEvent(new CustomEvent('hm:ui-ready'));
})();
