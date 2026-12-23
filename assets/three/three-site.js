// Site wrapper around three.js. Desktop Chrome gets a lighter renderer, because Chrome on a Mac
// drops the WebGL context on the full-quality trophy wall. Safari and phones are unchanged.
import * as T from './three.module.js';
export * from './three.module.js';
const ua = navigator.userAgent;
const CHROME_LITE = /[?&]chromelite=1/.test(location.search) ||
  (/Chrome\//.test(ua) && !/HeadlessChrome|Edg\/|OPR\//.test(ua) && !matchMedia('(pointer:coarse)').matches);
if (CHROME_LITE) {
  document.documentElement.classList.add('chrome-lite');
  // three.js shrinks any texture bigger than this before uploading it
  const P = WebGL2RenderingContext.prototype, gp = P.getParameter;
  P.getParameter = function (k) { const v = gp.call(this, k); return k === 0x0D33 ? Math.min(v, 1024) : v; };
  // no multisampled render targets at all, including the one three.js makes for glass (transmission)
  Object.defineProperty(T.RenderTarget.prototype, 'samples', { configurable: true, get() { return 0; }, set(v) {} });
  // test switch: ?glass=off turns glass transmission off to see if it is what Chrome trips on
  if (/[?&]glass=off/.test(location.search))
    Object.defineProperty(T.MeshPhysicalMaterial.prototype, 'transmission', { configurable: true, get() { return 0; }, set(v) {} });
}
export const WebGLRenderer = CHROME_LITE ? class extends T.WebGLRenderer {
  constructor(o) {
    super(Object.assign({}, o, { antialias: false, powerPreference: 'default' }));
    // three.js defines its methods on the instance, so wrap it here
    const sp = this.setPixelRatio.bind(this);
    this.setPixelRatio = p => sp(Math.min(p, 1));
  }
} : T.WebGLRenderer;
export const WebGLRenderTarget = CHROME_LITE ? class extends T.WebGLRenderTarget {
  constructor(w, h, o) { super(w, h, Object.assign({}, o, { samples: 0 })); }
} : T.WebGLRenderTarget;
