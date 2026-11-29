// 涨跌停价内核回归测试：node tools/limit_calc_test.mjs
// 期望值由 Python Decimal(ROUND_HALF_UP) 独立算出，不来自本内核自身。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../limit-calc.js');

const CASES = [
  // [前收, 板块, opts, 期望涨停, 期望跌停, 说明]
  ['8.15', 'main', {}, '8.97', '7.34', '浮点会算成 7.33：一分之差决定封死与否'],
  ['2.48', 'main', {}, '2.73', '2.23', '主板 10%'],
  ['10.00', 'main', {}, '11.00', '9.00', '整价'],
  ['10.00', 'main', { st: true, date: '2026-06-30' }, '10.50', '9.50', 'ST 5%（2026-07-06 前）'],
  ['10.00', 'main', { st: true, date: '2026-07-06' }, '11.00', '9.00', 'ST 10%（分界日当天起）'],
  ['3.33', 'star', {}, '4.00', '2.66', '科创板 20%'],
  ['17.77', 'gem', {}, '21.32', '14.22', '创业板 20%'],
  ['1.07', 'bj', {}, '1.39', '0.75', '北交所 30%'],
  ['0.99', 'main', {}, '1.09', '0.89', '低价股'],
  ['12.34', 'main', {}, '13.57', '11.11', 'HALF_UP 进位'],
  ['5.55', 'main', { st: true, date: '2025-01-01' }, '5.83', '5.27', 'ST 5% 进位'],
  ['2.03', 'bj', {}, '2.64', '1.42', '北交所 30%'],
  ['7.335', 'main', {}, '8.07', '6.61', '三位小数前收先按 HALF_UP 折到分再算'],
];

let fail = 0;
for (const [prev, board, opts, expUp, expDown, note] of CASES) {
  let r;
  try { r = L.limitPrices(prev, board, opts); }
  catch (e) { console.log(`FAIL ${prev} ${board} 抛错: ${e.message}`); fail++; continue; }
  if (r.up !== expUp || r.down !== expDown) {
    console.log(`FAIL ${prev} ${board} ${JSON.stringify(opts)} 得 ${r.up}/${r.down} 期望 ${expUp}/${expDown} :: ${note}`);
    fail++;
  }
}
// 浮点反例必须被拦住：Math.round(8.15*0.9*100)/100 == 7.33
if (Math.round(8.15 * 0.9 * 100) / 100 !== 7.33) {
  console.log('WARN 浮点反例的环境行为已变，文档里的例子需复核');
}
if (L.limitPrices('1.00', 'main', { newStock5d: true }).up !== null) {
  console.log('FAIL 新股前 5 日应为无涨跌幅限制'); fail++;
}
console.log(fail === 0 ? `OK limit_calc ${CASES.length}/${CASES.length} 全部通过` : `FAILED ${fail}`);
process.exit(fail === 0 ? 0 : 1);
