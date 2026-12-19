import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DodecahedronGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RingGeometry,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TubeGeometry,
  Vector3,
  type MeshStandardMaterialParameters,
} from 'three';
import type { LifeArea } from '../types';

/** Every shape in the garden is built here in code. Nothing is downloaded. */

export interface Pose {
  /** Slides from 1 (dormant) through 2 (sprouting) to 3 (flourishing). */
  bloom: number;
  /** 0 is calm, 1 is strained. */
  strain: number;
  /** Seconds. Stands still when the device asks for reduced motion. */
  time: number;
}
export interface Landmark {
  group: Group;
  /** How high Jugnu hovers here, and how tall the click target is. */
  height: number;
  pose: (pose: Pose) => void;
}

export const ISLAND_RADIUS = 10;
/** Tall landmarks stand at the back and low ones at the front, so the first view shows all of them. */
export const PLOTS: Record<LifeArea, readonly [x: number, z: number]> = {
  people: [0, 0],
  money: [-6, -3.1],
  work: [0.2, -6.4],
  physical: [6, -3.4],
  joy: [5.6, 4.1],
  mental: [-6, 3.2],
  growth: [0, 6],
};
export const JAR_PLOT = [2.75, 2.1] as const;

const COLOR = {
  grass: 0x2c5a4c,
  grassDark: 0x1d4440,
  soil: 0x4a372f,
  rock: 0x343a52,
  stone: 0x8f97ab,
  path: 0x9a927f,
  wood: 0x7a5136,
  woodDark: 0x4b3325,
  leaf: 0x3f8058,
  leafBright: 0x8fd07c,
  dry: 0x6b6247,
  gold: 0xe8ab34,
  amber: 0xffb938,
  fire: 0xff7a2a,
  harsh: 0xff3d12,
  cream: 0xf6ecd6,
  water: 0x1a4f70,
  blossom: 0xff9d78,
  jar: 0xa9cbe0,
} as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** Goes from 0 to 1 as bloom passes a point, so parts of a landmark arrive one after another. */
const arriving = (bloom: number, at: number, span = 0.3) => smooth((bloom - at) / span);
const growth = (bloom: number) => (bloom - 1) / 2;

