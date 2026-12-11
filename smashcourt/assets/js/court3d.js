/* =====================================================================
   SmashCourt – 3D Court (Centre Court theme only).
   An explorable model of the foam-board court: drag to orbit, scroll to
   zoom, right-drag to pan. Devices show the live state from status.php
   (admin.js dispatches "sc:status"). A sun travels on an arc above the
   model from sunrise (left) to sunset (right) using the real clock; at
   night a moon takes the same path and the court light does the work.
   Three.js r187 is bundled in assets/vendor/three (works offline).
   ===================================================================== */
import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const LAT = 3.07, LNG = 101.5;   // Shah Alam, Malaysia – used for sunrise / sunset
const C = { green: 0x1e3b2f, mat: 0x2f6a4f, sage: 0x7f8c6a, sand: 0xc8b48a, cream: 0xf5f0e6, wood: 0xe6d9bc, white: 0xf7f5ef };

const box = document.getElementById('court3d');
const section = box && box.closest('[data-view]');
if (box) {
  let started = false;
  new ResizeObserver(() => {
    if (!started && box.clientWidth > 0) { started = true; start(); }
  }).observe(box);
}

/* ------------------------------------------------------------------ */
function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch (e) {
    box.insertAdjacentHTML('beforeend', '<div class="c3d-err">3D needs WebGL, which this browser has turned off.</div>');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  box.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe8efe9, 60, 120);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  const HOME = { pos: new THREE.Vector3(3, 11.5, 21), target: new THREE.Vector3(0, 4.3, -1) };
  camera.position.copy(HOME.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 5;
  controls.maxDistance = 70;
  controls.maxPolarAngle = Math.PI * 0.49;   // never go under the model
  controls.update();
  document.getElementById('c3dReset')?.addEventListener('click', () => {
    camera.position.copy(HOME.pos); controls.target.copy(HOME.target); controls.update();
  });

  /* ---------- materials ---------- */
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
  const M = {
    base: mat(C.sand),
    floor: mat(C.wood, { roughness: 0.7 }),
    court: mat(C.mat, { roughness: 0.9 }),
    line: mat(0xffffff, { roughness: 0.6 }),
    wall: mat(C.cream, { roughness: 0.95 }),
    trim: mat(C.green),
    metal: mat(0x8d927f, { metalness: 0.4, roughness: 0.5 }),
    dark: mat(0x1b2420, { roughness: 0.6 }),
    white: mat(C.white),
  };
  const add = (mesh, parent = scene, shadow = true) => { mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const cube = (w, h, d, m, x, y, z, parent) => { const b = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), parent); b.position.set(x, y, z); return b; };

  /* ---------- model base (just the boxes – no table under it) ---------- */
  cube(13.4, 0.5, 21, M.base, 0, -0.25, 0);                                   // foam-board base
  cube(12, 0.06, 19.6, M.floor, 0, 0.03, 0);                                   // hall floor
  cube(6.5, 0.04, 14, M.court, 0, 0.08, 0);                                    // court mat

  /* ---------- badminton lines (doubles 6.1 × 13.4 m) ---------- */
  const LW = 0.05, LY = 0.105;
  const lineX = (x, z1, z2) => cube(LW, 0.01, Math.abs(z2 - z1), M.line, x, LY, (z1 + z2) / 2);
  const lineZ = (z, x1, x2) => cube(Math.abs(x2 - x1), 0.01, LW, M.line, (x1 + x2) / 2, LY, z);
  [-3.05, -2.59, 2.59, 3.05].forEach((x) => lineX(x, -6.7, 6.7));             // side lines (doubles, singles)
  [-6.7, -5.94, -1.98, 1.98, 5.94, 6.7].forEach((z) => lineZ(z, -3.05, 3.05)); // back, long service, short service
  lineX(0, -6.7, -1.98); lineX(0, 1.98, 6.7);                                  // centre lines

  /* ---------- net ---------- */
  [-3.1, 3.1].forEach((x) => {
    const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 16), M.metal));
    post.position.set(x, 0.1 + 0.775, 0);
    const foot = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 20), M.dark));
    foot.position.set(x, 0.14, 0);
  });
  const netTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1;
    for (let i = 0; i <= 256; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); }
    for (let j = 0; j <= 64; j += 8) { g.beginPath(); g.moveTo(0, j); g.lineTo(256, j); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.76), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, roughness: 1, alphaTest: 0.05 }));
  net.position.set(0, 0.1 + 0.79 + 0.38, 0); net.castShadow = true; scene.add(net);
  cube(6.2, 0.05, 0.03, M.line, 0, 0.1 + 1.55, 0);

  /* ---------- walls (open front, open roof – it is a model) ---------- */
  const WH = 3.4, WX = 6.05, WZ = 9.85;
  cube(12.2, WH, 0.16, M.wall, 0, WH / 2, -WZ);          // back wall
  cube(0.16, WH, 19.7, M.wall, -WX, WH / 2, 0);          // left wall
  // right wall, built around a square hole for the exhaust fan (opening 1.5 × 1.5 at y 2.3, z −2.4)
  const FAN_Y = 2.3, FAN_Z = -2.4, HOLE = 1.5;
  const zA = FAN_Z - HOLE / 2, zB = FAN_Z + HOLE / 2, yA = FAN_Y - HOLE / 2, yB = FAN_Y + HOLE / 2;
  cube(0.16, WH, zA + 9.85, M.wall, WX, WH / 2, (-9.85 + zA) / 2);
  cube(0.16, WH, 9.85 - zB, M.wall, WX, WH / 2, (zB + 9.85) / 2);
  cube(0.16, yA, HOLE, M.wall, WX, yA / 2, FAN_Z);
  cube(0.16, WH - yB, HOLE, M.wall, WX, (WH + yB) / 2, FAN_Z);
  cube(12.3, 0.08, 0.24, M.trim, 0, WH, -WZ);            // green top trims
  cube(0.24, 0.08, 19.8, M.trim, -WX, WH, 0);
  cube(0.24, 0.08, 19.8, M.trim, WX, WH, 0);

  /* ---------- ceiling beams + LED strip (relay 1) ---------- */
  const STRIP_Y = 3.75;
  // the roof frame glows with the court light (both cross beams + the long strip)
  const roofMat = new THREE.MeshStandardMaterial({ color: C.green, emissive: 0xfff2c4, emissiveIntensity: 0, roughness: 0.5 });
  [-5, 5].forEach((z) => {
    cube(12.1, 0.1, 0.1, roofMat, 0, WH + 0.45, z);
    [-WX, WX].forEach((x) => cube(0.08, 0.5, 0.08, roofMat, x, WH + 0.2, z));
    cube(0.02, WH + 0.45 - STRIP_Y, 0.02, M.dark, 0, (WH + 0.45 + STRIP_Y) / 2, z);   // hanging cable
  });
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xd7cfbb, emissive: 0xfff2c4, emissiveIntensity: 0, roughness: 0.4 });
  const strip = cube(0.14, 0.05, 11, stripMat, 0, STRIP_Y, 0);
  cube(0.2, 0.04, 11.1, roofMat, 0, STRIP_Y + 0.045, 0);
  const stripLights = [-5, -1.7, 1.7, 5].map((z) => { const l = new THREE.PointLight(0xfff1c8, 0, 13, 1.4); l.position.set(0, STRIP_Y - 0.3, z); scene.add(l); return l; });

  /* ---------- fan on the right wall (relay 2) ---------- */
  const fan = new THREE.Group(); fan.position.set(WX, FAN_Y, FAN_Z); scene.add(fan);
  const shroud = add(new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.3, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x5b6857, side: THREE.DoubleSide, roughness: 0.7 })), fan);
  shroud.rotation.z = Math.PI / 2;
  const fanFrame = cube(0.2, HOLE, HOLE, mat(C.green), 0, 0, 0, fan);
  fanFrame.geometry = (() => {   // square frame with a round cut-out
    const sh = new THREE.Shape(); sh.moveTo(-HOLE / 2, -HOLE / 2); sh.lineTo(HOLE / 2, -HOLE / 2); sh.lineTo(HOLE / 2, HOLE / 2); sh.lineTo(-HOLE / 2, HOLE / 2);
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.68, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }); g.translate(0, 0, -0.1); g.rotateY(Math.PI / 2); return g;
  })();
  const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 12, 48), M.white), fan); ring.rotation.y = Math.PI / 2; ring.position.x = -0.12;
  [0, 1, 2, 3].forEach((i) => {   // outside guard grille
    const bar = add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.3, 0.02), M.dark), fan); bar.position.x = 0.14; bar.rotation.x = (i * Math.PI) / 4;
  });
  const hub = add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), M.dark), fan); hub.position.x = -0.05;
  const blades = new THREE.Group(); fan.add(blades);
  for (let i = 0; i < 4; i++) {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.17), mat(C.sage)), blades);
    b.position.set(-0.02, 0.29 * Math.cos((i * Math.PI) / 2), 0.29 * Math.sin((i * Math.PI) / 2));
    b.rotation.x = (i * Math.PI) / 2; b.rotation.y = 0.35;
  }
  const airMat = new THREE.MeshBasicMaterial({ color: 0x9cc3d8, transparent: true, opacity: 0, depthWrite: false });
  const air = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.015, 6, 40), airMat.clone()); m.rotation.y = Math.PI / 2; fan.add(m); return m; });

  /* ---------- PIR + DHT22 on the left wall ---------- */
  const pirGlow = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, emissive: 0x6fbf73, emissiveIntensity: 0, roughness: 0.3 });
  cube(0.12, 0.34, 0.34, mat(0x2f7d55), -WX + 0.14, 2.35, -1.2);
  const dome = add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI), pirGlow));
  dome.position.set(-WX + 0.2, 2.35, -1.2); dome.rotation.y = Math.PI / 2;
  const pulses = [0, 1].map((i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 40), new THREE.MeshBasicMaterial({ color: 0x8fd18f, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(-WX + 0.3, 2.35, -1.2); m.rotation.y = Math.PI / 2; scene.add(m); return m;
  });
  const dhtMat = new THREE.MeshStandardMaterial({ color: C.white, emissive: 0xe0463c, emissiveIntensity: 0, roughness: 0.6 });
  cube(0.1, 0.42, 0.3, dhtMat, -WX + 0.13, 1.6, -1.2);                        // DHT22 body
  const dhtLight = new THREE.PointLight(0xff5a4a, 0, 2.6, 1.6); dhtLight.position.set(-WX + 0.5, 1.6, -1.2); scene.add(dhtLight);
  for (let i = 0; i < 4; i++) cube(0.02, 0.025, 0.22, mat(0x9aa39c), -WX + 0.19, 1.48 + i * 0.07, -1.2);

  /* ---------- controller (Maker UNO + ESP-01) and buzzer on the back wall ---------- */
  cube(1.2, 0.85, 0.06, M.white, -3, 1.6, -WZ + 0.11);
  cube(0.8, 0.52, 0.05, mat(0x1f6fb2), -3.15, 1.6, -WZ + 0.16);
  cube(0.24, 0.16, 0.05, M.dark, -2.6, 1.78, -WZ + 0.17);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x2b3a30, emissive: 0x7dff6a, emissiveIntensity: 0 });
  const boardLed = cube(0.05, 0.05, 0.03, ledMat, -2.85, 1.45, -WZ + 0.2);
  const buzMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1c, emissive: 0xff2b2b, emissiveIntensity: 0, roughness: 0.5 });
  const buzzer = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 28), buzMat));
  buzzer.rotation.x = Math.PI / 2; buzzer.position.set(1.6, 1.6, -WZ + 0.16);
  const buzLight = new THREE.PointLight(0xff3b30, 0, 6, 1.5); buzLight.position.set(1.6, 1.8, -WZ + 0.8); scene.add(buzLight);

  /* ---------- players (shown while the PIR sees motion) ---------- */
  function player(shirt) {
    const g = new THREE.Group();
    const skin = mat(0xc99a72), sh = mat(shirt), dark = mat(0x26302b);
    [-0.1, 0.1].forEach((x) => { const leg = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 8), dark), g); leg.position.set(x, 0.42, 0); });
    const body = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 12), sh), g); body.position.y = 1.08;
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), skin), g); head.position.y = 1.62;
    const arm = new THREE.Group(); arm.position.set(0.24, 1.32, 0); g.add(arm);
    const a = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.4, 4, 8), skin), arm); a.position.y = 0.22;
    const stick = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), M.dark), arm); stick.position.y = 0.6;
    const head2 = add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 24), M.white), arm); head2.position.y = 0.88;
    arm.rotation.z = -0.5;
    g.userData.arm = arm;
    return g;
  }
  const players = new THREE.Group(); scene.add(players);
  const p1 = player(C.sand); p1.position.set(-1, 0.1, 3.6); p1.rotation.y = Math.PI; players.add(p1);
  const p2 = player(0x4d7894); p2.position.set(1.2, 0.1, -3.4); players.add(p2);
  const shuttle = new THREE.Group(); players.add(shuttle);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), M.white), shuttle);
  const skirt = add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 12, 1, true), M.white), shuttle); skirt.position.y = 0.06;
  players.visible = false;

  /* ---------- labels ---------- */
  // pill text on a 1024 × 128 canvas; align 'left' = the pill starts at the left edge (wall plates)
  function drawPill(c, t, state, align) {
    const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 128);
    g.font = '700 58px Manrope, system-ui, sans-serif';
    const w = Math.min(1016, g.measureText(t).width + 104);
    const x0 = align === 'left' ? 4 : (1024 - w) / 2;
    g.fillStyle = state === 'alarm' ? 'rgba(194,59,53,.96)' : state === 'on' ? 'rgba(30,59,47,.95)' : 'rgba(255,253,248,.95)';
    g.beginPath(); g.roundRect(x0, 12, w, 104, 52); g.fill();
    g.fillStyle = state === 'off' ? '#7f8c6a' : state === 'alarm' ? '#fff' : '#c8b48a';
    g.beginPath(); g.arc(x0 + 48, 64, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = state === 'off' ? '#1b2a22' : '#f5f0e6';
    g.textBaseline = 'middle'; g.fillText(t, x0 + 74, 67);
  }
  // a flat name plate fixed to the wall/beam right beside its device (not a floating sprite)
  function wallLabel(text, anchor, rotY, right, h = 0.46) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const W = h * 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.y = rotY;
    m.position.copy(anchor).addScaledVector(right, W / 2);   // the pill starts at the anchor and runs to the right
    m.renderOrder = 5; scene.add(m);
    m.userData.set = (t, state = 'off') => {
      if (m.userData.t === t + state) return;
      m.userData.t = t + state; drawPill(c, t, state, 'left'); tex.needsUpdate = true;
    };
    m.userData.set(text);
    return m;
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const INTO_LEFT = Math.PI / 2, INTO_RIGHT = -Math.PI / 2;     // plates facing into the court
  const L = {
    strip: wallLabel('LED strip', V(0.16, WH + 0.13, 5.08), 0, V(1, 0, 0)),                        // under the front roof beam, beside the strip
    fan: wallLabel('Fan', V(WX - 0.1, FAN_Y + 0.45, FAN_Z + HOLE / 2 + 0.1), INTO_RIGHT, V(0, 0, 1)),
    pir: wallLabel('PIR', V(-WX + 0.1, 2.35, -1.45), INTO_LEFT, V(0, 0, -1)),
    dht: wallLabel('DHT22', V(-WX + 0.1, 1.6, -1.45), INTO_LEFT, V(0, 0, -1)),
    ctrl: wallLabel('Maker UNO', V(-2.32, 1.6, -WZ + 0.12), 0, V(1, 0, 0)),
    buz: wallLabel('Buzzer', V(1.85, 1.6, -WZ + 0.12), 0, V(1, 0, 0)),
  };

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0xfffaf0, 0xc8b48a, 0.9); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 });
  sunLight.shadow.bias = -0.0005; sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight); scene.add(sunLight.target);

  /* ---------- the arc = today's opening hours (left end opens, right end closes) ---------- */
  const ARC = { r: 6.6, h: 5.2, y: WH + 0.7, z: -1.5 };   // ends sit just above the side walls
  const arcAt = (t) => new THREE.Vector3(-ARC.r * Math.cos(Math.PI * t), ARC.y + ARC.h * Math.sin(Math.PI * t), ARC.z);
  const arcPts = []; for (let i = 0; i <= 96; i++) arcPts.push(arcAt(i / 96));
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPts), new THREE.LineBasicMaterial({ color: 0xb59a64, transparent: true, opacity: 0.85 })));

  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,220,140,.9)'); gr.addColorStop(0.35, 'rgba(255,200,110,.35)'); gr.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sunGlow.scale.set(3.6, 3.6, 1);
  const sun = new THREE.Group(); sun.add(sunMesh, sunGlow); scene.add(sun);

  // opening / closing time at the two ends of the arc
  function endTag(t) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    sp.scale.set(4.8, 0.6, 1); sp.position.copy(arcAt(t)).add(V(0, -0.55, 0)); scene.add(sp);
    sp.userData.set = (txt) => { if (sp.userData.t !== txt) { sp.userData.t = txt; drawPill(c, txt, 'off', 'center'); tex.needsUpdate = true; } };
    return sp;
  }
  const openTag = endTag(0), closeTag = endTag(1);
  const hours = { open: 8, close: 23 };
  const ampm = (h) => { const x = ((h % 24) + 24) % 24; return `${x % 12 === 0 ? 12 : x % 12} ${x < 12 ? 'AM' : 'PM'}`; };

  // sunrise / sunset for today (NOAA approximation) – drives the daylight, not the arc
  function sunTimes(d) {
    const start = new Date(d.getFullYear(), 0, 0);
    const doy = Math.floor((d - start) / 86400000);
    const g = (2 * Math.PI / 365) * (doy - 1);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const lat = LAT * Math.PI / 180;
    const ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)) * 180 / Math.PI;
    const utcMid = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const at = (min) => new Date(utcMid + min * 60000);
    // the UTC minutes can fall on the previous UTC day for UTC+8 – keep them on the local day
    let rise = at(720 - 4 * (LNG + ha) - eq), set = at(720 - 4 * (LNG - ha) - eq);
    while (rise.getDate() !== d.getDate()) rise = new Date(rise.getTime() + (rise < d ? 86400000 : -86400000));
    while (set.getDate() !== d.getDate()) set = new Date(set.getTime() + (set < d ? 86400000 : -86400000));
    return { rise, set };
  }
  const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const dur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return `${Math.floor(m / 60)} h ${m % 60} min`; };

  /* ---------- sky colours through the day ---------- */
  const SKY = { night: new THREE.Color(0x16231d), twilight: new THREE.Color(0xeec39a), day: new THREE.Color(0xe6eee8) };
  const sky = new THREE.Color();
  let isNight = false;

  function updateSun(now) {
    // real daylight (sky colour, light strength)
    const { rise, set } = sunTimes(now);
    const night = now < rise || now > set;
    const elev = night ? 0 : Math.sin(Math.PI * (now - rise) / (set - rise));

    // the marker follows the opening hours along the arc
    const open = new Date(now); open.setHours(hours.open, 0, 0, 0);
    const close = new Date(now); close.setHours(hours.close, 0, 0, 0);   // setHours(24) = midnight
    const isOpen = now >= open && now < close;
    const t = isOpen ? (now - open) / (close - open) : now < open ? 0 : 1;
    const p = arcAt(t);
    sun.position.copy(p);
    sun.visible = isOpen;
    sunLight.position.copy(isOpen ? p : arcAt(night ? 0.5 : (now - rise) / (set - rise))).multiplyScalar(1.4);

    if (!night) {
      sunMesh.material.color.setHSL(0.1 + 0.03 * elev, 1, 0.62 + 0.12 * elev);
      sunGlow.material.opacity = 1;
      sunLight.color.setHSL(0.09 + 0.03 * elev, 0.9, 0.7 + 0.2 * elev);
      sunLight.intensity = 0.6 + 2.2 * elev;
      hemi.intensity = 0.45 + 0.6 * elev;
      sky.copy(SKY.twilight).lerp(SKY.day, Math.min(1, elev * 2.2));
    } else {   // after sunset the marker becomes a moon
      sunMesh.material.color.set(0xdfe6ef);
      sunGlow.material.opacity = 0.25;
      sunLight.color.set(0x9fb4d8);
      sunLight.intensity = 0.3;
      hemi.intensity = 0.16;
      sky.copy(SKY.night);
    }
    scene.background = sky; scene.fog.color.copy(sky);
    if (night !== isNight) { isNight = night; box.classList.toggle('night', night); }
    hud(now, open, close, isOpen, night, elev, rise, set);
  }

  const clockEl = document.getElementById('c3dClock'), phaseEl = document.getElementById('c3dPhase'), sunEl = document.getElementById('c3dSun');
  function hud(now, open, close, isOpen, night, elev, rise, set) {
    clockEl.textContent = hhmm(now);
    const dayT = (now - rise) / (set - rise);
    phaseEl.textContent = night ? 'Night' : dayT < 0.18 ? 'Morning' : dayT < 0.42 ? 'Late morning' : dayT < 0.58 ? 'Midday' : dayT < 0.82 ? 'Afternoon' : 'Evening';
    const span = `${ampm(hours.open)} – ${ampm(hours.close)}`;
    if (isOpen) sunEl.textContent = `Open ${span} · ${dur(close - now)} until closing`;
    else {
      const next = now < open ? open : new Date(open.getTime() + 86400000);
      sunEl.textContent = `Closed · open ${span} · opens in ${dur(next - now)}`;
    }
  }
  function setHours(s) {
    if (!s) return;
    hours.open = +s.open_hour; hours.close = +s.close_hour;
    openTag.userData.set(ampm(hours.open)); closeTag.userData.set(ampm(hours.close));
  }
  setHours({ open_hour: 8, close_hour: 23 });

  /* ---------- live state from status.php ---------- */
  const live = { light: false, fan: false, motion: false, buzzer: false, online: false, temp: null, hot: false };
  function apply(st) {
    if (!st) return;
    setHours(st.settings);
    const r = st.reading, on = st.device.online;
    live.online = on;
    live.light = on && !!r.light_state;
    live.fan = on && !!r.fan_state;
    live.motion = on && !!r.motion;
    live.buzzer = on && !!r.buzzer;
    live.temp = r.temperature;
    live.hot = r.temperature !== null && r.temperature >= st.settings.temp_warning;
    const m = st.modes;
    L.strip.userData.set(`LED strip · ${live.light ? 'ON' : 'OFF'}${m.light === 'AUTO' ? ' (auto)' : ''}`, live.light ? 'on' : 'off');
    L.fan.userData.set(`Fan · ${live.fan ? 'ON' : 'OFF'}${m.fan === 'AUTO' ? ' (auto)' : ''}`, live.fan ? 'on' : 'off');
    L.pir.userData.set(live.motion ? 'PIR · players' : 'PIR · empty', live.motion ? 'on' : 'off');
    L.dht.userData.set(`DHT22 · ${live.temp === null ? '–' : (+live.temp).toFixed(1) + ' °C'}${r.humidity === null ? '' : ' · ' + Math.round(r.humidity) + ' %'}`, live.hot ? 'alarm' : 'off');
    L.ctrl.userData.set(on ? (st.device.source === 'sim' ? 'Maker UNO · simulated' : 'Maker UNO · online') : 'Maker UNO · offline', on ? 'on' : 'off');
    L.buz.userData.set(live.buzzer ? 'Buzzer · ALARM' : 'Buzzer · silent', live.buzzer ? 'alarm' : 'off');
    players.visible = live.motion;
  }
  window.addEventListener('sc:status', (e) => apply(e.detail));
  apply(window.SC && SC.lastStatus);

  /* ---------- loop ---------- */
  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(box);
  resize();

  let last = performance.now(), lastSun = 0, fanSpeed = 0, lightLevel = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (section.hidden || document.hidden) { last = nowMs; return; }
    const dt = Math.min(0.1, (nowMs - last) / 1000); last = nowMs;
    const t = nowMs / 1000;

    if (nowMs - lastSun > 1000) { lastSun = nowMs; updateSun(new Date()); }

    // court light fades in/out
    lightLevel += ((live.light ? 1 : 0) - lightLevel) * Math.min(1, dt * 5);
    stripMat.emissiveIntensity = lightLevel * 2.2;
    roofMat.emissiveIntensity = lightLevel * 1.4;
    stripLights.forEach((l) => { l.intensity = lightLevel * (isNight ? 26 : 14); });

    // fan spins up / down
    fanSpeed += ((live.fan ? 14 : 0) - fanSpeed) * Math.min(1, dt * 1.5);
    blades.rotation.x += fanSpeed * dt;
    // air is pulled from inside the court through the hole and blown outside
    air.forEach((a, i) => {
      const k = ((t * 0.55 * Math.max(0.15, fanSpeed / 14) + i / 5) % 1);
      a.position.x = -3 + k * 6;                                        // court side → outside
      a.scale.setScalar(k < 0.5 ? 2.2 - 2.4 * k : 1 + (k - 0.5) * 1.8); // narrows into the hole, spreads after it
      a.material.opacity = (fanSpeed > 1 ? 0.5 : 0) * Math.sin(Math.PI * k);
    });

    // PIR pulse + players
    pirGlow.emissiveIntensity = live.motion ? 0.9 : 0;
    // DHT22: gentle red breathing glow once the heat-warning threshold is reached
    const heat = live.hot ? 0.45 + 0.15 * Math.sin(t * 2.2) : 0;
    dhtMat.emissiveIntensity += (heat - dhtMat.emissiveIntensity) * Math.min(1, dt * 4);
    dhtLight.intensity = dhtMat.emissiveIntensity * 3;
    pulses.forEach((p, i) => {
      const k = ((t * 0.7 + i * 0.5) % 1);
      p.scale.setScalar(0.6 + k * 3); p.position.x = -WX + 0.3 + k * 0.6;
      p.material.opacity = live.motion ? 0.7 * (1 - k) : 0;
    });
    if (players.visible) {
      const s = Math.sin(t * 2.2);
      p1.userData.arm.rotation.z = -0.4 + 0.9 * Math.max(0, s);
      p2.userData.arm.rotation.z = -0.4 + 0.9 * Math.max(0, -s);
      p1.position.x = -1 + 0.5 * Math.sin(t * 0.9); p2.position.x = 1.2 + 0.5 * Math.cos(t * 0.8);
      const k = (s + 1) / 2;   // shuttle flies between the two rackets in an arc
      shuttle.position.set(p1.position.x + (p2.position.x - p1.position.x) * k, 2.3 + 1.6 * Math.sin(Math.PI * k), 3.6 - 7 * k);
    }

    // controller + buzzer
    ledMat.emissiveIntensity = live.online ? (Math.sin(t * 6) > 0 ? 1.5 : 0.2) : 0;
    const blink = live.buzzer && Math.sin(t * 10) > 0;
    buzMat.emissiveIntensity = blink ? 1.8 : 0;
    buzLight.intensity = blink ? 8 : 0;

    controls.update();
    renderer.render(scene, camera);
  }
  updateSun(new Date());
  requestAnimationFrame(frame);
}
