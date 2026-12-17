// 엑셀 표 화면 — 원본 엑셀(plan.xlsx) 모양 그대로 + ✔·실제 금액 칸을 앱 기록으로 실시간으로 채움
window.SheetView = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var won = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var cur = 0, open = false;
  var LET = 'ABCDEFGHIJ';

  function hit(k, x) { return x.team === k[0] && x.cat === k[1] && (k[2] === '*' || k[2] === x.name); }
  function sum(l) { return l.reduce(function (s, x) { return s + x.price * x.qty; }, 0); }

  function render(items) {
    if (!open) return;
    var sh = SHOP_SHEETS[cur], team = sh.team, last = sh.cols - 1;
    var mine = items.filter(function (x) { return !team || x.team === team; });
    var keys = sh.rows.filter(function (r) { return r.k; }).map(function (r) { return r.k; });
    var extra = mine.filter(function (x) { return !keys.some(function (k) { return hit(k, x); }); }).reverse();
    var itemCol = team ? 2 : 1, total = sum(mine), group = 0, extraDone = false;
    var n = team ? sh.cols : sh.cols + 1; // 전체 시트에는 실제 금액 열을 하나 덧붙인다

    function cell(v, i, cls) {
      var num = typeof v === 'number';
      return '<td class="' + (num ? 'num ' : '') + (i === itemCol ? 'it ' : '') + (i === n - 1 ? 'live ' : '') + (cls || '') + '">' + (num ? won(v) : esc(v)) + '</td>';
    }
    function tr(no, cells, cls) { return '<tr class="' + cls + '"><th scope="row">' + no + '</th>' + cells.map(function (v, i) { return cell(v, i); }).join('') + '</tr>'; }
    function extras() {
      extraDone = true;
      return extra.map(function (x) {
        var t = SHOP_TEAMS.find(function (y) { return y.id === x.team; }), c = t && t.cats.find(function (y) { return y.id === x.cat; });
        var v = x.price * x.qty, nm = c ? c.name : '';
        return tr('+', team ? ['☑', nm, x.name, x.qty + '개', '계획에 없음', v] : [nm, x.name, '', x.price, x.qty, '', x.team + '조', '계획에 없음', v], 'r-extra');
      }).join('');
    }

    var body = sh.rows.map(function (r) {
      var c = r.c.slice(), pre = '';
      if (r.t === 'title' || r.t === 'note') return '<tr class="r-' + r.t + '"><th scope="row">' + r.n + '</th><td colspan="' + n + '"><span>' + esc(c[0]) + '</span></td></tr>';
      if (!team) c.push('');
      if (r.t === 'head') { if (!team) c[n - 1] = '실제 금액'; }
      else if (r.t === 'item') {
        var l = mine.filter(function (x) { return hit(r.k, x); }), v = sum(l);
        group += v;
        c[n - 1] = l.length ? v : '';
        if (team && l.length) c[0] = '☑';
        var plan = team ? c[4] : c[5];
        return tr(r.n, c, 'r-item' + (l.length ? ' r-got' : '') + (v > plan ? ' r-over' : ''));
      } else if (r.t === 'sub') { c[n - 1] = group; group = 0; }
      else {
        if (!extraDone) pre = extras();
        if (c[0] === '합계') c[n - 1] = total;
        else if (c[0] === '예비비') c[n - 1] = SHOP_TOTAL - total;
      }
      return pre + tr(r.n, c, 'r-' + r.t);
    }).join('');

    var letters = '<tr class="abc"><th></th>';
    for (var i = 0; i < n; i++) letters += '<th scope="col">' + LET[i] + '</th>';
    $('xlTable').innerHTML = '<thead>' + letters + '</tr></thead><tbody>' + body + '</tbody>';
    $('xlTabs').innerHTML = SHOP_SHEETS.map(function (s, i) { return '<button type="button" data-sheet="' + i + '" class="' + (i === cur ? 'on' : '') + '" aria-pressed="' + (i === cur) + '">' + s.name + '</button>'; }).join('');
  }

  return {
    isOpen: function () { return open; },
    show: function (team) {
      cur = Math.max(0, SHOP_SHEETS.findIndex(function (s) { return s.team === team; }));
      open = true; $('xl').classList.remove('hidden'); document.body.style.overflow = 'hidden';
      $('xlScroll').scrollTo(0, 0); $('xlClose').focus({ preventScroll: true });
    },
    hide: function () { open = false; $('xl').classList.add('hidden'); document.body.style.overflow = ''; },
    pick: function (i) { cur = i; $('xlScroll').scrollTo(0, 0); },
    render: render,
  };
})();
