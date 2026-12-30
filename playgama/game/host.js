// Everything that talks to Playgama: start-up, saving, sound, pausing and ads. The game itself only uses `Host`.
{
  const KEY = 'arrow_escape', EFFECTS = { launch: ['launch.mp3', 0.5], blocked: ['blocked.mp3', 0.8], win: ['win.mp3', 0.6], hint: ['hint.mp3', 0.6], click: ['click.mp3', 0.5] };
  const MUSIC = 0.3; // music volume, 0 to 1
  const quietly = fn => { try { return fn(); } catch { /* the game matters more than a lost message */ } };
  let ready = false, paused = false, ad = false, allowed = true, wanted = true, ctx, music, jingle, saved = '';
  const clips = {};

  // ---------- sound: files in sounds/, silent when the player, the platform, an ad or a hidden page says so ----------
  const audible = () => wanted && allowed && !paused && !ad && !document.hidden;
  function mix() {
    if (!ctx) return;
    quietly(() => (audible() ? ctx.resume() : ctx.suspend())?.catch?.(() => {}));
    if (audible() && clips.music && !music) music = play('music', MUSIC, true);
  }
  function play(name, vol, loop = false) {
    if (!ctx || !clips[name]) return null;
    const s = ctx.createBufferSource(), v = ctx.createGain();
    s.buffer = clips[name]; s.loop = loop; v.gain.value = vol; s.connect(v).connect(ctx.destination); s.start();
    return { s, v };
  }
  function musicTo(vol, wait = 0) { music?.v.gain.setTargetAtTime(vol, ctx.currentTime + wait, 0.15); }
  async function fetchClip(name, file) {
    try { const r = await fetch('sounds/' + file); if (r.ok && ctx) clips[name] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* play without it */ }
  }

  // ---------- pausing: one gate stops every kind of input while the platform or an ad has the screen ----------
  for (const t of ['pointerdown', 'pointerup', 'click', 'keydown']) {
    addEventListener(t, e => {
      if (paused || ad) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      mix(); // browsers only allow sound after the player has touched the game
      if (t === 'keydown' && (['ArrowUp', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.target.closest?.('button')))) e.preventDefault();
    }, true);
  }
  addEventListener('wheel', e => e.preventDefault(), { passive: false });
  addEventListener('contextmenu', e => e.preventDefault());

  globalThis.Host = {
    onLeave: null, // the game saves here when the page is hidden or paused
    sound(name) {
      if (!audible() || !EFFECTS[name]) return;
      const p = play(name, EFFECTS[name][1]);
      if (name === 'win' && p) { jingle = p.s; musicTo(0.02); musicTo(MUSIC, p.s.buffer.duration - 0.4); } // the win tune plays over quiet music
    },
    setSound(on) { wanted = on; mix(); },
    async load() {
      if (!ready) return null;
      try {
        const [d] = await bridge.storage.get([KEY]);
        const o = typeof d === 'string' ? JSON.parse(d) : d; // some platforms hand back the parsed object
        saved = JSON.stringify(o); return o;
      } catch { return null; }
    },
    save(data) {
      const s = JSON.stringify(data);
      if (!ready || s === saved) return;
      saved = s; quietly(() => bridge.storage.set([KEY], [s])?.catch(() => { saved = ''; }));
    },
    level(message, n) {
      if (message === 'level_started' && jingle) { // on to the next level: end the win tune early
        quietly(() => jingle.stop()); jingle = null; music?.v.gain.cancelScheduledValues(ctx.currentTime); musicTo(MUSIC);
      }
      if (ready) quietly(() => bridge.platform.sendMessage(message, { level: String(n) }));
    },
    // Resolves when the game may go on: ad closed, ad skipped, or no answer at all.
    adBreak() {
      return new Promise(done => {
        if (!ready || ad || !quietly(() => bridge.advertisement.isInterstitialSupported)) return done();
        const A = bridge.advertisement, E = bridge.EVENT_NAME.INTERSTITIAL_STATE_CHANGED;
        let timer;
        const end = () => { clearTimeout(timer); quietly(() => A.off(E, seen)); ad = false; mix(); done(); };
        const seen = s => { if (s === 'opened') clearTimeout(timer); else if (s === 'closed' || s === 'failed') end(); };
        ad = true; mix(); timer = setTimeout(end, 5000);
        try { A.on(E, seen); A.showInterstitial('level_end'); } catch { end(); }
      });
    },
  };

  // ---------- start-up: the Bridge first, and only then the game ----------
  const add = (tag, props) => new Promise((ok, no) => { const el = Object.assign(document.createElement(tag), props, { onload: ok, onerror: no }); document.head.append(el); });
  (async () => {
    const late = new Promise((_, no) => setTimeout(no, 15000)); // a stuck platform must not keep the player waiting
    try { await Promise.race([bridge.initialize(), late]); ready = true; } catch { /* play without the platform */ }
    if (ready) quietly(() => {
      const P = bridge.platform, E = bridge.EVENT_NAME;
      allowed = P.isAudioEnabled !== false;
      P.on(E.AUDIO_STATE_CHANGED, on => { allowed = on; mix(); });
      P.on(E.PAUSE_STATE_CHANGED, on => { paused = on; if (on) Host.onLeave?.(); mix(); });
      // The game is in English only, so every language the platform reports falls back to English.
      document.documentElement.lang = ['en'].includes(P.language) ? P.language : 'en';
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) Host.onLeave?.(); mix(); });
    addEventListener('pagehide', () => Host.onLeave?.());

    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) quietly(() => { ctx = new AC(); });
    let done = 0; const total = 5 + Object.keys(EFFECTS).length;
    const step = () => { done++; if (ready) quietly(() => bridge.setGameLoadingProgress(Math.round(done / total * 100))); };
    await add('link', { rel: 'stylesheet', href: 'style.css' }); step();
    await Promise.all([document.fonts.load('600 16px Fredoka').catch(() => {}).then(step), ...Object.entries(EFFECTS).map(([n, [file]]) => fetchClip(n, file).then(step))]);
    for (const src of ['shapes.js', 'logic.js']) { await add('script', { src }); step(); }
    Host.first = await Host.load();
    document.body.append(document.getElementById('game').content);
    await add('script', { src: 'game.js' }); step();
    // Two frames later the first level is really on screen.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (ready) quietly(() => bridge.platform.sendMessage('game_ready')); }));
    // The music is the largest file, so it comes after the game is playable.
    fetchClip('music', 'music.mp3').then(mix);
  })();
}
