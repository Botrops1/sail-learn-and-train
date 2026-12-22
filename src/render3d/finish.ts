import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/**
 * The finish of the picture at High detail: the scene is drawn into a picture with bright values
 * kept, what is brighter than white glows softly over its surroundings, the colours get a little
 * more contrast and the corners a little darker; then it goes to the screen.
 */
export interface Finish {
  resize(width: number, height: number): void;
  /** Runs `draw` into the picture and puts the finished picture on the screen. */
  render(renderer: THREE.WebGLRenderer, draw: () => void): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

/** Four times smaller, only what is bright; single hot pixels count less, so nothing flickers. */
const BRIGHT = /* glsl */ `
uniform sampler2D uSource;
uniform vec2 uStep;
uniform vec2 uRange;
varying vec2 vUv;
vec4 part(vec2 at) {
  vec3 c = min(texture2D(uSource, at).rgb, vec3(8.0));
  float l = max(c.r, max(c.g, c.b));
  return vec4(c * smoothstep(uRange.x, uRange.y, l), 1.0) / (1.0 + l);
}
void main() {
  vec4 sum = part(vUv + uStep * vec2(-1.0, -1.0)) + part(vUv + uStep * vec2(1.0, -1.0))
    + part(vUv + uStep * vec2(-1.0, 1.0)) + part(vUv + uStep * vec2(1.0, 1.0));
  gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
}
`;

const BLUR = /* glsl */ `
uniform sampler2D uSource;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(uSource, vUv).rgb * 0.227;
  sum += (texture2D(uSource, vUv + uStep * 1.385).rgb + texture2D(uSource, vUv - uStep * 1.385).rgb) * 0.316;
  sum += (texture2D(uSource, vUv + uStep * 3.231).rgb + texture2D(uSource, vUv - uStep * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(sum, 1.0);
}
`;

const COMPOSE = /* glsl */ `
uniform sampler2D uPicture;
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform vec2 uGlow;
uniform vec4 uGrade;
varying vec2 vUv;
void main() {
  vec3 colour = texture2D(uPicture, vUv).rgb;
  colour += texture2D(uNear, vUv).rgb * uGlow.x + texture2D(uWide, vUv).rgb * uGlow.y;
  // Contrast about mid grey, then a little more colour.
  colour = max(vec3(0.0), 0.18 * pow(colour / 0.18 + 1e-5, vec3(uGrade.x)));
  colour = max(vec3(0.0), mix(vec3(dot(colour, vec3(0.2126, 0.7152, 0.0722))), colour, uGrade.y));
  float corner = smoothstep(0.45, 1.0, length((vUv - 0.5) * 1.35));
  colour *= 1.0 - uGrade.z * corner;
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A grain of half a step hides the bands in the sky.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor.rgb += (grain - 0.5) / 255.0;
}
`;

export function createFinish(): Finish {
  const f = SCENE.finish;
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const small = () =>
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const near = [small(), small()] as const;
  const wide = [small(), small()] as const;
  const material = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
  const bright = material(BRIGHT, {
    uSource: { value: picture.texture },
    uStep: { value: new THREE.Vector2() },
    uRange: { value: new THREE.Vector2(...f.glowRange) },
  });
  const source = { value: null as THREE.Texture | null };
  const step = { value: new THREE.Vector2() };
  const blur = material(BLUR, { uSource: source, uStep: step });
  const compose = material(COMPOSE, {
    uPicture: { value: picture.texture },
    uNear: { value: near[0].texture },
    uWide: { value: wide[0].texture },
    uGlow: { value: new THREE.Vector2(f.glowNear, f.glowWide) },
    uGrade: { value: new THREE.Vector4(f.contrast, f.colour, f.corners, 0) },
  });
  const quad = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(
    new THREE.PlaneGeometry(2, 2),
    compose,
  );
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (
    renderer: THREE.WebGLRenderer,
    using: THREE.ShaderMaterial,
    to: THREE.WebGLRenderTarget | null,
  ) => {
    quad.material = using;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  };
  /** Blurs across and then down; the result is in the first of the pair. */
  const soften = (
    renderer: THREE.WebGLRenderer,
    from: THREE.WebGLRenderTarget,
    pair: readonly [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget],
  ) => {
    source.value = from.texture;
    step.value.set(1 / pair[1].width, 0);
    pass(renderer, blur, pair[1]);
    source.value = pair[1].texture;
    step.value.set(0, 1 / pair[0].height);
    pass(renderer, blur, pair[0]);
  };

  return {
    resize(width, height) {
      picture.setSize(width, height);
      const at = (divide: number) =>
        [
          Math.max(1, Math.round(width / divide)),
          Math.max(1, Math.round(height / divide)),
        ] as const;
      for (const target of near) target.setSize(...at(4));
      for (const target of wide) target.setSize(...at(16));
      (bright.uniforms.uStep as { value: THREE.Vector2 }).value.set(1 / width, 1 / height);
    },
    render(renderer, draw) {
      renderer.setRenderTarget(picture);
      draw();
      const shadowAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      pass(renderer, bright, near[0]);
      soften(renderer, near[0], near);
      soften(renderer, near[0], wide);
      soften(renderer, wide[0], wide);
      pass(renderer, compose, null);
      renderer.shadowMap.autoUpdate = shadowAuto;
    },
    dispose() {
      for (const target of [picture, ...near, ...wide]) target.dispose();
      for (const one of [bright, blur, compose]) one.dispose();
      quad.geometry.dispose();
    },
  };
}
