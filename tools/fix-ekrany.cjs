// Кнопка «Доработка» (#1152б) ↔ список экранов сервера, без браузера:
//   node tools/fix-ekrany.cjs <корень клиента> <problems.py сервера> [--самопроверка]
// Клиент шлёт в POST /problems `screen` — ключ SCREENS экрана, где нажата R11, и `client_version` — `v`+число из
// VERSION. Сервер (cafe13-api app/routers/problems.py) берёт `screen` только из закрытого списка `SCREENS = frozenset((…))`
// и `client_version` только по образцу `VERSION = r"^v[0-9]{1,6}$"`; иначе 422 — замечание не дойдёт.
// Прибор судит: (1) каждый ключ SCREENS клиента, где кнопка видна (все, кроме BARE и самой формы problem), есть в
// списке сервера; (2) clientVersion() клиента проходит образец сервера и не равен всей строке VERSION.
// Файл сервера берётся по sha БОЯ (`/health` → build_sha), а не по стволу api — его достаёт шаг ворот, не прибор:
// прибор сети не трогает. Коды: 0 — ЗЕЛЁНОЕ, 1 — КРАСНОЕ, 2 — ПРОВЕРКА НЕ ВЫПОЛНЕНА.
// (3) (Cafe13KPG#1157) R12 формы называет экран словом, а не ключом: prbTitle(k) каждого такого экрана — не пусто,
// не из пробелов, не сам ключ и не данные шапки (имя мастера/гостя в геттерах TITLES подменено меткой ДАННЫХ).
// Вне суда — служебные soon и frozen: их рисует render() ВМЕСТО экрана (js/21-navigaciya.js), current остаётся
// ключом экрана, и форма с них не открывается.
// --самопроверка: подлоги обязаны краснеть — сервер без одного ключа клиента; версия «вся строка VERSION»; снято
// слово одного экрана; слово teaMaster снято при живом имени мастера (данные шапки в форме); выдуманный ключ zzz
// даёт сам ключ без падения; слово и TITLES из пробелов не дают пустого названия.
const vm = require('vm'), fs = require('fs');
const root = process.argv[2], srv = process.argv[3], self = process.argv.includes('--самопроверка');
const fail = m => { console.log('ПРОВЕРКА НЕ ВЫПОЛНЕНА: ' + m); process.exit(2); };
if (!root || !srv) fail('нужны два довода: корень клиента и файл problems.py сервера');
if (!fs.existsSync(srv)) fail('нет файла сервера ' + srv);

// ── клиент: js/*.js в vm, как vkladka-roditelya.cjs ──
const ctx = { console: { log() {}, warn() {}, error() {} }, Date, Math, JSON, Object, Number, String, Array, RegExp, isNaN,
  parseInt, parseFloat, isFinite,
  document: { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
    body: { setAttribute() {}, classList: { toggle() {}, add() {}, remove() {} } }, documentElement: { setAttribute() {}, style: {} } },
  window: { Telegram: undefined, location: { search: '', hash: '' }, addEventListener() {}, matchMedia() { return { matches: false, addEventListener() {} }; } },
  navigator: {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  setTimeout() {}, clearTimeout() {}, setInterval() {}, fetch() { return new Promise(() => {}); } };
ctx.self = ctx.window;
vm.createContext(ctx);
for (const f of fs.readdirSync(root + '/js').filter(f => /\.js$/.test(f)).sort()) {
  // верх файлов зовёт DOM и запуск; нужное — объявления таблиц и функций, наличие проверяется ниже
  try { vm.runInContext(fs.readFileSync(root + '/js/' + f, 'utf8'), ctx, { filename: f }); } catch (e) { /* ниже */ }
}
const R = c => vm.runInContext(c, ctx);
if (R('typeof SCREENS') !== 'object' || R('typeof BARE') !== 'object' || R('typeof clientVersion') !== 'function' ||
    R('typeof VERSION') !== 'string' || R('typeof prbTitle') !== 'function' || R('typeof SLOVA') !== 'object')
  fail('в клиенте нет SCREENS/BARE/clientVersion/VERSION/prbTitle/SLOVA — прибор не судит');
const keys = R('Object.keys(SCREENS)'), bare = R('Object.keys(BARE)');
const withFix = keys.filter(k => !bare.includes(k) && k !== 'problem');
const ver = R('clientVersion()'), VERSION = R('VERSION');
const SLUZH = ['soon', 'frozen'];
const named = withFix.filter(k => !SLUZH.includes(k));
if (SLUZH.some(k => !keys.includes(k))) fail('в SCREENS нет soon/frozen — список служебных устарел, прибор не судит');
// данные шапки: имя мастера карточки и гостя брони — меткой, чтобы их утечка в форму была видна
const DANN = 'ДАННЫЕ-ШАПКИ';
R(`TEA.card = { name: ${JSON.stringify(DANN)} }; TBQ.list = [{ id: 1, guest: ${JSON.stringify(DANN)} }]; param = 1;`);
const judgeTitles = () => named.map(k => {
  const t = R(`prbTitle(${JSON.stringify(k)})`);
  return typeof t !== 'string' || !t.trim() ? `R12 экрана «${k}»: пустое название — «Экран « »»`
    : t === k ? `R12 экрана «${k}»: в форме ключ «${k}», а не название (нет слова problem.screen.${k} и TITLES)`
    : t.includes(DANN) ? `R12 экрана «${k}»: в форме данные шапки «${t}», а не название (Д6)` : null;
}).filter(Boolean);
const word = k => 'SLOVA[LANG][' + JSON.stringify('problem.screen.' + k) + ']';
const swap = (k, v, f) => { const was = R(word(k)); R(`${word(k)} = ${JSON.stringify(v)}`); try { return f(); } finally { R(`${word(k)} = ${JSON.stringify(was)}`); } };

// ── сервер: литерал frozenset и образец версии из текста problems.py ──
const py = fs.readFileSync(srv, 'utf8');
const m = /^SCREENS = frozenset\(\(([\s\S]*?)\)\)/m.exec(py), vm_ = /^VERSION = r"([^"]+)"/m.exec(py);
if (!m) fail('в ' + srv + ' нет литерала `SCREENS = frozenset((…))` — форма сервера другая, прибор не судит');
if (!vm_) fail('в ' + srv + ' нет `VERSION = r"…"` — образца версии нет, прибор не судит');
const server = new Set([...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]));
if (server.size < 10) fail('в списке сервера ' + server.size + ' ключей — разбор не удался');
const pattern = new RegExp(vm_[1]);

