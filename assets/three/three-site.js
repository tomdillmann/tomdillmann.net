// Site wrapper around three.js. Desktop Chrome gets a lighter renderer, because Chrome on a Mac
// drops the WebGL context on the full-quality trophy wall. Safari and phones are unchanged.
import * as T from './three.module.js';
export * from './three.module.js';
const ua = navigator.userAgent;
const LOWQ = /[?&]chromelite=1/.test(location.search); // reduced quality, test switch only
const CHROME_LITE = LOWQ || /[?&]chrome=1/.test(location.search) ||
  (/Chrome\//.test(ua) && !/HeadlessChrome|Edg\/|OPR\//.test(ua) && !matchMedia('(pointer:coarse)').matches);
if (CHROME_LITE) {
  document.documentElement.classList.add('chrome-lite');
  // draw the procedural 2D textures on the CPU: a GPU canvas replays every drawing step on the
  // graphics chip when it is uploaded, and on Apple chips that long replay makes Chrome drop the 3D
  if (!/gpucanvas/.test(location.search)) {
    const g2 = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, o) { return g2.call(this, type, type === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); };
  }
  // keep a small log of the 3D start-up in localStorage ('twlog'), so a crash can be traced afterwards
  (() => {
    const L = [], t0 = performance.now();
    const log = s => { L.push(Math.round(performance.now() - t0) + ' ' + s); if (L.length > 300) L.splice(0, 50); try { localStorage.setItem('twlog', JSON.stringify(L)); } catch (e) {} };
    window.__twlog = log; log("start");
    try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.duration > 400) log('longtask ' + Math.round(e.startTime) + ' +' + Math.round(e.duration)); })).observe({ type: 'longtask', buffered: true }); } catch (e) {}
    const DI = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (im, ...a) { const t = performance.now(); const r = DI.call(this, im, ...a); const d = performance.now() - t; if (d > 150) log('drawImage ' + Math.round(d) + 'ms ' + (im && im.src ? 'img' + im.src.length : im && im.constructor.name) + ' ' + (im && im.width) + 'x' + (im && im.height) + ' -> ' + this.canvas.width + 'x' + this.canvas.height); return r; };
    const og = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, o) {
      const g = og.call(this, type, o);
      if (!g || !/webgl/.test(type) || g.__tw) return g;
      g.__tw = 1; let np = 0, nt = 0, fr = 0, dc = 0;
      log('ctx ' + type + ' ' + JSON.stringify(o || {}));
      this.addEventListener('webglcontextlost', () => log('LOST frames=' + fr + ' progs=' + np + ' tex=' + nt));
      const lp = g.linkProgram.bind(g); g.linkProgram = p => { np++; lp(p); if (np % 10 == 0) log('link ' + np); };
      const ti = g.texImage2D.bind(g); g.texImage2D = function (...a) { nt++; const x = a[a.length - 1]; const w = x && (x.width || x.naturalWidth); if (w > 512) log('tex ' + w + 'x' + (x.height || x.naturalHeight)); return ti(...a); };
      const rs = g.renderbufferStorageMultisample.bind(g); g.renderbufferStorageMultisample = function (...a) { log('msaa ' + a[1] + ' ' + a[3] + 'x' + a[4]); return rs(...a); };
      const de = g.drawElements.bind(g); g.drawElements = function (...a) { dc++; return de(...a); };
      const da = g.drawArrays.bind(g); g.drawArrays = function (...a) { dc++; return da(...a); };
      const f = () => { if (dc) { fr++; if (fr <= 5 || fr % 60 == 0) log('frame ' + fr + ' draws ' + dc); } dc = 0; requestAnimationFrame(f); };
      requestAnimationFrame(f);
      return g;
    };
  })();
  // three.js shrinks any texture bigger than this before uploading it
  const P = WebGL2RenderingContext.prototype, gp = P.getParameter;
  if (LOWQ) P.getParameter = function (k) { const v = gp.call(this, k); return k === 0x0D33 ? Math.min(v, 1024) : v; };
  // compile shaders one by one: Chrome on Apple GPUs can fall over when dozens compile in parallel
  if (!/[?&]dbg=[^&]*par/.test(location.search)) {
    const ge = P.getExtension;
    P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? null : ge.call(this, n); };
    const gs = P.getSupportedExtensions;
    P.getSupportedExtensions = function () { return (gs.call(this) || []).filter(n => n !== 'KHR_parallel_shader_compile'); };
  }
  // no multisampled render targets at all, including the one three.js makes for glass (transmission)
  if (LOWQ) Object.defineProperty(T.RenderTarget.prototype, 'samples', { configurable: true, get() { return 0; }, set(v) {} });
  // test switch: ?glass=off turns glass transmission off to see if it is what Chrome trips on
  if (/[?&]glass=off/.test(location.search))
    Object.defineProperty(T.MeshPhysicalMaterial.prototype, 'transmission', { configurable: true, get() { return 0; }, set(v) {} });
}
export const WebGLRenderer = CHROME_LITE ? class extends T.WebGLRenderer {
  constructor(o) {
    super(LOWQ ? Object.assign({}, o, { antialias: false, powerPreference: 'default' }) : o);
    // three.js defines its methods on the instance, so wrap it here
    if (LOWQ) { const sp = this.setPixelRatio.bind(this); this.setPixelRatio = p => sp(Math.min(p, 1)); }
    if (window.__twHook) window.__twHook(this);
  }
} : T.WebGLRenderer;
export const WebGLRenderTarget = CHROME_LITE ? class extends T.WebGLRenderTarget {
  constructor(w, h, o) { if (LOWQ) o = Object.assign({}, o, { samples: 0 }); if (/ub/.test(location.search.match(/[?&]dbg=([^&]*)/)?.[1] || '')) o.type = T.UnsignedByteType; super(w, h, o); }
} : T.WebGLRenderTarget;

