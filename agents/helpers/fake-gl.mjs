/* Minimal stub-WebGL-kontext (Proxy) så att THREE.WebGLRenderer kan
   konstruera och köra render-loopen headless utan riktig GPU/Mesa.
   GPU-utdata blir no-op; scen-logik, matriser och renderer.info fungerar. */

const idToSemantic = new Map(); // konstant-id → semantik
const nameToId = new Map();

const SEMANTIC = {
  VERSION: 'str', SHADING_LANGUAGE_VERSION: 'str', VENDOR: 'str', RENDERER: 'str',
  MAX_VIEWPORT_DIMS: 'dims',
  ALIASED_LINE_WIDTH_RANGE: 'range', ALIASED_POINT_SIZE_RANGE: 'range',
  MAX_TEXTURE_SIZE: 16384, MAX_CUBE_MAP_SIZE: 16384, MAX_RENDERBUFFER_SIZE: 16384,
  MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16,
  MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32, MAX_VERTEX_ATTRIBS: 16,
  MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_FRAGMENT_UNIFORM_VECTORS: 512,
  MAX_VARYING_VECTORS: 30, MAX_ELEMENTS_INDICES: 65535, MAX_ELEMENTS_VERTICES: 65535,
  MAX_SAMPLES: 4, MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS: 64,
  MAX_UNIFORM_BLOCK_SIZE: 65536, MAX_UNIFORM_BUFFER_BINDINGS: 36,
  SAMPLES: 4, RED_BITS: 8, GREEN_BITS: 8, BLUE_BITS: 8, ALPHA_BITS: 8,
  DEPTH_BITS: 24, STENCIL_BITS: 0, SUBPIXEL_BITS: 4, MAX_ANISOTROPY: 16
};

function idFor(name) {
  if (!nameToId.has(name)) {
    const id = 0x6000 + nameToId.size * 7;
    nameToId.set(name, id);
    if (name in SEMANTIC) idToSemantic.set(id, SEMANTIC[name]);
  }
  return nameToId.get(name);
}

export function createFakeGL() {
  const target = {};
  const handler = {
    get(_t, prop) {
      if (typeof prop !== 'string') return undefined;
      if (prop in target) return target[prop];
      if (/^[A-Z0-9_]+$/.test(prop)) return idFor(prop); // konstanter
      return undefined; // okänd metod
    },
    set(_t, prop, value) { target[prop] = value; return true; }
  };

  Object.assign(target, {
    getParameter(v) {
      const sem = idToSemantic.get(v);
      if (sem === 'str') return 'WebGL 1.0 (stub)';
      if (sem === 'dims') return new Int32Array([8192, 8192]);
      if (sem === 'range') return new Float32Array([1, 255]);
      if (typeof sem === 'number') return sem;
      return 0;
    },
    getShaderParameter() { return true; },
    getProgramParameter(p, v) {
      if (v === idFor('ACTIVE_UNIFORMS') || v === idFor('ACTIVE_ATTRIBUTES')) return 0;
      return true;
    },
    getActiveUniform() { return { name: 'stub', type: 5126, size: 1 }; },
    getActiveAttrib() { return { name: 'stub', type: 5126, size: 1 }; },
    getShaderInfoLog() { return ''; },
    getProgramInfoLog() { return ''; },
    getShaderPrecisionFormat() { return { rangeMin: 127, rangeMax: 127, precision: 23 }; },
    getSupportedExtensions() { return []; },
    getExtension() { return null; },
    getError() { return 0; },
    getContextAttributes() { return { alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false }; },
    isContextLost() { return false; },
    getInternalformatParameter() { return new Int32Array([0]); },
    createShader() { return {}; }, createProgram() { return {}; },
    createBuffer() { return {}; }, createTexture() { return {}; },
    createFramebuffer() { return {}; }, createRenderbuffer() { return {}; },
    createVertexArray() { return {}; }, createTransformFeedback() { return {}; },
    createQuery() { return {}; }, createSampler() { return {}; },
    getUniformLocation() { return {}; },
    getShaderSource() { return ''; }, getAttachedShaders() { return []; },
    getUniform() { return 0; }, getAttribLocation() { return 0; },
    getActiveUniformBlockParameter() { return 0; }, getActiveUniformBlockName() { return ''; },
    getActiveUniforms() { return []; },
    getQueryParameter() { return 0; }, getSyncParameter() { return 0; },
    getBufferParameter() { return 0; }, getFramebufferAttachmentParameter() { return 0; },
    getRenderbufferParameter() { return 0; }, getTexParameter() { return 0; },
    getFenceSync() { return {}; },
    drawingBufferWidth: 960, drawingBufferHeight: 540
  });

  // Alla övriga metoder blir no-op
  return new Proxy(target, {
    ...handler,
    get(_t, prop) {
      if (typeof prop === 'string' && !(prop in target) && !/^[A-Z0-9_]+$/.test(prop)) {
        return () => undefined;
      }
      return handler.get(_t, prop);
    }
  });
}
