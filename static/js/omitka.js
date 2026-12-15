/* Omítka: dekorativní stěrka vykreslená v canvasu.
   Výška a tón vznikají vrstvením tahů stěrkou (oblouky s ostrou hranou), přes ně jemné zrno.
   Pak normály a boční světlo. Bez knihoven, bez smyčky v klidu: kreslí se jen při pohybu světla. */
(function () {
  'use strict';

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Perlinův gradientní šum, výstup zhruba -1..1. */
  function perlin(seed) {
    var r = rng(seed), p = new Uint8Array(512), i, j, t;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { j = (r() * (i + 1)) | 0; t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 256; i++) p[i + 256] = p[i];
    var GX = [1, -1, 1, -1, 1.41, -1.41, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.41, -1.41];
    function g(h, x, y) { h &= 7; return GX[h] * x + GY[h] * y; }
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      xi &= 255; yi &= 255;
      var u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), w = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
      var aa = p[p[xi] + yi], ba = p[p[xi + 1] + yi], ab = p[p[xi] + yi + 1], bb = p[p[xi + 1] + yi + 1];
      var x1 = g(aa, xf, yf) + (g(ba, xf - 1, yf) - g(aa, xf, yf)) * u;
      var x2 = g(ab, xf, yf - 1) + (g(bb, xf - 1, yf - 1) - g(ab, xf, yf - 1)) * u;
      return (x1 + (x2 - x1) * w) * 0.72;
    };
  }

  function fbm(n, x, y, okt) {
    var s = 0, a = 0.5, f = 1, norm = 0;
    for (var o = 0; o < okt; o++) { s += a * n(x * f, y * f); norm += a; a *= 0.5; f *= 2.03; }
    return s / norm;
  }

  /* Typy povrchu.
     tahy: hustota tahů na 100 000 px², sirka/delka tahu (px), krok = výškový schod hrany (px),
     hrana = ostrost hrany (px), ton = jak moc tah mění odstín, zrno = jemná textura (px, měřítko),
     mrak = velká skvrnitost, lesk/exp = odlesk, metal = barevný odlesk. */
  var TYPY = {
    stuk:        { tahy: 90, sirka: [30, 90],  delka: [0.1, 0.3], srp: 0.9, sila: [0.25, 0.7], krok: 0.16, hrana: 2.2, ton: 0.13, zrno: [0.03, 3],   mrak: 0.10, lesk: 0.75, exp: 46, metal: 0 },
    mikrocement: { tahy: 22, sirka: [70, 170], delka: [0.12, 0.35], srp: 0.8, sila: [0.3, 0.8], krok: 0.12, hrana: 3.5, ton: 0.07, zrno: [0.07, 1.4], mrak: 0.13, lesk: 0.16, exp: 12, metal: 0 },
    tadelakt:    { tahy: 26, sirka: [50, 130], delka: [0.12, 0.35], srp: 0.8, sila: [0.3, 0.8], krok: 0.22, hrana: 9,   ton: 0.09, zrno: [0.04, 2.2], mrak: 0.16, lesk: 0.42, exp: 20, metal: 0 },
    beton:       { tahy: 6,  sirka: [90, 220], delka: [0.15, 0.4], srp: 0.6, sila: [0.3, 0.7], krok: 0.08, hrana: 4,   ton: 0.05, zrno: [0.1, 1.6],  mrak: 0.2,  lesk: 0.06, exp: 9,  metal: 0, pory: 1 },
    metal:       { tahy: 80, sirka: [30, 90],  delka: [0.1, 0.3], srp: 0.9, sila: [0.25, 0.7], krok: 0.18, hrana: 2.6, ton: 0.2,  zrno: [0.03, 3],   mrak: 0.12, lesk: 1.1,  exp: 30, metal: 1 },
    fasada:      { tahy: 0,  sirka: [0, 0],    delka: [0, 0], srp: 0, sila: [0, 0], krok: 0,    hrana: 1,   ton: 0,    zrno: [0.55, 0.9], mrak: 0.07, lesk: 0.02, exp: 8,  metal: 0, zrnitost: 1 }
  };

  function smooth(e0, e1, x) { var t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  /* Vrství tahy stěrkou do výškové mapy hm a tónu tn (obojí velikosti W×H, měřítko s px na CSS px). */
  function tahy(hm, tn, W, H, s, T, r) {
    var plocha = (W / s) * (H / s), N = Math.round(plocha / 100000 * T.tahy);
    var smer = r() * Math.PI; /* převládající směr práce řemeslníka */
    for (var k = 0; k < N; k++) {
      var sirka = (T.sirka[0] + r() * (T.sirka[1] - T.sirka[0])) * s;
      var R = (180 + r() * 620) * s;                       /* poloměr oblouku = švih ruky */
      var oblouk = T.delka[0] + r() * (T.delka[1] - T.delka[0]); /* délka v radiánech */
      var px = r() * W, py = r() * H;                      /* bod na tahu */
      var a0 = smer + (r() - 0.5) * 2.2 + (r() < 0.5 ? 0 : Math.PI);
      var cx = px - Math.cos(a0) * R, cy = py - Math.sin(a0) * R;
      var lvl = (r() - 0.5) * 2, tone = (r() - 0.5) * 2, grad = (r() - 0.5) * 1.4, nakl = (r() - 0.5) * 1.6, sila = T.sila[0] + r() * (T.sila[1] - T.sila[0]);
      var pul = sirka / 2, hrana = T.hrana * s;
      var ext = R * Math.sin(Math.min(oblouk, 1.5)) + sirka;
      var x0 = Math.max(0, (px - ext) | 0), x1 = Math.min(W - 1, (px + ext) | 0);
      var y0 = Math.max(0, (py - ext) | 0), y1 = Math.min(H - 1, (py + ext) | 0);
      var rIn = R - pul, rOut = R + pul, rIn2 = rIn * rIn, rOut2 = rOut * rOut;
      for (var y = y0; y <= y1; y++) {
        var dy = y - cy, i = y * W + x0;
        for (var x = x0; x <= x1; x++, i++) {
          var dx = x - cx, d2 = dx * dx + dy * dy;
          if (d2 < rIn2 || d2 > rOut2) continue;
          var da = Math.atan2(dy, dx) - a0;
          if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
          var t = Math.abs(da) / oblouk; if (t > 1) continue;
          var d = Math.sqrt(d2) - R;                          /* napříč tahem */
          var pw = pul * (1 - t * t * T.srp);                 /* srpek: ke koncům se zužuje */
          if (Math.abs(d) > pw) continue;
          var a = smooth(pw, pw - hrana, Math.abs(d)) * (1 - smooth(0.6, 1, t)) * sila;
          if (a <= 0) continue;
          var u = d / pw;
          hm[i] += (lvl * T.krok + nakl * T.krok * u - hm[i] * 0.85) * a;
          tn[i] += (tone + grad * u - tn[i]) * a * 0.8;
        }
      }
    }
  }

  function hex(c) {
    c = c.replace('#', '');
    return [parseInt(c.slice(0, 2), 16) / 255, parseInt(c.slice(2, 4), 16) / 255, parseInt(c.slice(4, 6), 16) / 255];
  }

  /* Připraví povrch: normály a tón. s = kolik pixelů canvasu na 1 CSS px. */
  function povrch(w, h, typ, seed, s) {
    var T = TYPY[typ] || TYPY.mikrocement, r = rng(seed * 7919 + 13);
    var A = perlin(seed), B = perlin(seed + 11), M = perlin(seed + 37);
    var W = w + 2, H = h + 2, n2 = W * H, hm = new Float32Array(n2), tn = new Float32Array(n2), x, y, i;
    if (T.tahy) tahy(hm, tn, W, H, s, T, r);
    var za = T.zrno[0], zm = T.zrno[1];
    for (y = 0, i = 0; y < H; y++) {
      for (x = 0; x < W; x++, i++) {
        var X = (x - 1) / s, Y = (y - 1) / s;
        var z = fbm(A, X / zm, Y / zm, 2);
        if (T.zrnitost) z = z > 0 ? Math.sqrt(z) : -Math.sqrt(-z) * 0.6; /* zrna písku ve fasádní omítce */
        hm[i] += z * za + fbm(B, X / 90, Y / 90, 3) * T.krok * 0.6;
        if (T.pory) { var q = B(X / 2.3 + 40, Y / 2.3); if (q > 0.42) hm[i] -= (q - 0.42) * 3; }
      }
    }
    var n = w * h, nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), mo = new Float32Array(n);
    var k = s / 2; /* výška v CSS px → sklon */
    for (y = 0, i = 0; y < h; y++) {
      for (x = 0; x < w; x++, i++) {
        var c = (y + 1) * W + x + 1;
        var gx = (hm[c + 1] - hm[c - 1]) * k, gy = (hm[c + W] - hm[c - W]) * k;
        var l = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        nx[i] = -gx * l; ny[i] = -gy * l; nz[i] = l;
        mo[i] = fbm(M, x / s / 260, y / s / 260, 3) * T.mrak * 2 + tn[c] * T.ton;
      }
    }
    return { w: w, h: h, nx: nx, ny: ny, nz: nz, mo: mo, T: T };
  }

  /* az = směr světla ve stupních (0 = zprava, 90 = zdola), el = výška nad stěnou ve stupních. */
  function osvetli(ctx, P, barva, az, el) {
    var T = P.T, col = hex(barva), n = P.w * P.h;
    var ar = az * Math.PI / 180, er = el * Math.PI / 180;
    var Lx = Math.cos(er) * Math.cos(ar), Ly = Math.cos(er) * Math.sin(ar), Lz = Math.sin(er);
    var Hx = Lx, Hy = Ly, Hz = Lz + 1, hl = 1 / Math.sqrt(Hx * Hx + Hy * Hy + Hz * Hz);
    Hx *= hl; Hy *= hl; Hz *= hl;
    var flat = 0.42 + 0.7 * Lz;
    var sr = T.metal ? 0.35 + col[0] : 1, sg = T.metal ? 0.35 + col[1] : 1, sb = T.metal ? 0.35 + col[2] : 1;
    var hz0 = Math.pow(Hz, T.exp); /* odlesk rovné plochy, odečte se, ať plocha nesvítí celá */
    var img = ctx.createImageData(P.w, P.h), d = img.data, j = 0;
    for (var i = 0; i < n; i++, j += 4) {
      var nd = P.nx[i] * Lx + P.ny[i] * Ly + P.nz[i] * Lz; if (nd < 0) nd = 0;
      var sh = (0.42 + 0.7 * nd) / flat;
      var hd = P.nx[i] * Hx + P.ny[i] * Hy + P.nz[i] * Hz;
      var sp = hd > 0 ? (Math.pow(hd, T.exp) - hz0 * 0.6) * T.lesk : 0; if (sp < 0) sp = 0;
      var m = 1 + P.mo[i];
      var rr = col[0] * m * sh + sp * sr * 0.5, gg = col[1] * m * sh + sp * sg * 0.5, bb = col[2] * m * sh + sp * sb * 0.5;
      d[j] = rr > 1 ? 255 : rr * 255; d[j + 1] = gg > 1 ? 255 : gg * 255; d[j + 2] = bb > 1 ? 255 : bb * 255; d[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  /* Plocha = canvas s povrchem a světlem. */
  function Plocha(canvas, opt) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.opt = opt; this.az = opt.az || 225; this.el = opt.el || 38; this.cekam = false;
  }
  Plocha.prototype.priprav = function () {
    var r = this.c.getBoundingClientRect(), s = this.opt.kvalita || Math.min(window.devicePixelRatio || 1, 1.5);
    var max = this.opt.max || 1400;
    var w = Math.max(40, Math.round(Math.min(r.width * s, max))), h = Math.max(40, Math.round(w * (r.height / r.width)));
    s = w / r.width;
    this.c.width = w; this.c.height = h;
    this.P = povrch(w, h, this.opt.typ, this.opt.seed || 7, s);
    this.kresli();
  };
  Plocha.prototype.kresli = function () { osvetli(this.ctx, this.P, this.opt.barva, this.az, this.el); };
  Plocha.prototype.svetlo = function (az, el) {
    this.az = az; if (el != null) this.el = el;
    if (this.cekam) return; var self = this; this.cekam = true;
    requestAnimationFrame(function () { self.cekam = false; self.kresli(); });
  };
  Plocha.prototype.nastav = function (o) {
    var znovu = (o.typ && o.typ !== this.opt.typ) || (o.seed && o.seed !== this.opt.seed);
    for (var k in o) this.opt[k] = o[k];
    if (znovu) this.priprav(); else this.kresli();
  };

  window.Omitka = { Plocha: Plocha, TYPY: TYPY };
})();
