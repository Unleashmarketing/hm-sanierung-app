// Derives a personal salutation ("Sehr geehrter Herr Yegane,") from the recipient block.
(function(){
  var DEFAULT = 'Sehr geehrte Damen und Herren,';
  function fromRecipient(text){
    var lines = String(text || '').split(/\n/);
    for (var i = 0; i < lines.length; i++){
      var l = lines[i].replace(/^\s*(z\.\s*H(d|än)?\.?|zu Händen|c\/o)\s*/i, '').trim();
      var m = l.match(/^(Herrn?|Frau)\s+(.+)$/i);
      if (!m) continue;
      var parts = m[2].trim().split(/\s+/);
      var titles = parts.filter(function(p){ return /^(Dr|Prof|Dipl|Ing)\.?/i.test(p) && /\.$/.test(p); });
      var last = parts[parts.length - 1];
      var name = titles.concat([last]).join(' ');
      return /^frau$/i.test(m[1]) ? 'Sehr geehrte Frau ' + name + ',' : 'Sehr geehrter Herr ' + name + ',';
    }
    return '';
  }
  window.HM_applyAutoGreeting = function(recipient){
    var g = document.getElementById('inp-greeting');
    if (!g) return;
    var v = g.value.trim();
    if (v && v !== DEFAULT && v !== g.dataset.auto) return; // manually written
    var next = fromRecipient(recipient) || DEFAULT;
    g.value = next; g.dataset.auto = next;
  };
  window.HM_greetingFromRecipient = fromRecipient;
})();
