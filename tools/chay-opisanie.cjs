// Случаи «описание не длиннее серверного предела» у teaApply и teaHold (Cafe13KPG#1168) без браузера:
//   node tools/chay-opisanie.cjs <корень клиента> [мутант]
// Сервер — cafe13-api 1740f06 (бой на 01.12.2026): app/routers/tea.py:132 NewCard.about и app/routers/master.py:123
// NewMasterRequest.about — Field(max_length=2000). Pydantic считает знаки (кодовые точки), не байты и не UTF-16:
// замер на стенде 1740f06 01.12.2026 08:33Z — 2000 «ч» → 201, 2001 → 422 string_too_long (до правки клиент печатал «код 422»).
// Подмен api ведёт себя как сервер: about длиннее 2000 кодовых точек — 422 в форме FastAPI, иначе 201.
// Мутанты (каждый обязан дать КРАСНОЕ и rc=1):
//   taf    — снята своя проверка длины в teaApplySend: подача уходит и получает 422;
//   thf    — то же в teaHoldSend;
//   utf16  — длина считается String.length (UTF-16): 2000 чашек «🍵» сервер примет, а клиент откажет;
//   schet  — счётчик у taf-about не показывает перебор (строка остатка вместо отказа).
// Коды: 0 — зелёное, 1 — КРАСНОЕ, 2 — ПРОВЕРКА НЕ ВЫПОЛНЕНА (код не загрузился или случай упал, Cafe13KPG#1137).
const vm = require('vm'), fs = require('fs');
const root = process.argv[2], mutant = process.argv[3] || '';
if (!root) { console.error('ПРОВЕРКА НЕ ВЫПОЛНЕНА: корень клиента первым аргументом'); process.exit(2); }
if (!['', 'taf', 'thf', 'utf16', 'schet'].includes(mutant)) { console.error('ПРОВЕРКА НЕ ВЫПОЛНЕНА: мутант неизвестен: ' + mutant); process.exit(2); }
process.on('uncaughtException', e => { console.log('ПРОВЕРКА НЕ ВЫПОЛНЕНА: случай упал — ' + (e && e.message || e)); process.exit(2); });
const MAX = 2000;   // литерал сервера, не константа клиента: прибор судит клиент по серверу
const calls = [];
const server = (m, u, body) => {
  if (m === 'POST' && (u === '/tea/card' || u === '/master/request')) {
    const n = Array.from(String(body && body.about || '')).length;
    if (n > MAX) return { status: 422, data: { detail: [{ type: 'string_too_long', loc: ['body', 'about'],
      msg: 'String should have at most 2000 characters', ctx: { max_length: 2000 } }] } };
    return { status: 201, data: {} };
  }
  return { status: 404, data: { detail: 'Not Found' } };
};
const ctx = { console, Date, Math, JSON, Object, Number, String, Array, RegExp, isNaN, isFinite, parseInt,
  document: { addEventListener() {}, getElementById() { return null; } }, window: {},
  SCREENS: {}, TITLES: {}, LIVE: true, current: 'home', FLASH: null, haptic() {}, render() {}, go() {}, refreshMe() {}, svg: () => '',
  failText: r => 'код ' + r.status, detailOf: r => r.data && typeof r.data.detail === 'string' ? r.data.detail : '',
  denyText: r => 'код ' + r.status, DATA: { member: { uid: 4242, balance: 5000 } }, API: '',
  calPicked: () => ({ ymd: '2026-12-10', from: '18:00', mins: 90, label: '10 дек 18:00' }), loadTeaMine() {},
  api(m, u, body) { calls.push({ m, u, body }); const r = server(m, u, body); return { then(f) { f(r); } }; } };
vm.createContext(ctx);
let src;
try {
  for (const f of ['js/00-slova.js', 'js/10-utility.js', 'js/09-afisha.js']) vm.runInContext(fs.readFileSync(root + '/' + f, 'utf8'), ctx, { filename: f });
  src = fs.readFileSync(root + '/js/22-ekrany-chay.js', 'utf8');
} catch (e) { console.log('ПРОВЕРКА НЕ ВЫПОЛНЕНА: код не загрузился — ' + e); process.exit(2); }
const sub = (a, b) => { if (!src.includes(a)) throw 'подмена не применилась: ' + mutant; src = src.replace(a, b); console.log('подлог наложен: ' + mutant); };
if (mutant === 'taf') sub("\n    : teaAboutOver(TAF.about) ? teaAboutLong(TAF.about)\n", '\n');
if (mutant === 'thf') sub("THF.err = !THF.title.trim() ? slovo('tea.hold.noTitle') : teaAboutOver(THF.about) ? teaAboutLong(THF.about) : '';", "THF.err = !THF.title.trim() ? slovo('tea.hold.noTitle') : '';");
if (mutant === 'utf16') sub("function teaAboutLen(s) { return String(s || '').replace(/[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]/g, '_').length; }",
  "function teaAboutLen(s) { return String(s || '').length; }");