/** Repeatable randomness: the garden looks the same on every visit. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const solid = (color: number, options: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.92, ...options });
const glowing = (color: number, strength = 0) =>
  solid(color, { emissive: color, emissiveIntensity: strength, roughness: 0.6 });

function shape(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Many copies of one shape in a single draw call. */
function scatter(geometry: BufferGeometry, material: Material, count: number, place: (item: Object3D, index: number) => void) {
  const mesh = new InstancedMesh(geometry, material, count);
  const item = new Object3D();
  for (let index = 0; index < count; index += 1) {
    item.position.set(0, 0, 0);
    item.rotation.set(0, 0, 0);
    item.scale.setScalar(1);
    place(item, index);
    item.updateMatrix();
    mesh.setMatrixAt(index, item.matrix);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Pushes points off a perfect shape. Points at the same spot move together, so no seams open. */
function roughen<T extends BufferGeometry>(geometry: T, amount: number): T {
  const points = geometry.getAttribute('position');
  for (let index = 0; index < points.count; index += 1) {
    const [x, y, z] = [points.getX(index), points.getY(index), points.getZ(index)];
    const key = Math.round(x * 50) * 73 + Math.round(y * 50) * 179 + Math.round(z * 50) * 283;
    const noise = (offset: number) => (Math.sin(key * 12.9898 + offset * 78.233) * 43758.5453) % 1;
    points.setXYZ(index, x + noise(1) * amount, y + noise(2) * amount, z + noise(3) * amount);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A soft round light, worked out pixel by pixel. */
export function createGlowTexture(size = 64): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      data.set([255, 255, 255, Math.round(255 * clamp01(1 - distance) ** 2)], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createGlow(glow: Texture, color: number, size: number, opacity = 1): Sprite {
  const sprite = new Sprite(
    new SpriteMaterial({ map: glow, color, opacity, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}

const tween = new Color();
function blendColor(material: MeshStandardMaterial, from: number, to: number, t: number) {
  material.color.setHex(from).lerp(tween.setHex(to), clamp01(t));
}
function blendEmissive(material: MeshStandardMaterial, from: number, to: number, t: number, strength: number) {
  material.emissive.setHex(from).lerp(tween.setHex(to), clamp01(t));
  material.emissiveIntensity = strength;
}

/** People: more seats and a taller fire. Its light warms the whole island. */
function buildCampfire(glow: Texture): Landmark {
  const group = new Group();
  const wood = solid(COLOR.woodDark);
  group.add(
    scatter(roughen(new DodecahedronGeometry(0.27), 0.05), solid(COLOR.stone), 11, (item, index) => {
      const angle = (index / 11) * Math.PI * 2;
      item.position.set(Math.cos(angle) * 1.05, 0.12, Math.sin(angle) * 1.05);
      item.rotation.set(index, index * 2, 0);
    }),
    scatter(new CylinderGeometry(0.1, 0.13, 1.5, 6), wood, 5, (item, index) => {
      const angle = (index / 5) * Math.PI * 2;
      item.position.set(Math.cos(angle) * 0.32, 0.42, Math.sin(angle) * 0.32);
      item.rotation.set(Math.sin(angle) * -0.75, 0, Math.cos(angle) * 0.75);
    }),
  );
  const coals = glowing(COLOR.fire, 1);
  const bed = shape(roughen(new IcosahedronGeometry(0.62, 1), 0.06), coals, 0, 0.08, 0);
  bed.scale.y = 0.35;
  group.add(bed);

  const flames = [
    { radius: 0.56, height: 1.9, color: 0xff5a14 },
    { radius: 0.38, height: 1.4, color: 0xff9a2e },
    { radius: 0.2, height: 0.9, color: 0xffe3a3 },
  ].map(({ radius, height, color }, index) => {
    const geometry = new ConeGeometry(radius, height, 6, 1).translate(0, height / 2, 0);
    const material = new MeshBasicMaterial({ color, transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
    const flame = new Mesh(geometry, material);
    flame.position.y = 0.16;
    flame.renderOrder = index + 1;
    group.add(flame);
    return flame;
  });

  const seatShape = new CylinderGeometry(0.2, 0.2, 1.05, 7).rotateZ(Math.PI / 2);
  const seatWood = solid(COLOR.wood);
  const seats = [0.5, 0.5, 1.4, 1.7, 2.3, 2.6].map((at, index) => {
    const angle = [2.6, 4.2, 3.4, 5.2, 1.75, 5.95][index] ?? 0;
    const seat = shape(seatShape, seatWood, Math.cos(angle) * 2.15, 0.2, Math.sin(angle) * 2.15);
    seat.rotation.y = -angle + Math.PI / 2;
    group.add(seat);
    return { seat, at };
  });

  const random = createRandom(11);
  const emberSeeds = Array.from({ length: 34 }, () => [random(), random(), random()] as const);
  const emberPoints = new BufferAttribute(new Float32Array(emberSeeds.length * 3), 3);
  const emberGeometry = new BufferGeometry().setAttribute('position', emberPoints);
  const emberLook = new PointsMaterial({
    map: glow, color: COLOR.amber, size: 0.2, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false,
  });
  const embers = new Points(emberGeometry, emberLook);
  embers.frustumCulled = false;
  const halo = createGlow(glow, COLOR.fire, 6, 0.5);
  halo.position.y = 1;
  const light = new PointLight(0xffa14f, 60, 24, 1.5);
  light.position.y = 1.9;
  group.add(embers, halo, light);

  return {
    group,
    height: 2.6,
    pose: ({ bloom, strain, time }) => {
      const power = mix(0.5, 1.2, growth(bloom));
      const flicker = Math.sin(time * 9) * 0.06 + Math.sin(time * 17.3) * 0.05 + Math.sin(time * 5.1) * 0.05;
      const unsteady = flicker * (1 + strain * 2);
      flames.forEach((flame, index) => {
        flame.scale.set(power * (1 + unsteady * 0.5), power * (1 + unsteady * (index + 1) * 0.6), power);
        flame.rotation.set(Math.sin(time * 3 + index) * 0.07, time * 0.5 + index, Math.cos(time * 2.6 + index) * 0.07);
      });
      seats.forEach(({ seat, at }) => seat.scale.setScalar(Math.max(0.001, arriving(bloom, at))));
      emberSeeds.forEach(([angle, speed, spread], index) => {
        const life = (time * (0.16 + speed * 0.2) + angle) % 1;
        const reach = 0.15 + life * 0.8 * spread;
        const turn = angle * Math.PI * 2 + time * 0.4;
        emberPoints.setXYZ(index, Math.cos(turn) * reach, 0.4 + life * 3.4 * power, Math.sin(turn) * reach);
      });
      emberPoints.needsUpdate = true;
      emberLook.opacity = mix(0.35, 1, growth(bloom));
      coals.emissiveIntensity = 1.1 + unsteady * 3;
      halo.material.opacity = (0.34 + unsteady) * power;
      light.intensity = 62 * power * (1 + unsteady * 1.4);
    },
  };
}

/** Mind: a balanced cairn grows beside the water, and the surface turns still. */
function buildPond(glow: Texture): Landmark {
  const group = new Group();
  const water = new MeshStandardMaterial({ color: COLOR.water, roughness: 0.16, metalness: 0.3, emissive: 0x12405f, emissiveIntensity: 0.5 });
  const surface = shape(new CircleGeometry(1.75, 28).rotateX(-Math.PI / 2), water, 0, 0.07, 0);
  surface.castShadow = false;
  const reflection = new Mesh(
    new CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: COLOR.cream, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  reflection.position.set(-0.35, 0.085, -0.45);
  group.add(
    surface,
    reflection,
    scatter(roughen(new DodecahedronGeometry(0.26), 0.06), solid(COLOR.stone), 20, (item, index) => {
      const angle = (index / 20) * Math.PI * 2;
      item.position.set(Math.cos(angle) * 1.82, 0.06, Math.sin(angle) * 1.82);
      item.rotation.set(index * 1.7, index, 0);
      item.scale.set(1.1, 0.6 + (index % 3) * 0.2, 1);
    }),
    scatter(new ConeGeometry(0.035, 1, 4), solid(COLOR.leaf), 9, (item, index) => {
      item.position.set(-1.75 + (index % 3) * 0.14, 0.45, -0.9 - index * 0.09);
      item.rotation.z = (index % 3) * 0.1 - 0.1;
      item.scale.y = 0.8 + (index % 4) * 0.2;
    }),
  );

  const cairnStone = solid(0xaab2c6);
  let stackHeight = 0.05;
  const stones = [0.5, 0.5, 1.35, 1.65, 2.15, 2.5].map((at, index) => {
    const radius = 0.5 - index * 0.068;
    const thickness = 0.33 - index * 0.025;
    const stone = shape(roughen(new DodecahedronGeometry(radius, 0), 0.03), cairnStone, 1.55, stackHeight + thickness / 2, -1.2);
    stone.scale.y = thickness / (radius * 2);
    stone.rotation.y = index * 1.3;
    stackHeight += thickness * 0.88;
    group.add(stone);
    return { stone, at, flat: stone.scale.y };
  });

  const padShape = new CircleGeometry(0.34, 12, 0.35, Math.PI * 2 - 0.7).rotateX(-Math.PI / 2);
  const petalShape = new ConeGeometry(0.2, 0.28, 6, 1, true).rotateX(Math.PI).translate(0, 0.16, 0);
  const padLook = solid(COLOR.leaf, { side: DoubleSide });
  const petalLook = glowing(0xffd9c2, 0);
  petalLook.side = DoubleSide;
  const lotuses = [
    [0.65, 0.55, 1.3], [-0.75, 0.75, 1.6], [0.15, 1.15, 2.1], [0.95, -0.2, 2.35], [-1.15, 0.05, 2.6],
  ].map(([x = 0, z = 0, at = 1], index) => {
    const lotus = new Group();
    lotus.position.set(x, 0.1, z);
    lotus.rotation.y = index * 1.4;
    const shine = createGlow(glow, COLOR.blossom, 1.1, 0);
    shine.position.y = 0.25;
    lotus.add(shape(padShape, padLook), shape(petalShape, petalLook), shine);
    group.add(lotus);
    return { lotus, at, shine };
  });

  const ringShape = new RingGeometry(0.93, 1, 28).rotateX(-Math.PI / 2);
  const ripples = [0, 1, 2].map((index) => {
    const look = new MeshBasicMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
    const ring = new Mesh(ringShape, look);
    ring.position.set(0.2, 0.09 + index * 0.002, 0.1);
    group.add(ring);
    return { ring, look };
  });

  return {
    group,
    height: 1.9,
    pose: ({ bloom, strain, time }) => {
      stones.forEach(({ stone, at, flat }) => {
        const size = Math.max(0.001, arriving(bloom, at));
        stone.scale.set(size, size * flat, size);
      });
      const shining = arriving(bloom, 2.2, 0.7);
      petalLook.emissiveIntensity = mix(0.1, 1, shining);
      lotuses.forEach(({ lotus, at, shine }, index) => {
        lotus.scale.setScalar(Math.max(0.001, arriving(bloom, at)));
        lotus.position.y = 0.1 + Math.sin(time * 1.1 + index * 2) * 0.012;
        shine.material.opacity = shining * 0.55;
      });
      ripples.forEach(({ ring, look }, index) => {
        const life = (time * mix(0.12, 0.42, strain) + index / 3) % 1;
        ring.scale.setScalar(0.15 + life * 1.45);
        look.opacity = (1 - life) * mix(0.16, 0.75, strain);
      });
      blendColor(water, COLOR.water, 0x26323f, strain);
      water.roughness = mix(0.16, 0.5, strain);
      reflection.scale.set(1 + Math.sin(time * 4) * 0.3 * strain, 1, 1 - strain * 0.5);
      reflection.material.opacity = mix(0.8, 0.25, strain);
    },
  };
}

/** Body: a glasshouse on two terraces that fills with leaves. */
function buildGreenhouse(glow: Texture): Landmark {
  const group = new Group();
  const stone = solid(0x6d7488);
  group.add(shape(new BoxGeometry(4, 0.3, 3.1), stone, 0, 0.15, 0), shape(new BoxGeometry(3.3, 0.3, 2.4), stone, 0, 0.45, 0));

  const [width, depth, wall, rise, floor] = [2.8, 1.9, 1.15, 0.85, 0.6];
  const glass = new MeshStandardMaterial({
    color: 0xbfe8dc, transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false, side: DoubleSide, emissive: 0x9fe0b0, emissiveIntensity: 0.05,
  });
  const gable = new Shape();
  gable.moveTo(-depth / 2, 0);
  gable.lineTo(depth / 2, 0);
  gable.lineTo(depth / 2, wall);
  gable.lineTo(0, wall + rise);
  gable.lineTo(-depth / 2, wall);
  const house = new Mesh(new ExtrudeGeometry(gable, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(Math.PI / 2), glass);
  house.position.y = floor;
  house.renderOrder = 2;
  group.add(house);

  const frameLook = solid(0xe4e0cf);
  const beam = new BoxGeometry(1, 1, 1);
  const addBeam = (length: [number, number, number], at: [number, number, number], tilt = 0) => {
    const bar = shape(beam, frameLook, at[0], at[1] + floor, at[2]);
    bar.scale.set(...length);
    bar.rotation.x = tilt;
    group.add(bar);
  };
  const slope = Math.hypot(depth / 2, rise);
  const pitch = Math.atan2(rise, depth / 2);
  for (const x of [-width / 2, 0, width / 2]) {
    for (const side of [-1, 1]) {
      addBeam([0.07, wall, 0.07], [x, wall / 2, (side * depth) / 2]);
      addBeam([0.07, 0.07, slope], [x, wall + rise / 2, (side * depth) / 4], side * pitch);
    }
  }
  addBeam([width, 0.08, 0.08], [0, wall + rise, 0]);
  for (const side of [-1, 1]) addBeam([width, 0.07, 0.07], [0, wall, (side * depth) / 2]);

  const leafLook = glowing(COLOR.leaf);
  const leafShape = roughen(new IcosahedronGeometry(0.34, 0), 0.05);
  const stemShape = new CylinderGeometry(0.03, 0.04, 0.6, 5).translate(0, 0.3, 0);
  const stemLook = solid(COLOR.leaf);
  const plants = Array.from({ length: 8 }, (_, index) => {
    const plant = new Group();
    plant.position.set(-1.05 + (index % 4) * 0.7, floor, index < 4 ? -0.45 : 0.45);
    const crown = shape(leafShape, leafLook, 0, 0.68, 0);
    const lower = shape(leafShape, leafLook, 0.14, 0.4, 0.06);
    lower.scale.setScalar(0.65);
    plant.add(shape(stemShape, stemLook), crown, lower);
    group.add(plant);
    return { plant, size: 0.85 + ((index * 7) % 5) * 0.09 };
  });

  const sproutLook = glowing(COLOR.leafBright);
  const sproutShape = new ConeGeometry(0.13, 0.42, 5).translate(0, 0.21, 0);
  const sprouts = Array.from({ length: 12 }, (_, index) => {
    const isFront = index < 8;
    const sprout = shape(sproutShape, sproutLook, isFront ? -1.7 + index * 0.49 : (index % 2 ? 1.85 : -1.85), 0.3, isFront ? 1.38 : -0.7 + Math.floor((index - 8) / 2) * 1.1);
    group.add(sprout);
    return { sprout, at: 1.25 + index * 0.12 };
  });
  const shine = createGlow(glow, 0xc8f08a, 5, 0);
  shine.position.y = 1.5;
  group.add(shine);

  return {
    group,
    height: 3,
    pose: ({ bloom, strain, time }) => {
      const full = growth(bloom);
      plants.forEach(({ plant, size }, index) => {
        plant.scale.setScalar(size * mix(0.45, 1.15, full));
        plant.rotation.z = strain * 0.5 * (index % 2 ? 1 : -1) + Math.sin(time * 0.9 + index) * 0.03;
      });
      sprouts.forEach(({ sprout, at }) => sprout.scale.setScalar(Math.max(0.001, arriving(bloom, at))));
      blendColor(leafLook, mix(0, 1, strain) > 0.5 ? 0x7d7a4a : 0x39664d, COLOR.leafBright, full);
      blendEmissive(leafLook, COLOR.leaf, 0xb9f07a, full, mix(0.04, 0.6, arriving(bloom, 1.9, 1)));
      sproutLook.emissiveIntensity = mix(0.05, 0.55, full);
      glass.emissiveIntensity = mix(0.04, 0.5, arriving(bloom, 1.8, 1));
      shine.material.opacity = arriving(bloom, 1.9, 1) * 0.42;
    },
  };
}

/** Money: the canopy fills out and turns gold, with a lantern for each thing held steady. */
function buildBanyan(glow: Texture): Landmark {
  const group = new Group();
  const bark = solid(0x6f5442);
  const trunk = shape(roughen(new CylinderGeometry(0.42, 0.72, 2.7, 8, 3), 0.08), bark, 0, 1.35, 0);
  group.add(
    trunk,
    scatter(new ConeGeometry(0.24, 1.1, 5), bark, 6, (item, index) => {
      const angle = (index / 6) * Math.PI * 2;
      item.position.set(Math.cos(angle) * 0.68, 0.36, Math.sin(angle) * 0.68);
      item.rotation.set(Math.sin(angle) * -0.6, 0, Math.cos(angle) * 0.6);
    }),
    scatter(new CylinderGeometry(0.035, 0.06, 2.3, 5), bark, 10, (item, index) => {
      const angle = index * 0.63 + 0.2;
      const reach = 1.15 + (index % 3) * 0.28;
      item.position.set(Math.cos(angle) * reach, 1.15, Math.sin(angle) * reach);
      item.rotation.set(Math.sin(angle) * 0.08, 0, Math.cos(angle) * -0.08);
    }),
  );

  const leafLook = glowing(COLOR.leaf);
  const goldLook = glowing(COLOR.gold);
  const crown = new Group();
  crown.position.y = 2.9;
  const blobShape = roughen(new IcosahedronGeometry(1, 1), 0.1);
  const blobs = [
    [0, 0.35, 0, 1.25, 0.5], [1.05, 0, 0.35, 0.95, 0.5], [-1.1, 0.05, 0.2, 1, 0.5], [0.2, -0.05, 1.05, 0.9, 1.2],
    [-0.35, 0, -1, 0.95, 1.4], [0.85, 0.5, -0.6, 0.8, 1.8], [-0.75, 0.6, -0.35, 0.8, 2.1], [0.4, 0.95, 0.35, 0.75, 2.4],
  ].map(([x = 0, y = 0, z = 0, size = 1, at = 1], index) => {
    const blob = shape(blobShape, index % 3 === 2 ? goldLook : leafLook, x, y, z);
    blob.rotation.y = index * 1.9;
    crown.add(blob);
    return { blob, size, at };
  });
  group.add(crown);

  const cord = new CylinderGeometry(0.012, 0.012, 0.7, 4).translate(0, 0.45, 0);
  const lampShape = new CylinderGeometry(0.13, 0.1, 0.26, 6);
  const cordLook = solid(COLOR.woodDark);
  const lampLook = glowing(COLOR.amber, 1);
  const lamps = [1.45, 1.7, 1.95, 2.2, 2.4, 2.6, 2.75].map((at, index) => {
    const angle = index * 0.9 + 0.35;
    const lamp = new Group();
    lamp.position.set(Math.cos(angle) * 1.5, 2 - (index % 3) * 0.16, Math.sin(angle) * 1.4);
    const shine = createGlow(glow, COLOR.amber, 1.3, 0.6);
    lamp.add(shape(cord, cordLook), shape(lampShape, lampLook), shine);
    group.add(lamp);
    return { lamp, at };
  });

  const leafFall = scatter(new PlaneGeometry(0.16, 0.1), solid(0xb58a3c, { side: DoubleSide }), 16, () => {});
  leafFall.castShadow = false;
  leafFall.frustumCulled = false;
  group.add(leafFall);
  const leaf = new Object3D();

  return {
    group,
    height: 4.6,
    pose: ({ bloom, strain, time }) => {
      const full = growth(bloom);
      crown.scale.setScalar(mix(0.78, 1.18, full));
      crown.rotation.z = Math.sin(time * 0.5) * 0.012;
      blobs.forEach(({ blob, size, at }) => blob.scale.setScalar(Math.max(0.001, size * arriving(bloom, at, 0.5))));
      blendColor(leafLook, COLOR.dry, 0x5c9a52, arriving(bloom, 1.2, 0.9));
      blendColor(goldLook, 0x7a6a3c, COLOR.gold, arriving(bloom, 1.4, 1.3));
      goldLook.emissiveIntensity = arriving(bloom, 2, 0.9) * 0.4;
      leafLook.emissiveIntensity = arriving(bloom, 2, 0.9) * 0.1;
      lamps.forEach(({ lamp, at }, index) => {
        lamp.scale.setScalar(Math.max(0.001, arriving(bloom, at)));
        lamp.rotation.z = Math.sin(time * 1.2 + index) * 0.07;
      });
      for (let index = 0; index < leafFall.count; index += 1) {
        const life = (time * 0.13 + index / leafFall.count) % 1;
        const angle = index * 2.4;
        leaf.position.set(Math.cos(angle) * 1.4 + Math.sin(time + index) * 0.25, 2.9 * (1 - life) + 0.05, Math.sin(angle) * 1.4);
        leaf.rotation.set(time * 1.5 + index, index, time + index);
        leaf.scale.setScalar(Math.max(0.001, strain));
        leaf.updateMatrix();
        leafFall.setMatrixAt(index, leaf.matrix);
      }
      leafFall.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Work: harsh pulsing light settles into a steady warm window. */
function buildWorkshop(glow: Texture): Landmark {
  const group = new Group();
  const timber = solid(COLOR.wood);
  const dark = solid(COLOR.woodDark);
  const stone = solid(0x6d7488);
  const [width, depth, wall] = [2.8, 2, 1.45];
  const gable = new Shape();
  gable.moveTo(-width / 2, 0);
  gable.lineTo(width / 2, 0);
  gable.lineTo(width / 2, wall);
  gable.lineTo(0, wall + 0.95);
  gable.lineTo(-width / 2, wall);
  const cabin = shape(new ExtrudeGeometry(gable, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), timber, 0, 0.2, 0);
  group.add(shape(new BoxGeometry(3.3, 0.2, 2.7), stone, 0, 0.1, 0.1), cabin);

  const slope = Math.hypot(width / 2, 0.95) + 0.3;
  for (const side of [-1, 1]) {
    const roof = shape(new BoxGeometry(slope, 0.12, depth + 0.5), dark, side * 0.78, wall + 0.2 + 0.46, 0);
    roof.rotation.z = -side * Math.atan2(0.95, width / 2);
    group.add(roof);
  }
  group.add(
    scatter(new BoxGeometry(width + 0.04, 0.035, 0.03), dark, 5, (item, index) => item.position.set(0, 0.45 + index * 0.27, depth / 2 + 0.015)),
    shape(new BoxGeometry(0.62, 1.05, 0.08), dark, 0.75, 0.72, depth / 2 + 0.03),
    shape(new BoxGeometry(0.42, 1.5, 0.42), stone, -0.85, 2.35, -0.4),
    scatter(new CylinderGeometry(0.13, 0.13, 0.8, 7).rotateX(Math.PI / 2), timber, 6, (item, index) => {
      const row = index < 3 ? 0 : index < 5 ? 1 : 2;
      const column = index < 3 ? index : index < 5 ? index - 3 : 0;
      item.position.set(-2 + column * 0.27 + row * 0.135, 0.15 + row * 0.23, 0.9);
    }),
  );
  // An anvil on a stump, so it reads as a place where things are made.
  const iron = solid(0x4d5468, { metalness: 0.5, roughness: 0.5 });
  group.add(
    shape(new CylinderGeometry(0.28, 0.32, 0.45, 8), dark, 1.95, 0.22, 1.3),
    shape(new BoxGeometry(0.22, 0.2, 0.2), iron, 1.95, 0.54, 1.3),
    shape(new BoxGeometry(0.66, 0.16, 0.28), iron, 1.95, 0.7, 1.3),
  );

  const windowLook = glowing(0xffc46b, 1);
  const pane = new BoxGeometry(0.72, 0.62, 0.06);
  group.add(shape(pane, windowLook, -0.6, 0.95, depth / 2 + 0.04), shape(new CircleGeometry(0.24, 8), windowLook, 0, 1.75, depth / 2 + 0.05));
  const sideWindow = shape(pane, windowLook, width / 2 + 0.03, 1, 0);
  sideWindow.rotation.y = Math.PI / 2;
  const shine = createGlow(glow, COLOR.amber, 4.5, 0.4);
  shine.position.set(-0.3, 1.1, 1.5);
  group.add(sideWindow, shine);

  const lampLook = glowing(COLOR.amber, 1.2);
  const lamps = [1.5, 1.8, 2.2, 2.6].map((at, index) => {
    const lamp = shape(new SphereGeometry(0.1, 8, 6), lampLook, -1.2 + index * 0.8, 1.72, depth / 2 + 0.28);
    lamp.add(createGlow(glow, COLOR.amber, 1, 0.5));
    group.add(lamp);
    return { lamp, at };
  });
  const puffShape = new IcosahedronGeometry(0.22, 0);
  const puffs = Array.from({ length: 5 }, () => {
    const look = solid(0x8b93aa, { transparent: true, opacity: 0.4, depthWrite: false });
    const puff = new Mesh(puffShape, look);
    group.add(puff);
    return { puff, look };
  });

  return {
    group,
    height: 3.3,
    pose: ({ bloom, strain, time }) => {
      const full = growth(bloom);
      // Harshness fades as the workshop is tended, even though the year's evidence stays the same.
      const heat = strain * (1 - arriving(bloom, 2, 1) * 0.95);
      const pulse = 0.5 + Math.sin(time * 5.5) * 0.5;
      blendColor(windowLook, 0xffc46b, COLOR.harsh, heat);
      blendEmissive(windowLook, 0xffb04a, COLOR.harsh, heat, mix(mix(0.35, 1.5, full), 0.9 + pulse * 1.7, heat));
      shine.material.color.setHex(COLOR.amber).lerp(tween.setHex(COLOR.harsh), heat);
      shine.material.opacity = mix(mix(0.1, 0.55, full), 0.3 + pulse * 0.4, heat);
      lamps.forEach(({ lamp, at }) => lamp.scale.setScalar(Math.max(0.001, arriving(bloom, at))));
      puffs.forEach(({ puff, look }, index) => {
        const life = (time * mix(0.14, 0.34, heat) + index / puffs.length) % 1;
        puff.position.set(-0.85 + Math.sin(life * 4 + index) * 0.18, 3.15 + life * 1.9, -0.4 + life * 0.3);
        puff.scale.setScalar(0.5 + life * 1.3);
        look.color.setHex(0x8b93aa).lerp(tween.setHex(0xb05a3a), heat);
        look.opacity = (1 - life) * mix(0.3, 0.6, heat);
      });
    },
  };
}

/** Joy: the swing moves further, and fairy lights come on one by one. */
function buildSwing(glow: Texture): Landmark {
  const group = new Group();
  const wood = solid(COLOR.wood);
  const post = new CylinderGeometry(0.09, 0.12, 3.1, 6);
  for (const x of [-1.3, 1.3]) {
    for (const side of [-1, 1]) {
      const leg = shape(post, wood, x, 1.46, side * 0.5);
      leg.rotation.x = side * -0.33;
      group.add(leg);
    }
  }
  const bar = shape(new CylinderGeometry(0.1, 0.1, 3.1, 6).rotateZ(Math.PI / 2), wood, 0, 2.9, 0);
  group.add(
    bar,
    scatter(new IcosahedronGeometry(0.2, 0), solid(COLOR.leaf), 22, (item, index) => {
      const along = index < 12 ? -1.5 + index * 0.27 : index % 2 ? -1.3 : 1.3;
      item.position.set(along, index < 12 ? 2.98 : 2.7 - (index - 12) * 0.16, index < 12 ? 0 : 0.14 + (index - 12) * 0.05);
      item.rotation.set(index, index * 2, 0);
      item.scale.setScalar(0.7 + (index % 4) * 0.16);
    }),
  );

  const swing = new Group();
  swing.position.y = 2.85;
  const rope = new CylinderGeometry(0.022, 0.022, 2.05, 4);
  const ropeLook = solid(0xd9c9a3);
  const vine = scatter(new IcosahedronGeometry(0.075, 0), solid(COLOR.leafBright), 14, (item, index) =>
    item.position.set(index % 2 ? 0.55 : -0.55, -0.2 - Math.floor(index / 2) * 0.26, 0),
  );
  swing.add(
    shape(rope, ropeLook, -0.55, -1.02, 0),
    shape(rope, ropeLook, 0.55, -1.02, 0),
    shape(new BoxGeometry(1.4, 0.09, 0.5), solid(0xa9714a), 0, -2.06, 0),
    vine,
  );
  group.add(swing);

  // Two strings of lights, from the crossbar down to short posts on either side.
  const lightLook = new MeshBasicMaterial({ color: 0xffd98a, toneMapped: false });
  const bulbShape = new SphereGeometry(0.065, 6, 5);
  const wire = solid(COLOR.woodDark);
  const bulbs = [-1, 1].flatMap((side) => {
    const curve = new CatmullRomCurve3([
      new Vector3(side * 1.45, 2.95, 0),
      new Vector3(side * 1.9, 1.95, 0.75),
      new Vector3(side * 2.15, 1.55, 1.75),
    ]);
    const end = curve.getPoint(1);
    group.add(new Mesh(new TubeGeometry(curve, 14, 0.014, 4), wire), shape(new CylinderGeometry(0.05, 0.07, 1.6, 5), wood, end.x, 0.78, end.z));
    return Array.from({ length: 7 }, (_, index) => {
      const bulb = new Mesh(bulbShape, lightLook);
      bulb.position.copy(curve.getPoint((index + 0.5) / 7)).setY(bulb.position.y - 0.07);
      bulb.add(createGlow(glow, COLOR.amber, 0.85, 0.55));
      group.add(bulb);
      return { bulb, at: 1.3 + index * 0.2 };
    });
  });

  const petalLook = glowing(COLOR.blossom, 0.15);
  const petalShape = new DodecahedronGeometry(0.13, 0);
  const stalk = new CylinderGeometry(0.02, 0.02, 0.36, 4).translate(0, 0.18, 0);
  const stalkLook = solid(COLOR.leaf);
  const flowers = Array.from({ length: 12 }, (_, index) => {
    const angle = index * 2.4;
    const reach = 1.5 + (index % 4) * 0.2;
    const flower = new Group();
    flower.position.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach * 0.75 + 0.2);
    flower.add(shape(stalk, stalkLook), shape(petalShape, petalLook, 0, 0.42, 0));
    group.add(flower);
    return { flower, at: 1.2 + index * 0.13 };
  });

  return {
    group,
    height: 3.4,
    pose: ({ bloom, strain, time }) => {
      const full = growth(bloom);
      swing.rotation.x = Math.sin(time * 1.5) * mix(0.05, 0.36, full) * (1 - strain * 0.6);
      swing.rotation.y = strain * 0.35;
      bulbs.forEach(({ bulb, at }, index) =>
        bulb.scale.setScalar(Math.max(0.001, arriving(bloom, at) * (1 + Math.sin(time * 2.4 + index * 1.7) * 0.18))),
      );
      flowers.forEach(({ flower, at }) => flower.scale.setScalar(Math.max(0.001, arriving(bloom, at))));
      petalLook.emissiveIntensity = mix(0.1, 0.5, full);
      vine.scale.setScalar(Math.max(0.001, arriving(bloom, 1.7, 0.6)));
    },
  };
}

/** Growth: a path out from the fire, lit one lantern at a time. */
function buildTrail(glow: Texture): Landmark {
  const group = new Group();
  const curve = new CatmullRomCurve3([
    new Vector3(0.3, 0, -2.6), new Vector3(-0.7, 0, -1.1), new Vector3(0.6, 0, 0.5), new Vector3(0, 0, 2), new Vector3(0.9, 0, 3.1),
  ]);
  group.add(
    scatter(roughen(new CylinderGeometry(0.42, 0.46, 0.12, 8), 0.03), solid(COLOR.path), 10, (item, index) => {
      const at = curve.getPoint(index / 9);
      item.position.set(at.x, 0.05, at.z);
      item.rotation.y = index * 1.3;
      item.scale.set(1, 1, 0.8 + (index % 3) * 0.12);
    }),
  );
  const wood = solid(COLOR.woodDark);
  const postShape = new CylinderGeometry(0.05, 0.07, 1.35, 5);
  const capShape = new ConeGeometry(0.24, 0.2, 4);
  const lampShape = new BoxGeometry(0.22, 0.28, 0.22);
  const lanterns = [0.5, 1.35, 1.6, 2.1, 2.35, 2.6].map((at, index) => {
    const along = curve.getPoint(0.06 + index * 0.175);
    const side = index % 2 ? 0.82 : -0.82;
    const look = glowing(0xffc766, 0);
    const shine = createGlow(glow, COLOR.amber, 2.1, 0);
    const lantern = new Group();
    lantern.position.set(along.x + side, 0, along.z);
    shine.position.y = 1.45;
    lantern.add(shape(postShape, wood, 0, 0.67, 0), shape(lampShape, look, 0, 1.45, 0), shape(capShape, wood, 0, 1.68, 0), shine);
    group.add(lantern);
    return { at, look, shine };
  });
  const board = new BoxGeometry(0.95, 0.24, 0.07);
  const upper = shape(board, solid(0xa9714a), -0.05, 1.3, 2.75);
  const lower = shape(board, solid(COLOR.wood), 0.12, 0.98, 2.75);
  upper.rotation.y = 0.3;
  lower.rotation.y = -0.25;
  group.add(shape(new CylinderGeometry(0.06, 0.08, 1.55, 5), wood, 0, 0.77, 2.72), upper, lower);

  return {
    group,
    height: 2.2,
    pose: ({ bloom, strain, time }) => {
      lanterns.forEach(({ at, look, shine }, index) => {
        const flicker = 1 + Math.sin(time * 3 + index * 2.1) * 0.06 + Math.sin(time * 13 + index) * 0.35 * strain;
        const lit = arriving(bloom, at) * mix(0.45, 1, growth(bloom)) * Math.max(0.25, flicker);
        blendColor(look, 0x4f4a40, 0xffd58a, lit);
        look.emissiveIntensity = lit * 1.5;
        shine.material.opacity = lit * 0.6;
      });
    },
  };
}

const BUILDERS: Record<LifeArea, (glow: Texture) => Landmark> = {
  people: buildCampfire,
  mental: buildPond,
  physical: buildGreenhouse,
  money: buildBanyan,
  work: buildWorkshop,
  joy: buildSwing,
  growth: buildTrail,
};

export function buildLandmark(area: LifeArea, glow: Texture): Landmark {
  const landmark = BUILDERS[area](glow);
  const [x, z] = PLOTS[area];
  landmark.group.name = area;
  landmark.group.position.set(x, 0, z);
  return landmark;
}

const MAX_JAR_LIGHTS = 12;

/** The Secret Jar: one light for each locked item, up to twelve. */
export function buildJar(glow: Texture) {
  const group = new Group();
  group.name = 'jar';
  group.position.set(JAR_PLOT[0], 0, JAR_PLOT[1]);
  const glass = new MeshStandardMaterial({
    color: COLOR.jar, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, emissive: COLOR.jar, emissiveIntensity: 0.14, depthWrite: false, side: DoubleSide,
  });
  const body = new Mesh(new CylinderGeometry(0.44, 0.44, 0.86, 12), glass);
  body.position.y = 0.99;
  body.renderOrder = 3;
  const points = new BufferAttribute(new Float32Array(MAX_JAR_LIGHTS * 3), 3);
  const lights = new Points(
    new BufferGeometry().setAttribute('position', points),
    new PointsMaterial({ map: glow, color: 0xd6efff, size: 0.34, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
  );
  lights.frustumCulled = false;
  lights.renderOrder = 4;
  const halo = createGlow(glow, COLOR.jar, 2.6, 0);
  halo.position.y = 1;
  group.add(
    shape(new CylinderGeometry(0.58, 0.66, 0.55, 9), solid(COLOR.wood), 0, 0.27, 0),
    shape(new CylinderGeometry(0.36, 0.42, 0.12, 12), glass, 0, 1.46, 0),
    shape(new CylinderGeometry(0.38, 0.36, 0.18, 12), solid(0xc99a5b), 0, 1.6, 0),
    body,
    lights,
    halo,
  );
  return {
    group,
    height: 1.9,
    pose: (count: number, time: number) => {
      const shown = Math.min(count, MAX_JAR_LIGHTS);
      for (let index = 0; index < MAX_JAR_LIGHTS; index += 1) {
        const turn = time * 0.5 + index * 2.4;
        const reach = 0.12 + (index % 3) * 0.08;
        points.setXYZ(index, Math.cos(turn) * reach, 0.74 + ((index * 5) % 7) * 0.08 + Math.sin(time * 1.3 + index) * 0.05, Math.sin(turn) * reach);
      }
      points.needsUpdate = true;
      lights.geometry.setDrawRange(0, shown);
      halo.material.opacity = shown > 0 ? 0.3 + Math.sin(time * 1.7) * 0.06 : 0;
    },
  };
}

/** The floating island: grass, rock underneath, paths to each landmark, and trees along the far edge. */
export function buildIsland(): Group {
  const group = new Group();
  const random = createRandom(7);

  const turf = new RingGeometry(0.01, ISLAND_RADIUS, 46, 9).rotateX(-Math.PI / 2).toNonIndexed();
  const points = turf.getAttribute('position');
  const colors = new Float32Array(points.count * 3);
  const shade = new Color();
  for (let face = 0; face < points.count; face += 3) {
    shade.setHex(COLOR.grassDark).lerp(tween.setHex(COLOR.grass), random());
    for (let corner = face; corner < face + 3; corner += 1) {
      const [x, z] = [points.getX(corner), points.getZ(corner)];
      const edge = Math.hypot(x, z) / ISLAND_RADIUS;
      points.setY(corner, Math.sin(x * 1.3) * Math.cos(z * 1.7) * 0.05 - 0.05 - edge ** 8 * 0.25);
      colors.set([shade.r, shade.g, shade.b], corner * 3);
    }
  }
  turf.setAttribute('color', new BufferAttribute(colors, 3));
  turf.computeVertexNormals();
  const ground = shape(turf, solid(0xffffff, { vertexColors: true }));
  ground.castShadow = false;

  const soil = shape(roughen(new CylinderGeometry(ISLAND_RADIUS * 1.005, ISLAND_RADIUS * 0.9, 1, 40, 1, true), 0.1), solid(COLOR.soil), 0, -0.72, 0);
  const rock = shape(roughen(new CylinderGeometry(ISLAND_RADIUS * 0.92, 1.6, 5.2, 15, 4), 0.45), solid(COLOR.rock), 0, -3.7, 0);
  group.add(ground, soil, rock);

  const steps = Object.values(PLOTS).filter(([x, z]) => x !== 0 || z !== 6).filter(([x, z]) => Math.hypot(x, z) > 1);
  const perPath = 4;
  group.add(
    scatter(roughen(new CylinderGeometry(0.3, 0.34, 0.1, 7), 0.03), solid(COLOR.path), steps.length * perPath, (item, index) => {
      const [x, z] = steps[Math.floor(index / perPath)] ?? [0, 0];
      const along = 0.42 + (index % perPath) * 0.085;
      item.position.set(x * along + (random() - 0.5) * 0.3, 0, z * along + (random() - 0.5) * 0.3);
      item.rotation.y = random() * 6;
    }),
  );

  const isClear = (x: number, z: number, gap: number) =>
    Object.values(PLOTS).every(([plotX, plotZ]) => Math.hypot(x - plotX, z - plotZ) > gap) && Math.hypot(x - JAR_PLOT[0], z - JAR_PLOT[1]) > 1;
  const spots: [number, number][] = [];
  while (spots.length < 130) {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * (ISLAND_RADIUS - 0.6);
    const [x, z] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    if (isClear(x, z, 2.5)) spots.push([x, z]);
  }
  group.add(
    scatter(new ConeGeometry(0.07, 0.34, 4), solid(0x4f8a63), spots.length, (item, index) => {
      const [x, z] = spots[index] ?? [0, 0];
      item.position.set(x, 0.08, z);
      item.rotation.set((random() - 0.5) * 0.5, random() * 3, (random() - 0.5) * 0.5);
      item.scale.setScalar(0.6 + random() * 0.8);
    }),
  );

  // Pines stand at the back and sides only, where they frame the view instead of blocking it.
  const pines = [-2.75, -2.45, -2.1, -1.95, -1.25, -1.05, -0.75, -0.5, -0.25, 3.0, 0.1].map((angle) => {
    const reach = ISLAND_RADIUS - 0.75 - random() * 0.5;
    return { x: Math.cos(angle) * reach, z: Math.sin(angle) * reach, size: 0.75 + random() * 0.6 };
  });
  const tier = (radius: number, height: number, y: number, color: number) =>
    scatter(new ConeGeometry(radius, height, 6), solid(color), pines.length, (item, index) => {
      const pine = pines[index];
      if (!pine) return;
      item.position.set(pine.x, y * pine.size, pine.z);
      item.rotation.y = index;
      item.scale.setScalar(pine.size);
    });
  group.add(
    tier(0.13, 0.8, 0.3, COLOR.woodDark),
    tier(0.85, 1.4, 1.1, 0x1f4a47),
    tier(0.66, 1.25, 1.8, 0x275851),
    tier(0.44, 1.05, 2.45, 0x30675a),
  );
  return group;
}

/** Two layers of stars all round, so they can twinkle out of step, and a moon. */
export function buildSky(glow: Texture) {
  const group = new Group();
  const random = createRandom(23);
  const layers = [380, 160].map((count, index) => {
    const positions = new Float32Array(count * 3);
    for (let star = 0; star < count; star += 1) {
      const height = random() * 2 - 1;
      const angle = random() * Math.PI * 2;
      const flat = Math.sqrt(1 - height * height);
      positions.set([Math.cos(angle) * flat * 70, height * 70, Math.sin(angle) * flat * 70], star * 3);
    }
    const look = new PointsMaterial({
      map: glow, color: index ? 0xffe9c4 : 0xd5e2ff, size: index ? 1.15 : 0.7, transparent: true, depthWrite: false, fog: false,
    });
    group.add(new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)), look));
    return look;
  });
  const moon = new Mesh(
    roughen(new IcosahedronGeometry(3, 2), 0.06),
    new MeshBasicMaterial({ color: 0xf3ead2, fog: false, toneMapped: false }),
  );
  moon.position.set(-31, 4, -46);
  const halo = createGlow(glow, 0xbfd0f5, 20, 0.4);
  halo.position.copy(moon.position);
  group.add(moon, halo);
  return {
    group,
    pose: (time: number) =>
      layers.forEach((look, index) => {
        look.opacity = 0.72 + Math.sin(time * (0.7 + index * 0.5) + index * 2) * 0.22;
      }),
  };
}

/** Soft drifting patches that hide part of a landmark while its evidence is thin. */
export function buildMist(glow: Texture) {
  const group = new Group();
  const patches = [
    [-1.1, 0.9, 1.3, 4.4], [1.2, 1.3, 0.8, 4], [0.2, 0.6, 1.9, 4.6], [-0.4, 1.9, 0.2, 4], [0.9, 0.5, -0.8, 4.2],
  ].map(([x = 0, y = 0, z = 0, size = 3]) => {
    const look = new SpriteMaterial({ map: glow, color: 0xaebbd6, transparent: true, opacity: 0, depthWrite: false });
    const patch = new Sprite(look);
    patch.scale.set(size, size * 0.62, 1);
    group.add(patch);
    return { patch, look, x, y, z };
  });
  return {
    group,
    pose: (density: number, time: number) => {
      group.visible = density > 0.01;
      patches.forEach(({ patch, look, x, y, z }, index) => {
        patch.position.set(x + Math.sin(time * 0.22 + index * 1.9) * 0.6, y + Math.sin(time * 0.3 + index) * 0.12, z);
        look.opacity = density * (0.42 + Math.sin(time * 0.4 + index * 1.3) * 0.08);
      });
    },
  };
}

/** A blind spot: a pulsing ring, and faint stones that lead off somewhere not yet written about. */
export function buildHiddenPath(area: LifeArea) {
  const group = new Group();
  const [x, z] = PLOTS[area];
  const outward = Math.atan2(z, x);
  const look = new MeshBasicMaterial({ color: COLOR.blossom, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, toneMapped: false });
  const ring = new Mesh(new RingGeometry(0.42, 0.54, 4).rotateX(-Math.PI / 2), look);
  const start = new Vector3(Math.cos(outward + 0.9) * 2.35, 0.1, Math.sin(outward + 0.9) * 2.35);
  ring.position.copy(start);
  group.add(ring);
  const stones = [1, 2, 3].map((index) => {
    const stone = new Mesh(new CircleGeometry(0.17, 4).rotateX(-Math.PI / 2), look.clone());
    const away = new Vector3(Math.cos(outward + 0.45), 0, Math.sin(outward + 0.45));
    stone.position.copy(start).addScaledVector(away, 0.3 + index * 0.42);
    group.add(stone);
    return stone;
  });
  return {
    group,
    pose: (strength: number, time: number) => {
      group.visible = strength > 0.01;
      const pulse = (time * 0.55) % 1;
      ring.scale.setScalar(0.85 + pulse * 0.75);
      look.opacity = strength * (1 - pulse * 0.75);
      stones.forEach((stone, index) => {
        stone.material.opacity = strength * (0.25 + 0.6 * Math.max(0, Math.sin(time * 2.2 - index * 0.9)));
      });
    },
  };
}

export type JugnuLook = 'bright' | 'dim' | 'tilt' | 'private';

/** Jugnu in three dimensions: the same round cream body, amber tail, and calm eyes as the drawing. */
export function buildJugnu(glow: Texture) {
  const group = new Group();
  const figure = new Group();
  // A little light of its own, so Jugnu never turns into a dark shape in front of the fire.
  const cream = solid(COLOR.cream, { roughness: 0.7, emissive: COLOR.cream, emissiveIntensity: 0.35 });
  const ink = solid(0x14191c, { roughness: 0.4 });
  const tailLook = glowing(COLOR.amber, 2);
  const body = shape(new IcosahedronGeometry(0.3, 2), cream, 0, 0.12, 0);
  const tail = shape(new IcosahedronGeometry(0.25, 2), tailLook, 0, -0.15, 0);
  figure.add(body, tail);
  for (const side of [-1, 1]) {
    const antenna = shape(new CylinderGeometry(0.016, 0.022, 0.26, 4), cream, side * 0.12, 0.47, 0.02);
    antenna.rotation.z = -side * 0.45;
    figure.add(shape(new SphereGeometry(0.045, 8, 6), ink, side * 0.11, 0.16, 0.27), antenna);
  }
  const wingLook = new MeshStandardMaterial({ color: COLOR.cream, transparent: true, opacity: 0.75, depthWrite: false, side: DoubleSide });
  const wings = [-1, 1].map((side) => {
    const wing = new Mesh(new SphereGeometry(0.2, 8, 6).scale(1, 0.12, 0.55).translate(side * 0.2, 0, 0), wingLook);
    wing.position.set(side * 0.18, 0.2, -0.14);
    figure.add(wing);
    return { wing, side };
  });
  const shieldLook = new MeshStandardMaterial({
    color: COLOR.jar, emissive: COLOR.jar, emissiveIntensity: 0.25, transparent: true, opacity: 0, roughness: 0.1, depthWrite: false, flatShading: true,
  });
  const shield = new Mesh(new IcosahedronGeometry(0.66, 1), shieldLook);
  const halo = createGlow(glow, COLOR.amber, 2.6, 0.7);
  const light = new PointLight(COLOR.amber, 6, 7, 1.6);
  group.add(figure, shield, halo, light);

  let [power, roll, cover] = [1, 0, 0];
  return {
    group,
    /** ease is how far to move toward the new look this frame. */
    pose: (look: JugnuLook, time: number, ease: number) => {
      power = mix(power, look === 'dim' ? 0.22 : look === 'private' ? 0.5 : 1, ease);
      roll = mix(roll, look === 'tilt' ? 0.42 : 0, ease);
      cover = mix(cover, look === 'private' ? 1 : 0, ease);
      const breath = 1 + Math.sin(time * 2.2) * 0.12;
      figure.rotation.z = roll + Math.sin(time * 1.4) * 0.05;
      tailLook.emissiveIntensity = 2.1 * power * breath;
      halo.material.opacity = 0.7 * power * breath;
      light.intensity = 9 * power * breath;
      shieldLook.opacity = cover * 0.32;
      shield.visible = cover > 0.01;
      shield.rotation.y = time * 0.3;
      wings.forEach(({ wing, side }) => {
        wing.rotation.z = side * (0.35 + Math.sin(time * 22) * 0.3);
      });
    },
  };
}

/** Frees everything the graphics card holds for this tree. */
export function disposeTree(root: Object3D) {
  root.traverse((item) => {
    if (item instanceof InstancedMesh) item.dispose();
    if (item instanceof Mesh || item instanceof Points || item instanceof Sprite) {
      item.geometry.dispose();
      for (const material of [item.material].flat()) {
        if ('map' in material && material.map instanceof Texture) material.map.dispose();
        material.dispose();
      }
    }
  });
  root.clear();
}
