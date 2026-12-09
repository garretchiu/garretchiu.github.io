export const particleVertexShader = `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aFromColor;
  attribute vec3 aToColor;
  attribute vec3 aDrift;
  attribute float aTone;
  uniform float uProgress;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPointerActive;
  uniform float uMotion;
  uniform float uBurst;
  uniform vec2 uPointer;
  varying float vTone;
  varying float vDepth;
  varying vec3 vColor;
  void main() {
    float t = smoothstep(0.0, 1.0, uProgress);
    vec3 p = mix(aFrom, aTo, t);
    vColor = mix(aFromColor, aToColor, t);
    p += aDrift * sin(3.14159265 * t) * (0.1 + aTone * 0.07) * uMotion * uBurst;
    p += aDrift * sin(uTime * 0.55 + aTone * 17.0) * 0.012 * uMotion;
    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    vec2 screenPosition = clipPosition.xy / clipPosition.w;
    vec2 cursorDelta = screenPosition - uPointer;
    float influence = exp(-dot(cursorDelta, cursorDelta) * 90.0) * uPointerActive;
    viewPosition.xy += normalize(cursorDelta + vec2(0.0001)) * influence * 0.17;
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = clamp(uPixelRatio * (1.6 + aTone * 1.1) * (6.2 / -viewPosition.z), 1.0, 4.2 * uPixelRatio);
    vTone = aTone;
    vDepth = clamp((-viewPosition.z - 4.0) / 7.0, 0.0, 1.0);
  }
`;

export const particleFragmentShader = `
  precision highp float;
  varying float vTone;
  varying float vDepth;
  varying vec3 vColor;
  uniform float uOpacity;
  void main() {
    float radius = length(gl_PointCoord - vec2(0.5));
    float edge = 1.0 - smoothstep(0.34, 0.5, radius);
    if (edge < 0.02) discard;
    vec3 color = vColor * (0.94 + (vTone - 0.5) * 0.09 + (1.0 - vDepth) * 0.035);
    gl_FragColor = vec4(color, edge * uOpacity);
    #include <colorspace_fragment>
  }
`;
