(function () {
  'use strict';

  var body = document.body;
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lastTrigger = null;
  var graph = null;

  /* ---------- Painéis ---------- */
  function currentPanel() {
    var id = decodeURIComponent(location.hash.slice(1));
    return panels.filter(function (p) { return p.id === id; })[0] || null;
  }

  function sync(moveFocus) {
    var open = currentPanel();
    panels.forEach(function (p) { p.classList.toggle('is-open', p === open); });
    body.classList.toggle('has-panel', !!open);
    if (open) {
      window.scrollTo(0, 0);
      if (moveFocus) open.querySelector('h2').focus({ preventScroll: true });
    } else if (moveFocus && lastTrigger) {
      lastTrigger.focus();
    }
    if (graph) graph.setPaused(!!open);
  }

  function closePanel() {
    if (!currentPanel()) return;
    history.pushState(null, '', location.pathname + location.search);
    sync(true);
  }

  if (panels.length) {
    document.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a') : null;
      if (link && link.classList.contains('close')) { e.preventDefault(); closePanel(); return; }
      if (link && link.closest('.menu')) { lastTrigger = link; return; }
      // clique no fundo fecha o painel aberto
      if (currentPanel() && !e.target.closest('.panel')) closePanel();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(); });
    window.addEventListener('hashchange', function () { sync(true); });
    sync(false);
  }

  /* ---------- Filtro de projetos ---------- */
  var filterBox = document.querySelector('.filters');
  if (filterBox) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.cards li'));
    var empty = document.querySelector('.empty');
    filterBox.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var cat = btn.getAttribute('data-filter');
      var shown = 0;
      Array.prototype.forEach.call(filterBox.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      cards.forEach(function (li) {
        var match = cat === 'todos' || li.getAttribute('data-cat').split(' ').indexOf(cat) !== -1;
        li.hidden = !match;
        if (match) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    });
  }

  /* ---------- Grafo de fundo ----------
     Nós: categorias, projetos e tecnologias, lidos dos cartões de projeto.
     Ao mudar um cartão no HTML, o grafo acompanha. */
  var canvas = document.getElementById('grafo');
  if (canvas && canvas.getContext) graph = startGraph(canvas);
  if (graph) graph.setPaused(!!currentPanel());

  function startGraph(canvas) {
    var ctx = canvas.getContext('2d');
    var nodes = [], links = [], byKey = {};
    var W = 0, H = 0, dpr = 1, raf = 0, paused = false, t = 0;
    var hover = null, drag = null, moved = false, ready = false;

    function node(key, label, type, href) {
      if (byKey[key]) return byKey[key];
      var n = { key: key, label: label, type: type, href: href || null, x: 0, y: 0, vx: 0, vy: 0, nb: [], phase: Math.random() * 6.28 };
      n.r = type === 'cat' ? 9 : type === 'proj' ? 6.5 : 3.5;
      nodes.push(n); byKey[key] = n;
      return n;
    }
    function link(a, b) { links.push([a, b]); a.nb.push(b); b.nb.push(a); }

    var catNames = {};
    Array.prototype.forEach.call(document.querySelectorAll('.filters button'), function (b) {
      catNames[b.getAttribute('data-filter')] = b.textContent.trim();
    });
    Array.prototype.forEach.call(document.querySelectorAll('.cards li'), function (li) {
      var a = li.querySelector('a');
      var p = node('p:' + a.getAttribute('href'), li.getAttribute('data-name'), 'proj', a.getAttribute('href'));
      li.getAttribute('data-cat').split(' ').forEach(function (c) {
        if (catNames[c]) link(node('c:' + c, catNames[c], 'cat'), p);
      });
      li.getAttribute('data-tech').split(',').forEach(function (tech) {
        tech = tech.trim();
        if (tech) link(p, node('t:' + tech, tech, 'tech'));
      });
    });
    if (!nodes.length) return null;
    // ordem do anel: a dos botões de filtro
    var cats = Object.keys(catNames).map(function (c) { return byKey['c:' + c]; }).filter(Boolean);

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ready && (reduceMotion || paused)) { settle(60); draw(); }
    }

    function step() {
      var cx = W / 2, cy = H / 2, i, j, a, b, dx, dy, d2, d, f;
      var area = Math.sqrt(W * H);
      var rep = area * 1.5, rest = Math.max(54, area * 0.075);
      // repulsão entre todos os nós
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j];
          dx = a.x - b.x; dy = a.y - b.y;
          d2 = dx * dx + dy * dy + 0.01;
          if (d2 > 160000) continue;
          d = Math.sqrt(d2); f = rep / d2;
          dx = dx / d * f; dy = dy / d * f;
          a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
        }
      }
      // molas das ligações
      for (i = 0; i < links.length; i++) {
        a = links[i][0]; b = links[i][1];
        dx = b.x - a.x; dy = b.y - a.y;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        f = Math.max(-0.6, Math.min(0.3, (d - (a.type === 'cat' ? rest * 1.5 : rest)) * 0.006));
        dx = dx / d * f; dy = dy / d * f;
        a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
      }
      // o texto do centro fica livre: os nós são empurrados para fora de uma elipse
      var rx = Math.min(W * 0.47, 430), ry = Math.min(H * 0.36, 290);
      // cada categoria tem um lugar num anel em volta do texto; o resto se pendura nelas
      for (i = 0; i < cats.length; i++) {
        a = cats[i];
        var home = anchor(i);
        a.vx += (home[0] - a.x) * 0.004;
        a.vy += (home[1] - a.y) * 0.004;
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        dx = a.x - cx; dy = a.y - cy;
        var e = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (e < 1 && a !== drag) {
          if (e < 0.0001) { dx = Math.cos(a.phase); dy = Math.sin(a.phase); e = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry); }
          f = (1 / Math.sqrt(e) - 1) * 0.3;
          a.x += dx * f; a.y += dy * f;
        }
        // as bordas da tela repelem de leve
        var mx = W < 700 ? 30 : 120;
        if (a.x < mx) a.vx += (mx - a.x) * 0.02; else if (a.x > W - mx) a.vx -= (a.x - W + mx) * 0.02;
        if (a.y < 50) a.vy += (50 - a.y) * 0.01; else if (a.y > H - 70) a.vy -= (a.y - H + 70) * 0.01;
        // deriva lenta, para o grafo nunca parar de todo
        a.vx += Math.cos(t * 0.6 + a.phase) * 0.012;
        a.vy += Math.sin(t * 0.5 + a.phase * 1.7) * 0.012;
        if (a === drag) { a.vx = 0; a.vy = 0; continue; }
        a.vx *= 0.86; a.vy *= 0.86;
        if (a.vx > 12) a.vx = 12; else if (a.vx < -12) a.vx = -12;
        if (a.vy > 12) a.vy = 12; else if (a.vy < -12) a.vy = -12;
        a.x += a.vx; a.y += a.vy;
        if (a.x < 16) a.x = 16; if (a.x > W - 16) a.x = W - 16;
        if (a.y < 16) a.y = 16; if (a.y > H - 30) a.y = H - 30;
      }
      t += 0.016;
    }

    function anchor(i) {
      var rx = Math.min(W * 0.47, 430), ry = Math.min(H * 0.36, 290);
      var ax = Math.max(rx * 0.6, Math.min(W / 2 - 110, rx + 170));
      var ay = Math.max(ry * 0.6, Math.min(H / 2 - 90, ry + 120));
      var ang = (W >= H ? 0 : -Math.PI / 2) + i * 6.2832 / cats.length;
      return [W / 2 + Math.cos(ang) * ax, H / 2 + Math.sin(ang) * ay];
    }

    function settle(n) { while (n--) step(); }

    function draw() {
      var i, a, b, n, lit;
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (i = 0; i < links.length; i++) {
        a = links[i][0]; b = links[i][1];
        lit = hover && (a === hover || b === hover);
        ctx.strokeStyle = lit ? 'rgba(255,201,51,0.85)' : hover ? 'rgba(169,180,204,0.07)' : 'rgba(169,180,204,0.2)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.textAlign = 'center';
      var small = W < 700;
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        lit = hover && (n === hover || hover.nb.indexOf(n) !== -1);
        var dim = hover && !lit;
        ctx.globalAlpha = dim ? 0.25 : 1;
        ctx.fillStyle = n === hover ? '#FFC933' : n.type === 'cat' ? '#FFC933' : n.type === 'proj' ? '#EEF2F8' : '#6F82AE';
        ctx.beginPath(); ctx.arc(n.x, n.y, n === hover ? n.r + 2 : n.r, 0, 6.2832); ctx.fill();
        if (lit || n.type === 'cat' || !small) {
          ctx.globalAlpha = lit ? 1 : dim ? 0.12 : n.type === 'tech' ? 0.4 : 0.75;
          ctx.fillStyle = '#EEF2F8';
          ctx.font = (n.type === 'cat' ? '600 13px ' : '12px ') + '"Source Sans 3", "Segoe UI", sans-serif';
          ctx.fillText(n.label, n.x, n.y + n.r + 14);
        }
      }
      ctx.globalAlpha = 1;
    }

    function frame() {
      step(); draw();
      raf = requestAnimationFrame(frame);
    }
    function play() {
      cancelAnimationFrame(raf); raf = 0;
      if (paused || document.hidden) return;
      if (reduceMotion) { draw(); return; }
      raf = requestAnimationFrame(frame);
    }

    function nearest(x, y) {
      var best = null, bd = 28 * 28;
      nodes.forEach(function (n) {
        var d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
        if (d < bd) { bd = d; best = n; }
      });
      return best;
    }

    window.addEventListener('pointermove', function (e) {
      if (paused || e.pointerType !== 'mouse') return;
      if (drag) { drag.x = e.clientX; drag.y = e.clientY; moved = true; }
      var h = drag || (e.target === canvas ? nearest(e.clientX, e.clientY) : null);
      if (h !== hover) {
        hover = h;
        canvas.style.cursor = h ? (h.href ? 'pointer' : 'grab') : '';
        if (reduceMotion) draw();
      } else if (reduceMotion && drag) draw();
    });
    canvas.addEventListener('pointerdown', function (e) {
      if (paused || e.pointerType !== 'mouse') return;
      drag = nearest(e.clientX, e.clientY); moved = false;
    });
    window.addEventListener('pointerup', function () {
      var n = drag; drag = null;
      // clique (sem arrastar) num projeto abre a página dele
      if (n && !moved && n.href) location.href = n.href;
    });
    document.addEventListener('visibilitychange', play);
    window.addEventListener('resize', resize);

    // início: cada categoria nasce no seu lugar do anel, com seus projetos e
    // tecnologias amontoados em volta; a simulação os espalha
    resize();
    cats.forEach(function (n, i) { var p = anchor(i); n.x = p[0]; n.y = p[1]; n.placed = true; });
    ['proj', 'tech'].forEach(function (type) {
      nodes.forEach(function (n, i) {
        if (n.type !== type) return;
        var near = n.nb.filter(function (m) { return m.placed; })[0] || cats[0];
        n.x = near.x + Math.cos(i * 2.4) * 24; n.y = near.y + Math.sin(i * 2.4) * 24; n.placed = true;
      });
    });
    ready = true;
    if (reduceMotion) settle(500);
    play();

    return {
      setPaused: function (p) {
        paused = p; hover = null; drag = null; canvas.style.cursor = '';
        if (p) { cancelAnimationFrame(raf); raf = 0; draw(); } else play();
      }
    };
  }
})();
