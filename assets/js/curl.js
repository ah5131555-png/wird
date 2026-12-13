/* وِرد — تقليب الورق
   الصفحتان تبقى نصًا حقيقيًا (حادًا وواضحًا): الورقة الحالية تُقنَّع بقوس متحرك
   فيظهر ما تحتها، وتُرسم حافة الورقة المنثنية وشريط ظهرها على canvas بظل متصل. */
(function () {
  'use strict';

  function start(host, pageEl, corner, opts) {
    var o = opts || {};
    var w = host.clientWidth || pageEl.clientWidth;
    var h = host.clientHeight || pageEl.clientHeight;
    if (!w || !h) return null;

    var cv = document.createElement('canvas');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:6;pointer-events:none';
    host.appendChild(cv);
    var ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);

    // لون الورقة من الصفحة نفسها حتى يوافق الثيم الفاتح والداكن
    function paperRGB() {
      var cs = getComputedStyle(pageEl);
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(cs.backgroundColor || '');
      if (!m || /rgba\(0,\s*0,\s*0,\s*0\)/.test(cs.backgroundColor)) {
        var cs2 = getComputedStyle(document.documentElement);
        var v = (cs2.getPropertyValue('--card') || '').trim();
        m = /#([0-9a-f]{6})/i.exec(v);
        if (m) return [parseInt(m[1].slice(0,2),16), parseInt(m[1].slice(2,4),16), parseInt(m[1].slice(4,6),16)];
        return [246, 238, 220];
      }
      return [+m[1], +m[2], +m[3]];
    }
    var base = paperRGB();
    function rgb2hsl(c) {
      var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, sl = 0, l = (mx + mn) / 2;
      if (mx !== mn) {
        var d = mx - mn;
        sl = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
        else if (mx === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
      }
      return [h, sl, l];
    }
    var hsl = rgb2hsl(base);
    function tone(l, a) {
      var h = hsl[0], sl = Math.min(1, hsl[1] * 0.9), L = Math.max(0, Math.min(1, l));
      function f(n) {
        var k = (n + h * 12) % 12;
        var aa = sl * Math.min(L, 1 - L);
        return Math.round(255 * (L - aa * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
      }
      return 'rgba(' + f(0) + ',' + f(8) + ',' + f(4) + ',' + (a == null ? 1 : a) + ')';
    }
    var L0 = hsl[2];
    var lFold = Math.min(1, L0 + 0.05);
    var lMid = Math.min(1, L0 + 0.19);
    var lCrest = Math.min(0.99, L0 + 0.46);

    var diag = Math.sqrt(w * w + h * h);
    var c = corner || { x: 0.16 * w, y: 0.94 * h };
    var bandRatio = o.band || 0.12;

    function set(p) {
      p = Math.max(0, Math.min(1, p));
      var R = 60 + p * (diag + 120);
      var band = R * bandRatio;

      // قناع على الصفحة الحالية: يُفرَّغ داخل القوس ليظهر ما تحته
      if (p <= 0.001) {
        pageEl.style.webkitMaskImage = 'none';
        pageEl.style.maskImage = 'none';
      } else {
        var g = 'radial-gradient(circle at ' + c.x.toFixed(1) + 'px ' + c.y.toFixed(1) + 'px, ' +
          'transparent ' + Math.max(0, R - band - 2.5).toFixed(1) + 'px, ' +
          '#000 ' + (R - band + 1.0).toFixed(1) + 'px)';
        pageEl.style.webkitMaskImage = g;
        pageEl.style.maskImage = g;
      }

      ctx.clearRect(0, 0, w, h);
      if (p <= 0.001) return;

      // ظل الورقة على الصفحة الظاهرة تحتها (داخل القوس)
      var shadow = ctx.createRadialGradient(c.x, c.y, Math.max(0, R - band), c.x, c.y, Math.max(1, R - band + 110));
      shadow.addColorStop(0, 'rgba(0,0,0,0.45)');
      shadow.addColorStop(0.45, 'rgba(0,0,0,0.20)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(c.x, c.y, R - band + 110, 0, Math.PI * 2);
      ctx.arc(c.x, c.y, Math.max(0, R - band), 0, Math.PI * 2, true);
      ctx.fill('evenodd');

      // شريط ظهر الورقة بين نصف القطرين
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, R, 0, Math.PI * 2);
      ctx.arc(c.x, c.y, Math.max(0, R - band), 0, Math.PI * 2, true);
      ctx.clip('evenodd');
      var paper = ctx.createRadialGradient(c.x, c.y, Math.max(0, R - band), c.x, c.y, R);
      paper.addColorStop(0, tone(lFold));            // عند خط الانثناء
      paper.addColorStop(0.35, tone((lFold + lMid) / 2));
      paper.addColorStop(0.72, tone(lMid));
      paper.addColorStop(1, tone(lCrest));           // أعلى الانحناء
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // خط ظل رقيق عند خط الانثناء
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(0, R - band + 0.5), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // حد لامع رقيق على حافة الورقة
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(0, R - 0.6), 0, Math.PI * 2);
      ctx.strokeStyle = tone(Math.min(1, L0 + 0.42), 0.75);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // ظل خفيف على الصفحة الحالية قرب الحافة
      var outer = ctx.createRadialGradient(c.x, c.y, R, c.x, c.y, R + 90);
      outer.addColorStop(0, 'rgba(0,0,0,0.22)');
      outer.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(c.x, c.y, R + 90, 0, Math.PI * 2);
      ctx.arc(c.x, c.y, R, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
    }

    function destroy() {
      try { pageEl.style.webkitMaskImage = 'none'; pageEl.style.maskImage = 'none'; } catch (e) {}
      if (cv.parentNode) cv.parentNode.removeChild(cv);
    }

    set(0);
    return { set: set, destroy: destroy, width: w, height: h };
  }

  window.WirdCurl = { start: start, supported: true };
})();
