{
  const { DIRS, makeLevel, trace, remove } = globalThis.ArrowLogic, Poki = globalThis.Poki;
  const $ = id => document.getElementById(id);
  const cv = $('board'), g = cv.getContext('2d');
  const BLACK = '#000', RED = '#e5203a', ACTIVE = '#1f5fe0', PREVIEW = '#cdd1d8', LINE = 0.085;
  // The scenery changes every five levels: sky top, sky bottom, sun, far hills, middle hills, near hills, dark shade.
  const SCENES = [
    ['#067a94', '#8fe0d6', '#fff6d6', '#4fc0a8', '#1f9a80', '#0c6b60', '#07485a'],
    ['#cf3a63', '#ffb680', '#fff1d0', '#d8587a', '#9c3563', '#641f4c', '#4a163b'],
    ['#1b5fcf', '#a6dcff', '#ffffff', '#6fbdea', '#3389cf', '#1a5aa3', '#123f7a'],
    ['#1c7a4c', '#d2f0b4', '#fffbe0', '#7cc468', '#358f50', '#17603a', '#0d4127'],
    ['#12184a', '#5661c4', '#f3f0ff', '#424bab', '#2a3180', '#181d54', '#0c1036'],
  ];
  const LIVES = 3, HINTS = 3, KEY = 'arrow-escape-v1', PUZZLES = 4;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  let save = { unlocked: 1, sound: true, cur: null };
  let level, gone, lives, hints, locked, sel = -1, hinted = -1, pressed = -1, pressedPointer = -1, born = 0;
  let moves = [], bits = [], view = { w: 0, h: 0, x: 0, y: 0, c: 20 }, raf = 0, turn = 0, begun = false;

  // ---------- saving ----------
  const isLevel = n => Number.isSafeInteger(n) && n > 0;
  function read(d) {
    if (!d || typeof d !== 'object') return;
    if (isLevel(d.unlocked)) save.unlocked = Math.max(save.unlocked, d.unlocked);
    if (typeof d.sound === 'boolean') save.sound = d.sound;
    if (d.cur && isLevel(d.cur.n)) { save.cur = d.cur; save.unlocked = Math.max(save.unlocked, d.cur.n); }
  }
  function store() {
    save.cur = gone.size === level.arrows.length ? { n: level.n + 1 } : { v: PUZZLES, n: level.n, gone: [...gone], lives, hints };
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* playing without saving is fine */ }
  }

  // ---------- sound ----------
  let ac;
  function tone(from, to, time, type = 'sine', vol = 0.12, wait = 0) {
    if (!save.sound || Poki.inAd) return;
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + wait;
      o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
      v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.001, t + time);
      o.connect(v).connect(ac.destination); o.start(t); o.stop(t + time);
    } catch { /* no audio on this device */ }
  }

  // ---------- level flow ----------
  function start(n, saved) {
    turn++; Poki.stop(); begun = false;
    level = makeLevel(n); gone = new Set(); lives = LIVES; hints = HINTS;
    moves = []; bits = []; sel = hinted = pressed = -1; pressedPointer = -1; locked = false; born = performance.now();
    if (saved && saved.v === PUZZLES && saved.lives > 0 && Array.isArray(saved.gone) && saved.gone.length < level.arrows.length) {
      for (const i of saved.gone) if (level.arrows[i] && !gone.has(i)) { gone.add(i); remove(level, i); }
      lives = Math.min(LIVES, saved.lives); hints = Math.max(0, Math.min(HINTS, saved.hints | 0));
    }
    $('over').hidden = true; $('ui').inert = false;
    const tip = n === 1 ? 'Hold an arrow to preview its path, then release to move it.' : n === 2 ? 'Blocked arrows cost a life. Look ahead first.' : '';
    $('tip').textContent = tip; $('tip').hidden = !tip;
    const k = Math.floor((n - 1) / 5) % SCENES.length;
    ['sky', 'low', 'sun', 'far', 'mid', 'near', 'dark'].forEach((v, i) => document.body.style.setProperty('--' + v, SCENES[k][i]));
    document.querySelector('meta[name=theme-color]').content = SCENES[k][0];
    $('stars').style.opacity = k === 4 ? 1 : 0;
    hud(); layout(); store();
  }
  function hud() {
    $('num').textContent = 'Level ' + level.n;
    $('prev').disabled = level.n <= 1; $('next').disabled = level.n >= save.unlocked;
    const k = level.arrows.length - gone.size;
    $('left').textContent = k + (k === 1 ? ' arrow left' : ' arrows left');
    $('fill').style.width = gone.size / level.arrows.length * 100 + '%';
    $('lives').innerHTML = Array.from({ length: LIVES }, (_, i) =>
      `<svg viewBox="0 0 24 24" class="${i < lives ? '' : 'lost'}"><path d="M12 20.500C4 15 2.500 11.500 2.500 8.500a4.900 4.900 0 0 1 9.500-1.700 4.900 4.900 0 0 1 9.500 1.700c0 3-1.500 6.500-9.500 12z"/></svg>`).join('');
    $('lives').setAttribute('aria-label', lives + (lives === 1 ? ' life left' : ' lives left'));
    $('hints').textContent = hints; $('hint').disabled = !hints;
    $('sound').setAttribute('aria-pressed', save.sound);
  }
  function play() { // the player's first move in a level, or the first after an interruption
    Poki.start();
    if (!begun) { begun = true; Poki.measure(level.n, 'start'); }
  }
  function finish(result) { Poki.stop(); Poki.measure(level.n, result); }
  function later(ms, fn) { const t = turn; setTimeout(() => t === turn && fn(), ms); }
  function dialog(win) {
    const o = $('over');
    o.className = win ? '' : 'lose';
    $('overArt').innerHTML = win
      ? [0, 1, 2].map(i => `<svg viewBox="0 0 48 48" class="star${i < lives ? ' won' : ''}"><path d="M24 4l6 13 14 1.700-10.400 9.600L36.400 42 24 35l-12.400 7 2.800-13.700L4 18.700 18 17z"/></svg>`).join('')
      : '<svg viewBox="0 0 100 92"><path d="M50 84C14 60 8 42 8 28a21 21 0 0 1 42-6 21 21 0 0 1 42 6c0 14-6 32-42 56z" fill="#e5203a"/><path d="M52 14L40 36l18 10-10 24" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></svg>';
    $('overT').textContent = win ? `Level ${level.n} clear` : 'Out of lives';
    $('overP').textContent = win ? (lives === LIVES ? 'Perfect! Level complete.' : `${lives} of ${LIVES} lives left.`)
      : 'You get 3 new lives for another try.';
    $('overB').textContent = win ? 'Next level' : 'Try again';
    $('overB').disabled = false;
    $('overB').onclick = async () => {
      $('overB').disabled = true;
      await Poki.adBreak();
      start(win ? level.n + 1 : level.n); play(); cv.focus({ preventScroll: true });
    };
    $('ui').inert = true; o.hidden = false; $('overB').focus({ preventScroll: true });
  }

  function tap(id) {
    if (locked || id < 0 || gone.has(id) || moves.some(m => m.id === id)) return;
    const { gap, blocker } = trace(level, id), now = performance.now();
    if (hinted === id) hinted = -1;
    if (blocker < 0) {
      gone.add(id); remove(level, id);
      moves.push({ id, t: now, out: true });
      tone(330 + 30 * (gone.size % 8), 900 + 40 * (gone.size % 8), 0.18, 'triangle');
      if (gone.size === level.arrows.length) {
        locked = true; finish('complete'); save.unlocked = Math.max(save.unlocked, level.n + 1);
        later(calm ? 100 : 450, () => { burst(); [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.12, i * 0.09)); });
        later(calm ? 200 : 1000, () => dialog(true));
      }
    } else {
      lives--;
      moves.push({ id, t: now, gap, blocker, go: 70 + gap * 28 });
      tone(170, 70, 0.28, 'square', 0.08, (70 + gap * 28) / 1000);
      try { navigator.vibrate?.(60); } catch { /* not supported */ }
      if (lives <= 0) { locked = true; finish('fail'); later(900 + gap * 28, () => dialog(false)); }
    }
    hud(); store(); wake();
  }

  // ---------- drawing ----------
  function layout() {
    const r = $('stage').getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
    view.w = innerWidth; view.h = innerHeight;
    cv.width = view.w * d; cv.height = view.h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const c = view.c = Math.max(6, Math.min(52, (r.width - 12) / (level.cols + 0.3), (r.height - 12) / (level.rows + 0.3)));
    view.x = r.left + (r.width - c * level.cols) / 2; view.y = r.top + (r.height - c * level.rows) / 2;
    wake();
  }
  const spot = c => [view.x + (c % level.cols + 0.5) * view.c, view.y + (Math.floor(c / level.cols) + 0.5) * view.c];

  // Draws the piece of an arrow's route from distance a to b, in cells. The route is the body, then straight on.
  function arrow(id, a, b, color, width = LINE) {
    const { path, dir } = level.arrows[id], end = path.length - 1, [dx, dy] = DIRS[dir], c = view.c;
    const at = s => {
      if (s >= end) { const [x, y] = spot(path[end]); return [x + dx * (s - end) * c, y + dy * (s - end) * c]; }
      const i = Math.floor(s), p = spot(path[i]), q = spot(path[i + 1]);
      return [p[0] + (q[0] - p[0]) * (s - i), p[1] + (q[1] - p[1]) * (s - i)];
    };
    const pts = [at(a)];
    for (let i = Math.floor(a) + 1; i < b && i <= end; i++) pts.push(spot(path[i]));
    pts.push(at(b));
    g.strokeStyle = g.fillStyle = color; g.lineWidth = Math.max(1.4, c * width); g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
      const [p, q, n] = [pts[i - 1], pts[i], pts[i + 1]];
      const rad = Math.min(c * 0.34, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.5, Math.hypot(n[0] - q[0], n[1] - q[1]) * 0.5);
      g.arcTo(...q, ...n, rad);
    }
    const [x, y] = pts[pts.length - 1]; g.lineTo(x, y); g.stroke();
    const [px, py] = pts[pts.length - 2], l = Math.hypot(x - px, y - py) || 1, ux = b >= end ? dx : (x - px) / l, uy = b >= end ? dy : (y - py) / l;
    const x2 = (width - LINE) * 0.5, f = c * (0.34 + x2), k = c * (0.17 + x2), m = c * (0.08 + x2 / 2);
    g.lineWidth = c * 0.06; g.beginPath();
    g.moveTo(x + ux * f, y + uy * f); g.lineTo(x - ux * m - uy * k, y - uy * m + ux * k); g.lineTo(x - ux * m + uy * k, y - uy * m - ux * k);
    g.closePath(); g.fill(); g.stroke();
  }

  function draw(now) {
    raf = 0;
    const { x, y, c } = view, W = c * level.cols, H = c * level.rows, p = 6 + c * 0.15;
    let busy = false;
    g.clearRect(0, 0, view.w, view.h);
    const box = (o, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x - o, y - o, W + 2 * o, H + 2 * o, r); g.fill(); };
    g.save(); g.translate(0, 16); box(p + 6, 30, '#00000022'); g.translate(0, -8); box(p + 6, 28, SCENES[Math.floor((level.n - 1) / 5) % SCENES.length][6]); g.restore();
    box(p + 6, 28, '#fff');
    g.fillStyle = BLACK;
    for (const i of level.eyes) { const [a, b] = spot(i); g.beginPath(); g.arc(a, b, c * 0.26, 0, 7); g.fill(); }

    const grow = calm ? 1 : Math.min(1, (now - born) / 450); if (grow < 1) busy = true;
    const moving = new Map(moves.map(m => [m.id, m]));
    const pulse = calm ? 0.5 : (Math.sin(now / 160) + 1) / 2;
    const struck = new Set(moves.filter(m => !m.out && now - m.t > m.go && now - m.t < m.go + 260).map(m => m.blocker));
    // The held arrow's way out, drawn before the arrows so it stays behind them.
    if (pressed >= 0 && !gone.has(pressed) && !moving.has(pressed)) {
      const { gap, blocker } = trace(level, pressed), { path, dir } = level.arrows[pressed];
      const [hx, hy] = spot(path.at(-1)), [dx, dy] = DIRS[dir];
      const distance = gap + (blocker < 0 ? 1 : 0.65);
      g.save(); g.strokeStyle = PREVIEW; g.lineWidth = Math.max(2, c * LINE * 1.4); g.lineCap = 'round';
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + dx * distance * c, hy + dy * distance * c); g.stroke(); g.restore();
    }
    level.arrows.forEach((a, id) => {
      if (gone.has(id) || moving.has(id)) return;
      const end = a.path.length - 1;
      const lit = id === hinted || id === sel || id === pressed;
      if (id === hinted && !calm) busy = true;
      arrow(id, 0, Math.max(0.05, end * (1 - (1 - grow) ** 3)), lit ? ACTIVE : BLACK, struck.has(id) ? LINE * 2 : id === hinted ? LINE * (1.5 + pulse) : lit ? LINE * 1.6 : LINE);
    });
    moves = moves.filter(m => {
      const a = level.arrows[m.id], end = a.path.length - 1, t = now - m.t;
      if (m.out) {
        const s = calm ? 1e4 : Math.max(0, t * 0.012 + t * t * 0.00006);
        if (s > end + a.ray.length + Math.max(view.w, view.h) / c) return false;
        arrow(m.id, s, s + end, ACTIVE, LINE * 1.6); return true;
      }
      const reach = m.gap + 0.25, s = t < m.go ? reach * (t / m.go) : reach * Math.max(0, 1 - (t - m.go) / (m.go * 1.6)) ** 2;
      arrow(m.id, Math.max(0, s), Math.max(0, s) + end, RED, LINE * 1.8);
      return t < m.go * 2.6;
    });
    bits = bits.filter(b => {
      const t = (now - b.t) / 1000; if (t > 1.6) return false;
      g.save(); g.globalAlpha = Math.min(1, (1.6 - t) * 2); g.translate(b.x + b.vx * t, b.y + b.vy * t + 500 * t * t); g.rotate(b.r + b.s * t);
      g.fillStyle = b.c; g.beginPath(); g.moveTo(-8, -9); g.lineTo(2, -9); g.lineTo(11, 0); g.lineTo(2, 9); g.lineTo(-8, 9); g.lineTo(1, 0); g.fill(); g.restore(); return true;
    });
    if (busy || moves.length || bits.length) wake();
  }
  function wake() { raf ||= requestAnimationFrame(draw); }
  function burst() {
    if (calm) return;
    const t = performance.now(), cx = view.x + view.c * level.cols / 2, cy = view.y + view.c * level.rows / 2;
    bits = Array.from({ length: 60 }, () => { const a = Math.random() * 7, v = 120 + Math.random() * 420; return { t, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, r: a, s: Math.random() * 8 - 4, c: ['#fff', RED, ACTIVE, '#ffd23e'][Math.floor(Math.random() * 4)] }; });
    wake();
  }

  // ---------- input ----------
  function pick(px, py) { // the closest arrow within a fingertip, so small boards stay easy to tap
    let best = -1, near = Math.max(view.c * 0.75, 16);
    level.owner.forEach((o, i) => { if (o >= 0) { const [a, b] = spot(i), d = Math.hypot(a - px, b - py); if (d < near) { near = d; best = o; } } });
    return best;
  }
  cv.addEventListener('pointerdown', e => {
    if (e.button || locked) return;
    play();
    if (sel >= 0) sel = -1;
    pressed = pick(e.clientX, e.clientY); pressedPointer = e.pointerId;
    cv.setPointerCapture(e.pointerId); wake();
  });
  cv.addEventListener('pointerup', e => {
    if (e.pointerId !== pressedPointer) return;
    const id = pressed; pressed = pressedPointer = -1; wake(); tap(id);
  });
  function cancelPress(e) {
    if (e.pointerId !== pressedPointer) return;
    pressed = pressedPointer = -1; wake();
  }
  cv.addEventListener('pointercancel', cancelPress);
  cv.addEventListener('lostpointercapture', cancelPress);
  cv.addEventListener('pointermove', e => { 
    if (e.pointerType !== 'mouse') return;
    const id = locked ? -1 : pick(e.clientX, e.clientY);
    cv.style.cursor = id >= 0 ? 'pointer' : '';
  });
  cv.addEventListener('blur', () => { sel = pressed = pressedPointer = -1; wake(); });
  cv.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || locked) return;
    const d = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].indexOf(e.key);
    if (d >= 0 || e.key === 'Enter' || e.key === ' ') play();
    if (d >= 0) {
      e.preventDefault();
      const head = i => spot(level.arrows[i].path.at(-1)), live = level.arrows.map((_, i) => i).filter(i => !gone.has(i));
      if (sel < 0 || gone.has(sel)) sel = live[0] ?? -1;
      else {
        const [x, y] = head(sel), [dx, dy] = DIRS[d]; let best = Infinity, to = sel;
        for (const i of live) {
          const [a, b] = head(i), f = (a - x) * dx + (b - y) * dy, side = Math.abs((a - x) * dy) + Math.abs((b - y) * dx);
          if (f > 1 && f + side * 2 < best) { best = f + side * 2; to = i; }
        }
        sel = to;
      }
      wake();
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) tap(sel); }
  });
  $('hint').onclick = () => {
    if (locked || !hints || hinted >= 0) return;
    play();
    hinted = level.arrows.findIndex((_, i) => !gone.has(i) && trace(level, i).blocker < 0);
    hints--; tone(660, 880, 0.15); hud(); store(); wake();
  };
  $('restart').onclick = () => start(level.n);
  $('prev').onclick = () => start(level.n - 1);
  $('next').onclick = () => start(level.n + 1);
  $('sound').onclick = () => { save.sound = !save.sound; hud(); store(); tone(520, 780, 0.12); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) Poki.stop(); });
  addEventListener('resize', layout);
  const ro = new ResizeObserver(() => level && layout()); ro.observe($('stage'));

  // ---------- start ----------
  $('stars').innerHTML = Array.from({ length: 70 }, (_, i) => `<circle cx="${i * 173 % 1200}" cy="${i * 97 % 430}" r="${1 + i % 3 * 0.7}" opacity="${0.4 + i % 4 * 0.2}"/>`).join('');
  try { read(JSON.parse(localStorage.getItem(KEY))); } catch { /* first visit, or storage is off */ }
  Poki.init();
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => save);
  const boot = d => { read(d); start(save.cur?.n ?? save.unlocked, save.cur); Poki.loaded(); };
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
