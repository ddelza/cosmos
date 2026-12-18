// 코스모스 장보기 — 데이터: years/{year}/cosmosShop/items/{id} = { team, cat, name, price, qty, amt?, unit?(g|kg|ml|L, 1개 기준), by, byId, at }
// 주소에 ?test=1 을 붙이면 cosmosShopTest 경로를 써서 실제 기록과 섞이지 않는다.
(function () {
  var TEST = /[?&]test=1/.test(location.search);
  var AKEY = 'cosmosShopAuth2' + (TEST ? 'Test' : '');
  var $ = function (id) { return document.getElementById(id); };
  var won = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var num = function (s) { return parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0; };
  var me = null, team = 4, cat = null, editing = null, sureId = null, started = false, loginTeam = 0;
  var UNITS = ['g', 'kg', 'ml', 'L'], unit = 'g';
  var COL = { 1: 'var(--t1)', 2: 'var(--t2)', 3: 'var(--t3)', 4: 'var(--t4)' };

  SHOP_TEAMS.forEach(function (t) {
    t.cats.forEach(function (c) { c.budget = c.items.reduce(function (s, x) { return s + x[2]; }, 0); });
    t.budget = t.cats.reduce(function (s, c) { return s + c.budget; }, 0);
  });
  SHOP_STORES.forEach(function (st) { st.teams = SHOP_TEAMS.filter(function (t) { return t.store === st.id; }); });
  var ST = function (id) { return SHOP_STORES.find(function (x) { return x.id === id; }); };
  var storeOf = function (tid) { var t = T(tid); return t && ST(t.store); };
  // 가게 이름: 조가 하나면 "1조 황우축산", 여럿이면 "하나로마트(2·3·4조)"
  var storeLabel = function (st) { return st.teams.length > 1 ? st.name + '(' + st.teams.map(function (t) { return t.id; }).join('·') + '조)' : st.teams[0].name + ' ' + st.name; };
  var T = function (id) { return SHOP_TEAMS.find(function (t) { return t.id === id; }); };
  var C = function (tid, cid) { var t = T(tid); return t && t.cats.find(function (c) { return c.id === cid; }); };

  /* ---------- 계산 ---------- */
  function totals(exceptId) {
    var r = { all: 0, team: {}, cat: {}, store: {}, mine: {}, list: Store.items() };
    r.list.forEach(function (x) {
      if (x.id === exceptId) return;
      var v = x.price * x.qty, k = x.team + '/' + x.cat;
      r.all += v; r.team[x.team] = (r.team[x.team] || 0) + v; r.cat[k] = (r.cat[k] || 0) + v;
      var st = storeOf(x.team); if (st) r.store[st.id] = (r.store[st.id] || 0) + v;
      if (me && x.byId === me.id) r.mine[k] = (r.mine[k] || 0) + v;
    });
    return r;
  }
  function leftHtml(spent, cap) {
    var d = cap - spent;
    return d < 0 ? '<div class="left bad">' + won(-d) + '원 초과</div>'
      : '<div class="left' + (spent >= cap * 0.9 ? ' warn' : '') + '">' + won(d) + '원 남음</div>';
  }
  function bar(spent, cap, color) {
    return '<div class="bar' + (spent > cap ? ' over' : '') + '"' + (color ? ' style="--c:' + color + '"' : '') + '><i style="width:' + Math.min(100, spent / cap * 100) + '%"></i></div>';
  }
  function tabsHtml(on) {
    return SHOP_TEAMS.map(function (x) { return '<button type="button" data-team="' + x.id + '" class="' + (x.id === on ? 'on' : '') + '" aria-pressed="' + (x.id === on) + '">' + x.name + '<small>' + x.place + '</small></button>'; }).join('');
  }

  /* ---------- 무게·부피 ---------- */
  function amtVal() { var n = parseFloat($('inAmt').value); return n > 0 ? n : 0; }
  function trim(n) { return (Math.round(n * 1000) / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 3 }); }
  function fmtAmt(base, liquid) { return base >= 1000 ? trim(base / 1000) + (liquid ? 'L' : 'kg') : trim(base) + (liquid ? 'ml' : 'g'); }
  function baseAmt(x) { return (Number(x.amt) || 0) * (x.qty || 1) * (x.unit === 'kg' || x.unit === 'L' ? 1000 : 1); }
  function isLiquid(x) { return x.unit === 'ml' || x.unit === 'L'; }
  // 같은 물건 여러 건의 합계. 무게와 부피가 섞이면 따로 적는다.
  function sumAmt(list) {
    var g = 0, ml = 0;
    list.forEach(function (x) { if (isLiquid(x)) ml += baseAmt(x); else g += baseAmt(x); });
    return [g ? fmtAmt(g, false) : '', ml ? fmtAmt(ml, true) : ''].filter(Boolean).join(' + ');
  }
  function renderUnits() {
    $('units').innerHTML = UNITS.map(function (u) { return '<button type="button" data-unit="' + u + '" class="' + (u === unit ? 'on' : '') + '" aria-pressed="' + (u === unit) + '">' + u + '</button>'; }).join('');
  }

  /* ---------- 그리기 (입력칸은 다시 그리지 않음: 한글 조합이 깨지지 않게) ---------- */
  function render() {
    if (!me) return;
    var s = totals(), st = Store.status(), t = T(team), sp = s.team[team] || 0, sto = ST(t.store), ss = s.store[sto.id] || 0;
    document.body.className = 't' + team + ($('panel').classList.contains('open') ? ' side' : '');
    $('net').className = 'net' + (st.state === 'live' && !st.pending ? '' : ' off');
    $('net').textContent = (TEST ? '[시험용] ' : '') + (st.pending ? '전송 대기 ' + st.pending + '건' : st.state === 'live' ? '실시간 연결됨' : st.state === 'connecting' ? '연결 중' : '연결 끊김, 다시 연결 중');
    $('tabs').innerHTML = tabsHtml(team);
    $('teamMoney').innerHTML = '<div class="slabel">' + storeLabel(sto) + ' 상한</div><div class="row"><div class="money">' + won(ss) + '<span> / ' + won(sto.cap) + '원</span></div>' + leftHtml(ss, sto.cap) + '</div>' + bar(ss, sto.cap) +
      (sto.teams.length > 1 ? '<div class="row tline"><span>' + t.name + ' ' + won(sp) + ' / 예상 ' + won(t.budget) + '원</span><span class="' + (sp > t.budget ? 'bad' : '') + '">' + (sp > t.budget ? '예상보다 ' + won(sp - t.budget) + '원 많음' : won(t.budget - sp) + '원 남음') + '</span></div>' : '');
    renderAlert(s); renderCats(s); renderChips(s); renderSum(); renderList(s); renderBoard(s); SheetView.render(s.list);
    var over = s.all > SHOP_TOTAL || SHOP_STORES.some(function (x) { return (s.store[x.id] || 0) > x.cap; });
    $('handle').classList.toggle('bad', over);
    $('handle').innerHTML = '전체 현황<span>' + Math.round(s.all / SHOP_TOTAL * 100) + '%</span>';
  }
  function renderAlert(s) {
    var bad = [];
    if (s.all > SHOP_TOTAL) bad.push('전체 예산 ' + won(s.all - SHOP_TOTAL) + '원 초과');
    SHOP_STORES.forEach(function (x) { var v = s.store[x.id] || 0; if (v > x.cap) bad.push(storeLabel(x) + ' 상한 ' + won(v - x.cap) + '원 초과'); });
    var near = !bad.length && s.all >= SHOP_TOTAL * 0.95;
    $('alert').className = bad.length ? 'alert' : near ? 'alert near' : '';
    $('alert').textContent = bad.length ? bad.join(' · ') + '. 계산 전에 물건을 빼 주세요.' : near ? '전체 예산이 ' + won(SHOP_TOTAL - s.all) + '원 남았어요.' : '';
  }
  function renderCats(s) {
    $('cats').innerHTML = T(team).cats.map(function (c) {
      var d = c.budget - (s.cat[team + '/' + c.id] || 0);
      return '<button type="button" data-cat="' + c.id + '" class="' + (c.id === cat ? 'on' : '') + '" aria-pressed="' + (c.id === cat) + '"><span>' + c.name + '</span><em class="' + (d < 0 ? 'bad' : '') + '">' + (d < 0 ? won(-d) + '원 초과' : won(d) + '원 남음') + '</em></button>';
    }).join('');
  }
  function renderChips(s) {
    $('entry').classList.toggle('hidden', !cat);
    if (!cat) return;
    var c = C(team, cat), cur = $('inItem').value.trim();
    if (c.free) { $('chips').innerHTML = '<p class="empty">' + c.free + '</p>'; return; }
    $('chips').innerHTML = c.items.map(function (x, i) {
      var got = s.list.filter(function (y) { return y.team === team && y.cat === cat && y.name === x[0]; });
      return '<button type="button" data-item="' + i + '" class="' + (got.length ? 'done ' : '') + (cur === x[0] ? 'on' : '') + '">' + (got.length ? '<span class="ck">✓ </span>' : '') + esc(x[0]) +
        '<small>' + (got.length ? esc(got[0].by) + ' 담음' + (sumAmt(got) ? ' · ' + sumAmt(got) : '') + '<br>계획 ' + esc(x[1]) : esc(x[1]) + ' · 약 ' + won(x[2]) + '원') + '</small></button>';
    }).join('');
  }
  function check() {
    var price = num($('inPrice').value), qty = num($('inQty').value), v = price * qty;
    var r = { v: v, price: price, qty: qty, level: '', msg: '' };
    if (!v || !cat) return r;
    var s = totals(editing), t = T(team), c = C(team, cat), sto = ST(t.store);
    var allLeft = SHOP_TOTAL - s.all - v, storeLeft = sto.cap - (s.store[sto.id] || 0) - v, catLeft = c.budget - (s.cat[team + '/' + cat] || 0) - v;
    var teamLeft = t.budget - (s.team[team] || 0) - v, mineLeft = c.each ? c.each - (s.mine[team + '/' + cat] || 0) - v : 0;
    if (allLeft < 0 || storeLeft < 0) {
      r.level = 'bad';
      r.msg = (storeLeft < 0 ? storeLabel(sto) + ' 상한을 ' + won(-storeLeft) : '전체 예산을 ' + won(-allLeft)) + '원 넘어요. ' + (me.teacher ? '선생님은 그래도 담을 수 있어요.' : '다른 물건을 빼거나 선생님께 말씀드려 주세요.');
    } else if (mineLeft < 0) {
      r.level = 'warn'; r.msg = '내 몫 ' + won(c.each) + '원보다 ' + won(-mineLeft) + '원 많아요. 담을 수는 있지만 줄여 보세요.';
    } else if (catLeft < 0 || teamLeft < 0) {
      r.level = 'warn'; r.msg = (catLeft < 0 ? '이 항목' : t.name) + ' 예상보다 ' + won(-Math.min(catLeft, teamLeft)) + '원 많아요. 담을 수는 있지만 다른 데서 아껴야 해요.';
    } else r.msg = (c.each ? '내 몫에서 ' + won(mineLeft) + '원, ' : '이 항목에서 ' + won(catLeft) + '원, ') + storeLabel(sto) + ' 상한까지 ' + won(storeLeft) + '원 남아요.';
    return r;
  }
  function renderSum() {
    var r = check();
    $('sum').className = 'sum ' + r.level;
    $('sum').innerHTML = r.v ? '<b>합계 ' + won(r.v) + '원' + (amtVal() ? ' · ' + sumAmt([{ amt: amtVal(), unit: unit, qty: r.qty }]) : '') + '</b><br>' + esc(r.msg) : '가격을 적으면 남는 돈을 바로 계산해요.';
    $('save').disabled = !r.v || !$('inItem').value.trim() || (r.level === 'bad' && !me.teacher);
    $('save').textContent = editing ? '고친 내용 저장' : '담기';
  }
  function when(at) { var d = new Date(at); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function renderList(s) {
    var l = s.list.filter(function (x) { return x.team === team; });
    $('listTitle').textContent = T(team).name + '가 담은 물건 ' + l.length + '개';
    $('list').innerHTML = l.length ? l.map(function (x) {
      var c = C(x.team, x.cat), mine = me.teacher || x.byId === me.id, sure = sureId === x.id;
      return '<div class="item"><div class="n"><b>' + esc(x.name) + '</b><small>' + esc(c ? c.name : '') + '<br>' + esc(x.by) + ' ' + when(x.at) + (x.pending ? ' <span class="wait">전송 대기</span>' : '') + '</small></div>' +
        '<div class="p">' + won(x.price * x.qty) + '원' + (x.qty > 1 ? '<small>' + won(x.price) + ' × ' + x.qty + '</small>' : '') + (baseAmt(x) ? '<small>' + sumAmt([x]) + '</small>' : '') +
        (mine ? '<div class="act"><button data-edit="' + esc(x.id) + '">고치기</button><button data-del="' + esc(x.id) + '" class="' + (sure ? 'sure' : '') + '">' + (sure ? '정말 빼기' : '빼기') + '</button></div>' : '') + '</div></div>';
    }).join('') : '<p class="empty">' + (Store.status().loaded ? '아직 담은 물건이 없어요. 위에서 항목을 골라 첫 물건을 적어 주세요.' : '불러오는 중이에요.') + '</p>';
  }
  function renderBoard(s) {
    var den = Math.max(SHOP_TOTAL, s.all);
    $('board').innerHTML = '<div class="big">' + won(s.all) + '<span> / ' + won(SHOP_TOTAL) + '원</span></div>' + leftHtml(s.all, SHOP_TOTAL) +
      '<div class="bar tall">' + SHOP_TEAMS.map(function (t) { return '<i style="--c:' + COL[t.id] + ';width:' + (s.team[t.id] || 0) / den * 100 + '%"></i>'; }).join('') + '</div>' +
      SHOP_STORES.map(function (st) {
        var sv = s.store[st.id] || 0;
        return '<section class="ssec"><h3>' + storeLabel(st) + ' 상한</h3><div class="row"><div><b>' + won(sv) + '</b> / ' + won(st.cap) + '원</div>' + leftHtml(sv, st.cap) + '</div>' + bar(sv, st.cap, 'var(--ink)') +
      st.teams.map(function (t) {
        var v = s.team[t.id] || 0;
        return '<div class="tsec" style="--c:' + COL[t.id] + '"><h4>' + t.name + ' ' + t.full + '</h4><div class="row"><div><b>' + won(v) + '</b> / 예상 ' + won(t.budget) + '원</div>' + (v > t.budget ? '<div class="left warn">예상보다 ' + won(v - t.budget) + '원 많음</div>' : '') + '</div>' +
          t.cats.map(function (c) {
            var cv = s.cat[t.id + '/' + c.id] || 0;
            return '<div class="crow"><div class="row"><span>' + c.name + '</span><span class="amt"><b>' + won(cv) + '</b> / ' + won(c.budget) + '</span></div>' + bar(cv, c.budget, COL[t.id]) + (cv > c.budget ? '<div class="st">예상보다 ' + won(cv - c.budget) + '원 초과</div>' : '') + '</div>';
          }).join('') + '</div>';
      }).join('') + '</section>';
      }).join('');
  }

  /* ---------- 동작 ---------- */
  function keep() { localStorage.setItem(AKEY, JSON.stringify(me)); }
  function resetForm(keepCat) {
    editing = null; $('inItem').value = ''; $('inPrice').value = ''; $('inQty').value = '1'; $('inAmt').value = '';
    if (!keepCat) cat = null;
    $('cancel').classList.add('hidden'); $('formTitle').textContent = '무엇을 담았나요?';
  }
  function panel(open) {
    $('panel').classList.toggle('open', open);
    $('shade').classList.toggle('hidden', !open);
    $('handle').classList.toggle('hidden', open);
    $('handle').setAttribute('aria-expanded', open);
    render();
    (open ? $('close') : $('handle')).focus({ preventScroll: true });
  }
  function toEntry() { $('entry').scrollIntoView({ block: 'center', behavior: 'smooth' }); }

  $('loginTeam').innerHTML = tabsHtml(0);
  $('loginTeam').onclick = function (e) {
    var b = e.target.closest('[data-team]'); if (!b) return;
    loginTeam = +b.dataset.team; document.body.className = 't' + loginTeam; $('loginTeam').innerHTML = tabsHtml(loginTeam);
  };
  $('tabs').onclick = function (e) {
    var b = e.target.closest('[data-team]'); if (!b) return;
    team = me.team = +b.dataset.team; keep(); resetForm(); render();
  };
  $('cats').onclick = function (e) {
    var b = e.target.closest('[data-cat]'); if (!b) return;
    if (editing) cat = b.dataset.cat;
    else { cat = b.dataset.cat === cat ? null : b.dataset.cat; $('inItem').value = ''; unit = cat === 'drink' || cat === 'water' ? 'L' : 'g'; renderUnits(); }
    render(); if (cat) toEntry();
  };
  $('chips').onclick = function (e) {
    var b = e.target.closest('[data-item]'); if (!b) return;
    $('inItem').value = C(team, cat).items[+b.dataset.item][0]; render(); $('inPrice').focus();
  };
  $('inItem').oninput = renderSum;
  $('inPrice').oninput = function () { var n = Math.min(num(this.value), 9999999); this.value = n ? won(n) : ''; renderSum(); };
  $('inQty').oninput = function () { this.value = this.value.replace(/[^\d]/g, '').slice(0, 3); renderSum(); };
  $('inAmt').oninput = function () { this.value = this.value.replace(/,/g, '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 7); renderSum(); };
  $('units').onclick = function (e) { var b = e.target.closest('[data-unit]'); if (b) { unit = b.dataset.unit; renderUnits(); renderSum(); } };
  renderUnits();
  $('qm').onclick = function () { $('inQty').value = Math.max(1, num($('inQty').value) - 1); renderSum(); };
  $('qp').onclick = function () { $('inQty').value = Math.min(999, num($('inQty').value) + 1); renderSum(); };
  $('save').onclick = function () {
    var r = check(), name = $('inItem').value.trim();
    if (!r.v || !name || (r.level === 'bad' && !me.teacher)) return;
    var old = editing && Store.items().find(function (x) { return x.id === editing; });
    var rec = { team: team, cat: cat, name: name.slice(0, 40), price: r.price, qty: r.qty, by: old ? old.by : me.label, byId: old ? old.byId : me.id, at: old ? old.at : Date.now() };
    if (amtVal()) { rec.amt = amtVal(); rec.unit = unit; }
    Store.put(editing || Store.newId(), rec);
    if (document.activeElement) document.activeElement.blur();
    resetForm(true); render();
  };
  $('cancel').onclick = function () { resetForm(); render(); };
  $('list').onclick = function (e) {
    var ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) {
      var x = Store.items().find(function (y) { return y.id === ed.dataset.edit; }); if (!x) return;
      editing = x.id; cat = x.cat; $('inItem').value = x.name; $('inPrice').value = won(x.price); $('inQty').value = x.qty;
      $('inAmt').value = x.amt || ''; if (UNITS.indexOf(x.unit) >= 0) unit = x.unit; renderUnits();
      $('formTitle').textContent = '「' + x.name + '」 고치기'; $('cancel').classList.remove('hidden');
      render(); toEntry();
    } else if (del) {
      var id = del.dataset.del;
      if (sureId === id) { sureId = null; if (editing === id) resetForm(); Store.remove(id); }
      else { sureId = id; render(); setTimeout(function () { if (sureId === id) { sureId = null; render(); } }, 4000); }
    }
  };
  $('handle').onclick = function () { panel(true); };
  $('close').onclick = $('shade').onclick = function () { panel(false); };
  // 엑셀 표: 휴대폰 뒤로 가기로도 닫히게 기록을 하나 쌓는다
  $('xlOpen').onclick = function () { SheetView.show(team); history.pushState({ xl: 1 }, ''); render(); };
  $('xlClose').onclick = function () { history.back(); };
  $('xlTabs').onclick = function (e) { var b = e.target.closest('[data-sheet]'); if (b) { SheetView.pick(+b.dataset.sheet); render(); } };
  window.addEventListener('popstate', function () { if (SheetView.isOpen()) { SheetView.hide(); $('xlOpen').focus({ preventScroll: true }); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && SheetView.isOpen()) history.back(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('panel').classList.contains('open')) panel(false); });
  $('logout').onclick = function () { localStorage.removeItem(AKEY); location.reload(); };

  /* ---------- 로그인 ---------- */
  async function hash(s) {
    var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cosmos-shop:' + s));
    return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('').slice(0, 24);
  }
  $('loginForm').onsubmit = async function (e) {
    e.preventDefault();
    var id = $('inId').value.replace(/\s/g, ''), name = $('inName').value.replace(/\s/g, '').normalize('NFC');
    $('loginErr').textContent = ''; $('loginBtn').disabled = true;
    try {
      if (id.normalize('NFC') === '교사') {
        var h = await hash(name), tm = SHOP_TEACHERS[h];
        if (!tm) throw new Error('야영 지도교사 이름과 맞지 않아요. 이름을 다시 확인해 주세요.');
        enter({ id: 'T' + h.slice(0, 6), label: name + ' 선생님', teacher: true, team: loginTeam || tm });
      } else {
        if (!/^\d{4}$/.test(id)) throw new Error('학번은 숫자 4자리로 적어 주세요. 선생님은 학번 칸에 교사라고 적어 주세요.');
        if (!loginTeam) throw new Error('우리 조를 골라 주세요.');
        var r;
        try { r = await fetch(DB_URL + '/years/' + (await loadYear()) + '/students/' + id + '/name.json'); r = await r.json(); }
        catch (x) { throw new Error('인터넷 연결이 불안정해요. 잠시 후 다시 눌러 주세요.'); }
        if (r !== name || MEMBERS.indexOf(name) < 0) throw new Error('학번과 이름이 코스모스 명단과 맞지 않아요. 다시 확인해 주세요.');
        enter({ id: id, label: name, teacher: false, team: loginTeam });
      }
    } catch (x) { $('loginErr').textContent = x.message; }
    $('loginBtn').disabled = false;
  };
  async function enter(u) {
    me = u; team = T(u.team) ? u.team : 4; keep();
    $('login').classList.add('hidden'); $('app').classList.remove('hidden');
    $('who').textContent = u.label; window.scrollTo(0, 0); render();
    if (started) return;
    started = true;
    Store.onChange(render);
    var y; try { y = await loadYear(); } catch (e) { y = new Date().getFullYear(); }
    Store.start(DB_URL + '/years/' + y + '/cosmosShop' + (TEST ? 'Test' : '') + '/items', TEST ? 'Test' : '');
  }
  try { var u = JSON.parse(localStorage.getItem(AKEY)); if (u && u.id && u.label) enter(u); } catch (e) {}
})();