// test switches for Chrome debugging: ?dbg=std (simpler materials), ?dbg=ub (8-bit render targets)
const DBG = (location.search.match(/[?&]dbg=([^&]*)/) || [, ''])[1];
export const MeshPhysicalMaterial = /std/.test(DBG) ? class extends T.MeshStandardMaterial {
  constructor(o) { const k = ['transmission','thickness','ior','clearcoat','clearcoatRoughness','sheen','sheenColor','sheenRoughness','iridescence','specularIntensity','specularColor','attenuationColor','attenuationDistance','reflectivity','anisotropy','dispersion','clearcoatMap','clearcoatNormalMap','sheenColorMap','transmissionMap','thicknessMap','specularIntensityMap','specularColorMap','iridescenceMap','anisotropyMap','clearcoatRoughnessMap','sheenRoughnessMap','iridescenceThicknessMap','iridescenceIOR','iridescenceThicknessRange','anisotropyRotation','clearcoatNormalScale','specularIntensity'];
    const q = Object.assign({}, o); let glass = (q.transmission || 0) > 0; k.forEach(x => delete q[x]);
    if (glass) { q.transparent = true; q.opacity = Math.min(q.opacity ?? 1, 0.3); }
    super(q); this.isMeshPhysicalMaterial = false; }
} : T.MeshPhysicalMaterial;

