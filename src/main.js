import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import './style.css';

const app = document.querySelector('#app');
const hint = document.querySelector('#hint');
const boot = document.querySelector('#boot');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#111616');
scene.fog = new THREE.FogExp2('#121818', 0.044);

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 2.45, 7.6);
camera.lookAt(0, 1.65, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
app.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const crtPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    resolution: { value: new THREE.Vector2(innerWidth, innerHeight) }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform vec2 resolution; varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      uv += centered * dot(centered, centered) * 0.075;
      vec3 color = texture2D(tDiffuse, uv).rgb;
      float scan = 0.93 + 0.07 * sin(uv.y * resolution.y * 1.05);
      float flicker = 0.985 + 0.015 * sin(time * 48.0);
      float vignette = 1.0 - smoothstep(0.25, 0.78, length(centered));
      float noise = fract(sin(dot(uv * (time + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      color *= scan * flicker * (0.75 + vignette * 0.25);
      color += (noise - 0.5) * 0.018;
      color *= vec3(0.94, 1.01, 0.88);
      gl_FragColor = vec4(color, 1.0);
    }`
});
composer.addPass(crtPass);

const materials = [];
const textures = [];
function proceduralTexture(baseColor, grainColor, density = 180, grainSize = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = baseColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = 0.16;
  context.fillStyle = grainColor;
  for (let index = 0; index < density; index += 1) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const width = (8 + Math.random() * 38) * grainSize;
    const height = (1 + Math.random() * 3) * grainSize;
    context.fillRect(x, y, width, height);
  }
  context.globalAlpha = 0.08;
  for (let line = 0; line < 512; line += 4) context.fillRect(0, line, 512, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  textures.push(texture);
  return texture;
}
const woodTexture = proceduralTexture('#241b17', '#a16d4c', 360, 1.4);
const wallTexture = proceduralTexture('#101515', '#66726c', 220, 0.7);
const plasticTexture = proceduralTexture('#111313', '#69716b', 280, 0.45);
function material(color, roughness = 0.8, emissive = null, intensity = 0, map = null, metalness = 0.05) {
  const mat = new THREE.MeshStandardMaterial({ color, map, roughness, metalness, emissive: emissive || 0x000000, emissiveIntensity: intensity });
  materials.push(mat);
  return mat;
}
const dark = material('#252a27', 0.82, null, 0, plasticTexture);
const black = material('#1b1e1d', 0.5, null, 0, plasticTexture, 0.12);
const wood = material('#3a2920', 0.72, null, 0, woodTexture);
const green = material('#61765a', 0.58, '#314c2e', 0.45);
const red = material('#7d2632', 0.48, '#3e0712', 0.7, plasticTexture);

function box(name, size, position, mat, cast = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Dark room shell and desk: deliberately restrained so the CRT remains the subject.
box('floor', [14, 0.15, 12], [0, -0.12, 0], material('#1b2422', 0.94, null, 0, wallTexture), false);
box('back wall', [14, 8, 0.15], [0, 3.8, -2.7], material('#202927', 0.92, null, 0, wallTexture), false);
box('desk top', [6.8, 0.22, 2.4], [0, 1.05, -0.15], wood, true);
box('desk front', [6.8, 1.15, 0.18], [0, 0.55, 0.9], dark, true);
box('left leg', [0.18, 2.1, 2], [-3, 0.0, -0.1], dark, true);
box('right leg', [0.18, 2.1, 2], [3, 0.0, -0.1], dark, true);

// CRT monitor, angled slightly toward the camera.
const terminal = new THREE.Group();
terminal.name = 'interactive terminal';
terminal.position.set(0, 2.2, -0.85);
terminal.rotation.y = -0.025;
scene.add(terminal);
const monitorBody = new THREE.Mesh(new RoundedBoxGeometry(3.35, 2.28, 1.05, 5, 0.16), black);
monitorBody.castShadow = true;
monitorBody.receiveShadow = true;
terminal.add(monitorBody);
const screen = new THREE.Mesh(new RoundedBoxGeometry(2.82, 1.7, 0.06, 4, 0.12), green);
screen.position.set(0, 0.08, 0.55);
screen.name = 'CRT screen';
screen.userData.interactive = true;
terminal.add(screen);
box('monitor neck', [0.36, 0.36, 0.35], [0, 1.28, -0.85], black, true);
box('monitor stand', [1.35, 0.1, 0.7], [0, 1.1, -0.85], black, true);

// Minimal dark otaku signals: manga-like shelves, posters, controller and keyboard silhouettes.
box('shelf', [2.4, 0.14, 0.35], [-4.25, 2.8, -2.35], dark, true);
box('shelf', [2.4, 0.14, 0.35], [-4.25, 1.65, -2.35], dark, true);
box('poster shadow', [1.4, 1.9, 0.025], [3.65, 2.75, -2.58], material('#171018'), false);
box('keyboard', [2.1, 0.08, 0.72], [0, 1.23, 0.75], black, true);
box('mouse', [0.28, 0.12, 0.4], [1.55, 1.24, 0.68], red, true);
box('controller', [0.85, 0.14, 0.42], [-2.1, 1.23, 0.62], dark, true);

const keyGeometry = new THREE.BoxGeometry(0.11, 0.035, 0.11);
for (let i = 0; i < 12; i += 1) {
  const key = new THREE.Mesh(keyGeometry, green);
  key.position.set(-0.74 + (i % 6) * 0.29, 1.3, 0.5 + Math.floor(i / 6) * 0.22);
  scene.add(key);
}

const screenLight = new THREE.PointLight('#789d68', 11, 7, 2);
screenLight.position.set(0, 2.2, 0.2);
screenLight.castShadow = true;
screenLight.shadow.mapSize.set(1024, 1024);
scene.add(screenLight);
const rim = new THREE.PointLight('#6f3040', 11, 8, 2);
rim.position.set(3.8, 2.5, -1.5);
scene.add(rim);
const fill = new THREE.HemisphereLight('#52655a', '#1d2423', 1.05);
scene.add(fill);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const targetCamera = new THREE.Vector3();
const introCameraPosition = new THREE.Vector3(0, 2.45, 7.6);
const terminalCameraPosition = new THREE.Vector3(0, 2.28, 2.1);
let elapsed = 0;
let connecting = false;
let transition = 0;

function connect() {
  if (connecting) return;
  connecting = true;
  hint.textContent = 'CONNECTING // PLEASE WAIT';
  boot.setAttribute('aria-hidden', 'false');
  boot.classList.add('active');
  document.body.classList.add('connecting');
}

function onPointerMove(event) {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(screen, false).length > 0;
  document.body.classList.toggle('can-connect', hit && !connecting);
  if (!connecting) hint.textContent = hit ? 'CLICK THE TERMINAL TO CONNECT' : 'SIGNAL DETECTED // MOVE CLOSER';
}
function onClick() {
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.intersectObject(screen, false).length > 0) connect();
}
addEventListener('pointermove', onPointerMove);
addEventListener('click', onClick);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  crtPass.uniforms.resolution.value.set(innerWidth, innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  crtPass.uniforms.time.value = elapsed;
  terminal.rotation.z = Math.sin(elapsed * 0.55) * 0.003;
  screenLight.intensity = 10.6 + Math.sin(elapsed * 7) * 0.45;

  const swayX = pointer.x * 0.16;
  const swayY = pointer.y * 0.08;
  targetCamera.set(swayX, 2.45 + swayY, 7.6);
  camera.position.lerp(targetCamera, 0.035);
  camera.lookAt(0, 1.65, 0);
  if (connecting) {
    transition += dt;
    const zoom = Math.min(transition / 2.3, 1);
    camera.position.lerpVectors(introCameraPosition, terminalCameraPosition, zoom * zoom);
    camera.lookAt(0, 2.2, -0.2);
    boot.style.setProperty('--glitch', `${Math.min(transition / 2.3, 1)}`);
  }
  composer.render();
});

// Exposed for the next menu scene; all created GPU resources can be released here.
window.destroyIntro = () => {
  renderer.setAnimationLoop(null);
  removeEventListener('pointermove', onPointerMove);
  removeEventListener('click', onClick);
  scene.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((mat) => mat.dispose());
  });
  materials.forEach((mat) => mat.dispose());
  textures.forEach((texture) => texture.dispose());
  renderer.dispose();
};
