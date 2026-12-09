#!/usr/bin/env python3
"""
اختبار انحدار شامل لتطبيق «محفظتي الاحترافية».

التشغيل:
    pip install playwright && playwright install chromium
    python3 test_mahfazati.py --backup portfolio-backup-2026-12-09.json
    python3 test_mahfazati.py --app /path/to/folder --backup backup.json --skip-sw

الملف يبحث عن index.html و sw.js في مجلده (أو --app). لا يعدّل أي ملف لديك.
يخرج برمز 0 إن نجح كل شيء، و1 إن فشل أي اختبار.
"""
import argparse, json, os, re, sys, tempfile, threading, functools, datetime, http.server, socketserver
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--app', default=os.path.dirname(os.path.abspath(__file__)))
ap.add_argument('--backup', required=True)
ap.add_argument('--skip-sw', action='store_true')
args = ap.parse_args()

APP = os.path.abspath(args.app)
URL = 'file://' + os.path.join(APP, 'index.html')
D = json.load(open(args.backup, encoding='utf-8'))
DJ = json.dumps(D)
TMP = tempfile.mkdtemp()
TODAY = datetime.date.today().isoformat()

RES = []
SECTION = ['']


def sec(name):
    SECTION[0] = name
    print('\n== ' + name)


def ok(name, cond, info=''):
    RES.append((SECTION[0], name, bool(cond)))
    print(('  PASS ' if cond else '  FAIL ') + name + (('  [' + str(info) + ']') if info != '' else ''))


def near(a, b, tol=.01):
    return abs(a - b) <= tol


def new_page(b, w=390, h=844, state=DJ, http=False, url=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = ctx.new_page()
    pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: pg.errs.append('CON ' + m.text[:150]) if m.type == 'error' else None)
    pg.on('dialog', lambda dl: dl.accept())
    pg.goto(url or URL)
    if state is not None:
        pg.evaluate("(x)=>localStorage.setItem('wlt1',x)", state)
        pg.reload()
    pg.wait_for_timeout(600)
    return ctx, pg


def tab(pg, t, wait=300):
    pg.click(f'button[data-t="{t}"]')
    pg.wait_for_timeout(wait)


def undo(pg):
    pg.evaluate("document.getElementById('ubtn').hidden=false")
    pg.click('#ubtn')
    pg.wait_for_timeout(300)


def arm_click(pg, sel):
    pg.click(sel); pg.wait_for_timeout(150); pg.click(sel); pg.wait_for_timeout(300)


