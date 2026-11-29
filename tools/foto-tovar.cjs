// Кадр товара бара, Cafe13KPG#1164, без браузера: node tools/foto-tovar.cjs <корень клиента> [мутант]
// Сервер — форма api#270 (слово api-s-w27 через парковый, 29.11): POST /photos (файл) → id; привязка
// POST /bar/photos {direction_id, product_id, kind: 'photo', upload_id} → кадр `new`; в меню его ставит куратор
// POST /bar/photos/{id}/approve {set_as_product_photo}. У товара в меню один кадр. Грузит только барная сторона
// (_needs_card_side, рамка 0.2). Клиент грузится целиком по index.html (tools/klient.cjs) в vm; DOM и сеть — заглушки.
// Мутанты (каждый обязан дать КРАСНОЕ своей строкой и rc=1):
//   vyklyuchatel — barCard снят из FOTO_ON;  privyazka — после загрузки на карточке привязки нет;
//   cepochka — цепочка заведения не привязывает кадр;  utverdit — кнопки «Утвердить фото» нет;
//   odin — у товара снова до трёх кадров;  rabotnik — блок виден вне барной стороны;
//   kurator — утверждать может бар без куратора;  kadr — квадрат «Снимок» не показывает кадр файлом.
'use strict';
const vm = require('vm'), path = require('path');
const root = process.argv[2], mutant = process.argv[3] || '';
if (!root) { console.error('корень клиента первым аргументом'); process.exit(2); }
const { klient } = require(path.resolve(__dirname, 'klient.cjs'));
const MUT = {
  vyklyuchatel: ['js/09-afisha.js', '                barCard: true };', '                };'],
  privyazka: ['js/08-kartochki.js', '  cardShotSend(pid, f.id).then(function (r) {', '  Promise.resolve({ status: 201, data: { id: 1 } }).then(function (r) {'],
  cepochka: ['js/08-kartochki.js', "shot = cardShotUp();", "shot = 0;"],
  utverdit: ['js/16-ekrany-bar.js', "(cardShotApprovable(c) ? '<button", "(false ? '<button"],
  odin: ['js/09-afisha.js', 'FOTO_MAX_OF = { barCard: 1 }', 'FOTO_MAX_OF = {}'],
  rabotnik: ['js/08-kartochki.js', "function cardShotForm() { return fotoForm('barCard') && (!LIVE || cardBarSide()); }", "function cardShotForm() { return fotoForm('barCard'); }"],
  kurator: ['js/08-kartochki.js', "(grant('admin') || grant('curator', CARDS.dir.id)) && c.lastPhoto", "(grant('admin') || grant('curator', CARDS.dir.id) || grant('bar', CARDS.dir.id)) && c.lastPhoto"],
  kadr: ['js/08-kartochki.js', "(c.lastPhotoUrl ? '<img src=\"' + esc(c.lastPhotoUrl) + '\" alt=\"\">' : svg(ICON.cam))", 'svg(ICON.cam)'],
};
if (mutant && !MUT[mutant]) { console.error('нет такого мутанта: ' + mutant); process.exit(2); }
let k;
try { k = klient(root); } catch (e) { console.error('НЕ ВЫПОЛНЕНО: ' + e.message); process.exit(2); }
const el = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, style: {}, setAttribute() {},
  addEventListener() {}, appendChild() {}, querySelector() { return null; }, querySelectorAll() { return []; } });
const ctx = { console, Date, Math, JSON, Object, Number, String, Array, RegExp, isNaN, parseInt, parseFloat, isFinite, Promise,
  document: { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; },
    querySelectorAll() { return []; }, createElement: el, body: el(), documentElement: el() },
  window: { Telegram: undefined, location: { search: '', hash: '' }, addEventListener() {}, matchMedia() { return { matches: false, addEventListener() {} }; } },
  navigator: {}, location: { search: '', hash: '' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  sessionStorage: { getItem() { return null; }, setItem() {} }, setTimeout() {}, clearTimeout() {}, setInterval() {},
  fetch() { return new Promise(() => {}); }, URL: { createObjectURL() { return 'blob:x'; }, revokeObjectURL() {} } };
