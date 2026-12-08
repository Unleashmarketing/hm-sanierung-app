/* HM Hub · Live-Aktualisierung (wird von hub.js auf jeder Seite geladen).
   Fragt /api/stand regelmäßig ab (alle 15 s, solange die Seite sichtbar ist, und sofort beim
   Zurückkehren in die App/den Tab).
   - Daten geändert (Ben, Kollegen, anderes Gerät) → Ereignis "hm:changed": die Seiten laden ihre Listen neu.
     Tippt man gerade etwas, wird damit gewartet, bis das Feld verlassen ist.
   - Neue App-Version veröffentlicht → war die Seite im Hintergrund, lädt sie beim Zurückkommen still neu;
     sonst erscheint unten ein Hinweis "Neue Version · Aktualisieren". In den Angebotsrechnern nie automatisch. */
(function(){
  if (window.HMLive) return;
  var EVERY = 15000;
  var stand = null, version = null, pendingData = false, newVersion = false, wasHidden = false, timer = null, busy = false;
  var calc = /^\/(angebot|bad)(\.html)?$/.test(location.pathname);

  function typing(){
    var a = document.activeElement;
    return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable) && a.type !== 'checkbox' && a.type !== 'radio' && a.type !== 'button');
  }
  function overlayOpen(){ return !!document.querySelector('.akte.open, .td-dlg.open, .ha-back.open, .ui-back, .m-sheet-back, .td-pick.open'); }

  function fireData(){
    if (typing()) { pendingData = true; return; }
    pendingData = false;
    window.dispatchEvent(new CustomEvent('hm:changed', {detail:{source:'live'}}));
  }
  document.addEventListener('focusout', function(){ setTimeout(function(){ if (pendingData && !typing()) fireData(); }, 300); });

  var bar;
  function showUpdate(){
    if (bar) return;
    bar = document.createElement('div');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + ' + (document.documentElement.classList.contains('m') && !document.documentElement.classList.contains('m-notabs') ? '78px' : '18px') + ');z-index:3500;display:flex;align-items:center;gap:12px;background:#1C2B36;color:#fff;border-radius:14px;padding:10px 10px 10px 16px;font:600 14px Manrope,system-ui,sans-serif;box-shadow:0 12px 34px rgba(16,26,33,.32);max-width:calc(100vw - 24px)';
    bar.innerHTML = '<span>Neue Version des Hubs verfügbar</span><button type="button" style="border:0;border-radius:9px;background:#A8834A;color:#fff;font:800 13.5px Manrope,sans-serif;padding:9px 14px;cursor:pointer;white-space:nowrap">Aktualisieren</button>';
    bar.querySelector('button').addEventListener('click', function(){ location.reload(); });
    document.body.appendChild(bar);
  }
  function handleVersion(){
    if (!newVersion) return;
    // Still neu laden, wenn man gerade aus dem Hintergrund zurückkommt und nichts offen ist
    if (wasHidden && !calc && !overlayOpen() && !typing()) { location.reload(); return; }
    showUpdate();
  }

  function check(){
    if (busy || document.visibilityState !== 'visible') return;
    busy = true;
    fetch('/api/stand', {credentials:'same-origin', cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      busy = false;
      if (!j) return;
      if (stand !== null && j.stand !== stand) fireData();
      stand = j.stand;
      if (j.version){
        if (version && j.version !== version) newVersion = true;
        if (!version) version = j.version;
      }
      handleVersion();
      wasHidden = false;
    }).catch(function(){ busy = false; });
  }
  function schedule(){ clearInterval(timer); timer = setInterval(check, EVERY); }

  // Eigene Änderungen nicht doppelt laden: nach einem lokalen hm:changed den neuen Stand still übernehmen
  window.addEventListener('hm:changed', function(e){
    if (e.detail && e.detail.source === 'live') return;
    setTimeout(function(){ fetch('/api/stand', {credentials:'same-origin', cache:'no-store'}).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ if (j) stand = j.stand; }).catch(function(){}); }, 1500);
  });
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState === 'hidden') { wasHidden = true; return; }
    check(); schedule();
  });
  window.addEventListener('focus', check);
  window.addEventListener('online', check);
  // Service Worker beim Zurückkommen auf Updates prüfen lassen
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState === 'visible' && navigator.serviceWorker && navigator.serviceWorker.getRegistration)
      navigator.serviceWorker.getRegistration().then(function(r){ if (r) r.update().catch(function(){}); }).catch(function(){});
  });

  check(); schedule();
  window.HMLive = { check: check };
})();
