import * as THREE from './three.module.min.js';

const TAU = Math.PI * 2;
const HUB_Y = 3.65;
const RADIUS = 2.23;
const FRONT = .41;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const polar = (radius, at, z) => vector(radius * Math.cos(at), radius * Math.sin(at), z);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitBar = new THREE.CylinderGeometry(1, 1, 1, 10);
const unitBall = new THREE.SphereGeometry(1, 12, 8);
const vertical = vector(0, 1, 0);

function solid(color, roughness = .65, metalness = .12) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mesh(parent, geometry, material, position, scale) {
  const part = new THREE.Mesh(geometry, material);
  part.position.copy(position);
  if (scale) part.scale.copy(scale);
  parent.add(part);
  return part;
}

function box(parent, x, y, z, w, h, d, material) {
  return mesh(parent, unitBox, material, vector(x, y, z), vector(w, h, d));
}

function bar(parent, a, b, thickness, material) {
  const direction = b.clone().sub(a);
  const middle = a.clone().add(b).multiplyScalar(.5);
  const part = mesh(parent, unitBar, material, middle, vector(thickness, direction.length(), thickness));
  part.quaternion.setFromUnitVectors(vertical, direction.normalize());
  return part;
}

function ring(parent, radius, thickness, z, material) {
  return mesh(parent, new THREE.TorusGeometry(radius, thickness, 9, 84), material, vector(0, 0, z));
}

function shadow(parent) {
  const map = document.createElement('canvas');
  map.width = map.height = 128;
  const context = map.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(78,57,35,.32)');
  gradient.addColorStop(.42, 'rgba(78,57,35,.15)');
  gradient.addColorStop(1, 'rgba(78,57,35,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(map), transparent: true, depthWrite: false
  });
  const plane = mesh(parent, new THREE.PlaneGeometry(8.2, 4.5), material, vector(0, -.012, .04));
  plane.rotation.x = -Math.PI / 2;
}

