import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
  Scene,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LIFE_AREAS, type GardenFocus, type LifeArea } from '../types';
import {
  buildHiddenPath,
  buildIsland,
  buildJar,
  buildJugnu,
  buildLandmark,
  buildMist,
  buildSky,
  createGlow,
  createGlowTexture,
  disposeTree,
  ISLAND_RADIUS,
  JAR_PLOT,
  PLOTS,
  type JugnuLook,
} from './gardenGeometry';
import { MAX_FIREFLIES, type ZoneLook } from './gardenState';

type SpotId = LifeArea | 'jar';

export interface GardenFrame {
  looks: ZoneLook[];
  jarCount: number;
  focus: GardenFocus;
  jugnu: JugnuLook;
  /** Short name shown above each landmark. */
  labels: Record<SpotId, string>;
}
interface SceneOptions {
  onPick: (id: SpotId) => void;
  /** Called if the graphics card drops the page, so the flat drawing can take over. */
  onLost: () => void;
}
export interface GardenScene {
  update: (frame: GardenFrame) => void;
  turn: (direction: 1 | -1) => void;
  resetView: () => void;
  dispose: () => void;
}

const NIGHT = 0x0f1730;
const HOME_TARGET = new Vector3(0, 0.2, 0.3);
const HOME_ANGLE = { polar: 0.98, azimuth: 0.08 };
const FIELD_OF_VIEW = 34;
const MAX_PIXEL_RATIO = 2;
const FLIGHT_SECONDS = 1.3;
const LABEL_CLASS = 'absolute top-0 left-0 border-2 px-2 py-0.5 text-sm font-bold whitespace-nowrap will-change-transform';

/** Moves toward a goal at the same speed whatever the frame rate. */
const easeRate = (speed: number, seconds: number) => 1 - Math.exp(-speed * seconds);

