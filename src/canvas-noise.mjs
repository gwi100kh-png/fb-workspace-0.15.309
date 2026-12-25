function mix(id) {
  let h = 2166136261;
  const s = String(id || 'profile');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const WIN_GPUS = [
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (Intel)', 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (Intel)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'],
];
const MAC_GPUS = [
  ['Google Inc. (Apple)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)'],
  ['Google Inc. (Apple)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'],
  ['Google Inc. (Apple)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)'],
  ['Google Inc. (ATI Technologies Inc.)', 'ANGLE (AMD, AMD Radeon Pro 5500M OpenGL Engine, OpenGL 4.1)'],
];
const CORES = [4, 8, 8, 12, 16];
const MEMORY = [4, 8, 8, 16];
export function canvasWebglNoiseScript(platform, profileId) {
  const n = mix(profileId);
  const mac = platform === 'MacIntel';
  const gpus = mac ? MAC_GPUS : WIN_GPUS;
  const [vendor, renderer] = gpus[n % gpus.length];
  const cores = CORES[n % CORES.length];
  const memory = MEMORY[(n >>> 8) % MEMORY.length];
  return `(function(){
  try {
    if (window.__fwNoise) return;
    window.__fwNoise = 1;
    const seed = ${n};
    const vendor = ${JSON.stringify(vendor)};
    const renderer = ${JSON.stringify(renderer)};
    const cores = ${cores};
    const memory = ${memory};
    const shift = (i) => { let x = Math.imul(seed ^ i, 374761393); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) & 7) - 3; };
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function(...args) {
      try {
        if (this.width > 0 && this.height > 0 && this.width < 2500 && this.height < 2500) {
          const tmp = document.createElement('canvas'); tmp.width = this.width; tmp.height = this.height;
          const tctx = tmp.getContext('2d');
          if (tctx) {
            tctx.drawImage(this, 0, 0);
            const w = Math.min(this.width, 40), h = Math.min(this.height, 40);
            const img = tctx.getImageData(0, 0, w, h);
            for (let i = 0; i < img.data.length; i += 7) img.data[i] = Math.max(0, Math.min(255, img.data[i] + shift(i)));
            tctx.putImageData(img, 0, 0);
            return origToDataURL.apply(tmp, args);
          }
        }
      } catch(_){}
      return origToDataURL.apply(this, args);
    };
    const origGet = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function(...args) {
      const data = origGet.apply(this, args);
      try {
        const copy = new ImageData(new Uint8ClampedArray(data.data), data.width, data.height);
        for (let i = 0; i < copy.data.length; i += 19) copy.data[i] = Math.max(0, Math.min(255, copy.data[i] + shift(i + 3)));
        return copy;
      } catch(_){}
      return data;
    };
    const patchGL = (proto) => {
      if (!proto || !proto.getParameter) return;
      const orig = proto.getParameter;
      proto.getParameter = function(p) { if (p === 37445) return vendor; if (p === 37446) return renderer; return orig.apply(this, arguments); };
    };
    patchGL(WebGLRenderingContext.prototype);
    if (typeof WebGL2RenderingContext !== 'undefined') patchGL(WebGL2RenderingContext.prototype);
    if (typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined') {
      const AC = AudioContext || webkitAudioContext;
      const origCreateAnalyser = AC.prototype.createAnalyser;
      AC.prototype.createAnalyser = function() {
        const analyser = origCreateAnalyser.apply(this, arguments);
        const origGetFloat = analyser.getFloatFrequencyData;
        analyser.getFloatFrequencyData = function(arr) { origGetFloat.apply(this, arguments); for (let i = 0; i < arr.length; i += 3) arr[i] += shift(i) * 0.01; };
        return analyser;
      };
    }
    try { Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true }); } catch(_){}
    try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => cores, configurable: true }); } catch(_){}
    try { Object.defineProperty(navigator, 'deviceMemory', { get: () => memory, configurable: true }); } catch(_){}
  } catch(_){}
})();`;
}