function makeStructure(scene) {
  const enamel = solid('#84233c', .48, .20);
  const rimPaint = solid('#a84657', .52, .16);
  const burgundy = solid('#49182a', .58, .15);
  const seam = solid('#b67a67', .54, .30);
  const brass = solid('#bd8760', .48, .37);
  const spoke = solid('#996063', .6, .15);
  const dark = solid('#351923', .61, .12);
  const amber = new THREE.MeshStandardMaterial({ color: '#dbab76', emissive: '#d79b55', emissiveIntensity: .46, roughness: .72 });

  const stand = new THREE.Group();
  scene.add(stand);
  shadow(stand);
  box(stand, 0, .05, 0, 3.37, .1, 1.57, dark);
  box(stand, 0, .13, 0, 3.27, .08, 1.48, burgundy);
  box(stand, 0, .186, 0, 3.18, .032, 1.40, seam);
  box(stand, 0, .225, 0, 3.05, .052, 1.32, enamel);
  for (const z of [-.49, .49]) {
    const left = vector(-1.27, .24, z);
    const right = vector(1.27, .24, z);
    const tip = vector(0, HUB_Y, z * 1.17);
    bar(stand, left, tip, .062, burgundy);
    bar(stand, right, tip, .062, burgundy);
    bar(stand, vector(-1.02, .77, z), vector(1.02, .77, z), .031, rimPaint);
    bar(stand, vector(-.64, 1.62, z), vector(.64, 1.62, z), .027, enamel);
    for (const x of [-1.28, 1.28]) {
      box(stand, x, .264, z, .27, .046, .25, dark);
      mesh(stand, unitBall, brass, vector(x, .291, z + .07), vector(.036, .021, .036));
    }
  }
  bar(stand, vector(-1.27, .32, -.48), vector(1.27, .32, .48), .023, seam);
  bar(stand, vector(1.27, .32, -.48), vector(-1.27, .32, .48), .023, seam);
  bar(stand, vector(0, HUB_Y, -.70), vector(0, HUB_Y, .70), .142, brass);

  const rotor = new THREE.Group();
  rotor.position.y = HUB_Y;
  scene.add(rotor);
  for (const z of [-FRONT, FRONT]) {
    ring(rotor, RADIUS, .045, z, enamel);
    ring(rotor, RADIUS - .13, .021, z, rimPaint);
    ring(rotor, RADIUS + .023, .014, z + .033, seam);
    for (let index = 0; index < 12; index++) {
      const position = index * TAU / 12;
      bar(rotor, polar(.16, position + .10, z / 2), polar(RADIUS, position, z), .019, spoke);
      bar(rotor, polar(RADIUS - .13, position, z), polar(RADIUS, position, z), .023, rimPaint);
      if (z < 0) {
        bar(rotor, polar(RADIUS, position, -FRONT), polar(RADIUS, position, FRONT), .023, rimPaint);
        bar(rotor, polar(RADIUS, position, -FRONT), polar(RADIUS, position + TAU / 12, FRONT), .012, seam);
      }
    }
  }
  for (let index = 0; index < 32; index++) {
    const position = index * TAU / 32;
    const bulb = polar(RADIUS, position, FRONT + .054);
    mesh(rotor, unitBall, amber, bulb, vector(.026, .026, .021));
  }
  for (const sign of [-1, 1]) {
    const a = sign * .58;
    const b = sign * .663;
    bar(rotor, vector(0, 0, a), vector(0, 0, b), .235, enamel);
    ring(rotor, .206, .013, b, seam);
    bar(rotor, vector(0, 0, b), vector(0, 0, b + sign * .022), .116, brass);
    for (let i = 0; i < 5; i++) {
      mesh(rotor, unitBall, brass, polar(.167, i * TAU / 5, b + sign * .004), vector(.018, .018, .018));
    }
  }

  return { stand, rotor, brass, burgundy, enamel };
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight('#fff3de', '#573747', 2.25));
  const key = new THREE.DirectionalLight('#ffe2bf', 2.62);
  key.position.set(-3.7, 7, 4.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#e9bcc3', 1.45);
  fill.position.set(4.5, 3.5, -3.4);
  scene.add(fill);
}

function buildFrames(scene, photos, materials, invalidate) {
  const paper = solid('#f4dfbf', .85, .02);
  const edge = solid('#d4b597', .74, .03);
  const film = new THREE.TextureLoader();
  return photos.map(photo => {
    const group = new THREE.Group();
    scene.add(group);
    bar(group, vector(0, .045, -FRONT), vector(0, .045, FRONT + .07), .04, materials.brass);
    bar(group, vector(0, .025, FRONT + .07), vector(0, -.20, FRONT + .07), .024, materials.enamel);
    box(group, 0, -.65, FRONT + .077, .82, .99, .064, paper);
    box(group, 0, -.655, FRONT + .077, .84, 1, .03, edge);
    const texture = film.load(photo.src, loaded => {
      const ratio = loaded.image.width / loaded.image.height;
      picture.scale.set(Math.min(1, ratio), Math.min(1, 1 / ratio), 1);
      invalidate();
    }, undefined, invalidate);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const picture = mesh(group, new THREE.PlaneGeometry(.704, .70), new THREE.MeshBasicMaterial({
      map: texture, color: '#eee0cc', side: THREE.FrontSide
    }), vector(0, -.61, FRONT + .123));
    return { group };
  });
}

