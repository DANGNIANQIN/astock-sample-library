// 第一方访问计数：GitHub Pages 没有访问日志，仓库 traffic 也不统计 Pages。
// 站点静态托管拿不到任何访问数据，于是用 1x1 图片打到自己的投递服务器。
// 记录路径 + 来源站点 origin：
//   - 只取 document.referrer 的站点根（scheme://host），丢掉 path/query ——
//     搜索词等隐私绝不写进日志；同源（站内跳转）不记，只有外部来源才有归因价值。
//   - img 用 no-referrer：浏览器不再额外发 referer 头，来源完全走我们显式的 ref 参数。
// 为什么必须记来源：sitemap/IndexNow 只证明「提交受理」，不能证明「搜索真的带来了人」。
//
// 2026-12-03 04:4x 两处加固（起因都是「测不到被当成 0」）：
// ① 路径按**脚本自身 URL** 解析，不再按页面 URL。旧版 fetch('tunnel-host.txt') 相对页面：
//    /sample/ 、/live/ 这类子目录页会去取 /sample/tunnel-host.txt（不存在）⇒ 信标永远发不出去，
//    那些页在报表里恒为 0 访问 —— 与「真的没人来」无法区分。
// ② 新增商品出口点击（ev=exit&to=<item_id>）。买家读完数据有没有真的去点商品，此前完全不可知：
//    闲鱼 web 详情页对所有人都不渲染、平台也不给站外转化回执。这是唯一能回答「站点→闲鱼」的数据。
//    事件委托绑定，页面无需改动；链接仍是直连，信标失败不影响点击。
//
// 记录格式（server_v2.js /hit）：
//   HIT p=<path> t=<cache-buster> ip=… cip=… ref=<来源站点根> ua=… ev=<view|exit> to=<item_id>
(function () {
  var SELF_SRC = '';
  try {
    var ss = document.getElementsByTagName('script');
    for (var i = 0; i < ss.length; i++) {
      if (ss[i].src && /hit\.js(\?|$)/.test(ss[i].src)) { SELF_SRC = ss[i].src; break; }
    }
  } catch (e) {}
  var BASE = SELF_SRC ? SELF_SRC.replace(/[^/]*(\?.*)?$/, '') : '';
  var hostPromise = null;

  function tunnelHost() {          // 隧道换域名不用改代码：域名始终从站点根的 tunnel-host.txt 取
    if (!hostPromise) {
      hostPromise = fetch(BASE + 'tunnel-host.txt', { cache: 'no-store' })
        .then(function (r) { return r.text(); })
        .then(function (h) {
          h = (h || '').trim();
          return (h && h.indexOf('.') > 0 && h.indexOf(' ') < 0) ? h : '';
        })
        .catch(function () { return ''; });
    }
    return hostPromise;
  }

  function refOrigin() {
    try {
      if (document.referrer) {
        var ru = new URL(document.referrer);
        if (ru.origin !== location.origin) return ru.origin;   // 仅外部来源
      }
    } catch (e) {}
    return '';
  }

  function beacon(ev, to, keepalive) {
    tunnelHost().then(function (h) {
      if (!h) return;
      var url = 'https://' + h + '/hit?p=' + encodeURIComponent(location.pathname) +
        '&ref=' + encodeURIComponent(refOrigin()) +
        '&ev=' + encodeURIComponent(ev || 'view') +
        (to ? '&to=' + encodeURIComponent(to) : '') +
        '&t=' + Date.now().toString(36);
      // 出口点击会立刻跳走（同标签页），Image() 请求常在导航时被中断 ⇒ 一次点击记不到。
      // sendBeacon 专为「页面卸载仍要送达」设计；失败再退回图片信标。
      if (keepalive && navigator.sendBeacon) {
        try { if (navigator.sendBeacon(url)) return; } catch (e) {}
      }
      var img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    }).catch(function () {});
  }

  window.__hitExit = function (page, to) { beacon('exit', to, true); };   // 供内联 onclick 显式调用

  beacon('view', '');

  // 商品出口点击（店铺首页 data-item / goofish 商品页 / fleamarket 深链）。捕获阶段，外层包裹不影响。
  // 2026-12-06 起主链指向店铺首页：`www.goofish.com/item?id=` 对未登录访客一律跳首页（四次实测），
  // 所以出口锚改成 href=personal?userId= + data-item=<id>，靠 data-item 记 to=<id>。
  try {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      var m = href.match(/goofish\.com\/item\?id=(\d+)/) || href.match(/^fleamarket:\/\/item\?id=(\d+)/);
      var to = m ? m[1] : (a.getAttribute('data-item') || '');
      if (!to) return;
      beacon('exit', to, true);
    }, true);
  } catch (e) {}
})();
