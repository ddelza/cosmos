// 실시간 저장소 — years/{year}/cosmosShop/items/{id}
// 화면 = 서버 값 + 아직 못 보낸 내 변경(마트에서 신호가 끊겨도 잃지 않게 localStorage에 보관)
window.Store = (function () {
  var QKEY = 'cosmosShopQueue';
  var server = {}, queue = {}, es = null, base = '', state = 'connecting', listeners = [], flushing = false, loaded = false;

  function emit() { listeners.forEach(function (f) { f(); }); }
  function setState(s) { if (state !== s) { state = s; emit(); } }
  function saveQ() { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch (e) {} }

  function apply(path, data, patch) {
    var id = path.split('/')[1];
    if (!id) {
      if (patch) Object.keys(data || {}).forEach(function (k) { if (data[k] === null) delete server[k]; else server[k] = data[k]; });
      else server = data || {};
    } else if (data === null) delete server[id];
    else server[id] = patch ? Object.assign({}, server[id], data) : data;
    loaded = true; emit();
  }
  function connect() {
    if (es) es.close();
    var me = es = new EventSource(base + '.json');
    me.addEventListener('put', function (e) { var m = JSON.parse(e.data); state = 'live'; apply(m.path, m.data, false); });
    me.addEventListener('patch', function (e) { var m = JSON.parse(e.data); apply(m.path, m.data, true); });
    me.onopen = function () { setState('live'); flush(); };
    me.onerror = function () { if (me !== es) return; setState('offline'); if (me.readyState === 2) setTimeout(function () { if (me === es) connect(); }, 3000); };
  }
  async function refresh() {
    try {
      var r = await fetch(base + '.json', { cache: 'no-store' });
      if (!r.ok) throw 0;
      server = (await r.json()) || {}; loaded = true; emit();
    } catch (e) { setState('offline'); }
  }
  async function flush() {
    if (flushing || !base) return;
    flushing = true;
    try {
      for (var id of Object.keys(queue)) {
        var op = queue[id];
        var r = await fetch(base + '/' + id + '.json', op.del ? { method: 'DELETE' } : { method: 'PUT', body: JSON.stringify(op.data) });
        if (!r.ok) throw 0;
        if (op.del) delete server[id]; else server[id] = op.data;
        if (queue[id] === op) { delete queue[id]; saveQ(); }
      }
    } catch (e) { /* 5초 뒤 다시 보냄 */ }
    flushing = false; emit();
  }
  return {
    start: function (b, suffix) {
      QKEY += suffix || '';
      try { queue = JSON.parse(localStorage.getItem(QKEY) || '{}') || {}; } catch (e) { queue = {}; }
      base = b; connect(); flush();
      setInterval(function () { if (Object.keys(queue).length) flush(); if (state !== 'live') refresh(); }, 5000);
      window.addEventListener('online', function () { connect(); flush(); });
      window.addEventListener('offline', function () { setState('offline'); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { connect(); refresh(); flush(); } });
    },
    onChange: function (f) { listeners.push(f); },
    items: function () {
      var m = Object.assign({}, server);
      Object.keys(queue).forEach(function (id) { if (queue[id].del) delete m[id]; else m[id] = queue[id].data; });
      return Object.keys(m).map(function (id) { return Object.assign({}, m[id], { id: id, pending: !!queue[id], price: Number(m[id].price) || 0, qty: Number(m[id].qty) || 1 }); })
        .filter(function (x) { return x.name; })
        .sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    },
    put: function (id, data) { queue[id] = { data: data }; saveQ(); emit(); flush(); },
    remove: function (id) { queue[id] = { del: true }; saveQ(); emit(); flush(); },
    newId: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    status: function () { return { state: state, pending: Object.keys(queue).length, loaded: loaded }; },
  };
})();
