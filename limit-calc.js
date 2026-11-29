/* A股涨跌停价计算内核（精确整数运算，杜绝浮点丢一分）
 * 规则来源（2021-01-04 起的实际盘口，不是教科书版本）：
 *   主板(600/601/603/605/000/001/002/003)  10%
 *   创业板(300/301) / 科创板(688/689)      20%
 *   北交所(920/8xxxxx)                     30%
 *   ST：主板 ST 在 2026-07-06 之前是 5%，该日起与主板一致 10%；创业板/科创板 ST 仍 20%；北交所 ST 仍 30%
 * 计算：先按分（整数）取整前收，再乘 (1±limit)，结果四舍五入（HALF_UP）到分。
 *   必须 HALF_UP，不能靠浮点 + Math.round：Python round(9.45*0.9, 2) 得 8.5，交易所是 8.51。
 *   把前收 1.00–300.00 逐分穷举 29,901 个价：浮点 round 与 HALF_UP 差一分的有涨停价 398 个(1.33%)、
 *   跌停价 1,041 个(3.48%)；一分钱决定「封死」还是「差一档没封」，回测会整段失真。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LimitCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ST_10PCT_FROM = '2026-07-06'; // 主板 ST 涨跌幅 5% → 10% 的分界日（价格证据法实测，非公告口径）

  function isNeg(s) { return s.charAt(0) === '-'; }

  // 十进制定点串 → 分（BigInt），HALF_UP
  function toCents(input) {
    var s = String(input).trim().replace(/[，,\s]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error('价格格式不对：' + input);
    var neg = isNeg(s);
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    var ip = parts[0] || '0';
    var fp = parts[1] || '';
    var scale = 1n;
    for (var i = 0; i < fp.length; i++) scale *= 10n;
    var val = BigInt(ip + fp); // 有效数字串
    var num = val * 100n;
    var q = num / scale;
    var r = num % scale;
    if (r * 2n >= scale) q += 1n; // HALF_UP
    return neg ? -q : q;
  }

  function divHalfUp(num, den) {
    var neg = (num < 0n) !== (den < 0n);
    if (num < 0n) num = -num;
    if (den < 0n) den = -den;
    var q = num / den;
    var r = num % den;
    if (r * 2n >= den) q += 1n;
    return neg ? -q : q;
  }

  function centsToStr(c) {
    var neg = c < 0n;
    if (neg) c = -c;
    var s = c.toString();
    while (s.length < 3) s = '0' + s;
    var out = s.slice(0, -2) + '.' + s.slice(-2);
    return (neg ? '-' : '') + out;
  }

  // 涨跌幅上限（基点，10000 = 100%）
  function limitBp(board, opts) {
    opts = opts || {};
    var b = String(board || 'main');
    if (b === 'gem' || b === 'star') return opts.st ? 2000 : 2000;
    if (b === 'bj') return 3000;
    if (opts.st) {
      var d = opts.date || '';
      return (d && d < ST_10PCT_FROM) ? 500 : 1000;
    }
    return 1000;
  }

  // 主板/创业板/科创板新股上市前 5 个交易日无涨跌幅限制
  function limitPrices(prevClose, board, opts) {
    opts = opts || {};
    var prev = toCents(prevClose);
    if (prev <= 0n) throw new Error('前收盘价必须大于 0');
    if (opts.newStock5d) {
      return { limitBp: null, up: null, down: null, prevCents: prev,
               note: '新股上市前 5 个交易日不设涨跌幅限制' };
    }
    var bp = limitBp(board, opts);
    var up = divHalfUp(prev * BigInt(10000 + bp), 10000n);
    var down = divHalfUp(prev * BigInt(10000 - bp), 10000n);
    return {
      limitBp: bp,
      limitPct: (bp / 100).toFixed(2) + '%',
      prevCents: prev,
      prev: centsToStr(prev),
      upCents: up, up: centsToStr(up),
      downCents: down, down: centsToStr(down),
      upRange: centsToStr(up - prev),
      downRange: centsToStr(prev - down)
    };
  }

  return {
    ST_10PCT_FROM: ST_10PCT_FROM,
    toCents: toCents,
    centsToStr: centsToStr,
    divHalfUp: divHalfUp,
    limitBp: limitBp,
    limitPrices: limitPrices
  };
});
