import {
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type Vector3,
  type WebGLRenderer,
} from "three";

/**
 * The out-of-focus shop behind a deck on display.
 *
 * Blurring the live picture would blur the deck too (it is part of the same
 * scene), and a depth-of-field pass would cost every frame. Instead, when
 * the viewer opens the scene is rendered ONCE, small, from the pose the
 * camera is about to take, without the chosen deck; that picture is blurred
 * (a few separable Gaussian passes) and the scrim behind the deck shows it,
 * projected from that same pose, so it lines up with the real wall while
 * the scrim fades in. One small extra render per opening, nothing per frame.
 */

/** Height of the captured picture, px (the blur hides the low resolution). */
const HEIGHT = 360;
/** Blur passes: sample spacing in texels, each run across and then down. */
const SPREADS = [1, 1.8];

const BLUR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// 9-tap Gaussian using bilinear taps; highlights are clamped so one bright
// lamp does not smear into a white cloud.
const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec2 delta;
varying vec2 vUv;
vec4 tap(vec2 uv) { return min(texture2D(map, uv), vec4(3.0)); }
void main() {
  vec4 c = tap(vUv) * 0.227027;
  c += (tap(vUv + delta * 1.3846) + tap(vUv - delta * 1.3846)) * 0.316216;
  c += (tap(vUv + delta * 3.2308) + tap(vUv - delta * 3.2308)) * 0.070270;
  gl_FragColor = c;
}`;

export class DeckBackdrop {
  /** Projection × view of the pose the picture was taken from (for the scrim's projective lookup). */
  readonly matrix = new Matrix4();
  private readonly a = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly b = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly camera = new PerspectiveCamera();
  private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blur = new ShaderMaterial({
    uniforms: { map: { value: null }, delta: { value: new Vector2() } },
    vertexShader: BLUR_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly quad = new Scene();

  constructor() {
    const mesh = new Mesh(new PlaneGeometry(2, 2), this.blur);
    mesh.frustumCulled = false;
    this.quad.add(mesh);
  }

  get texture() {
    return this.a.texture;
  }

  /**
   * Take and blur the picture: `scene` as seen from `pose` with the given
   * field of view, leaving out `hidden` (the deck coming off the wall, the
   * scrim itself).
   */
  capture(gl: WebGLRenderer, scene: Scene, main: Camera, pose: { cam: Vector3; look: Vector3 }, fov: number, aspect: number, hidden: (Object3D | null | undefined)[]) {
    const width = Math.max(1, Math.round(HEIGHT * aspect));
    this.a.setSize(width, HEIGHT);
    this.b.setSize(width, HEIGHT);

    const cam = this.camera;
    const from = main as PerspectiveCamera;
    cam.near = from.near;
    cam.far = from.far;
    cam.layers.mask = from.layers.mask;
    cam.fov = fov;
    cam.aspect = aspect;
    cam.position.copy(pose.cam);
    cam.up.set(0, 1, 0);
    cam.lookAt(pose.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

    const was = hidden.map((o) => o?.visible);
    hidden.forEach((o) => o && (o.visible = false));
    const target = gl.getRenderTarget();
    const autoClear = gl.autoClear;
    gl.autoClear = true;

    gl.setRenderTarget(this.a);
    gl.render(scene, cam);
    const delta = this.blur.uniforms.delta.value as Vector2;
    for (const spread of SPREADS) {
      this.blur.uniforms.map.value = this.a.texture;
      delta.set(spread / width, 0);
      gl.setRenderTarget(this.b);
      gl.render(this.quad, this.ortho);
      this.blur.uniforms.map.value = this.b.texture;
      delta.set(0, spread / HEIGHT);
      gl.setRenderTarget(this.a);
      gl.render(this.quad, this.ortho);
    }

    gl.setRenderTarget(target);
    gl.autoClear = autoClear;
    hidden.forEach((o, i) => o && (o.visible = was[i] as boolean));
  }

  dispose() {
    this.a.dispose();
    this.b.dispose();
    this.blur.dispose();
  }
}

/** Scrim material: the blurred picture, dimmed, looked up through the pose it was taken from. */
export function scrimMaterial(backdrop: DeckBackdrop) {
  return new ShaderMaterial({
    uniforms: {
      map: { value: backdrop.texture },
      lookup: { value: backdrop.matrix },
      dim: { value: 1 },
      opacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
uniform mat4 lookup;
varying vec4 vLookup;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vLookup = lookup * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D map;
uniform float dim;
uniform float opacity;
varying vec4 vLookup;
void main() {
  vec2 uv = clamp(vLookup.xy / vLookup.w * 0.5 + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(texture2D(map, uv).rgb * dim, opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
}