// test switches: ?dbg=nowall (trophies only), ?dbg=t1 / ?dbg=t2 (first / second half of the trophies only)
if (/nowall|nolight|t1|t2/.test(DBG)) {
  const hideFor = (scene) => {
    if (scene.__twDbg) return;
    const troph = []; scene.traverse(o => { if (o.userData && o.userData.h !== undefined && !troph.some(t => { let p = o.parent; while (p) { if (p === t) return true; p = p.parent; } return false; })) troph.push(o); });
    if (!troph.length) return; scene.__twDbg = true;
    const keep = new Set();
    const pick = /t1/.test(DBG) ? troph.slice(0, Math.ceil(troph.length / 2)) : /t2/.test(DBG) ? troph.slice(Math.ceil(troph.length / 2)) : troph;
    troph.forEach(t => { if (!pick.includes(t)) t.visible = false; });
    if (/nowall/.test(DBG)) {
      troph.forEach(t => { let p = t; while (p) { keep.add(p); p = p.parent; } t.traverse(c => keep.add(c)); });
      scene.traverse(o => { if (o.isMesh && !keep.has(o)) o.visible = false; });
    }
    if (/nolight/.test(DBG)) {
      scene.traverse(o => { if (o.isLight) o.visible = false; });
      scene.environment = null;
      const h = new T.HemisphereLight(0xffffff, 0x444444, 2.5); scene.add(h);
    }
    console.log('[dbg]', DBG, 'trophies', troph.length, 'shown', pick.length);
  };
  window.__twHook = r => ['compile', 'compileAsync', 'render'].forEach(name => { const f = r[name]; if (f) r[name] = function (s, c, ...x) { if (s && s.isScene) hideFor(s); return f.call(this, s, c, ...x); }; });
}
// start-up trace: which object/material is drawn or compiled when Chrome drops the 3D context
if (CHROME_LITE) {
  const prev = window.__twHook;
  window.__twHook = r => {
    if (prev) prev(r);
    const st = window.__twState = { obj: '', mat: '', phase: '', n: 0 };
    const nm = (o) => { let p = o, s = ''; for (let i = 0; p && i < 4; i++, p = p.parent) s = (p.name || p.type) + (s ? '>' + s : ''); return s; };
    const rbd = r.renderBufferDirect;
    r.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) { st.n++; st.obj = nm(obj); st.mat = mat.type + ':' + (mat.name || '') + (mat.transmission ? ' T' : ''); return rbd.call(this, cam, scene, geo, mat, obj, grp); };
    ['compile', 'compileAsync', 'render'].forEach(name => { const f = r[name]; if (f) r[name] = function (s, c, ...x) { st.phase = name + (s && s.isScene ? '' : '?'); return f.call(this, s, c, ...x); }; });
    r.domElement.addEventListener('webglcontextlost', () => { if (window.__twlog) window.__twlog('AT ' + st.phase + ' draw#' + st.n + ' obj=' + st.obj + ' mat=' + st.mat + ' rt=' + (r.getRenderTarget() ? r.getRenderTarget().width + 'x' + r.getRenderTarget().height : 'screen')); });
    let lastPhase = '';
    const tick = () => { if (st.phase !== lastPhase && window.__twlog) { window.__twlog('phase ' + st.phase + ' draws so far ' + st.n); lastPhase = st.phase; } requestAnimationFrame(tick); }; tick();
  };
}
// Chrome on Apple GPUs drops the context when the first frame carries all the texture uploads,
// shader compiles and ~1300 draws at once. Warm the scene up in small steps over many frames instead.
if (CHROME_LITE && !/nowarm/.test(DBG)) {
  const prev2 = window.__twHook;
  window.__twHook = r => {
    if (prev2) prev2(r);
    const raf = () => new Promise(res => requestAnimationFrame(() => res()));
    const lg = s => window.__twlog && window.__twlog(s);
    const warm = async (scene, camera) => {
      const meshes = [];
      scene.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible) meshes.push(o); });
      const texs = new Set(), who = new Map();
      meshes.forEach(m => (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { for (const k in mt) { const v = mt[k]; if (v && v.isTexture && v.image) { texs.add(v); if (!who.has(v)) { let p = m, n = ''; for (let q = 0; p && q < 3; q++, p = p.parent) n = (p.name || p.type) + (n ? '>' + n : ''); who.set(v, k + '@' + mt.type + '@' + n); } } } }));
      if (scene.environment && scene.environment.isTexture) texs.delete(scene.environment);
      lg('warm meshes ' + meshes.length + ' textures ' + texs.size);
      let i = 0;
      for (const t of texs) {
        const im = t.image || {}, w = im.width || im.videoWidth || 0, h = im.height || im.videoHeight || 0;
        lg('tex#' + (++i) + ' ' + (t.isDataTexture ? 'data' : (im.constructor && im.constructor.name)) + ' ' + w + 'x' + h + ' "' + (t.name || '') + '" mip=' + t.generateMipmaps + ' aniso=' + t.anisotropy + ' cs=' + t.colorSpace + ' fmt=' + t.format + ' type=' + t.type + ' ' + who.get(t));
        const t0 = performance.now();
        (window.__twTexs = window.__twTexs || []).push(t);
        r.initTexture(t); const t1 = performance.now(); r.getContext().flush(); await raf();
        const dt = performance.now() - t0; if (dt > 300) lg('  slow ' + Math.round(dt) + 'ms (upload ' + Math.round(t1 - t0) + 'ms)');
      }
      await raf(); lg('warm textures done');
      meshes.forEach(m => m.visible = false);
      const rt = new T.WebGLRenderTarget(128, 128);
      const B = 40;
      for (let j = 0; j < meshes.length; j += B) {
        meshes.slice(j, j + B).forEach(m => m.visible = true);
        r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(null);
        r.getContext().flush();
        await raf(); await raf();
      }
      rt.dispose();
      lg('warm done');
      await raf(); await raf();
    };
    const ca = r.compileAsync;
    r.compileAsync = function (s, c, ...x) {
      if (!(s && s.isScene) || s.__twWarm) return ca.call(this, s, c, ...x);
      s.__twWarm = true;
      return warm(s, c).catch(e => lg('warm error ' + e));
    };
  };
}
