// All GLSL used by the observatory. Kept as plain strings so the scene code
// stays readable. Targeting GLSL ES 1.0 (WebGL2 backend via three) for broad
// compatibility, so no #version directive is supplied.

export const GLSL_NOISE = /* glsl */ `
  float hash33(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash33(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash33(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash33(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash33(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash33(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash33(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash33(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash33(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < 5; i++) {
      s += a * vnoise(p);
      p *= 2.02;
      a *= 0.5;
    }
    return s;
  }
`;

export const GLSL_HSL = /* glsl */ `
  vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }
  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }
  vec3 hueShift(vec3 col, float h) {
    vec3 hsv = rgb2hsv(col);
    hsv.x = fract(hsv.x + h);
    return hsv2rgb(hsv);
  }
`;

// --- Planet surface ----------------------------------------------------------

export const PLANET_VERT = /* glsl */ `
  attribute float aElevation;
  attribute float aMoisture;
  attribute float aSlope;
  varying float vElevation;
  varying float vMoisture;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vElevation = aElevation;
    vMoisture = aMoisture;
    vSlope = aSlope;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PLANET_FRAG = /* glsl */ `
  precision highp float;
  varying float vElevation;
  varying float vMoisture;
  varying float vSlope;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  uniform vec3 uColDeep;
  uniform vec3 uColOcean;
  uniform vec3 uColLow;
  uniform vec3 uColMid;
  uniform vec3 uColHigh;
  uniform vec3 uColPeak;
  uniform vec3 uColCliff;
  uniform vec3 uAtmoColor;
  uniform float uSeaLevel;
  uniform vec3 uLightDirW;
  uniform vec3 uAmbient;
  uniform float uHueShift;
  uniform float uTime;
  ${GLSL_HSL}
  void main() {
    vec3 N = normalize(vNormalW);
    vec3 L = normalize(uLightDirW);
    float ndl = dot(N, L);
    float wrap = clamp(ndl * 0.5 + 0.5, 0.0, 1.0);
    float core = clamp(ndl, 0.0, 1.0);

    vec3 colDeep = hueShift(uColDeep, uHueShift);
    vec3 colOcean = hueShift(uColOcean, uHueShift);
    vec3 colLow = hueShift(uColLow, uHueShift);
    vec3 colMid = hueShift(uColMid, uHueShift);
    vec3 colHigh = hueShift(uColHigh, uHueShift);
    vec3 colPeak = hueShift(uColPeak, uHueShift);
    vec3 colCliff = hueShift(uColCliff, uHueShift);

    float e = vElevation;
    vec3 col;
    if (e < uSeaLevel) {
      float d = clamp((uSeaLevel - e) / max(uSeaLevel, 0.001), 0.0, 1.0);
      col = mix(colOcean, colDeep, d);
      float sp = sin(vWorldPos.x * 42.0 + uTime * 1.4) * sin(vWorldPos.z * 38.0 - uTime * 1.1);
      col += uAtmoColor * max(sp, 0.0) * 0.04;
    } else {
      float le = (e - uSeaLevel) / max(1.0 - uSeaLevel, 0.001);
      col = mix(colLow, colMid, smoothstep(0.0, 0.45, le));
      col = mix(col, colHigh, smoothstep(0.4, 0.78, le));
      col = mix(col, colPeak, smoothstep(0.72, 1.0, le));
      col = mix(col, colCliff, smoothstep(0.45, 0.82, vSlope));
      col = mix(col, col * (0.8 + 0.35 * vMoisture), vMoisture * 0.55);
    }

    vec3 lit = col * (uAmbient + vec3(1.0) * wrap * 0.85);
    lit += col * core * 0.12;

    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    lit += uAtmoColor * rim * 0.32;

    gl_FragColor = vec4(lit, 1.0);
  }
`;

// --- Atmospheric halo --------------------------------------------------------

export const ATMO_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const ATMO_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  uniform vec3 uAtmoColor;
  uniform float uIntensity;
  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float f = pow(1.0 - abs(dot(normalize(vNormalW), V)), 3.0);
    gl_FragColor = vec4(uAtmoColor * f * uIntensity, f * 0.9);
  }
`;

// --- Cloud layer -------------------------------------------------------------

export const CLOUD_VERT = /* glsl */ `
  varying vec3 vDir;
  varying vec3 vWorldPos;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const CLOUD_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  varying vec3 vWorldPos;
  uniform vec3 uColor;
  uniform vec3 uLightDirW;
  uniform float uCoverage;
  uniform float uTime;
  uniform float uOpacity;
  ${GLSL_NOISE}
  void main() {
    vec3 p = vDir * 2.2 + vec3(uTime * 0.015, uTime * 0.01, 0.0);
    float n = fbm(p);
    n = smoothstep(uCoverage, uCoverage + 0.22, n);
    // Soft wrap lighting on the cloud band for a little form.
    float light = clamp(dot(normalize(vDir), normalize(uLightDirW)) * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = uColor * (0.55 + light * 0.5);
    gl_FragColor = vec4(col, n * uOpacity);
  }
`;

// --- Aurora ------------------------------------------------------------------

export const AURORA_VERT = /* glsl */ `
  varying vec3 vDir;
  varying vec3 vWorldPos;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const AURORA_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  varying vec3 vWorldPos;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uTime;
  uniform float uIntensity;
  ${GLSL_NOISE}
  void main() {
    float lat = abs(vDir.y);
    float band = smoothstep(0.5, 0.82, lat);
    vec3 p = vec3(vDir.x * 3.0 + uTime * 0.2, vDir.y * 6.0, vDir.z * 3.0 - uTime * 0.15);
    float waves = fbm(p);
    float ribbons = 0.5 + 0.5 * sin(vDir.x * 8.0 + waves * 6.0 + uTime * 0.8);
    float a = band * ribbons * uIntensity;
    vec3 col = mix(uColorA, uColorB, ribbons);
    gl_FragColor = vec4(col * a, a * 0.8);
  }
`;

// --- Weather particles -------------------------------------------------------

export const WEATHER_VERT = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  attribute vec3 aColor;
  varying float vLife;
  varying vec3 vColor;
  uniform float uPixelRatio;
  void main() {
    vLife = aLife;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (300.0 / max(-mv.z, 0.1));
    gl_Position = projectionMatrix * mv;
  }
`;

export const WEATHER_FRAG = /* glsl */ `
  precision highp float;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float a = smoothstep(0.5, 0.0, d);
    a *= clamp(vLife, 0.0, 1.0);
    gl_FragColor = vec4(vColor, a);
  }
`;

// --- Nebula backdrop ---------------------------------------------------------

export const NEBULA_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

export const NEBULA_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform vec3 uNebula;
  ${GLSL_NOISE}
  void main() {
    float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, h));
    float n = fbm(vDir * 2.2);
    col += uNebula * pow(max(n, 0.0), 2.0) * 0.18;
    gl_FragColor = vec4(col, 1.0);
  }
`;
