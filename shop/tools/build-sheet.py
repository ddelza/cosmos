# plan.xlsx(엑셀 원본) → sheet.js(엑셀 표 화면 데이터). 엑셀을 바꾸면 plan.xlsx 를 덮어쓰고 다시 실행한다.
#   python -X utf8 shop/tools/build-sheet.py
# 엑셀의 품목과 plan.js 의 품목은 이름이 조금 달라서 (조, 예상 금액)으로 짝을 짓는다.
import json, os, subprocess
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
js = "global.window={};require(process.argv[1]);console.log(JSON.stringify(window.SHOP_TEAMS))"
teams = json.loads(subprocess.run(['node', '-e', js, os.path.join(ROOT, 'plan.js')], capture_output=True, encoding='utf8', check=True).stdout)
key = {}
for t in teams:
    for c in t['cats']:
        for name, _, price in c['items']:
            assert (t['id'], price) not in key, ('금액이 겹침', t['id'], price)
            key[t['id'], price] = [t['id'], c['id'], '*' if c.get('free') else name]

wb = openpyxl.load_workbook(os.path.join(ROOT, 'plan.xlsx'), data_only=True)
out = []
for ws in wb:
    team = int(ws.title[0]) if ws.title[0].isdigit() else 0
    rows, used, n = [], set(), ws.max_column
    for r in range(1, ws.max_row + 1):
        c = [ws.cell(r, i).value for i in range(1, n + 1)]
        c = ['' if v is None else v for v in c]
        a = str(c[0])
        row = {'n': r, 'c': c}
        if r == 1: row['t'] = 'title'
        elif c[1] in ('구분', '품목'): row['t'] = 'head'
        elif a in ('합계', '예비비', '예산'): row['t'] = 'sum'
        elif a.endswith('소계'): row['t'] = 'sub'
        elif not any(c[1:]): row['t'] = 'note'
        else:
            row['t'] = 'item'
            tm, price = (team, c[4]) if team else (int(c[6][0]), c[5])
            row['k'] = key[tm, price]
            used.add((tm, price))
        rows.append(row)
    want = {k for k in key if not team or k[0] == team}
    assert used == want, (ws.title, '짝이 안 맞음', want ^ used)
    out.append({'name': ws.title, 'team': team, 'cols': n, 'rows': rows})
with open(os.path.join(ROOT, 'sheet.js'), 'w', encoding='utf8', newline='\n') as f:
    f.write('// tools/build-sheet.py 가 plan.xlsx 에서 만든 파일. 직접 고치지 않는다.\nwindow.SHOP_SHEETS = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print([(s['name'], len(s['rows'])) for s in out])