ctx.window.document = ctx.document;
vm.createContext(ctx);
for (const f of k.files) {
  let text = f.text;
  if (MUT[mutant] && MUT[mutant][0] === f.file) {
    if (!text.includes(MUT[mutant][1])) { console.error('НЕ ВЫПОЛНЕНО: подмена не применилась: ' + MUT[mutant][1].slice(0, 60)); process.exit(2); }
    text = text.replace(MUT[mutant][1], MUT[mutant][2]); console.log('подлог наложен: ' + mutant);
  }
  try { vm.runInContext(text, ctx, { filename: f.file }); } catch (e) { /* верх файлов зовёт DOM; нужное — объявления, они подняты */ }
}
for (const fn of ['fotoBlock', 'fotoPick', 'cardCreate', 'cardShotBlock', 'cardShotApprove', 'fromCards', 'doAction']) {
  if (typeof ctx[fn] !== 'function') { console.error('НЕ ВЫПОЛНЕНО: нет функции ' + fn); process.exit(2); }
}
const R = c => vm.runInContext(c, ctx);
const ok = [];
const check = (name, got, want) => { ok.push(got === want); console.log((got === want ? '✓ ' : '✗ ') + name + ' — ' + got + (got === want ? '' : ', ждали ' + want)); };
const tick = () => new Promise(r => setImmediate(r));
const flush = async () => { for (let i = 0; i < 20; i++) await tick(); };
// сеть: каждая ручка — свой ответ; вызовы пишутся
ctx.__calls = [];
ctx.__reply = (m, p, b) => {
  if (m === 'POST' && p === '/photos') return { status: 201, data: { id: 900, url: '/photos/900/' + 'cd'.repeat(16) + '.jpg', squeezed: false } };
  if (m === 'POST' && p === '/bar/photos') return { status: 201, data: { id: 77, product_id: b.product_id, kind: 'photo', state: 'new' } };
  if (m === 'POST' && /^\/bar\/photos\/\d+\/approve$/.test(p)) return { status: 200, data: { id: +p.split('/')[3], state: 'approved' } };
  if (m === 'POST' && p === '/bar/products') return { status: 201, data: { id: 31, state: 'draft' } };
  if (m === 'POST' && /\/recipe$/.test(p)) return { status: 201, data: { lang: b.lang } };
  if (m === 'POST' && /\/state$/.test(p)) return { status: 200, data: { state: b.state } };
  if (m === 'GET' && /^\/bar\/products/.test(p)) return { status: 200, data: ctx.__list || [] };
  return { status: 404, data: { detail: 'нет' } };
};
R(`api = function (m, p, b) { __calls.push([m, p, b]); return Promise.resolve(__reply(m, p, b)); };
   fotoShrink = function (f) { return Promise.resolve({ blob: f, squeezed: false }); };
   render = function () {}; haptic = function () {};
   LIVE = true; DATA.member = { uid: 4242 }; DATA.role = 'member'; BW = { dirs: [] };`);
const calls = (m, p) => ctx.__calls.filter(c => c[0] === m && (typeof p === 'string' ? c[1] === p : p.test(c[1])));
const row = (over) => Object.assign({ id: 12, title: 'Да Хун Пао', group: 'Китайский чай', price: '350', state: 'active', recipes: ['ru'],
  photo_id: null, last_photo_id: null, last_photo_state: null }, over || {});
const setRole = role => R(`DATA.grants = ${JSON.stringify(role ? [{ role, dir: 3 }] : [])}; CARDS.dir = { id: 3, title: 'Бар' };`);
const view = (r) => { ctx.__list = [r]; R(`CARDS.list = fromCards(__list); current = 'barCard'; param = '${r.id}'; CARD.edit = 0;`); return R(`SCREENS.barCard('${r.id}')`); };
const file = { type: 'image/jpeg', size: 200000 };

