(function () {
  var klid = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 60); };

  /* hlavička */
  var hl = document.querySelector('.hlavicka');
  function plna() { hl.classList.toggle('plna', window.scrollY > 30); }
  plna(); window.addEventListener('scroll', plna, { passive: true });

  var burger = document.querySelector('.burger'), menu = document.getElementById('menu');
  if (burger) {
    burger.addEventListener('click', function () {
      var o = burger.getAttribute('aria-expanded') !== 'true';
      burger.setAttribute('aria-expanded', o); menu.classList.toggle('otevrene', o);
    });
    menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') { burger.setAttribute('aria-expanded', 'false'); menu.classList.remove('otevrene'); } });
  }

  /* malé vzorky: kreslí se, až se přiblíží */
  var male = document.querySelectorAll('canvas.pas, canvas.vzorek');
  var io = new IntersectionObserver(function (zaznamy) {
    zaznamy.forEach(function (z) {
      if (!z.isIntersecting) return;
      io.unobserve(z.target);
      var c = z.target;
      idle(function () {
        new Omitka.Plocha(c, { typ: c.dataset.typ, barva: c.dataset.barva, seed: +c.dataset.seed, az: 215, el: 40, max: 640 }).priprav();
      });
    });
  }, { rootMargin: '300px 0px' });
  male.forEach(function (c) { io.observe(c); });

  /* hero: štuk, světlo za myší a scrollem */
  var hc = document.querySelector('.hero-plocha');
  if (hc) {
    var hero = hc.parentNode, hp;
    var start = function () {
      hp = new Omitka.Plocha(hc, { typ: hc.dataset.typ, barva: hc.dataset.barva, seed: +hc.dataset.seed, az: 215, el: 38, max: 1280 });
      hp.priprav(); hc.classList.add('hotovo');
      if (klid) return;
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        hp.svetlo(215 + x * 140, 34 - y * 22);
      });
      window.addEventListener('scroll', function () {
        var p = Math.min(1, window.scrollY / hero.offsetHeight);
        if (p < 1) hp.svetlo(hp.az, 38 - p * 26);
      }, { passive: true });
    };
    if (document.readyState === 'complete') idle(start); else window.addEventListener('load', function () { idle(start); });
    var sirka = window.innerWidth;
    window.addEventListener('resize', function () {
      if (!hp || Math.abs(window.innerWidth - sirka) < 80) return;
      sirka = window.innerWidth; clearTimeout(hc._t); hc._t = setTimeout(function () { hp.priprav(); }, 250);
    });
  }

  /* vzorník */
  var vc = document.querySelector('.vz-plocha');
  if (vc) {
    var vp, zal = document.querySelectorAll('.vz-zalozky button'), pop = document.querySelector('.vz-popisek');
    var svetlo = document.querySelector('.vz-svetlo input');
    var stav = { typ: zal[0].dataset.id, seed: +zal[0].dataset.seed };
    var odstin = function () { return document.querySelector('.vz-odstiny input:checked'); };
    var popis = function () {
      var t = document.querySelector('.vz-zalozky [aria-selected=true]').textContent;
      pop.textContent = t + ' · odstín ' + odstin().dataset.nazev;
    };
    var vio = new IntersectionObserver(function (z) {
      if (!z[0].isIntersecting) return; vio.disconnect();
      idle(function () {
        vp = new Omitka.Plocha(vc, { typ: stav.typ, barva: odstin().value, seed: stav.seed, az: +svetlo.value, el: 36, max: 1100 });
        vp.priprav(); popis();
      });
    }, { rootMargin: '400px 0px' });
    vio.observe(vc);
    zal.forEach(function (b) {
      b.addEventListener('click', function () {
        zal.forEach(function (x) { x.setAttribute('aria-selected', x === b); });
        document.querySelectorAll('.vz-info').forEach(function (i) { i.hidden = i.dataset.pro !== b.dataset.id; });
        if (vp) vp.nastav({ typ: b.dataset.id, seed: +b.dataset.seed });
        popis();
      });
    });
    document.querySelectorAll('.vz-odstiny input').forEach(function (i) {
      i.addEventListener('change', function () { if (vp) vp.nastav({ barva: i.value }); popis(); });
    });
    svetlo.addEventListener('input', function () { if (vp) vp.svetlo(+svetlo.value); });
  }

  /* košík – ukázka */
  var pocet = document.querySelector('.kosik-pocet'), n = 0;
  document.querySelectorAll('.do-kosiku').forEach(function (b) {
    b.addEventListener('click', function () {
      n++; pocet.textContent = n; pocet.classList.add('pulz');
      setTimeout(function () { pocet.classList.remove('pulz'); }, 300);
      b.textContent = 'Přidáno'; b.classList.add('pridano');
      setTimeout(function () { b.textContent = 'Do košíku'; b.classList.remove('pridano'); }, 1400);
    });
  });

  /* odhalení sekcí */
  if (!klid) {
    var ro = new IntersectionObserver(function (z) {
      z.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('videt'); ro.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.radek, .produkt, .kroky li, .re-foto, .admin').forEach(function (el) {
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('odhal'); ro.observe(el); }
    });
  }

  /* formulář: demo / ostrý */
  document.querySelectorAll('form.formular').forEach(function (f) {
    var st = f.querySelector('.formular-stav');
    f.addEventListener('submit', function (e) {
      var endpoint = f.getAttribute('data-endpoint'), demo = f.getAttribute('data-demo') === '1';
      e.preventDefault();
      if (f.querySelector('.past input').value) return;
      if (demo || !endpoint) { st.textContent = 'Ukázka formuláře: nic se neodesílá. Po spuštění webu přijde zpráva na váš e-mail.'; return; }
      st.textContent = 'Odesílám…';
      fetch(endpoint, { method: 'POST', body: new FormData(f), headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error(r.status); f.reset(); st.textContent = 'Děkujeme, zpráva byla odeslána.'; })
        .catch(function () { st.textContent = 'Odeslání se nepodařilo. Napište nám prosím e-mailem.'; });
    });
  });
})();