with sync_playwright() as P:
    B = P.chromium.launch()

    # ------------------------------------------------------------------
    sec('1. الأرقام الأساسية مقابل حساب مستقل')
    ctx, pg = new_page(B)
    c = pg.evaluate("(()=>{const c=C(),o={};for(const k in c){if(typeof c[k]==='number')o[k]=c[k]}return o})()")
    u, oz = D['usd'], D['oz']
    fx = {'USD': u, 'QAR': u / 3.64, 'SAR': u / 3.75, 'EGP': 1}
    gold_g = sum(x[4] for x in D['tx'] if x[0] == 'Gold')
    ok('الذهب: الجرامات', near(c['g'], gold_g, 1e-6), c['g'])
    ok('الذهب: القيمة', near(c['goldV'], gold_g * oz / 31.1034768 * u, .01))
    ok('الكريبتو: القيمة', near(c['crV'], D['man']['cr'] * u, .01))
    ok('البورصة: القيمة (أسهم + كاش)', near(c['app'], D['man']['sm'] + D['man']['sc'], .01))
    cash_ind = sum(a * fx.get(cu, 0) for _, cu, a in D['cash']) + sum(m['a'].get('Cash', 0) for m in D['im'])
    ok('النقدية: حسابات + نقد الدخل', near(c['cash'], cash_ind, .05), f"{c['cash']:.2f} vs {cash_ind:.2f}")
    cert_tx_after = [x for x in D['tx'] if x[0] == 'Cert' and x[1] > D['cert']['bd']]
    if not cert_tx_after:
        bal = D['cert']['c']
        for dt, r in D['cert']['rates']:
            if D['cert']['bd'] < dt <= TODAY:
                bal *= 1 + r
        ok('الشهادة: الفائدة المركّبة', near(c['cv'], bal, .05), f"{c['cv']:.2f} vs {bal:.2f}")
    else:
        print('  SKIP الشهادة: توجد عمليات شهادة بعد تاريخ الأساس')
    parts = c['goldV'] + c['app'] + c['crV'] + c['cv'] + c['cash'] + c['re'] + c['lib']
    ok('الإجمالي = مجموع المكوّنات', near(c['total'], parts, .05), f"{c['total']:.2f}")
    zk = pg.evaluate("({base:S.zk.base,paid:S.zk.paid,manual:!!S.zk.manual,ded:zkDed()})")
    if not zk['manual']:
        ok('أساس الزكاة = الإجمالي − العقار − الالتزامات', near(zk['base'], c['total'] - c['re'] - zk['ded'], 1), zk['base'])
    ok('لا أخطاء عند التحميل', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('2. العمليات: إضافة وحذف كل نوع')
    ctx, pg = new_page(B)
    TY = pg.evaluate("TY")
    W0 = pg.evaluate("C().total"); N0 = pg.evaluate("S.tx.length"); S0 = pg.evaluate("JSON.stringify(S.tx)")
    tab(pg, 'tx')
    vals = {'Gold': dict(eg='10000', gm='1.5'), 'Crypto': dict(us='10'), 'Stocks': dict(eg='5000'), 'Profit': dict(eg='300'),
            'Tathir': dict(eg='20'), 'Fee': dict(eg='50'), 'Library': dict(eg='700'), 'Cert': dict(eg='1000'),
            'RealEstate': dict(eg='900'), 'Other': dict(eg='10')}
    for ty in [t for t in TY if t in vals]:
        pg.select_option('#tf [name=ty]', ty); pg.fill('#tf [name=dt]', TODAY); pg.fill('#tf [name=ds]', 'اختبار-' + ty)
        for k in ('eg', 'us', 'gm'):
            pg.fill(f'#tf [name={k}]', vals[ty].get(k, ''))
        pg.click('button[data-a=add]'); pg.wait_for_timeout(250)
        n1 = pg.evaluate("S.tx.length")
        idx = pg.evaluate("S.tx.findIndex(x=>String(x[2])==='اختبار-%s')" % ty)
        added = n1 == N0 + 1 and idx >= 0
        if added:
            arm_click(pg, f'button[data-a=del][data-i="{idx}"]')
        ok(f'{ty}: إضافة ثم حذف', added and pg.evaluate("S.tx.length") == N0 and near(pg.evaluate("C().total"), W0), f'{n1}')
        tab(pg, 'tx', 120)
    ok('سجل العمليات كما كان بعد الدورات', pg.evaluate("JSON.stringify(S.tx)") == S0)
    pg.select_option('#tf [name=ty]', 'Gold'); pg.evaluate("document.querySelector('#tf [name=dt]').value=''")
    pg.fill('#tf [name=eg]', 'abc'); pg.fill('#tf [name=gm]', '-5')
    pg.click('button[data-a=add]'); pg.wait_for_timeout(250)
    ok('تاريخ/أرقام خاطئة تُرفض', pg.evaluate("S.tx.length") == N0)
    ok('لا أخطاء', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('3. الدخل الشهري')
    ctx, pg = new_page(B)
    tab(pg, 'in'); n0 = pg.evaluate("S.im.length"); W0 = pg.evaluate("C().total")
    for k, v in [('d', '2099-01-12'), ('q', '5000'), ('tq', '4000'), ('te', '60000'), ('hm', '12000'), ('Stocks', '10000'), ('Gold', '5000')]:
        pg.fill(f'#inf [name={k}]', v)
    pg.click('button[data-a=addim]'); pg.wait_for_timeout(400)
    rec = pg.evaluate("S.im.find(m=>m.d==='2099-01-12')")
    ok('إضافة سجل دخل', pg.evaluate("S.im.length") == n0 + 1 and rec is not None)
    if rec:
        ok('النقد المتبقي = المستلم − بيت − أخرى − استثمار', near(rec['a']['Cash'], 60000 - 12000 - sum(rec['ox'].values()) - 15000, .6), rec['a']['Cash'])
    undo(pg)
    ok('التراجع عن الدخل', pg.evaluate("S.im.length") == n0 and near(pg.evaluate("C().total"), W0))
    pg.fill('#inf [name=d]', '2099-01-12'); pg.fill('#inf [name=q]', '1000'); pg.fill('#inf [name=tq]', '5000'); pg.fill('#inf [name=te]', '100')
    pg.click('button[data-a=addim]'); pg.wait_for_timeout(300)
    ok('المحوّل أكبر من الدخل يُرفض', pg.evaluate("S.im.length") == n0)
    ok('لا أخطاء', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('4. الشهادة والزكاة والتحويل والأرباع')
    ctx, pg = new_page(B)
    W0 = pg.evaluate("C().total")
    tab(pg, 'inv'); pg.locator('[data-st="Cert"]').first.click(); pg.wait_for_timeout(300)
    nr = pg.evaluate("S.cert.rates.length")
    pg.fill('#cqd', '2099-12-31'); pg.fill('#cqr', '4.5'); pg.click('button[data-a=certadd]'); pg.wait_for_timeout(300)
    full = pg.evaluate("certCalc('9999-12-31').bal"); today_bal = pg.evaluate("certCalc().bal")
    ok('ربع مستقبلي يُركَّب في الإسقاط', full > today_bal * 1.04, f'{full:.0f} > {today_bal:.0f}')
    ok('الربع المستقبلي لا يغيّر ثروة اليوم', near(pg.evaluate("C().total"), W0))
    undo(pg); ok('التراجع عن نسبة الشهادة', pg.evaluate("S.cert.rates.length") == nr)
    if nr:
        pg.fill('#cqd', pg.evaluate("S.cert.rates[0][0]")); pg.click('button[data-a=certadd]'); pg.wait_for_timeout(200)
        ok('تاريخ ربع مكرر يُرفض', pg.evaluate("S.cert.rates.length") == nr)
    tab(pg, 'zk'); nh = pg.evaluate("S.zk.h.length")
    pg.fill('#zkLabel', 'اختبار'); pg.fill('#zkBase', '1000000'); pg.fill('#zkPaid', '25000'); pg.click('button[data-a=addZkYear]'); pg.wait_for_timeout(300)
    ok('إضافة دورة زكاة سابقة', pg.evaluate("S.zk.h.length") == nh + 1)
    tab(pg, 'pf')
    egp = pg.evaluate("S.cash.map((x,i)=>x[1]==='EGP'?i:-1).filter(i=>i>=0)")
    src = next((i for i in egp if pg.evaluate("S.cash[%d][2]" % i) >= 100), None)
    dst = next((i for i in egp if i != src), None)
    if src is not None and dst is not None:
        tot_b = pg.evaluate("S.cash.reduce((a,x)=>a+x[2],0)")
        pg.select_option('#ctf', str(src)); pg.select_option('#ctt', str(dst)); pg.fill('#cta', '100'); pg.click('button[data-ct=mv]'); pg.wait_for_timeout(300)
        ok('التحويل يحفظ الثروة والمجموع', near(pg.evaluate("C().total"), W0) and near(pg.evaluate("S.cash.reduce((a,x)=>a+x[2],0)"), tot_b))
        pg.fill('#cta', '99999999'); pg.click('button[data-ct=mv]'); pg.wait_for_timeout(200)
        ok('تحويل أكبر من الرصيد يُرفض', near(pg.evaluate("C().total"), W0))
    else:
        print('  SKIP التحويل: لا حسابان بالجنيه')
    tab(pg, 'hl'); nq = pg.evaluate("S.q.length")
    pg.fill('#ql', '2099-Q1'); pg.click('button[data-a=qsnap]'); pg.wait_for_timeout(300)
    ok('تثبيت رصيد ربع', pg.evaluate("S.q.length") == nq + 1 and near(pg.evaluate("S.q.find(x=>x[0]==='2099-Q1')[1]"), W0, 1))
    ok('لا أخطاء', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('5. خطة السيارة والمحاكي')
    _t = datetime.date.today(); CAR_END = f'{_t.year + 2}-{_t.month:02d}-09'
    legacy = dict(D); legacy['car'] = {'target': 110000, 'end': CAR_END, 'buf': 3, 'salary': 5000, 'home': 1000, 'me': 800, 'other': 600, 'saved': 0, 'assets': 0, 'ship': 3000, 'cur': 'EGP'}
    ctx, pg = new_page(B, state=json.dumps(legacy))
    tab(pg, 'an')
    ok('ترحيل الشحن بالجنيه القديم إلى التخليص', pg.input_value('[data-car=ship]') == '0' and pg.input_value('[data-car=clr]') == '3000' and pg.input_value('[data-car=cur]') == 'QAR')
    pg.fill('[data-car=ship]', '500'); pg.keyboard.press('Tab'); pg.wait_for_timeout(300)
    K = pg.evaluate("carCost(carData())")
    ok('الإجمالي = السعر + الوديعة + الشحن + التخليص', near(K['total'], K['price'] + K['dep'] + K['ship'] + K['clr'], .01), K['total'])
    ok('التخليص بالجنيه يُحوَّل بسعر الريال', near(K['clr'], 3000 / K['q'], .01))
    for v in ('abc', '-5', ''):
        pg.fill('[data-wi=g]', v)
    pg.fill('[data-wi=g]', '٣٠'); pg.wait_for_timeout(150)
    ok('الأرقام العربية تُقرأ في المحاكي', 'جم ذهب' in pg.inner_text('#waOut'))
    pg.click('button[data-wa=clr]')
    gap = pg.evaluate("carCalc(carData()).gap")
    ok('بيانات الاختبار تنتج عجزًا فعليًا (شرط لجدوى اختبارات الملء)', gap > 0, round(gap))
    for which, field, cap in (('gold', 'g', None), ('cert', 'ce', "Math.floor(C().cv)"), ('cash', 'ca', "Math.floor(C().cash)")):
        pg.click('button[data-wa=clr]'); pg.click(f'button[data-wa={which}]')
        val = float(pg.input_value(f'[data-wi={field}]') or 0)
        msg = pg.inner_text('#waOut')
        capok = True if cap is None else val <= pg.evaluate(cap)
        ok(f'زر الملء من {field}: قيمة موجبة ولا تتجاوز المتاح', val > 0 and capok and 'أكبر من' not in msg, val)
    pg.click('button[data-wa=clr]'); pg.click('button[data-wa=gold]')
    out = pg.inner_text('#waOut')
    ok('الملء من الذهب يسدّ العجز كاملًا', 'تسدّ العجز كاملًا' in out)
    pg.click('button[data-wa=clr]'); pg.fill('[data-wi=ca]', '1000000000'); pg.wait_for_timeout(150)
    ok('نقدية أكبر من المتاح تُقصّ مع تنبيه', 'أكبر من المتاح' in pg.inner_text('#waOut'))
    pg.click('button[data-wa=clr]')
    pg.fill('[data-wi=g]', '10'); pg.fill('[data-wi=ce]', '5000'); pg.fill('[data-wi=cp]', '1')
    pg.click('button[data-wa=date]'); pg.wait_for_timeout(200)
    txt = pg.inner_text('#waOut')
    bs = pg.evaluate("carBS(carData())")
    if bs >= TODAY:
        ok('نافذة الزكاة تظهر مع التاريخ المقترح', 'نافذة الزكاة' in txt, bs)
    pg.fill('[data-wi=d]', '2000-01-01'); pg.wait_for_timeout(150)
    ok('تاريخ ماضٍ يُرفض', 'مضى' in pg.inner_text('#waOut'))
    due = pg.evaluate("S.zk.due")
    if due:
        dd = (datetime.date.fromisoformat(due) - datetime.timedelta(days=1)).isoformat()
        if dd >= TODAY:
            pg.fill('[data-wi=d]', dd); pg.wait_for_timeout(150)
            ok('صرف قبل موعد الزكاة الحالي = الدورة الجارية', 'الدورة الجارية' in pg.inner_text('#waOut'))
    pg.fill('[data-wi=d]', bs); pg.click('button[data-wa=save]'); pg.wait_for_timeout(400)
    saved = pg.evaluate("JSON.parse(localStorage.getItem('wlt1')).car.wi")
    ok('حفظ السيناريو', saved.get('g') == '10' and saved.get('ce') == '5000' and saved.get('d') == bs, saved)
    pg.reload(); pg.wait_for_timeout(600); tab(pg, 'an')
    ok('السيناريو يعود بعد إعادة التحميل', pg.input_value('[data-wi=g]') == '10' and pg.input_value('[data-wi=d]') == bs)
    pg.click('button[data-wa=del]'); pg.wait_for_timeout(400)
    ok('حذف السيناريو المحفوظ', pg.evaluate("JSON.parse(localStorage.getItem('wlt1')).car.wi") == {})
    with pg.expect_download() as dl:
        pg.locator('button[data-ics="1"]').first.click()
    ics = open(dl.value.path(), encoding='utf-8').read()
    ok('ملف ICS صالح البنية', ics.startswith('BEGIN:VCALENDAR') and ics.count('BEGIN:VEVENT') == ics.count('END:VEVENT'))
    ok('ICS يتضمن موعد شراء السيارة', 'آخر موعد مقترح لشراء السيارة' in ics or bs < TODAY, bs)
    ok('لا أخطاء', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('6. النسخ الاحتياطي والاستعادة والتشفير')
    ctx, pg = new_page(B)
    W0 = pg.evaluate("C().total"); tab(pg, 'hl')
    with pg.expect_download() as dl:
        pg.click('button[data-a=bk]')
    bj = json.load(open(dl.value.path(), encoding='utf-8'))
    ok('النسخة تحوي كل المفاتيح', set(D) <= set(bj), set(D) - set(bj))
    ok('عمليات النسخة مطابقة', bj['tx'] == D['tx'])
    arm_click(pg, 'button[data-a=rz]')
    ok('إعادة الضبط تفرّغ البيانات', pg.evaluate("S.tx.length") < len(D['tx']))
    tab(pg, 'hl'); pg.click('button[data-a=undo]'); pg.wait_for_timeout(500)
    ok('التراجع عن إعادة الضبط', pg.evaluate("S.tx.length") == len(D['tx']) and near(pg.evaluate("C().total"), W0, 1))
    f = os.path.join(TMP, 'bk.json'); open(f, 'w', encoding='utf-8').write(json.dumps(bj, ensure_ascii=False))
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(500); tab(pg, 'hl')
    pg.set_input_files('#backupFile', f); pg.click('button[data-a=rf]'); pg.wait_for_timeout(800)
    ok('استعادة ملف JSON', near(pg.evaluate("C().total"), W0, 1))
    tab(pg, 'hl'); pg.fill('#bkPw', 'TestPass123'); pg.fill('#bkPw2', 'TestPass123')
    with pg.expect_download() as dl2:
        pg.click('button[data-a=bke]')
    enc = open(dl2.value.path(), encoding='utf-8').read()
    ok('النسخة المشفّرة لا تكشف المحتوى', 'AES-GCM' in enc and '"tx"' not in enc and 'Gold' not in enc)
    ef = os.path.join(TMP, 'enc.json'); open(ef, 'w', encoding='utf-8').write(enc)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(500); tab(pg, 'hl')
    pg.fill('#bkPw', 'Wrong'); pg.set_input_files('#backupFile', ef); pg.click('button[data-a=rf]'); pg.wait_for_timeout(1500)
    ok('كلمة سر خاطئة لا تغيّر البيانات', pg.evaluate("S.tx.length") < len(D['tx']))
    pg.fill('#bkPw', 'TestPass123'); pg.click('button[data-a=rf]'); pg.wait_for_timeout(1800)
    ok('كلمة السر الصحيحة تستعيد', pg.evaluate("S.tx.length") == len(D['tx']) and near(pg.evaluate("C().total"), W0, 1))
    ok('لا أخطاء', not pg.errs, pg.errs[:2])
    ctx.close()

    # ------------------------------------------------------------------
    sec('7. حماية البيانات التالفة')
    ctx, pg = new_page(B, state=None)
    pg.evaluate("localStorage.setItem('wlt1','{not json, precious')"); pg.reload(); pg.wait_for_timeout(600)
    ok('نسخة من التالف محفوظة في wlt1_corrupt', pg.evaluate("localStorage.getItem('wlt1_corrupt')") == '{not json, precious')
    ok('التطبيق يعمل بعد التلف', pg.evaluate("!!document.querySelector('nav button[data-t]')"))
    ctx.close()

    # ------------------------------------------------------------------
    sec('8. مسح كل التبويبات في حالات قاسية')
    states = [('بياناتك', DJ), ('تخزين فارغ', None), ('JSON تالف', '{not json'), ('كائن فارغ', '{}'),
              ('بيانات مشوّهة', json.dumps({**D, 'usd': 0, 'oz': 'x', 'tx': [['Gold', 'bad', 'x', 0, 'z', 1e20], None, [1, 2]], 'cash': [['a', 'XXX', 5]], 'zk': None,
                                           'cert': {'c': -5, 'rates': 'no'}, 'car': 'str', 'goals': [['g', -1, 'bad']], 'im': 'no'})),
              ('أسعار صفرية', json.dumps({**D, 'usd': 0, 'oz': 0}))]
    for name, st in states:
        for w, h in ((390, 844), (1200, 800)):
            ctx, pg = new_page(B, w, h, state=st)
            issues = []
            try:
                for t in ['ov', 'inv', 'an', 'in', 'pf', 'tx', 'zk', 'hl']:
                    tab(pg, t, 220)
                    txt = pg.inner_text('#app')
                    dup = pg.evaluate("(()=>{const m={};document.querySelectorAll('[id]').forEach(e=>m[e.id]=(m[e.id]||0)+1);return Object.entries(m).filter(x=>x[1]>1).map(x=>x[0])})()")
                    bad = [x for x in ('NaN', 'undefined', 'Infinity', '[object') if x in txt]
                    ov = pg.evaluate("document.documentElement.scrollWidth-window.innerWidth")
                    if dup or bad or ov > 0 or 'تعذر عرض' in txt:
                        issues.append((t, dup, bad, ov))
                tab(pg, 'inv')
                for k in ['Gold', 'Stocks', 'Cert', 'Crypto', 'Cash', 'RE', 'Library']:
                    if pg.locator(f'[data-st="{k}"]').count():
                        pg.locator(f'[data-st="{k}"]').first.click(); pg.wait_for_timeout(200)
                        txt = pg.inner_text('#app')
                        if any(x in txt for x in ('NaN', 'undefined', 'Infinity', '[object')) or 'تعذر عرض' in txt:
                            issues.append(('st-' + k,))
                        tab(pg, 'inv', 100)
            except Exception as e:
                issues.append(('EXC', str(e)[:120]))
            ok(f'{name} @{w}', not issues and not pg.errs, (issues or pg.errs)[:2])
            ctx.close()

    # ------------------------------------------------------------------
    if not args.skip_sw:
        sec('9. عامل الخدمة (sw.js) والعمل دون اتصال')
        swsrc = open(os.path.join(APP, 'sw.js'), encoding='utf-8').read()
        ver = re.search(r"const VERSION='([^']+)'", swsrc)
        cache = 'mahfazati-' + (ver.group(1) if ver else '?')
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=APP)
        handler.log_message = lambda *a, **k: None
        socketserver.TCPServer.allow_reuse_address = True
        srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            if True:
                b2 = B
                ctx, pg = new_page(b2, state=DJ, url=f'http://127.0.0.1:{port}/index.html')
                pg.wait_for_timeout(2500)
                ok('العامل مسجَّل ومتحكّم', pg.evaluate("!!navigator.serviceWorker.controller"))
                ok('ذاكرة الإصدار الحالي فقط', pg.evaluate("caches.keys()") == [cache], cache)
                pg.reload(); pg.wait_for_timeout(1500)
                W = pg.evaluate("Math.round(C().total)")
                ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(1500)
                ok('يفتح دون اتصال بالأرقام نفسها', pg.evaluate("!!document.querySelector('nav button[data-t]')") and pg.evaluate("Math.round(C().total)") == W)
                ctx.set_offline(False)
                ok('لا أخطاء', not pg.errs, pg.errs[:2])
                ctx.close()
        finally:
            srv.shutdown()
    B.close()

# ----------------------------------------------------------------------
fails = [r for r in RES if not r[2]]
print('\n' + '=' * 50)
print(f'النتيجة: {len(RES) - len(fails)} نجح · {len(fails)} فشل · من {len(RES)}')
for s, n, _ in fails:
    print(f'  ✗ [{s}] {n}')
sys.exit(1 if fails else 0)