export function createGardenScene(host: HTMLElement, { onPick, onLost }: SceneOptions): GardenScene {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Shadows are redrawn only while something grows, not on every frame.
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.className = 'block size-full cursor-grab active:cursor-grabbing';
  host.append(canvas);

  const scene = new Scene();
  scene.background = new Color(NIGHT);
  scene.fog = new FogExp2(NIGHT, 0.014);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 160);

  const moonlight = new DirectionalLight(0xa9c4ff, 2.1);
  moonlight.position.set(-11, 15, -5);
  moonlight.castShadow = true;
  moonlight.shadow.mapSize.set(1024, 1024);
  moonlight.shadow.bias = -0.002;
  moonlight.shadow.normalBias = 0.04;
  Object.assign(moonlight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 45 });
  scene.add(new HemisphereLight(0x6f8fd0, 0x2a2430, 1.5), moonlight);

  const glow = createGlowTexture();
  const sky = buildSky(glow);
  const jar = buildJar(glow);
  const jugnu = buildJugnu(glow);
  scene.add(sky.group, buildIsland(), jar.group, jugnu.group);

  const hitShape = new CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
  const hitLook = new MeshBasicMaterial();
  const addTarget = (id: SpotId, x: number, z: number, radius: number, height: number) => {
    const target = new Mesh(hitShape, hitLook);
    target.name = id;
    target.position.set(x, 0, z);
    target.scale.set(radius, height, radius);
    // Never drawn, but still found by the ray that checks for clicks.
    target.visible = false;
    scene.add(target);
    return target;
  };

  const zones = LIFE_AREAS.map((area) => {
    const landmark = buildLandmark(area, glow);
    const mist = buildMist(glow);
    const path = buildHiddenPath(area);
    const [x, z] = PLOTS[area];
    mist.group.position.set(x, 0, z);
    path.group.position.set(x, 0.02, z);
    const burst = createGlow(glow, 0xffd98a, 1, 0);
    burst.position.set(x, 1.4, z);
    scene.add(landmark.group, mist.group, path.group, burst);
    return {
      area, landmark, mist, path, burst, x, z, height: landmark.height,
      target: addTarget(area, x, z, area === 'people' ? 1.7 : 2.4, landmark.height),
      goal: null as ZoneLook | null,
      bloom: 1, strain: 0, density: 0, hidden: 0, shine: 0,
      lights: 0,
    };
  });
  const jarTarget = addTarget('jar', JAR_PLOT[0], JAR_PLOT[1], 0.85, jar.height);
  const targets = [...zones.map((zone) => zone.target), jarTarget];

  const ring = new Mesh(
    new RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffb938, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false }),
  );
  ring.position.y = 0.14;
  scene.add(ring);

  // Every zone's fireflies share one draw call. A firefly that is not out yet is black, so it adds no light.
  const flyTotal = LIFE_AREAS.length * MAX_FIREFLIES;
  const flyPoints = new BufferAttribute(new Float32Array(flyTotal * 3), 3);
  const flyColors = new BufferAttribute(new Float32Array(flyTotal * 3), 3);
  const flies = new Points(
    new BufferGeometry().setAttribute('position', flyPoints).setAttribute('color', flyColors),
    new PointsMaterial({
      map: glow, size: 0.75, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false,
    }),
  );
  flies.frustumCulled = false;
  scene.add(flies);

  const labelLayer = document.createElement('div');
  labelLayer.ariaHidden = 'true';
  labelLayer.className = 'pointer-events-none absolute inset-0 hidden overflow-hidden sm:block';
  host.append(labelLayer);
  const labels = [...LIFE_AREAS, 'jar' as const].map((id) => {
    const element = document.createElement('span');
    const [x, z] = id === 'jar' ? JAR_PLOT : PLOTS[id];
    const height = id === 'jar' ? jar.height : (zones.find((zone) => zone.area === id)?.height ?? 2);
    labelLayer.append(element);
    return { id, element, at: new Vector3(x, height + 0.35, z) };
  });

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.55, minPolarAngle: 0.5, maxPolarAngle: 1.42 });
  // Vertical swipes still scroll the page on a phone. Sideways drags turn the island.
  canvas.style.touchAction = 'pan-y';

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame: GardenFrame | null = null;
  let homeDistance = 30;
  let hovered: SpotId | null = null;
  let isOnScreen = true;
  let frameId = 0;
  let isLooping = false;
  let time = 0;
  let last = 0;
  const targetGoal = HOME_TARGET.clone();
  let distanceGoal = homeDistance;
  let turnLeft = 0;
  let tiltLeft = 0;

  const flight = { from: new Vector3(1.6, 2.6, 2.6), to: new Vector3(1.6, 2.6, 2.6), progress: 1 };
  const spot = new Vector3();
  const offset = new Vector3();
  const angles = new Spherical();

  function hoverPoint(focus: GardenFocus): Vector3 {
    if (focus === null) return new Vector3(1.5, 3, 1.2);
    const [x, z] = focus === 'jar' ? JAR_PLOT : PLOTS[focus];
    const height = focus === 'jar' ? jar.height : (zones.find((zone) => zone.area === focus)?.height ?? 2);
    return new Vector3(x + 1.25, Math.max(1.7, height * 0.72), z + 1.5);
  }

  function animate(seconds: number) {
    if (!frame) return;
    const snap = motionQuery.matches;
    const ease = snap ? 1 : easeRate(3.2, seconds);
    let isGrowing = false;

    sky.pose(time);
    jar.pose(frame.jarCount, time);
    zones.forEach((zone, zoneIndex) => {
      const { goal } = zone;
      if (!goal) return;
      if (Math.abs(goal.tier - zone.bloom) > 0.004) isGrowing = true;
      zone.bloom = MathUtils.lerp(zone.bloom, goal.tier, snap ? 1 : easeRate(2.2, seconds));
      zone.strain = MathUtils.lerp(zone.strain, goal.isStrained ? 1 : 0, ease);
      zone.density = MathUtils.lerp(zone.density, goal.isFoggy ? 1 : 0, snap ? 1 : easeRate(1.6, seconds));
      zone.hidden = MathUtils.lerp(zone.hidden, goal.hasHiddenPath ? 1 : 0, ease);
      zone.lights = MathUtils.lerp(zone.lights, goal.fireflyCount, ease);
      zone.shine = snap ? 0 : Math.max(0, zone.shine - seconds / 1.4);
      zone.landmark.pose({ bloom: zone.bloom, strain: zone.strain, time });
      zone.mist.pose(zone.density, time);
      zone.path.pose(zone.hidden, time);
      zone.burst.scale.setScalar(3 + (1 - zone.shine) * 7);
      zone.burst.material.opacity = zone.shine * 0.85;
      zone.burst.visible = zone.shine > 0.01;

      for (let index = 0; index < MAX_FIREFLIES; index += 1) {
        const slot = zoneIndex * MAX_FIREFLIES + index;
        const turn = time * (0.28 + (index % 3) * 0.09) + index * 2.39 + zoneIndex;
        const reach = 1.5 + (index % 4) * 0.28;
        flyPoints.setXYZ(
          slot,
          zone.x + Math.cos(turn) * reach,
          0.8 + ((index * 5) % 7) * 0.3 + Math.sin(time * 1.1 + index * 1.7) * 0.22,
          zone.z + Math.sin(turn) * reach,
        );
        const glimmer = MathUtils.clamp(zone.lights - index, 0, 1) * (0.72 + Math.sin(time * 2.1 + index * 2.6) * 0.28);
        flyColors.setXYZ(slot, glimmer, glimmer * 0.78, glimmer * 0.34);
      }
    });
    flyPoints.needsUpdate = true;
    flyColors.needsUpdate = true;
    if (isGrowing || snap) renderer.shadowMap.needsUpdate = true;

    flight.progress = snap ? 1 : Math.min(1, flight.progress + seconds / FLIGHT_SECONDS);
    const along = MathUtils.smootherstep(flight.progress, 0, 1);
    spot.lerpVectors(flight.from, flight.to, along);
    spot.y += Math.sin(along * Math.PI) * 2 + Math.sin(time * 1.6) * 0.12;
    jugnu.group.position.copy(spot);
    jugnu.group.rotation.y = Math.atan2(camera.position.x - spot.x, camera.position.z - spot.z);
    jugnu.pose(frame.jugnu, time, ease);

    const { focus } = frame;
    ring.material.opacity = MathUtils.lerp(ring.material.opacity, focus ? 0.95 : 0, ease);
    if (focus) {
      const [x, z] = focus === 'jar' ? JAR_PLOT : PLOTS[focus];
      ring.position.set(x, 0.14, z);
      ring.scale.setScalar((focus === 'jar' ? 1 : 2.7) * (1 + Math.sin(time * 2) * 0.015));
    }
    moveCamera(snap ? 1 : easeRate(3, seconds));
  }

  function moveCamera(ease: number) {
    offset.copy(camera.position).sub(controls.target);
    controls.target.lerp(targetGoal, ease);
    angles.setFromVector3(offset);
    angles.radius = MathUtils.lerp(angles.radius, distanceGoal, ease);
    angles.theta += turnLeft * ease;
    angles.phi = MathUtils.clamp(angles.phi + tiltLeft * ease, controls.minPolarAngle, controls.maxPolarAngle);
    turnLeft *= 1 - ease;
    tiltLeft *= 1 - ease;
    camera.position.copy(controls.target).add(offset.setFromSpherical(angles));
    controls.update();
  }

  function placeLabels() {
    const { clientWidth, clientHeight } = host;
    for (const { id, element, at } of labels) {
      spot.copy(at).project(camera);
      const x = ((spot.x + 1) / 2) * clientWidth;
      const y = ((1 - spot.y) / 2) * clientHeight;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      const isActive = id === frame?.focus || id === hovered;
      const look = isActive ? 'border-amber bg-amber text-night z-10' : 'border-line bg-night text-cream';
      if (element.dataset.look !== look) {
        element.dataset.look = look;
        element.className = `${LABEL_CLASS} ${look}`;
      }
    }
  }

  const draw = () => {
    renderer.render(scene, camera);
    placeLabels();
  };
  const loop = (now: number) => {
    frameId = requestAnimationFrame(loop);
    const seconds = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += seconds;
    animate(seconds);
    draw();
  };
  /** With reduced motion there is no loop. One still frame is drawn whenever something changes. */
  const drawStill = () => {
    if (isLooping || frameId) return;
    frameId = requestAnimationFrame(() => {
      frameId = 0;
      animate(0);
      draw();
    });
  };
  /** Runs only while the garden can be seen and motion is welcome. */
  const syncLoop = () => {
    const shouldLoop = !document.hidden && isOnScreen && !motionQuery.matches;
    if (shouldLoop !== isLooping || !shouldLoop) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    if (shouldLoop && !isLooping) {
      last = performance.now();
      frameId = requestAnimationFrame(loop);
    }
    isLooping = shouldLoop;
    if (!shouldLoop && !document.hidden) drawStill();
  };

  const resize = () => {
    const { clientWidth, clientHeight } = host;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    // Far enough back for the whole island to fit, even on a tall phone screen.
    const halfHeight = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
    const previous = homeDistance;
    homeDistance = Math.max((ISLAND_RADIUS * 0.82) / halfHeight, (ISLAND_RADIUS * 1.06) / (halfHeight * camera.aspect));
    distanceGoal *= homeDistance / previous;
    camera.position.sub(controls.target).multiplyScalar(homeDistance / previous).add(controls.target);
    drawStill();
  };

  const pointer = new Vector2();
  const ray = new Raycaster();
  const findSpot = (event: PointerEvent): SpotId | null => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    return (ray.intersectObjects(targets, false)[0]?.object.name as SpotId | undefined) ?? null;
  };
  let pressedAt: [number, number] | null = null;
  const onDown = (event: PointerEvent) => {
    pressedAt = [event.clientX, event.clientY];
  };
  const onUp = (event: PointerEvent) => {
    // A drag turns the island. Only a still press picks a landmark.
    const isClick = pressedAt && Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) < 6;
    pressedAt = null;
    const found = isClick ? findSpot(event) : null;
    if (found) onPick(found);
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.buttons > 0) return;
    const found = findSpot(event);
    if (found === hovered) return;
    hovered = found;
    canvas.style.cursor = found ? 'pointer' : '';
    drawStill();
  };
  const onLeave = () => {
    hovered = null;
    drawStill();
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    onLost();
  };

  camera.position.copy(HOME_TARGET).add(new Vector3().setFromSphericalCoords(homeDistance, HOME_ANGLE.polar, HOME_ANGLE.azimuth));
  controls.target.copy(HOME_TARGET);
  controls.update();

  const listeners = new AbortController();
  const { signal } = listeners;
  canvas.addEventListener('pointerdown', onDown, { signal });
  canvas.addEventListener('pointerup', onUp, { signal });
  canvas.addEventListener('pointermove', onMove, { signal });
  canvas.addEventListener('pointerleave', onLeave, { signal });
  canvas.addEventListener('webglcontextlost', onContextLost, { signal });
  document.addEventListener('visibilitychange', syncLoop, { signal });
  motionQuery.addEventListener('change', syncLoop, { signal });
  controls.addEventListener('change', drawStill);
  const sizeWatcher = new ResizeObserver(resize);
  sizeWatcher.observe(host);
  const screenWatcher = new IntersectionObserver(([entry]) => {
    isOnScreen = entry?.isIntersecting ?? true;
    syncLoop();
  });
  screenWatcher.observe(host);
  resize();
  syncLoop();

  return {
    update(next) {
      const isFirst = frame === null;
      if (frame?.focus !== next.focus) {
        flight.from.copy(jugnu.group.position);
        flight.to.copy(hoverPoint(next.focus));
        flight.progress = isFirst ? 1 : 0;
        // Leans toward the landmark without losing sight of the island.
        const [x, z] = next.focus === null ? [0, 0] : next.focus === 'jar' ? JAR_PLOT : PLOTS[next.focus];
        targetGoal.set(HOME_TARGET.x + x * 0.5, HOME_TARGET.y + (next.focus ? 0.5 : 0), HOME_TARGET.z + z * 0.5);
        distanceGoal = homeDistance * (next.focus ? 0.76 : 1);
      }
      zones.forEach((zone) => {
        const goal = next.looks.find((look) => look.area === zone.area) ?? null;
        if (zone.goal && goal && goal.tier > zone.goal.tier) zone.shine = 1;
        zone.goal = goal;
        if (isFirst && goal) zone.density = goal.isFoggy ? 1 : 0;
      });
      for (const { id, element } of labels) element.textContent = next.labels[id];
      frame = next;
      renderer.shadowMap.needsUpdate = true;
      drawStill();
    },
    turn(direction) {
      turnLeft += direction * (Math.PI / 5);
      drawStill();
    },
    resetView() {
      angles.setFromVector3(offset.copy(camera.position).sub(controls.target));
      turnLeft = Math.atan2(Math.sin(HOME_ANGLE.azimuth - angles.theta), Math.cos(HOME_ANGLE.azimuth - angles.theta));
      tiltLeft = HOME_ANGLE.polar - angles.phi;
      targetGoal.copy(HOME_TARGET);
      distanceGoal = homeDistance;
      drawStill();
    },
    dispose() {
      cancelAnimationFrame(frameId);
      listeners.abort();
      sizeWatcher.disconnect();
      screenWatcher.disconnect();
      controls.dispose();
      disposeTree(scene);
      glow.dispose();
      hitShape.dispose();
      hitLook.dispose();
      moonlight.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelLayer.remove();
    },
  };
}
