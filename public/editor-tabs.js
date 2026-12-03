/* Editor als Reiter: oben eine Reiterleiste, immer nur ein Bereich sichtbar,
   unten feste Leiste mit Summe, Speicherstatus und Drucken. */
(function(){
  var css = `
  .editor-panel{width:540px;overflow:hidden!important}
  .editor-body{flex:1;overflow-y:auto;padding:26px 30px 40px!important}
  .ed-tabs{display:flex;gap:2px;padding:0 14px;background:#fff;border-bottom:1px solid var(--border);overflow-x:auto;flex-shrink:0;scrollbar-width:none}
  .ed-tab{appearance:none;border:0;background:none;padding:14px 8px 12px;font:600 0.76rem var(--font-body,inherit);color:#7A8189;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap}
  .ed-tab:hover{color:var(--navy)}
  .ed-tab.on{color:var(--accent-dark);border-bottom-color:var(--accent)}
  .editor-body .section-title{cursor:default!important;border:0!important;background:none!important;padding:0!important;margin:0 0 18px!important;font-size:1.55rem!important}
  .editor-body .section-title::after{display:none!important}
  .editor-body .section-title .num{display:none}
  .editor-body .section-title + .section-box,.editor-body .section-title + .services-stack{border:1px solid var(--border)!important;border-radius:10px!important;background:#fff;padding:20px!important}
  .ed-foot{flex-shrink:0;display:flex;align-items:center;gap:14px;padding:12px 18px;background:var(--navy);color:#fff;border-top:2px solid var(--accent)}
  .ed-foot .calc-summary{margin:0!important;padding:0!important;background:none!important;border:0!important;box-shadow:none!important;flex:1;min-width:0}
  .ed-foot .calc-summary .val{font-size:1.25rem!important;margin-top:1px!important}
  .ed-foot .calc-summary .breakdown{margin-top:2px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ed-foot .autosave-hint{display:none}
  .ed-foot .btn-print{color:#fff!important;border-color:rgba(255,255,255,.4)!important;width:auto!important;margin:0!important;padding:10px 14px!important;white-space:nowrap}
  .ed-saved{font-size:0.7rem;color:#9FA9B2;margin-top:3px}
  @media (max-width:1100px){.editor-panel{width:100%;overflow:visible!important}.editor-body{overflow:visible}.ed-foot{position:sticky;bottom:0;z-index:6}}
  `;
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var panel = document.querySelector('.editor-panel'), body = panel.querySelector('.editor-body'), head = panel.querySelector('.editor-head');
  var titles = [].slice.call(body.querySelectorAll('.section-title'));
  var groups = titles.map(function(t){
    var parts = [t];
    for (var n = t.nextElementSibling; n && !n.classList.contains('section-title') && !n.classList.contains('calc-summary'); n = n.nextElementSibling) parts.push(n);
    return parts;
  });
  // Fuß: Summe, Status, Drucken
  var foot = document.createElement('div'); foot.className = 'ed-foot';
  var sum = body.querySelector('.calc-summary'), hint = body.querySelector('#autosave-hint'), pr = body.querySelector('.btn-print[onclick^="window.print"]');
  if (sum) { foot.appendChild(sum); }
  if (hint) { var s = document.createElement('div'); s.className = 'ed-saved'; (sum||foot).appendChild(s); foot.appendChild(hint);
    var sync = function(){ s.textContent = hint.textContent; }; sync(); new MutationObserver(sync).observe(hint,{childList:true,characterData:true,subtree:true}); }
  if (pr) foot.appendChild(pr);
  panel.appendChild(foot);
  // Reiter
  var nav = document.createElement('nav'); nav.className = 'ed-tabs';
  var key = 'edtab:' + location.pathname;
  function label(t){ return t.textContent.replace(/^\s*\d+\s*/,'').replace(/\(.*?\)/g,'').replace('Angebot & Empfänger','Kunde').replace('Eigene Positionen','Positionen').replace('Zusatzleistungen','Extras').trim(); }
  function show(i){
    groups.forEach(function(g, j){ g.forEach(function(p){ p.style.display = j === i ? '' : 'none'; }); });
    [].forEach.call(nav.children, function(b, j){ b.classList.toggle('on', j === i); });
    body.scrollTop = 0; try { sessionStorage.setItem(key, i); } catch(e){}
  }
  titles.forEach(function(t, i){
    var b = document.createElement('button'); b.type = 'button'; b.className = 'ed-tab'; b.textContent = label(t);
    b.onclick = function(){ show(i); }; nav.appendChild(b);
  });
  head.after(nav);
  var start = 0; try { start = +sessionStorage.getItem(key) || 0; } catch(e){}
  show(Math.min(start, groups.length - 1));
  window.HM_showTab = show;
})();