if (mutant === 'schet') sub("var o = teaAboutOver(s); return o ? teaDeny(teaAboutLong(s))", "var o = 0; return o ? teaDeny(teaAboutLong(s))");
try { vm.runInContext(src, ctx, { filename: '22' }); }
catch (e) { console.log('ПРОВЕРКА НЕ ВЫПОЛНЕНА: код не загрузился — ' + e); process.exit(2); }
const R = c => vm.runInContext(c, ctx);
R(`TEA.share = 100; TEA.amount = 100`);
const ok = [];
const check = (name, got, want) => { ok.push(got === want); console.log((got === want ? '✓ ' : '✗ ') + name + ' — ' + got + (got === want ? '' : ', ждали ' + want)); };
const posts = u => calls.filter(c => c.m === 'POST' && c.u === u).length;
// итог подачи строкой: сколько POST ушло и что человек видит у формы (err — своё слово, deny — ответ сервера)
const apply = about => {
  calls.length = 0;
  R(`current = 'teaApply'; TAF = teaApplyBlank(null); TAF.about = ${JSON.stringify(about)}; TAF.price = '500'; TAF.h = '3'; TAF.m = '0'; teaApplySend()`);
  return 'POST ' + posts('/tea/card') + ' / ' + (R('TAF.err') || R('TAF.deny') || 'без отказа');
};
const hold = about => {
  calls.length = 0;
  R(`current = 'teaHold'; THF = { title: 'Пуэр', about: ${JSON.stringify(about)}, seats: '0', entry: '600', err: '', deny: '', money: false, busy: false, stale: null }; teaHoldSend()`);
  return 'POST ' + posts('/master/request') + ' / ' + (R('THF.err') || R('THF.deny') || 'без отказа');
};
const long1 = 'Описание длиннее 2000 знаков — укоротите на 1.';
const ch = n => 'ч'.repeat(n), cup = n => '🍵'.repeat(n);

check('О1 teaApply: 2001 знак — запрос не уходит, своё слово', apply(ch(2001)), 'POST 0 / ' + long1);
check('О2 teaApply: ровно 2000 — уходит (контроль: ручка жива)', apply(ch(2000)), 'POST 1 / без отказа');
check('О3 teaApply: 2000 чашек 🍵 (4000 UTF-16) — сервер примет, клиент пускает', apply(cup(2000)), 'POST 1 / без отказа');
check('О4 teaApply: 2001 чашка — своё слово', apply(cup(2001)), 'POST 0 / ' + long1);
check('О5 teaApply: 2050 — «укоротите на 50»', apply(ch(2050)), 'POST 0 / Описание длиннее 2000 знаков — укоротите на 50.');
check('О6 teaHold: 2001 знак — запрос не уходит, своё слово', hold(ch(2001)), 'POST 0 / ' + long1);
check('О7 teaHold: ровно 2000 — уходит', hold(ch(2000)), 'POST 1 / без отказа');
// счётчик у поля: остаток до предела и перебор — тем же словом, что отказ
const line = s => { try { return R(`teaAboutLine(${JSON.stringify(s)})`).replace(/<[^>]*>/g, ''); } catch (e) { return 'счётчика нет: ' + e.message; } };
check('О8 счётчик: пусто', line(''), 'Осталось знаков: 2000 из 2000');
check('О9 счётчик: 2000 — остаток 0', line(ch(2000)), 'Осталось знаков: 0 из 2000');
check('О10 счётчик: 2001 — отказ у поля', line(ch(2001)), long1);
// разметка обеих форм несёт счётчик под описанием
R(`TAF = teaApplyBlank(null); TAF.about = ${JSON.stringify(ch(2001))}; TEA.mine = { status: 'none', note: '', card: null }`);
let html = '';
try { html = R(`SCREENS.teaApply()`); } catch (e) { html = 'упал: ' + e; }
check('О11 teaApply: у taf-about счётчик с перебором', /id="taf-about-left"[^>]*>[\s\S]*?укоротите на 1/.test(html) ? 'есть' : 'нет', 'есть');
R(`THF = { title: 'Пуэр', about: ${JSON.stringify(ch(10))}, seats: '0', entry: '600', err: '', deny: '', money: false, busy: false, stale: null }`);
try { html = R(`SCREENS.teaHold()`); } catch (e) { html = 'упал: ' + e; }
check('О12 teaHold: у thf-about счётчик остатка', /id="thf-about-left"[^>]*>[\s\S]*?Осталось знаков: 1990 из 2000/.test(html) ? 'есть' : 'нет', 'есть');

const red = ok.filter(x => !x).length;
console.log(red ? 'КРАСНОЕ: ' + red + ' из ' + ok.length : 'ЗЕЛЁНОЕ: ' + ok.length + ' из ' + ok.length);
process.exit(red ? 1 : 0);