(async () => {
  // ── права: блок «Фото» только барной стороне ──
  setRole('bar'); R('cardReset()');
  check('бар: на карточке в меню есть «Добавить фото»', view(row()).includes('data-foto="barCard"') ? 'есть' : 'нет', 'есть');
  setRole('worker'); R('cardReset()');
  check('работник: блока «Фото» нет (сервер снимок не даёт)', view(row({ state: 'draft' })).includes('data-foto="barCard"') ? 'есть' : 'нет', 'нет');
  setRole('curator'); R('cardReset()');
  check('куратор: блок «Фото» есть', view(row()).includes('data-foto="barCard"') ? 'есть' : 'нет', 'есть');

  // ── карточка: загрузка → привязка к позиции → «ждёт утверждения» ──
  setRole('bar'); R('cardReset()'); ctx.__calls.length = 0;
  view(row());
  ctx.__file = file; R("fotoPick('barCard', __file)"); await flush();
  check('карточка: файл ушёл на POST /photos', calls('POST', '/photos').length, 1);
  const bp = calls('POST', '/bar/photos');
  check('карточка: кадр привязан POST /bar/photos', bp.length, 1);
  check('карточка: тело привязки', bp[0] ? JSON.stringify(bp[0][2]) : 'нет вызова', JSON.stringify({ direction_id: 3, product_id: 12, kind: 'photo', upload_id: 900 }));
  check('карточка: после привязки список перечитан', calls('GET', /^\/bar\/products/).length, 1);
  check('карточка: заметка о привязке', R('CARD.note'), 'Фото прикреплено и ждёт утверждения куратора.');

  // ── один кадр у товара ──
  setRole('bar'); R('cardReset()');
  R("current = 'barCard'; fotoOf('barCard', 'new', [{ id: 901, url: 'x' }])");
  check('один кадр: при одном «Добавить фото» уже нет', R("fotoBlock('barCard', 'Добавить фото')").includes('data-foto="barCard"') ? 'есть' : 'нет', 'нет');

  // ── форма заведения: кадр привязывается звеном цепочки к рождённой позиции ──
  setRole('bar'); R('cardReset()'); ctx.__calls.length = 0; ctx.__list = [];
  R("CARDS.list = []; current = 'barCard'; param = 'new';");
  check('заведение: блок «Фото» в форме есть', R("SCREENS.barCard('new')").includes('data-foto="barCard"') ? 'есть' : 'нет', 'есть');
  ctx.__file = file; R("fotoPick('barCard', __file)"); await flush();
  check('заведение: до рождения позиции привязки нет', calls('POST', '/bar/photos').length, 0);
  R("CARD.v = { 'c-title': 'Шу Пуэр', 'c-group': 'Китайский чай', 'c-price': '300', 'c-mins': '', 'c-about': '' }; CARD.text = { ru: 'заварить' }; go = function () {};");
  R('cardCreate(false)'); await flush();
  const cb = calls('POST', '/bar/photos');
  check('заведение: кадр привязан к рождённой позиции', cb[0] ? cb[0][2].product_id + '/' + cb[0][2].upload_id : 'нет вызова', '31/900');
  const order = ctx.__calls.filter(c => c[0] === 'POST').map(c => c[1]);   // перечитывания (GET) — не звенья цепочки
  check('заведение: порядок — позиция, рецепт, кадр', order.slice(-3).join(' → '), '/bar/products → /bar/products/31/recipe → /bar/photos');

  // ── утверждение куратором ──
  const wait = row({ photo_id: null, last_photo_id: 77, last_photo_state: 'new', last_photo_url: '/photos/900/' + 'cd'.repeat(16) + '.jpg' });
  setRole('curator'); R('cardReset()');
  const vc = view(wait);
  check('куратор: у ждущего кадра «Утвердить фото»', vc.includes('data-action="c-photo-ok:12"') ? 'есть' : 'нет', 'есть');
  check('кадр файлом виден в квадрате «Снимок»', vc.includes('<img src="https://api.cafe13.club/photos/900/') ? 'виден' : 'значок', 'виден');
  ctx.__calls.length = 0;
  R("doAction('c-photo-ok:12')"); await flush();
  const ap = calls('POST', /^\/bar\/photos\/\d+\/approve$/);
  check('куратор: нажатие → POST /bar/photos/77/approve', ap[0] ? ap[0][1] + ' ' + JSON.stringify(ap[0][2]) : 'нет вызова', '/bar/photos/77/approve {"set_as_product_photo":true}');
  setRole('bar'); R('cardReset()');
  check('бар без куратора: «Утвердить фото» нет', view(wait).includes('c-photo-ok') ? 'есть' : 'нет', 'нет');
  setRole('curator'); R('cardReset()');
  check('куратор: утверждённый в меню — кнопки нет', view(row({ photo_id: 77, last_photo_id: 77, last_photo_state: 'approved' })).includes('c-photo-ok') ? 'есть' : 'нет', 'нет');

  const red = ok.filter(x => !x).length;
  console.log((red ? 'КРАСНОЕ: ' + red : 'ЗЕЛЁНОЕ: 0') + ' из ' + ok.length);
  process.exit(red ? 1 : 0);
})().catch(e => { console.error('НЕ ВЫПОЛНЕНО: ' + (e && e.stack || e)); process.exit(2); });
