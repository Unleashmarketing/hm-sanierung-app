/* HM Hub · App-Funktionen: Service Worker registrieren und "Als App installieren" anbieten. */
(function(){
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function(){ navigator.serviceWorker.register('/sw.js').catch(function(){}); });
  }
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();
    deferred = e;
    document.querySelectorAll('[data-install]').forEach(function(b){ b.hidden = false; });
  });
  window.addEventListener('appinstalled', function(){
    deferred = null;
    document.querySelectorAll('[data-install]').forEach(function(b){ b.hidden = true; });
  });
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-install]');
    if (!b || !deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(function(){ deferred = null; b.hidden = true; });
  });
})();
