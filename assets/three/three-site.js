// Site wrapper around three.js. Desktop Chrome gets a gentler start-up, because Chrome on a Mac
// drops the WebGL context when the GPU is kept busy for several seconds. Safari and phones are unchanged.
import * as T from './three.module.js';
export * from './three.module.js';
const ua = navigator.userAgent;
const CHROME = /[?&]chrome=1/.test(location.search) ||
  (/Chrome\//.test(ua) && !/HeadlessChrome|Edg\/|OPR\//.test(ua) && !matchMedia('(pointer:coarse)').matches);
if (CHROME) {
  document.documentElement.classList.add('chrome-lite');
  // draw the procedural 2D textures on the CPU: a GPU canvas replays every drawing step on the
  // graphics chip when it is uploaded, which can keep an Apple chip busy for seconds
  const g2 = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, o) { return g2.call(this, type, type === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); };
  // compile shaders one by one instead of all in parallel
  const P = WebGL2RenderingContext.prototype;
  const ge = P.getExtension;
  P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? null : ge.call(this, n); };
  const gs = P.getSupportedExtensions;
  P.getSupportedExtensions = function () { return (gs.call(this) || []).filter(n => n !== 'KHR_parallel_shader_compile'); };
}
// Warm the scene up in small steps over many frames (textures, then shaders and draws in batches)
// instead of putting every upload, compile and ~1300 draws into the first frame.
const warmUp = r => {
  const raf = () => new Promise(res => requestAnimationFrame(() => res()));
  const warm = async (scene, camera) => {
    const meshes = [];
    scene.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible) meshes.push(o); });
    const texs = new Set();
    meshes.forEach(m => (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { for (const k in mt) { const v = mt[k]; if (v && v.isTexture && v.image) texs.add(v); } }));
    if (scene.environment && scene.environment.isTexture) texs.delete(scene.environment);
    for (const t of texs) { r.initTexture(t); r.getContext().flush(); await raf(); }
    meshes.forEach(m => m.visible = false);
    const rt = new T.WebGLRenderTarget(128, 128);
    for (let j = 0; j < meshes.length; j += 40) {
      meshes.slice(j, j + 40).forEach(m => m.visible = true);
      r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(null);
      r.getContext().flush();
      await raf(); await raf();
    }
    rt.dispose();
    await raf(); await raf();
  };
  const ca = r.compileAsync;
  r.compileAsync = function (s, c, ...x) {
    if (!(s && s.isScene) || s.__twWarm) return ca.call(this, s, c, ...x);
    s.__twWarm = true;
    return warm(s, c).catch(() => {});
  };
};
export const WebGLRenderer = CHROME ? class extends T.WebGLRenderer {
  constructor(o) { super(o); warmUp(this); }
} : T.WebGLRenderer;
