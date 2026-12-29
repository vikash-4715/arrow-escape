// Talks to the Poki SDK. Everything here does nothing when the SDK is missing or blocked, so the game always plays.
{
  let sdk = null, waiting = [], playing = false, ad = false;
  const run = fn => { try { fn(sdk); } catch { /* the game matters more than a lost event */ } };
  const send = fn => { if (sdk) run(fn); else waiting?.push(fn); }; // events wait, in order, until the SDK is ready

  globalThis.Poki = {
    get inAd() { return ad; },
    init() {
      const ready = () => {
        sdk = window.PokiSDK; waiting.forEach(run); waiting = null;
        pill(); addEventListener('resize', pill);
      };
      const failed = () => { waiting = null; };
      try { window.PokiSDK.init().then(ready, failed); } catch { failed(); }
    },
    loaded() { send(s => s.gameLoadingFinished()); },
    // Poki does not allow the same event twice in a row, so repeats are dropped here.
    start() { if (!playing && !ad) { playing = true; send(s => s.gameplayStart()); } },
    stop() { if (playing) { playing = false; send(s => s.gameplayStop()); } },
    measure(level, action) { send(s => s.measure?.('level', String(level), action)); },
    // Poki decides whether an ad really shows. Before the SDK is ready its promise may never settle, so skip it.
    async adBreak() {
      if (!sdk || ad) return;
      ad = true;
      try { await sdk.commercialBreak(); } catch { /* no ad, carry on */ }
      ad = false;
    },
  };

  // Phones show a small Poki button on the edge: keep it over the logo, or beside the board on a sideways phone.
  let pillAt = '';
  function pill() {
    const at = innerHeight <= 620 && innerWidth > innerHeight ? [50, -31] : [0, 0];
    if (String(at) !== pillAt) { pillAt = String(at); run(s => s.movePill(...at)); }
  }

  // On Poki the game sits inside a longer page: stop keys and the wheel from scrolling it. Ads get no game keys.
  addEventListener('keydown', e => {
    if (ad) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (['ArrowUp', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.target.closest?.('button'))) e.preventDefault();
  }, true);
  addEventListener('wheel', e => e.preventDefault(), { passive: false });
}
