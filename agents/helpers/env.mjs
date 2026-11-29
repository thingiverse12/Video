/* Headless webbläsarmiljö för agenterna.
   Mockar document/window/canvas/localStorage/pointer-events, ersätter
   performance med virtuell klocka och importerar sedan det riktiga spelet
   (src/main.js). Agenterna pumpar frames deterministiskt. */

import { createFakeGL } from './fake-gl.mjs';

export async function bootGame({ width = 960, height = 540, frameMs = 1000 / 60 } = {}) {
  const errors = [];
  const consoleWarnings = [];
  const virtual = { time: 0 };
  const frameTimes = [];
  const realPerf = globalThis.performance;

  // --- lyssnare ---------------------------------------------------------
  const listeners = new Map();
  function makeEventTarget(key) {
    return {
      addEventListener(type, fn) {
        const k = key + ':' + type;
        if (!listeners.has(k)) listeners.set(k, new Set());
        listeners.get(k).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(key + ':' + type)?.delete(fn); },
      dispatch(type, ev = {}) {
        ev.preventDefault ??= () => {};
        let called = false;
        const list = listeners.get(key + ':' + type);
        if (list && list.size > 0) {
          called = true;
          for (const fn of [...list]) {
            try { fn(ev); } catch (e) { errors.push(new Error(`${key}:${type} → ${e.message}`)); }
          }
        }
        // onclick-egenskapen (som spelet använder för knappar)
        if (typeof this.onclick === 'function') {
          called = true;
          try { this.onclick(ev); } catch (e) { errors.push(new Error(`${key}:onclick → ${e.message}`)); }
        }
        return called;
      }
    };
  }

  // --- DOM-mockar -------------------------------------------------------
  const fakeGL = createFakeGL();
  const gameCanvas = Object.assign(
    { width, height, style: {}, getContext(type) { return (typeof type === 'string' && type.includes('webgl')) ? fakeGL : null; } },
    makeEventTarget('canvas')
  );

  function makeCtx2D() {
    const grad = { addColorStop() {} };
    return {
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      fillRect() {}, fillStyle: null
    };
  }

  function makeEl(id) {
    return Object.assign({
      id, style: {}, innerHTML: '', textContent: '', hidden: false,
      classList: { _s: new Set(), add(...c) { c.forEach(x => this._s.add(x)); }, remove(...c) { c.forEach(x => this._s.delete(x)); }, contains(c) { return this._s.has(c); }, toggle(c) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } },
      appendChild() {}, setAttribute() {}, focus() {}
    }, makeEventTarget('el:' + id));
  }

  const elementMap = new Map();
  const documentMock = {
    getElementById(id) {
      if (id === 'game') return gameCanvas;
      if (!elementMap.has(id)) elementMap.set(id, makeEl(id));
      return elementMap.get(id);
    },
    createElement(tag) {
      if (tag === 'canvas') return { width: 0, height: 0, style: {}, getContext(type) { return type === '2d' ? makeCtx2D() : null; } };
      return makeEl('anon-' + tag);
    },
    addEventListener() {}, removeEventListener() {}
  };

  const storage = new Map();
  const windowMock = Object.assign(
    {
      innerWidth: width, innerHeight: height, devicePixelRatio: 1,
      localStorage: {
        getItem: k => (storage.has(k) ? storage.get(k) : null),
        setItem: (k, v) => storage.set(k, String(v)),
        clear: () => storage.clear()
      }
    },
    makeEventTarget('window')
  );

  // --- installera globals FÖRE import -----------------------------------
  globalThis.window = windowMock;
  globalThis.document = documentMock;
  globalThis.addEventListener = windowMock.addEventListener.bind(windowMock);
  globalThis.removeEventListener = windowMock.removeEventListener.bind(windowMock);
  globalThis.localStorage = windowMock.localStorage;
  globalThis.performance = { now: () => virtual.time, origin: 0, timeOrigin: 0 };

  let rafCb = null;
  globalThis.requestAnimationFrame = cb => { rafCb = cb; };
  globalThis.cancelAnimationFrame = () => {};

  // --- importera spelet (cache-bustad: varje boot får en färsk modul) -----
  let importError = null;
  try {
    await import('../../src/main.js?boot=' + Date.now() + '-' + Math.random().toString(36).slice(2));
  } catch (e) {
    importError = e;
    errors.push(e);
  }
  const game = windowMock.__SKOTER__ || null;
  if (!game && !importError) errors.push(new Error('__SKOTER__-hook saknas i src/main.js'));

  // --- pump --------------------------------------------------------------
  function step(n = 1) {
    for (let i = 0; i < n; i++) {
      virtual.time += frameMs;
      const cb = rafCb;
      rafCb = null;
      if (!cb) throw new Error('Ingen rAF-callback registrerad — spelet verkar ha slutat loopen');
      const t0 = realPerf.now();
      cb(virtual.time);
      frameTimes.push(realPerf.now() - t0);
    }
  }

  function dispatchKey(type, code) {
    const ok = windowMock.dispatch(type, { code, key: code });
    if (!ok) errors.push(new Error(`Ingen lyssnare för ${type} (${code})`));
  }

  function holdKey(code) {
    windowMock.dispatch('keydown', { code, preventDefault() {} });
  }
  function releaseKey(code) {
    windowMock.dispatch('keyup', { code, preventDefault() {} });
  }

  function close() {
    globalThis.performance = realPerf;
  }

  return {
    game, step, dispatchKey, holdKey, releaseKey, errors, consoleWarnings,
    window: windowMock, document: documentMock, canvas: gameCanvas,
    frameTimes,
    get time() { return virtual.time; },
    logicMsPerFrame() { return frameTimes.length ? frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length : 0; },
    close
  };
}
