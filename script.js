(function () {
  'use strict';

  var body = document.body;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var panels = $$('.panel');
  var hero = $('.hero-inner');
  var heroBox = $('.hero');
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // celular: o grafo tem área própria abaixo do texto (mesma consulta em styles.css)
  var SMALL = window.matchMedia('(max-width: 40rem), (max-height: 30rem)');
  var LEAVE_MS = 120; // igual a --t-leave em styles.css
  var graph = null;

  /* ---------- Painéis ----------
     O endereço manda: #projetos abre o painel, #projetos/bi filtra por categoria,
     #projetos/tec-python por tecnologia, e #no/aw-board seleciona um projeto no grafo. */
  var shown = null;      // painel visível; null é a abertura
  var leaveTimer = 0;
  var lastTrigger = null;

  function route() {
    var parts = location.hash.slice(1).split('/');
    var panel = panels.filter(function (p) { return p.id === parts[0]; })[0] || null;
    return { panel: panel, filter: parts[1] || 'todos', node: parts[0] === 'no' ? parts[1] : null };
  }

  function apply(next, moveFocus) {
    $$('.leaving').forEach(function (el) { el.classList.remove('leaving'); });
    shown = next;
    panels.forEach(function (p) { p.classList.toggle('is-open', p === next); });
    body.classList.toggle('has-panel', !!next);
    $$('.bar-nav a').forEach(function (a) {
      if (next && a.getAttribute('href') === '#' + next.id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    if (graph) graph.setPaused(!!next);
    if (!next) hero.classList.add('entering');
    if (moveFocus) {
      if (next) $('h2', next).focus({ preventScroll: true });
      else if (lastTrigger) lastTrigger.focus({ preventScroll: true });
    }
  }

  function sync(moveFocus, instant) {
    var r = route();
    if (r.panel && r.panel.id === 'projetos') filterBy(r.filter);
    clearTimeout(leaveTimer);
    if (r.panel === shown && !instant) {
      $$('.leaving').forEach(function (el) { el.classList.remove('leaving'); });
      pick(r.node);
      return;
    }
    if (instant || motion.matches) { apply(r.panel, moveFocus); pick(r.node); return; }
    (shown || hero).classList.add('leaving');
    leaveTimer = setTimeout(function () { apply(r.panel, moveFocus); pick(r.node); }, LEAVE_MS);
  }

  function pick(slug) { if (slug && graph) graph.selectProject(slug); }

  function closePanel() {
    if (!route().panel) return;
    history.pushState(null, '', location.pathname + location.search);
    sync(true);
  }

  /* ---------- Filtro de projetos ---------- */
  var filterButtons = $$('.filters button');
  var cards = $$('.cards > li');
  var groups = $$('.group');
  var count = $('.count [role=status]');
  var clear = $('.clear');
  var currentFilter = 'todos';

  // nome de cada tecnologia a partir do endereço: 'power-bi' -> 'Power BI'
  var techNames = {};
  cards.forEach(function (li) {
    var names = li.getAttribute('data-tech').split(',');
    li.getAttribute('data-tec').split(' ').forEach(function (id, i) { techNames[id] = names[i]; });
  });

  function filterBy(key) {
    var tech = key.indexOf('tec-') === 0 && techNames[key.slice(4)] ? key.slice(4) : null;
    if (!tech && !filterButtons.some(function (b) { return b.getAttribute('data-filter') === key; })) key = 'todos';
    if (key === currentFilter) return;
    currentFilter = key;
    var n = 0;
    filterButtons.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-filter') === key ? 'true' : 'false');
    });
    cards.forEach(function (li) {
      var has = li.getAttribute(tech ? 'data-tec' : 'data-cat').split(' ').indexOf(tech || key) !== -1;
      li.hidden = key !== 'todos' && !has;
      if (!li.hidden) n++;
    });
    groups.forEach(function (g) { g.hidden = !$('.cards > li:not([hidden])', g); });
    count.textContent = n + (n === 1 ? ' projeto' : ' projetos') + (tech ? ' com ' + techNames[tech] : '');
    clear.hidden = key === 'todos';
    // reinicia a animação curta que confirma a troca
    $$('.cards').forEach(function (list) {
      list.classList.remove('changed');
      void list.offsetWidth;
      list.classList.add('changed');
    });
  }

  function setFilter(key) {
    // troca o endereço sem criar uma entrada no histórico a cada filtro
    history.replaceState(null, '', key === 'todos' ? '#projetos' : '#projetos/' + key);
    filterBy(key);
  }

  /* ---------- Eventos ---------- */
  if (panels.length && hero) {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.skip')) {
        e.preventDefault();
        (shown ? $('h2', shown) : $('.hero .btn')).focus();
        return;
      }
      if (t.closest('.brand')) { e.preventDefault(); closePanel(); return; }
      if (t.closest('.panel-head .close')) { closePanel(); return; }
      var filter = t.closest('.filters button');
      if (filter) { setFilter(filter.getAttribute('data-filter')); return; }
      if (t.closest('.clear')) { setFilter('todos'); filterButtons[0].focus(); return; }
      var link = t.closest('.bar-nav a, .hero a');
      if (link) { if (!shown) lastTrigger = link; return; }
      // clique no fundo fecha o painel aberto
      if (shown && !t.closest('.panel, .bar, .preview')) closePanel();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (shown) closePanel();
      else if (graph) graph.select(null);
    });
    window.addEventListener('hashchange', function () { sync(true); });
    window.addEventListener('popstate', function () { if (route().panel !== shown) sync(true); });
    hero.addEventListener('animationend', function () { hero.classList.remove('entering'); });

    var canvas = $('#grafo');
    if (canvas && canvas.getContext) graph = startGraph(canvas);
    sync(false, true);
  }

  /* ---------- Prévia do nó selecionado ---------- */
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }

  function showPreview(n) {
    var box = $('#previa');
    box.textContent = '';
    box.hidden = !n;
    if (!n) {
      if (route().node) history.replaceState(null, '', location.pathname + location.search);
      return;
    }
    var projects = n.nb.filter(function (m) { return m.type === 'proj'; });
    var kids = [], actions = [];
    function projectList() {
      return el('ul', {}, projects.map(function (p) {
        return el('li', {}, [el('a', { href: p.href, text: p.name })]);
      }));
    }
    if (n.type === 'proj') {
      kids.push(el('p', { 'class': 'cat', text: $('.cat', n.li).textContent }));
      kids.push(el('h2', { text: n.name }));
      kids.push(el('p', { text: $('.desc', n.li).textContent }));
      actions.push(el('a', { 'class': 'btn primary', href: n.href, text: 'Ver projeto' }));
      var demo = n.li.getAttribute('data-demo');
      if (demo) {
        actions.push(el('a', { 'class': 'btn', href: demo, target: '_blank', rel: 'noopener', text: n.li.getAttribute('data-demo-rotulo') },
          [el('span', { 'class': 'sr', text: ' (abre em nova aba)' })]));
      }
    } else {
      var total = projects.length + (projects.length === 1 ? ' projeto' : ' projetos');
      kids.push(el('p', { 'class': 'cat', text: n.type === 'cat' ? 'Categoria' : 'Tecnologia' }));
      kids.push(el('h2', { text: n.name }));
      kids.push(el('p', { text: n.type === 'cat' ? total + ' nesta categoria:' : 'Usada em ' + total + ':' }));
      kids.push(projectList());
      actions.push(el('a', { 'class': 'btn', href: '#projetos/' + n.id, text: 'Ver em Projetos' }));
    }
    if (actions.length) kids.push(el('div', { 'class': 'actions' }, actions));
    var close = el('button', { type: 'button', 'class': 'close', text: 'Fechar' });
    close.addEventListener('click', function () { graph.select(null); });
    kids.push(close);
    kids.forEach(function (k) { box.appendChild(k); });
    // no celular a prévia fica abaixo do mapa: traz para a tela
    if (SMALL.matches) box.scrollIntoView({ block: 'nearest', behavior: motion.matches ? 'auto' : 'smooth' });
  }

  /* ---------- Grafo de fundo ----------
     Nós: categorias, projetos e tecnologias, lidos dos cartões de projeto.
     A física esfria (heat) até parar; em repouso só há um balanço leve,
     calculado no desenho. Arrastar ou redimensionar reaquece. */
  function startGraph(canvas) {
    var ctx = canvas.getContext('2d');
    var STEP = 1 / 60, COLD = 0.01, COOLING = 0.985;
    var nodes = [], links = [], cats = [], byKey = {};
    var W = 0, H = 0, small = false, zone = null, stale = false;
    var TOP = 56; // altura da barra
    var heat = 1, clock = 0, last = 0, lag = 0, lastDraw = 0, raf = 0, paused = false;
    var hover = null, selected = null, drag = null, down = null;
    var dim = 0;         // 0 sem foco, 1 com um nó em foco
    var labelAge = 0;

    /* ----- montagem ----- */
    function node(key, label, type) {
      if (!byKey[key]) {
        byKey[key] = { label: label, name: label, type: type, x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0,
          nb: [], lit: 0, show: 0, want: false, side: [0, 1], phase: nodes.length * 2.4,
          r: type === 'cat' ? 10 : type === 'proj' ? 6 : 3 };
        nodes.push(byKey[key]);
      }
      return byKey[key];
    }
    function link(a, b) { links.push([a, b]); a.nb.push(b); b.nb.push(a); }

    function build() {
      var uses = {};
      nodes = []; links = []; byKey = {};
      var techs = function (li) { return li.getAttribute('data-tech').split(',').filter(Boolean); };
      cards.forEach(function (li) { techs(li).forEach(function (t) { uses[t] = (uses[t] || 0) + 1; }); });
      // ordem do anel: a dos botões de filtro
      filterButtons.slice(1).forEach(function (b) {
        node('c:' + b.getAttribute('data-filter'), b.textContent, 'cat').id = b.getAttribute('data-filter');
      });
      cats = nodes.slice();
      cards.forEach(function (li) {
        var p = node('p:' + li.getAttribute('data-nome'), li.getAttribute('data-curto'), 'proj');
        p.li = li; p.name = li.getAttribute('data-nome'); p.href = $('a', li).getAttribute('href'); p.id = li.getAttribute('data-slug');
        p.main = li.classList.contains('main'); // os principais são maiores
        if (p.main) p.r = 8;
        li.getAttribute('data-cat').split(' ').forEach(function (c) { link(byKey['c:' + c], p); });
        var ids = li.getAttribute('data-tec').split(' ');
        techs(li).forEach(function (t, i) {
          // em tela pequena ficam só as tecnologias que ligam dois projetos ou mais
          if (small && uses[t] < 2) return;
          var n = node('t:' + t, t, 'tech');
          n.id = 'tec-' + ids[i];
          link(p, n);
        });
      });
      // cada categoria nasce no seu lugar; projetos e tecnologias, em volta dela
      cats.forEach(function (n, i) { var h = home(i); n.x = h[0]; n.y = h[1]; n.placed = true; });
      ['proj', 'tech'].forEach(function (type) {
        nodes.forEach(function (n, i) {
          if (n.type !== type) return;
          var near = n.nb.filter(function (m) { return m.placed; })[0];
          n.x = near.x + Math.cos(i * 2.4) * 24; n.y = near.y + Math.sin(i * 2.4) * 24; n.placed = true;
        });
      });
      measure();
    }

    function font(n) { return (n.type === 'cat' ? '600 14px ' : n.main ? '600 13px ' : '13px ') + '"Source Sans 3", "Segoe UI", sans-serif'; }
    function measure() {
      nodes.forEach(function (n) { ctx.font = font(n); n.w = ctx.measureText(n.label).width; });
    }

    /* ----- espaço: a zona livre é a caixa real do texto da abertura ----- */
    function readZone() {
      var r = hero.getBoundingClientRect();
      if (r.width) zone = { x: r.left + r.width / 2, y: r.top + window.scrollY + r.height / 2, rx: r.width / 2 + (small ? 4 : 28), ry: r.height / 2 + (small ? 10 : 24) };

      else if (!zone) zone = { x: W / 2, y: H / 2, rx: Math.min(W * 0.46, 350), ry: Math.min(H * 0.33, 240) };
      else { zone.x = W / 2; zone.y = H / 2; }
    }

    function top() { return small ? zone.y + zone.ry : TOP; } // onde começa a área do grafo

    function home(i) {
      var n = cats.length;
      if (small) { // abaixo do texto, em fileiras
        var cols = W < 700 ? 3 : n, rows = Math.ceil(n / cols), row = Math.floor(i / cols), k = i % cols;
        var y0 = top() + 34, h = H - 40 - y0;
        return [W * (k + 0.5) / cols, y0 + h * (row + 0.5) / rows + (k % 2 ? 22 : -22)];
      }
      var ang = i * 2 * Math.PI / n;
      var y = zone.y + Math.sin(ang) * Math.min(H / 2 - 70, zone.ry + 110);
      return [zone.x + Math.cos(ang) * Math.min(W / 2 - 120, zone.rx + 170), Math.max(TOP + 44, y)];
    }

    function resize(force) {
      var w = window.innerWidth, isSmall = SMALL.matches;
      var visible = heroBox.offsetHeight > 0;
      var h = isSmall && visible ? heroBox.offsetTop + heroBox.offsetHeight : window.innerHeight;
      if (!w || !h) return; // aba ainda sem tamanho; o próximo resize resolve
      // no celular a barra de endereço muda só a altura; não vale refazer tudo
      if (!force && !stale && w === W && isSmall === small && Math.abs(h - H) < 120) return;
      var ox = W, oy = H, rebuild = !nodes.length || small || isSmall || stale;
      W = w; H = h; small = isSmall;
      stale = !visible; // medido com um painel aberto: refaz ao voltar para a abertura
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.height = small ? H + 'px' : '';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readZone();
      if (rebuild) { select(null); hover = drag = null; build(); settle(150); }
      else nodes.forEach(function (n) { n.x *= W / ox; n.y *= H / oy; });
      wake(0.6);
    }

    /* ----- física ----- */
    function step() {
      var area = Math.sqrt(W * (H - top())), rep = area * 1.5, rest = Math.max(small ? 40 : 54, small ? 0 : area * 0.07);
      var i, j, a, b, dx, dy, d, f;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j];
          dx = a.x - b.x; dy = a.y - b.y;
          d = dx * dx + dy * dy + 0.01;
          if (d > 90000) continue;
          f = rep * heat / (d * Math.sqrt(d));
          // categorias empurram mais, para abrir espaço em volta
          a.vx += dx * f * (b.type === 'cat' ? 1.8 : 1); a.vy += dy * f * (b.type === 'cat' ? 1.8 : 1);
          b.vx -= dx * f * (a.type === 'cat' ? 1.8 : 1); b.vy -= dy * f * (a.type === 'cat' ? 1.8 : 1);
        }
      }
      links.forEach(function (l) {
        dx = l[1].x - l[0].x; dy = l[1].y - l[0].y;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        f = Math.max(-0.6, Math.min(0.3, (d - rest * (l[0].type === 'cat' ? 1.5 : 1)) * 0.006)) * heat / d;
        l[0].vx += dx * f; l[0].vy += dy * f; l[1].vx -= dx * f; l[1].vy -= dy * f;
      });
      cats.forEach(function (n, k) {
        var h = home(k);
        n.vx += (h[0] - n.x) * 0.02 * heat; n.vy += (h[1] - n.y) * 0.02 * heat;
      });
      var mx = small ? 24 : 70, y0 = top();
      nodes.forEach(function (n) {
        if (n === drag) { n.vx = n.vy = 0; return; }
        if (n.x < mx) n.vx += (mx - n.x) * 0.03; else if (n.x > W - mx) n.vx -= (n.x - W + mx) * 0.03;
        if (n.y < y0 + 30) n.vy += (y0 + 30 - n.y) * 0.03; else if (n.y > H - 44) n.vy -= (n.y - H + 44) * 0.03;
        n.vx = Math.max(-12, Math.min(12, n.vx * 0.82));
        n.vy = Math.max(-12, Math.min(12, n.vy * 0.82));
        n.x += n.vx; n.y += n.vy;
        // sai da zona do texto pelo lado mais próximo
        var ex = zone.rx - Math.abs(n.x - zone.x), ey = zone.ry - Math.abs(n.y - zone.y);
        if (!small && ex > 0 && ey > 0) {
          if (ex < ey) n.x += (n.x < zone.x ? -1 : 1) * Math.min(ex, 6);
          else n.y += (n.y < zone.y ? -1 : 1) * Math.min(ey, 6);
        }
        n.x = Math.max(14, Math.min(W - 14, n.x)); n.y = Math.max(y0 + 14, Math.min(H - 26, n.y));
      });
      heat *= COOLING;
    }
    function settle(n) { while (n--) step(); }
    function wake(h) { heat = Math.max(heat, h); play(); }

    /* ----- rótulos: o mais importante fica; o que colidir some ----- */
    var SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    function labelAt(n, side, x, y) {
      var cx = x + side[0] * (n.r + 7 + n.w / 2);
      return [Math.max(n.w / 2 + 6, Math.min(W - n.w / 2 - 6, cx)), y + side[1] * (n.r + 12)];
    }
    function placeLabels() {
      var focus = drag || hover || selected;
      // os próprios pontos também ocupam lugar
      var placed = nodes.filter(function (n) { return n.type !== 'tech'; })
        .map(function (n) { return [n.x - n.r, n.y - n.r, n.x + n.r, n.y + n.r]; });
      var rank = function (n) { return n === focus ? 0 : focus && focus.nb.indexOf(n) !== -1 ? 1 : n.type === 'cat' ? 2 : n.main ? 3 : 4; };
      nodes.filter(function (n) { n.want = false; return n.type !== 'tech' || rank(n) < 2; })
        .sort(function (a, b) { return rank(a) - rank(b); })
        .forEach(function (n) {
          // tenta embaixo, em cima, à direita e à esquerda
          SIDES.some(function (side, k) {
            var at = labelAt(n, side, n.x, n.y), cx = at[0], cy = at[1];
            var box = [cx - n.w / 2 - 4, cy - 9, cx + n.w / 2 + 4, cy + 9];
            var hit = box[1] < TOP || box[3] > H || placed.some(function (o) {
              return box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1];
            });
            // não escreve em cima do texto da abertura
            hit = hit || (box[0] < zone.x + zone.rx - 16 && box[2] > zone.x - zone.rx + 16 &&
              box[1] < zone.y + zone.ry - 12 && box[3] > zone.y - zone.ry + 12);
            if (hit && !(n === focus && k === SIDES.length - 1)) return false;
            placed.push(box); n.want = true; n.side = side;
            return true;
          });
        });
    }

    /* ----- desenho ----- */
    function draw(dt) {
      var focus = drag || hover || selected;
      var k = dt === undefined ? 1 : 1 - Math.exp(-dt / 0.05); // cerca de 150 ms até o novo estado
      var sway = motion.matches || paused ? 0 : 1 - Math.min(1, heat * 4);
      var busy = false;
      function ease(v, to) { if (Math.abs(to - v) < 0.01) return to; busy = true; return v + (to - v) * k; }

      dim = ease(dim, focus ? 1 : 0);
      nodes.forEach(function (n) {
        var amp = n === drag ? 0 : sway * (n.type === 'cat' ? 1 : n.type === 'proj' ? 2 : 3);
        n.px = n.x + Math.cos(clock * 0.5 + n.phase) * amp;
        n.py = n.y + Math.sin(clock * 0.4 + n.phase * 1.7) * amp;
        n.lit = ease(n.lit, focus && (n === focus || focus.nb.indexOf(n) !== -1) ? 1 : 0);
        n.show = ease(n.show, n.want ? 1 : 0);
      });

      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      links.forEach(function (l) {
        var on = focus && (l[0] === focus || l[1] === focus);
        ctx.globalAlpha = on ? 0.2 + 0.6 * dim : 0.2 - 0.14 * dim;
        ctx.strokeStyle = on ? (focus === selected ? '#FFC933' : '#8FB0E8') : '#A9B4CC';
        ctx.beginPath(); ctx.moveTo(l[0].px, l[0].py); ctx.lineTo(l[1].px, l[1].py); ctx.stroke();
      });
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      nodes.forEach(function (n) {
        var level = 1 - 0.75 * dim * (1 - n.lit); // fora do foco, apaga
        ctx.globalAlpha = level * (n.type === 'tech' ? (small ? 0.4 : 0.75) + 0.25 * n.lit : 1);
        ctx.fillStyle = n.type === 'cat' ? '#FFC933' : n.type === 'proj' ? '#EEF2F8' : '#6F82AE';
        ctx.beginPath(); ctx.arc(n.px, n.py, n.r + (n === focus ? 2 * n.lit : 0), 0, 6.2832); ctx.fill();
        if (n === selected) {
          ctx.strokeStyle = '#FFC933'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(n.px, n.py, n.r + 7, 0, 6.2832); ctx.stroke();
        }
        if (n.show > 0) {
          ctx.globalAlpha = level * n.show;
          ctx.fillStyle = n.type === 'cat' || n.main || n === focus ? '#EEF2F8' : '#A9B4CC';
          ctx.font = font(n);
          var at = labelAt(n, n.side, n.px, n.py);
          ctx.fillText(n.label, at[0], at[1]);
        }
      });
      ctx.globalAlpha = 1;
      return busy;
    }

    function still() { placeLabels(); draw(); } // um quadro só, no estado final

    function frame(now) {
      raf = requestAnimationFrame(frame);
      // o horário do quadro pode vir antes do performance.now() de play()
      var dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0));
      last = now; clock += dt;
      var moving = heat > COLD || drag;
      if (moving) {
        // passo fixo: a velocidade não depende da taxa do monitor
        for (lag += dt; lag >= STEP; lag -= STEP) step();
        if (++labelAge >= 12) { labelAge = 0; placeLabels(); }
      } else if (labelAge >= 0) { labelAge = -1; placeLabels(); }
      if (moving && labelAge < 0) labelAge = 0;
      // em repouso basta desenhar a 30 quadros por segundo, 15 no celular
      if (!moving && !frame.busy && now - lastDraw < (small ? 64 : 31)) return;
      frame.busy = draw(Math.max(0, Math.min(0.1, (now - lastDraw) / 1000)));
      lastDraw = now;
    }

    function play() {
      cancelAnimationFrame(raf); raf = 0;
      if (document.hidden) return;
      if (paused) { still(); return; }
      if (motion.matches) { while (heat > COLD) step(); still(); return; }
      last = lastDraw = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function refresh() { placeLabels(); if (!raf && !document.hidden) draw(); }

    /* ----- seleção e ponteiro (mouse, toque e caneta) ----- */
    function select(n) {
      if (n === selected) return;
      selected = n;
      showPreview(n);
      if (nodes.length) refresh();
    }
    function at(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function nearest(e) {
      var p = at(e), best = null, reach = e.pointerType === 'mouse' ? 22 : 34, bd = reach * reach;
      nodes.forEach(function (n) {
        var d = Math.pow(n.px - p.x, 2) + Math.pow(n.py - p.y, 2);
        if (d < bd) { bd = d; best = n; }
      });
      return best;
    }
    function setHover(n) {
      if (n === hover) return;
      hover = n;
      canvas.style.cursor = n ? 'pointer' : '';
      refresh();
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (paused || !e.isPrimary || e.button) return;
      down = { node: nearest(e), x: e.clientX, y: e.clientY };
      if (down.node && canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (paused || !e.isPrimary) return;
      if (down && down.node) {
        if (!drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return;
        drag = down.node;
        var p = at(e);
        drag.x = Math.max(14, Math.min(W - 14, p.x)); drag.y = Math.max(top() + 14, Math.min(H - 26, p.y));
        canvas.style.cursor = 'grabbing';
        if (motion.matches) refresh(); else heat = Math.max(heat, 0.3);
      } else if (e.pointerType === 'mouse') setHover(nearest(e));
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!down) return;
      var wasDrag = drag, n = down.node;
      drag = null; down = null; canvas.style.cursor = '';
      if (wasDrag) refresh(); else if (!paused) select(n);
      if (e.pointerType === 'mouse') setHover(nearest(e));
    });
    canvas.addEventListener('pointercancel', function () { drag = null; down = null; refresh(); });
    canvas.addEventListener('pointerleave', function () { if (!down) setHover(null); });
    // tocar num nó não rola a página; tocar fora dele, sim
    canvas.addEventListener('touchstart', function (e) {
      var t = e.changedTouches[0];
      if (!paused && nearest({ clientX: t.clientX, clientY: t.clientY, pointerType: 'touch' })) e.preventDefault();
    }, { passive: false });

    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { resize(false); }, 150);
    });
    document.addEventListener('visibilitychange', play);
    if (motion.addEventListener) motion.addEventListener('change', play);
    // com a fonte carregada, o texto da abertura e os rótulos mudam de tamanho
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measure(); resize(false); readZone(); wake(0.4); });
    }

    resize(true);

    return {
      select: select,
      selectProject: function (slug) {
        var n = nodes.filter(function (m) { return m.type === 'proj' && m.id === slug; })[0];
        if (n) select(n);
      },
      setPaused: function (p) {
        if (p) { select(null); hover = drag = down = null; canvas.style.cursor = ''; }
        paused = p;
        if (!p) { resize(false); readZone(); wake(0.1); } else play();
      }
    };
  }
})();