export function createWheel(stage, photos, unavailable) {
  const canvas = stage.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 75);
  const target = vector(0, 3, 0);
  const { stand, rotor, ...materials } = makeStructure(scene);
  addLights(scene);

  let active = false;
  let frame = 0;
  let previous = 0;
  let clock = 0;
  let rotation = .09;
  let yaw = .63;
  let pitch = .19;
  let restingYaw = yaw;
  let restingPitch = pitch;
  let zoom = 0;
  let front = false;
  let drag;
  let swing = 0;
  let lost = false;

  const frames = buildFrames(scene, photos, materials, invalidate);
  const standMaterials = new Map();
  stand.traverse(object => {
    if (!object.isMesh) return;
    const original = object.material;
    if (!standMaterials.has(original)) {
      const copy = original.clone();
      copy.transparent = true;
      standMaterials.set(original, copy);
    }
    object.material = standMaterials.get(original);
  });

  function invalidate() {
    if (active && !lost && !frame) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    invalidate();
  }

  function draw(now) {
    frame = 0;
    if (!active || lost) return;
    if (previous && now - previous < 28 && !REDUCED.matches) {
      invalidate();
      return;
    }
    const dt = Math.min(55, previous ? now - previous : 16);
    previous = now;
    const blend = REDUCED.matches ? 1 : 1 - Math.exp(-dt / 125);
    zoom += ((front ? 1 : 0) - zoom) * blend;
    yaw += ((front ? 0 : restingYaw) - yaw) * blend;
    pitch += ((front ? 0 : restingPitch) - pitch) * blend;
    if (!REDUCED.matches) {
      clock += dt / 1000;
      if (!drag) rotation -= dt * .000095;
      swing *= Math.exp(-dt / 440);
    }
    const homeDistance = Math.max(11.75, 10.95 / camera.aspect);
    const fitFront = .70 + Math.max(5.61, 5.49 / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(16)));
    const distance = THREE.MathUtils.lerp(homeDistance, fitFront, zoom);
    target.y = THREE.MathUtils.lerp(2.84, HUB_Y - .5, zoom);
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance
    );
    camera.lookAt(target);
    const fade = 1 - THREE.MathUtils.smoothstep(zoom, .12, .85);
    stand.visible = fade > .002;
    standMaterials.forEach((material, original) => { material.opacity = original.opacity * fade; });
    rotor.rotation.z = rotation;
    frames.forEach(({ group }, index) => {
      const angle = rotation + Math.PI / 6 + index * TAU / frames.length;
      group.position.set(RADIUS * Math.cos(angle), HUB_Y + RADIUS * Math.sin(angle), 0);
      const breeze = REDUCED.matches ? 0 : Math.sin(clock * 1.55 + index * 1.55) * (.035 + zoom * .034);
      group.rotation.z = breeze + swing + Math.sin(index * 3.4) * .022;
    });
    renderer.render(scene, camera);
    if (!REDUCED.matches) invalidate();
  }

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || lost) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  });
  stage.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      if (!front && event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) {
        drag = undefined;
        return;
      }
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('dragging');
      drag.moved = true;
    }
    if (front) {
      rotation -= dx * 4.6 / stage.clientWidth;
    } else {
      restingYaw = THREE.MathUtils.clamp(restingYaw - dx * .009, -1.4, 1.4);
      restingPitch = THREE.MathUtils.clamp(restingPitch + dy * .006, -.02, .67);
    }
    swing = REDUCED.matches ? 0 : THREE.MathUtils.clamp(swing + dx * .0014, -.13, .13);
    Object.assign(drag, { x: event.clientX, y: event.clientY });
    invalidate();
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    stage.classList.remove('dragging');
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener('keydown', event => {
    const directions = { ArrowLeft: -.17, ArrowRight: .17, ArrowUp: .08, ArrowDown: -.08 };
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    if (front) rotation += delta;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') restingYaw = THREE.MathUtils.clamp(restingYaw + delta, -1.4, 1.4);
    else restingPitch = THREE.MathUtils.clamp(restingPitch + delta, -.02, .67);
    invalidate();
  });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    cancelAnimationFrame(frame);
    unavailable();
  });
  new ResizeObserver(resize).observe(stage);
  REDUCED.addEventListener('change', invalidate);
  resize();
  return {
    setFront(value) {
      front = value;
      drag = undefined;
      stage.setAttribute('aria-label', front ? 'Front view. Drag or use the arrow keys to turn the wheel.' : 'Photo Ferris wheel. Drag or use the arrow keys to orbit.');
      resize();
    },
    setActive(value) {
      active = value;
      if (active) resize();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
        previous = 0;
        drag = undefined;
      }
    }
  };
}