const judge = (srvSet, v) => {
  const bad = withFix.filter(k => !srvSet.has(k)).map(k => `экран «${k}» с кнопкой «Доработка» не в списке сервера — 422`);
  if (!pattern.test(v)) bad.push(`client_version «${v}» не проходит образец сервера ${vm_[1]} — 422`);
  if (v === VERSION) bad.push(`client_version — вся строка VERSION «${VERSION}», ждали только «v»+число`);
  return bad;
};
if (self) {
  const cut = new Set(server); cut.delete(withFix[0]);
  const a = judge(cut, ver), b = judge(server, VERSION);
  const c = swap('home', undefined, judgeTitles), d = swap('teaMaster', undefined, judgeTitles);
  let z = null; try { z = R('prbTitle("zzz")'); } catch (e) { z = 'УПАЛ: ' + e.message; }
  const e = swap('home', '   ', () => { R('TITLES.home = "  "'); try { return R('prbTitle("home")'); } finally { R('delete TITLES.home'); } });
  const marks = [
    [a.length > 0, 'подлог «сервер без ' + withFix[0] + '»'],
    [b.length > 0, 'подлог «версия — вся строка VERSION»'],
    [c.some(x => x.includes('«home»')), 'подлог «снято слово problem.screen.home»'],
    [d.some(x => x.includes('«teaMaster»') && x.includes(DANN)), 'подлог «снято слово teaMaster при живом имени мастера»'],
    [z === 'zzz', 'выдуманный ключ zzz → в форме сам ключ, без падения (получено «' + z + '»)'],
    [e === 'home', 'слово и TITLES из пробелов → ключ, не пустое (получено «' + e + '»)'],
  ];
  for (const [okm, m] of marks) console.log((okm ? '✓ ' : '✗ ') + m + ' — ' + (okm ? 'как предсказано' : 'НЕ как предсказано'));
  const ok = marks.every(x => x[0]);
  console.log(ok ? `ЗЕЛЁНОЕ: самопроверка — ${marks.length} из ${marks.length} подлогов как предсказано` : 'КРАСНОЕ: самопроверка — подлог прошёл');
  process.exit(ok ? 0 : 1);
}
const bad = judge(server, ver).concat(judgeTitles());
for (const b of bad) console.log('✗ ' + b);
console.log(bad.length ? `КРАСНОЕ: ${bad.length}` :
  `ЗЕЛЁНОЕ: ${withFix.length} экранов с кнопкой — все в списке сервера (${server.size}); client_version «${ver}» по образцу ${vm_[1]}; ` +
  `R12 называет словом ${named.length} (без служебных ${SLUZH.join(', ')})`);
process.exit(bad.length ? 1 : 0);
