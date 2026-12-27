// Map-First 3D Isometric Seattle World Model + Synchronized Civic Data Panels
// Zero-idle-GPU on-demand Three.js rendering paired with clickable production charts,
// turnaround timelines, searchable active pipeline, and live permit/zone inspection.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SEATTLE_SNAPSHOT } from "../data/seattle-snapshot.js";
import { createSeattle2DMap } from "./map2d.js";
import {
  PERMIT_POINTS,
  DENSITY_ZONES,
  LINK_1_LINE,
  LINK_2_LINE,
  SEATTLE_ROADS,
  SEATTLE_PARKS,
  STORY_STOPS,
  PLACES,
  SEATTLE_GEO_POLYGONS,
  classifyStatus,
  fmtNum
} from "./seattle-3d-data.js";

const LAT0 = 47.628;
const LNG0 = -122.332;
const SCALE_X = 230;
const SCALE_Z = 340;
const INK = 0x1d2b30;

function project(lat, lng) {
  return {
    x: (lng - LNG0) * SCALE_X,
    z: (LAT0 - lat) * SCALE_Z
  };
}

const HILLS = [
  { lat: 47.637, lng: -122.357, r: 4.5, h: 1.2 }, // Queen Anne
  { lat: 47.625, lng: -122.316, r: 5.1, h: 1.1 }, // Capitol Hill
  { lat: 47.609, lng: -122.323, r: 3.4, h: 0.9 }, // First Hill
  { lat: 47.568, lng: -122.309, r: 5.4, h: 1.0 }, // Beacon Hill
  { lat: 47.560, lng: -122.382, r: 5.7, h: 1.1 }, // West Seattle
  { lat: 47.648, lng: -122.398, r: 4.2, h: 1.0 }, // Magnolia
  { lat: 47.680, lng: -122.355, r: 5.1, h: 0.9 }  // Phinney Ridge
];

function hillHeight(lat, lng) {
  const p = project(lat, lng);
  let h = 0.65;
  for (const hill of HILLS) {
    const c = project(hill.lat, hill.lng);
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < hill.r) {
      const t = 1 - d / hill.r;
      h += hill.h * t * t * (3 - 2 * t);
    }
  }
  return h;
}

// Core DOM refs
const host = document.getElementById("atlas-canvas-host");
const labelsLayer = document.getElementById("atlas-labels");
const map2dHost = document.getElementById("atlas-2d-host");
const hoverTip = document.getElementById("hover-tip");
const leftPanel = document.getElementById("left-panel");
const rightPanel = document.getElementById("right-panel");
const toggleLeftBtn = document.getElementById("toggle-left-btn");
const toggleRightBtn = document.getElementById("toggle-right-btn");
const mobileLeftBtn = document.getElementById("mobile-left-btn");
const mobileRightBtn = document.getElementById("mobile-right-btn");
const placesBar = document.getElementById("places-bar");

// Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x558899);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(host.clientWidth, Math.max(1, host.clientHeight));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

// Dual Camera (Orthographic Isometric default + Perspective toggle)
let aspect = host.clientWidth / Math.max(1, host.clientHeight);
const frustumSize = 50;
const orthoCam = new THREE.OrthographicCamera(
  (-frustumSize * aspect) / 2,
  (frustumSize * aspect) / 2,
  frustumSize / 2,
  -frustumSize / 2,
  -140,
  320
);

// Slight horizontal center compensation so Seattle sits dead-center between Left (312px) and Right (368px) panels
const DEFAULT_TARGET = new THREE.Vector3(1.2, 0.5, 1.5);
const DEFAULT_OFFSET = new THREE.Vector3(44, 36, 44);
orthoCam.position.copy(DEFAULT_TARGET).add(DEFAULT_OFFSET);
orthoCam.zoom = 0.96;
orthoCam.updateProjectionMatrix();

const perspCam = new THREE.PerspectiveCamera(35, aspect, 0.5, 420);
perspCam.position.copy(orthoCam.position);

// Pre-declare scheduler state before controls setup (avoids TDZ errors)
let activeCamera = orthoCam;
let controls = null;
let isInitialized = false;
let renderRequested = false;
let animateTrains = false;
let animTarget = null;
let lastFrameTime = performance.now();
const tmpVec = new THREE.Vector3();

function requestRender() {
  if (!isInitialized) return;
  if (!renderRequested) {
    renderRequested = true;
    lastFrameTime = performance.now();
    requestAnimationFrame(renderFrame);
  }
}

function setupControls(cam, targetVec) {
  if (controls) controls.dispose();
  controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = false;
  controls.maxPolarAngle = Math.PI * 0.45;
  controls.minPolarAngle = 0.22;
  controls.minZoom = 0.55;
  controls.maxZoom = 4.6;
  controls.target.copy(targetVec);
  controls.addEventListener("change", requestRender);
  controls.update();
}
setupControls(activeCamera, DEFAULT_TARGET);

// Daylight
scene.add(new THREE.HemisphereLight(0xfffaf0, 0x7c97a1, 0.96));
const sun = new THREE.DirectionalLight(0xfff4df, 1.02);
sun.position.set(36, 60, 28);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -48;
sun.shadow.camera.right = 48;
sun.shadow.camera.top = 56;
sun.shadow.camera.bottom = -56;
sun.shadow.bias = -0.0005;
scene.add(sun);

// Painted Puget Sound water canvas texture
function createWaterTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#558899";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 380; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 512;
    const y = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * 512;
    const w = 10 + (i % 15);
    ctx.fillStyle = i % 3 === 0 ? "rgba(155, 200, 214, 0.42)" : "rgba(38, 76, 90, 0.24)";
    ctx.fillRect(x, y, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

const waterPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 260),
  new THREE.MeshBasicMaterial({ map: createWaterTexture() })
);
waterPlane.rotation.x = -Math.PI / 2;
scene.add(waterPlane);

// Landmasses
const landMeshes = [];
function createLandPolygon(coords, depth = 0.65, color = 0xf3ecde) {
  const shape = new THREE.Shape();
  coords.forEach(([lat, lng], i) => {
    const { x, z } = project(lat, lng);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geom.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshLambertMaterial({ color });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom, 24), new THREE.LineBasicMaterial({ color: INK })));
  landMeshes.push({ mesh, baseColor: color });
  return mesh;
}

scene.add(createLandPolygon(SEATTLE_GEO_POLYGONS.mainland, 0.65, 0xf3ecde));
scene.add(createLandPolygon(SEATTLE_GEO_POLYGONS.westSeattle, 0.65, 0xf3ecde));
scene.add(createLandPolygon(SEATTLE_GEO_POLYGONS.mercerIsland, 0.55, 0xe9e2d2));

function createFlatPoly(coords, color, y, strokeColor = INK) {
  const shape = new THREE.Shape();
  coords.forEach(([lat, lng], i) => {
    const { x, z } = project(lat, lng);
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color }));
  mesh.position.y = y;
  if (strokeColor !== null) {
    mesh.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(geom),
        new THREE.LineBasicMaterial({ color: strokeColor, transparent: true, opacity: 0.7 })
      )
    );
  }
  return mesh;
}

scene.add(createFlatPoly(SEATTLE_GEO_POLYGONS.lakeUnion, 0x5c91a3, 0.675));
scene.add(createFlatPoly(SEATTLE_GEO_POLYGONS.greenLake, 0x5c91a3, 0.675));

for (const park of SEATTLE_PARKS) {
  scene.add(createFlatPoly(park.coords, 0xc5d4bd, 0.69, 0x5d745a));
}

// Sculpted hills
const hillMeshes = [];
for (const hill of HILLS) {
  const { x, z } = project(hill.lat, hill.lng);
  for (let step = 1; step <= 3; step++) {
    const radius = hill.r * (1 - step * 0.23);
    const hStep = 0.22;
    const g = new THREE.CylinderGeometry(radius * 0.9, radius, hStep, 18);
    const baseColor = step === 3 ? 0xe7decb : 0xede5d4;
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: baseColor }));
    m.position.set(x, 0.65 + (step - 0.5) * hStep, z);
    m.receiveShadow = true;
    m.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(g, 35),
        new THREE.LineBasicMaterial({ color: 0xa19887, transparent: true, opacity: 0.42 })
      )
    );
    scene.add(m);
    hillMeshes.push({ mesh: m, baseColor });
  }
}

// Arterials & Bridges
for (const road of SEATTLE_ROADS) {
  const pts = road.coords.map(([lat, lng]) => {
    const p = project(lat, lng);
    return new THREE.Vector3(p.x, hillHeight(lat, lng) + 0.08, p.z);
  });
  const curve = new THREE.CatmullRomCurve3(pts);
  scene.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(curve, 48, road.width * 0.48, 4, false),
      new THREE.MeshBasicMaterial({ color: road.color })
    )
  );
}

// Waterfront piers
const pierGeom = new THREE.BoxGeometry(0.95, 0.12, 0.24);
const pierMat = new THREE.MeshLambertMaterial({ color: 0xded5c4 });
[47.601, 47.604, 47.607, 47.610, 47.613].forEach((lat, idx) => {
  const p = project(lat, -122.342 - idx * 0.0022);
  const pier = new THREE.Mesh(pierGeom, pierMat);
  pier.position.set(p.x - 0.35, 0.16, p.z);
  pier.rotation.y = 0.45;
  pier.add(new THREE.LineSegments(new THREE.EdgesGeometry(pierGeom), new THREE.LineBasicMaterial({ color: INK })));
  scene.add(pier);
});

// InstancedMesh neighborhood fabric (1 draw call)
let seed = 42;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

const fabricEntries = [];
for (const zone of DENSITY_ZONES) {
  const base = project(zone.lat, zone.lng);
  const count = zone.tier === "Regional Center" ? 20 : 11;
  for (let i = 0; i < count; i++) {
    const ox = (rand() - 0.5) * zone.widthDegLng * SCALE_X * 1.1;
    const oz = (rand() - 0.5) * zone.heightDegLat * SCALE_Z * 1.1;
    const bw = 0.34 + rand() * 0.42;
    const bd = 0.34 + rand() * 0.42;
    const bh = 0.3 + rand() * (zone.id === "downtown" ? 1.7 : 0.65);
    const by = hillHeight(zone.lat - oz / SCALE_Z, zone.lng + ox / SCALE_X);
    fabricEntries.push({ x: base.x + ox, y: by + bh / 2 - 0.12, z: base.z + oz, bw, bh, bd });
  }
}

const fabricInstanced = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshLambertMaterial({ color: 0xe6decb }),
  fabricEntries.length
);
fabricInstanced.receiveShadow = true;
const dummy = new THREE.Object3D();
fabricEntries.forEach((f, idx) => {
  dummy.position.set(f.x, f.y, f.z);
  dummy.scale.set(f.bw, f.bh, f.bd);
  dummy.updateMatrix();
  fabricInstanced.setMatrixAt(idx, dummy.matrix);
});
fabricInstanced.instanceMatrix.needsUpdate = true;
scene.add(fabricInstanced);

// Iconic Landmarks
function addInkMesh(geom, color, parent, pos) {
  const m = new THREE.Mesh(geom, new THREE.MeshLambertMaterial({ color }));
  m.position.set(pos[0], pos[1], pos[2]);
  m.castShadow = true;
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom, 24), new THREE.LineBasicMaterial({ color: INK })));
  parent.add(m);
  return m;
}

const snPos = project(47.6205, -122.3493);
const snGroup = new THREE.Group();
snGroup.position.set(snPos.x, hillHeight(47.6205, -122.3493), snPos.z);
addInkMesh(new THREE.CylinderGeometry(0.15, 0.34, 2.2, 6), 0xfaf7f2, snGroup, [0, 1.1, 0]);
addInkMesh(new THREE.CylinderGeometry(0.27, 0.14, 1.7, 6), 0xfaf7f2, snGroup, [0, 3.0, 0]);
addInkMesh(new THREE.CylinderGeometry(0.76, 0.56, 0.28, 12), 0xf2eee4, snGroup, [0, 3.95, 0]);
addInkMesh(new THREE.CylinderGeometry(0.03, 0.08, 1.0, 6), 0x1d2b30, snGroup, [0, 4.55, 0]);
scene.add(snGroup);

const ccPos = project(47.6046, -122.3306);
const ccGroup = new THREE.Group();
ccGroup.position.set(ccPos.x, hillHeight(47.6046, -122.3306), ccPos.z);
addInkMesh(new THREE.BoxGeometry(0.84, 5.3, 0.84), 0x3b4952, ccGroup, [0, 2.65, 0]);
addInkMesh(new THREE.BoxGeometry(0.54, 1.2, 0.64), 0x3b4952, ccGroup, [0.1, 5.8, 0]);
scene.add(ccGroup);

const gwPos = project(47.6062, -122.3425);
const wheelRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.62, 0.06, 6, 16),
  new THREE.MeshBasicMaterial({ color: 0xfaf7f2 })
);
wheelRing.position.set(gwPos.x - 0.55, 0.9, gwPos.z);
wheelRing.rotation.y = 0.45;
wheelRing.add(new THREE.LineSegments(new THREE.EdgesGeometry(wheelRing.geometry), new THREE.LineBasicMaterial({ color: INK })));
scene.add(wheelRing);

// Link Light Rail 1 & 2 Line + optional trains
const trainTracks = [];
function buildLinkLine(stations, color) {
  const pts = stations.map((s) => {
    const p = project(s.lat, s.lng);
    return new THREE.Vector3(p.x, hillHeight(s.lat, s.lng) + 0.34, p.z);
  });
  const curve = new THREE.CatmullRomCurve3(pts);
  scene.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(curve, 96, 0.11, 6, false),
      new THREE.MeshLambertMaterial({ color })
    )
  );
  stations.forEach((s) => {
    const p = project(s.lat, s.lng);
    const st = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.15, 10),
      new THREE.MeshBasicMaterial({ color: 0xfaf7f2 })
    );
    st.position.set(p.x, hillHeight(s.lat, s.lng) + 0.4, p.z);
    st.add(new THREE.LineSegments(new THREE.EdgesGeometry(st.geometry), new THREE.LineBasicMaterial({ color: INK })));
    scene.add(st);
  });
  return curve;
}

const curve1 = buildLinkLine(LINK_1_LINE, 0x1b4d3e);
const curve2 = buildLinkLine(LINK_2_LINE, 0x234e70);

for (let i = 0; i < 4; i++) {
  const g = new THREE.BoxGeometry(0.26, 0.22, 0.72);
  const car = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x289976 }));
  car.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: INK })));
  scene.add(car);
  const curve = i < 3 ? curve1 : curve2;
  const t = i * 0.27;
  const pos = curve.getPointAt(t);
  const next = curve.getPointAt((t + 0.01) % 1);
  car.position.copy(pos);
  car.position.y += 0.15;
  car.lookAt(next.x, next.y + 0.15, next.z);
  trainTracks.push({ mesh: car, curve, t, speed: i < 3 ? 0.018 : 0.035 });
}

// Selection Highlight Ring on the 3D canvas
const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(0.85, 1.22, 28),
  new THREE.MeshBasicMaterial({ color: 0xb23225, side: THREE.DoubleSide })
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.visible = false;
scene.add(selectionRing);

function placeSelectionRing(lat, lng, radius = 1.1) {
  const p = project(lat, lng);
  selectionRing.position.set(p.x, hillHeight(lat, lng) + 0.14, p.z);
  selectionRing.scale.set(radius, radius, 1);
  selectionRing.visible = true;
  requestRender();
}

// Interactive data groups
const permitsGroup = new THREE.Group();
const zoningGroup = new THREE.Group();
const infillGroup = new THREE.Group();
scene.add(permitsGroup, zoningGroup, infillGroup);

const STAGE_COLORS = {
  issued: 0x1b4d3e,
  review: 0xc46c19,
  ready: 0x234e70
};

const OPPORTUNITY_COLORS = {
  high: { fill: 0xb23225, edge: 0x8f2419 },
  medium: { fill: 0x234e70, edge: 0x1a3b54 },
  active: { fill: 0x1b4d3e, edge: 0x13382d }
};

let activePermits = [...PERMIT_POINTS];
let permitPickables = [];
const zonePickables = [];

function renderPermitTowers(points) {
  while (permitsGroup.children.length) {
    permitsGroup.remove(permitsGroup.children[0]);
  }
  permitPickables = [];

  for (const p of points) {
    const pos = project(p.lat, p.lng);
    const baseY = hillHeight(p.lat, p.lng);
    const h = Math.max(0.65, Math.min(8.6, 0.5 + Math.pow(Math.max(1, p.units), 0.65) * 0.095));
    const w = Math.max(0.32, Math.min(0.92, 0.3 + Math.sqrt(Math.max(1, p.units)) * 0.02));
    const geom = new THREE.BoxGeometry(w, h, w);
    const mat = new THREE.MeshLambertMaterial({ color: STAGE_COLORS[p.stage] || STAGE_COLORS.review });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(pos.x, baseY + h / 2, pos.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { type: "permit", data: p };
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom), new THREE.LineBasicMaterial({ color: INK })));
    permitsGroup.add(mesh);
    permitPickables.push(mesh);
  }
}

renderPermitTowers(activePermits);

// Zoning envelopes + simulated infill towers
const infillTowers = [];
for (const z of DENSITY_ZONES) {
  const pos = project(z.lat, z.lng);
  const baseY = hillHeight(z.lat, z.lng);
  const envW = z.widthDegLng * SCALE_X;
  const envD = z.heightDegLat * SCALE_Z;
  const envH = Math.max(1.4, (z.maxHeightFt / 480) * 9.8);
  const palette = OPPORTUNITY_COLORS[z.opportunityTier];

  const geom = new THREE.BoxGeometry(envW, envH, envD);
  const mat = new THREE.MeshLambertMaterial({
    color: palette.fill,
    transparent: true,
    opacity: z.opportunityTier === "high" ? 0.22 : 0.15,
    depthWrite: false
  });
  const box = new THREE.Mesh(geom, mat);
  box.position.set(pos.x, baseY + envH / 2, pos.z);
  box.userData = { type: "zone", data: z };
  box.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geom),
      new THREE.LineBasicMaterial({ color: palette.edge, transparent: true, opacity: 0.78 })
    )
  );
  zoningGroup.add(box);
  zonePickables.push(box);

  const gapRatio = z.gapUnits / z.theoreticalCapacity;
  const towerCount = Math.min(18, Math.max(4, Math.round(z.gapUnits / 1350)));
  for (let i = 0; i < towerCount; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const ix = pos.x + ((col - 1.5) / 4.2) * envW + (rand() - 0.5) * 0.45;
    const iz = pos.z + ((row - 1.2) / 3.8) * envD + (rand() - 0.5) * 0.45;
    const targetH = Math.max(0.8, envH * (0.48 + rand() * 0.42) * Math.max(0.45, gapRatio));
    const g = new THREE.BoxGeometry(0.4, 1, 0.4);
    g.translate(0, 0.5, 0);
    const tMesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xe9b796 }));
    tMesh.position.set(ix, baseY, iz);
    tMesh.castShadow = true;
    tMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: INK })));
    infillGroup.add(tMesh);
    infillTowers.push({ mesh: tMesh, targetH });
  }
}

// Collision-aware 3D neighborhood labels
const ZONE_MAP = new Map(DENSITY_ZONES.map((z) => [z.id, z]));
const labelItems = [
  { id: "downtown", text: "Downtown / SLU", lat: 47.618, lng: -122.337, y: 10.6, priority: 1, zoneId: "downtown" },
  { id: "u-district", text: "U-District", lat: 47.661, lng: -122.313, y: 7.7, priority: 1, zoneId: "u-district" },
  { id: "northgate", text: "Northgate", lat: 47.706, lng: -122.325, y: 6.4, priority: 1, zoneId: "northgate" },
  { id: "ballard", text: "Ballard", lat: 47.669, lng: -122.382, y: 4.5, priority: 2, zoneId: "ballard" },
  { id: "rainier", text: "Rainier Valley", lat: 47.551, lng: -122.284, y: 3.8, priority: 2, zoneId: "columbia-othello" },
  { id: "west-seattle", text: "West Seattle", lat: 47.562, lng: -122.386, y: 3.9, priority: 2, zoneId: "west-seattle-jct" },
  { id: "ne-130th", text: "NE 130th Link", lat: 47.724, lng: -122.322, y: 4.2, priority: 3, zoneId: "ne-130th" },
  { id: "cap-hill", text: "Capitol Hill", lat: 47.619, lng: -122.318, y: 8.3, priority: 3, zoneId: "first-capitol-hill" },
  { id: "mt-baker", text: "Mt Baker", lat: 47.581, lng: -122.301, y: 4.0, priority: 4, zoneId: "mt-baker" },
  { id: "space-needle", text: "Space Needle", lat: 47.6205, lng: -122.3493, y: 6.2, priority: 5, kind: "landmark" },
  { id: "puget", text: "Puget Sound", lat: 47.605, lng: -122.408, y: 0.4, priority: 1, kind: "water" },
  { id: "lake-wa", text: "Lake Washington", lat: 47.630, lng: -122.246, y: 0.4, priority: 1, kind: "water" }
].map((item) => {
  const el = document.createElement("div");
  el.className = "world-label" + (item.kind ? ` ${item.kind}` : "");
  const titleSpan = document.createElement("span");
  titleSpan.textContent = item.text;
  el.appendChild(titleSpan);
  let subSpan = null;
  if (item.zoneId) {
    subSpan = document.createElement("span");
    subSpan.className = "sub";
    el.appendChild(subSpan);
  }
  labelsLayer.appendChild(el);
  const p = project(item.lat, item.lng);
  return { ...item, el, subSpan, vec: new THREE.Vector3(p.x, item.y, p.z) };
});

// Panel Docking & Responsive Open-Window Calculation
function getOpenViewportBounds() {
  const w = host.clientWidth;
  const h = host.clientHeight;
  if (window.innerWidth <= 920) {
    return { left: 14, right: w - 14, top: 58, bottom: h - 68 };
  }
  const leftOpen = !leftPanel.classList.contains("is-collapsed");
  const rightOpen = !rightPanel.classList.contains("is-collapsed");
  const left = leftOpen ? leftPanel.offsetWidth + 24 : 18;
  const right = rightOpen ? w - rightPanel.offsetWidth - 24 : w - 18;
  return { left, right, top: 18, bottom: h - 64 };
}

function positionPlacesBar() {
  const stage = document.getElementById("atlas-stage");
  if (window.innerWidth <= 920) {
    placesBar.style.left = "";
    placesBar.style.maxWidth = "";
    stage.style.removeProperty("--map-center-x");
    return;
  }
  const bounds = getOpenViewportBounds();
  const center = (bounds.left + bounds.right) / 2;
  const availW = Math.max(240, bounds.right - bounds.left - 8);
  placesBar.style.left = `${center}px`;
  placesBar.style.maxWidth = `${availW}px`;
  stage.style.setProperty("--map-center-x", `${center}px`);
}

function syncPanelButtons() {
  const leftOpen = !leftPanel.classList.contains("is-collapsed");
  const rightOpen = !rightPanel.classList.contains("is-collapsed");
  toggleLeftBtn.classList.toggle("is-active", leftOpen);
  toggleLeftBtn.setAttribute("aria-pressed", String(leftOpen));
  toggleRightBtn.classList.toggle("is-active", rightOpen);
  toggleRightBtn.setAttribute("aria-pressed", String(rightOpen));
  mobileLeftBtn.classList.toggle("is-active", leftOpen);
  mobileRightBtn.classList.toggle("is-active", rightOpen);
  positionPlacesBar();
  requestRender();
}

toggleLeftBtn.addEventListener("click", () => {
  leftPanel.classList.toggle("is-collapsed");
  syncPanelButtons();
});

toggleRightBtn.addEventListener("click", () => {
  rightPanel.classList.toggle("is-collapsed");
  syncPanelButtons();
});

mobileLeftBtn.addEventListener("click", () => {
  const willOpen = leftPanel.classList.contains("is-collapsed");
  leftPanel.classList.toggle("is-collapsed", !willOpen);
  if (willOpen) rightPanel.classList.add("is-collapsed");
  syncPanelButtons();
});

mobileRightBtn.addEventListener("click", () => {
  const willOpen = rightPanel.classList.contains("is-collapsed");
  rightPanel.classList.toggle("is-collapsed", !willOpen);
  if (willOpen) leftPanel.classList.add("is-collapsed");
  syncPanelButtons();
});

// Start both panels collapsed on mobile phones so the 3D Seattle map owns the first screen
if (window.innerWidth <= 920) {
  leftPanel.classList.add("is-collapsed");
  rightPanel.classList.add("is-collapsed");
}

// Right Panel Tab Switching
function switchRightTab(tabName, ensureOpen = false) {
  document.querySelectorAll(".panel-tab").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".tab-pane").forEach((pane) => {
    pane.hidden = pane.id !== `pane-${tabName}`;
  });
  if (ensureOpen) {
    rightPanel.classList.remove("is-collapsed");
    if (window.innerWidth <= 920) leftPanel.classList.add("is-collapsed");
    syncPanelButtons();
  }
}

document.querySelectorAll(".panel-tab").forEach((btn) => {
  btn.addEventListener("click", () => switchRightTab(btn.dataset.tab));
});

// Map Lens, View Dimension (3D / 2D), & Buildout State
let currentView = "3d";
let currentMode = "gap";
let buildoutFraction = 0.35;
let currentSort = "gap";
const totalGapUnits = DENSITY_ZONES.reduce((sum, z) => sum + z.gapUnits, 0);

const map2d = createSeattle2DMap({
  container: map2dHost,
  tooltipEl: hoverTip,
  onSelectPermit(permit) {
    placeSelectionRing(permit.lat, permit.lng, 1.0);
    renderInspector({ type: "permit", data: permit }, true);
  },
  onSelectZone(zone) {
    placeSelectionRing(zone.lat, zone.lng, 2.2);
    renderInspector({ type: "zone", data: zone }, true);
  }
});
map2d.setPermits(activePermits);

function setMapView(view) {
  currentView = view === "2d" ? "2d" : "3d";
  const is2D = currentView === "2d";

  map2dHost.hidden = !is2D;
  host.style.visibility = is2D ? "hidden" : "visible";
  labelsLayer.style.display = is2D ? "none" : "block";

  document.getElementById("cam-3d-row").style.display = is2D ? "none" : "grid";
  document.getElementById("trains-3d-row").style.display = is2D ? "none" : "flex";
  document.getElementById("engine-label").textContent = is2D ? "2D SVG Vector" : "On-demand WebGL";
  perfStatus.textContent = is2D ? "0% GPU" : animateTrains ? "Live train motion" : "0% idle GPU";

  document.querySelectorAll("[data-view]").forEach((btn) => {
    const active = btn.dataset.view === currentView;
    btn.classList.toggle("is-active", active);
    if (btn.hasAttribute("aria-pressed")) btn.setAttribute("aria-pressed", String(active));
  });

  if (is2D) {
    map2d.setMode(currentMode);
    positionPlacesBar();
  } else {
    requestRender();
  }
}

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => setMapView(btn.dataset.view));
});

function updateLabelSubtitles() {
  for (const item of labelItems) {
    if (!item.subSpan) continue;
    const z = ZONE_MAP.get(item.zoneId);
    if (!z) continue;
    item.el.classList.toggle("mode-permits", currentMode === "permits");
    if (currentMode === "permits") {
      item.subSpan.textContent = `${fmtNum(z.activeUnits)} active units`;
    } else if (currentMode === "zoning") {
      item.subSpan.textContent = `${z.maxHeightFt} ft cap · ${z.untappedPct}% open`;
    } else {
      item.subSpan.textContent = `+${fmtNum(z.gapUnits)} room to grow`;
    }
  }
}

function applyState() {
  permitsGroup.visible = currentMode === "permits" || currentMode === "gap";
  zoningGroup.visible = currentMode === "zoning" || currentMode === "gap";
  infillGroup.visible = currentMode === "gap" && buildoutFraction > 0.01;

  for (const zMesh of zonePickables) {
    const tier = zMesh.userData.data.opportunityTier;
    zMesh.material.opacity =
      currentMode === "zoning"
        ? tier === "high" ? 0.34 : 0.22
        : tier === "high" ? 0.2 : 0.14;
  }

  document.getElementById("buildout-box").style.display = currentMode === "gap" ? "block" : "none";
  document.getElementById("active-lens-tag").textContent =
    currentMode === "permits" ? "PERMITS NOW" : currentMode === "zoning" ? "CAPACITY" : "COMPARE";

  for (const t of infillTowers) {
    t.mesh.scale.y = Math.max(0.01, t.targetH * buildoutFraction);
  }
  document.getElementById("buildout-pct").textContent = `${Math.round(buildoutFraction * 100)}%`;
  document.getElementById("buildout-units").textContent = `+${fmtNum(Math.round(totalGapUnits * buildoutFraction))} units`;

  updateLabelSubtitles();
  map2d.setMode(currentMode);
  positionPlacesBar();
  requestRender();
}

document.querySelectorAll("[data-mode]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    currentMode = btn.dataset.mode;
    applyState();
  });
});

document.getElementById("buildout-slider").addEventListener("input", (e) => {
  buildoutFraction = Number(e.target.value) / 100;
  applyState();
});

document.getElementById("toggle-hb1110").addEventListener("change", (e) => {
  const on = e.target.checked;
  for (const entry of landMeshes) {
    entry.mesh.material.color.setHex(on ? 0xf2dfc8 : entry.baseColor);
  }
  for (const entry of hillMeshes) {
    entry.mesh.material.color.setHex(on ? 0xecd5b9 : entry.baseColor);
  }
  map2d.setHB1110(on);
  requestRender();
});

// Smooth Camera Flight
function flyToLatLng(lat, lng, zoom = 2.0) {
  const c = project(lat, lng);
  const dist = zoom > 1.5 ? 24 : 44;
  animTarget = {
    target: new THREE.Vector3(c.x, 1.0, c.z),
    pos: new THREE.Vector3(c.x + dist, dist * 0.82, c.z + dist),
    zoom
  };
  map2d.focusLatLng(lat, lng, Math.max(1.6, zoom * 1.15));
  requestRender();
}

function resetView() {
  selectionRing.visible = false;
  animTarget = {
    target: DEFAULT_TARGET.clone(),
    pos: DEFAULT_TARGET.clone().add(DEFAULT_OFFSET),
    zoom: 0.96
  };
  map2d.resetView();
  placesBar.querySelectorAll(".place-btn").forEach((el, idx) => {
    el.classList.toggle("is-active", idx === 0);
  });
  requestRender();
}
document.getElementById("reset-view-btn").addEventListener("click", resetView);

// Guided Views (Left Panel)
const storyTabs = document.getElementById("story-tabs");
const storyCallout = document.getElementById("story-callout");
const shortStopNames = {
  busiest: "Busiest Today",
  untapped: "Untapped Hubs",
  frontiers: "South & West"
};

STORY_STOPS.forEach((stop) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "story-pill";
  b.textContent = shortStopNames[stop.id] || stop.badge;
  b.addEventListener("click", () => {
    storyTabs.querySelectorAll(".story-pill").forEach((el) => el.classList.remove("is-active"));
    b.classList.add("is-active");
    storyCallout.innerHTML = `<strong>${stop.title}</strong>${stop.summary}`;

    currentMode = stop.mode;
    if (typeof stop.buildout === "number") {
      buildoutFraction = stop.buildout;
      document.getElementById("buildout-slider").value = String(Math.round(stop.buildout * 100));
    }
    document.querySelectorAll("[data-mode]").forEach((m) => {
      m.classList.toggle("is-active", m.dataset.mode === currentMode);
    });
    applyState();
    flyToLatLng(stop.lat, stop.lng, stop.zoom);
  });
  storyTabs.appendChild(b);
});

// Top Seattle Centers Ranked List (Left Panel)
const hubList = document.getElementById("hub-list");
function renderHubList() {
  const sorted = [...DENSITY_ZONES]
    .sort((a, b) => (currentSort === "gap" ? b.gapUnits - a.gapUnits : b.activeUnits - a.activeUnits))
    .slice(0, 6);

  hubList.innerHTML = "";
  for (const z of sorted) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hub-item";
    const metricText =
      currentSort === "gap"
        ? `+${fmtNum(z.gapUnits)} room`
        : `${fmtNum(z.activeUnits)} active`;
    btn.innerHTML = `
      <div class="hub-top">
        <span class="hub-name">${z.name}</span>
        <span class="hub-metric ${currentSort === "gap" ? "is-gap" : "is-active"}">${metricText}</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${z.utilizationPct}%"></div></div>
      <div class="hub-meta">
        <span>${z.maxHeightFt} ft cap (${z.tier})</span>
        <span>${z.utilizationPct}% permitted</span>
      </div>
    `;
    btn.addEventListener("click", () => {
      flyToLatLng(z.lat, z.lng, 2.2);
      placeSelectionRing(z.lat, z.lng, 2.3);
      map2d.selectZone(z.id, z.lat, z.lng);
      renderInspector({ type: "zone", data: z }, true);
      history.replaceState(null, "", `#${z.id}`);
    });
    hubList.appendChild(btn);
  }
}

document.querySelectorAll("[data-sort]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-sort]").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    currentSort = btn.dataset.sort;
    renderHubList();
  });
});
renderHubList();

// Places Quick-Jump Bar
PLACES.forEach((place, idx) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "place-btn" + (idx === 0 ? " is-active" : "");
  b.textContent = place.label;
  b.addEventListener("click", () => {
    placesBar.querySelectorAll(".place-btn").forEach((el) => el.classList.remove("is-active"));
    b.classList.add("is-active");
    if (place.id === "overview") {
      resetView();
    } else {
      flyToLatLng(place.lat, place.lng, place.zoom);
      const matchedZone =
        ZONE_MAP.get(place.id) ||
        (place.id === "rainier" ? ZONE_MAP.get("columbia-othello") : null) ||
        (place.id === "west-seattle" ? ZONE_MAP.get("west-seattle-jct") : null);
      if (matchedZone) {
        placeSelectionRing(matchedZone.lat, matchedZone.lng, 2.2);
        renderInspector({ type: "zone", data: matchedZone }, false);
      }
    }
    history.replaceState(null, "", `#${place.id}`);
  });
  placesBar.appendChild(b);
});

// Camera Projection & Optional Train Animation
document.querySelectorAll("[data-cam]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    const prevPos = activeCamera.position.clone();
    const prevTarget = controls.target.clone();
    activeCamera = btn.dataset.cam === "iso" ? orthoCam : perspCam;
    activeCamera.position.copy(prevPos);
    setupControls(activeCamera, prevTarget);
    requestRender();
  });
});

const perfStatus = document.getElementById("perf-status");
document.getElementById("toggle-trains").addEventListener("change", (e) => {
  animateTrains = e.target.checked;
  perfStatus.textContent = animateTrains ? "Live train motion" : "0% idle GPU";
  if (animateTrains) requestRender();
});

// Live SDCI Loader (direct CORS call to data.seattle.gov)
const liveBtn = document.getElementById("load-live-permits-btn");
const liveNote = document.getElementById("live-sync-note");
liveBtn.addEventListener("click", async () => {
  liveBtn.disabled = true;
  liveBtn.textContent = "Loading live SDCI permits...";
  try {
    const query = new URLSearchParams({
      $select: "permitnum,latitude,longitude,housingunitsadded,statuscurrent,permitclass,originalzip,originaladdress1,description,link",
      $where: "housingunitsadded > 8 AND latitude IS NOT NULL AND longitude IS NOT NULL AND statuscurrent IN('Issued','Phase Issued','Reviews In Process','Corrections Required','Additional Info Requested','Ready for Issuance')",
      $order: "housingunitsadded DESC",
      $limit: "350"
    });
    const res = await fetch(`https://data.seattle.gov/resource/76t5-zqzr.json?${query.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    const mapped = rows
      .filter((r) => Number(r.latitude) > 47.48 && Number(r.latitude) < 47.75 && Number(r.longitude) < -122.22 && Number(r.longitude) > -122.45)
      .map((r) => ({
        permitnum: r.permitnum,
        lat: Number(r.latitude),
        lng: Number(r.longitude),
        units: Number(r.housingunitsadded || 0),
        status: r.statuscurrent || "Active",
        stage: classifyStatus(r.statuscurrent || ""),
        permitclass: r.permitclass || "Multifamily",
        zip: r.originalzip || "Seattle",
        address: r.originaladdress1 || "Seattle site",
        description: r.description || `${r.permitclass || "Housing"} permit (${r.housingunitsadded} units).`,
        link: r.link?.url || `https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId=${encodeURIComponent(r.permitnum)}`
      }));
    if (mapped.length > 50) {
      activePermits = mapped;
      renderPermitTowers(activePermits);
      map2d.setPermits(activePermits);
      renderPipelineList();
      liveNote.textContent = `Loaded ${fmtNum(mapped.length)} live active housing sites from data.seattle.gov.`;
      liveBtn.textContent = `Live SDCI Loaded (${mapped.length} sites)`;
      requestRender();
    } else {
      throw new Error("Insufficient geo rows returned");
    }
  } catch (err) {
    liveNote.textContent = `Live API unavailable (${err.message}); showing verified 120-site baseline.`;
    liveBtn.textContent = "Retry Live SDCI Load";
    liveBtn.disabled = false;
  }
});

// =========================================================================
// RIGHT PANEL: OVERVIEW CHART, TIMELINES, PIPELINE, AND INSPECTOR
// =========================================================================

// 1. Overview: Clickable 2014 to 2026 Annual Production Bar Chart
const prodYears = SEATTLE_SNAPSHOT.buildingPermits.byIssuedYear;
const prodNorm = 10814;
let selectedProdYr = 2026;

function renderOverviewProdChart() {
  const wrap = document.getElementById("overview-prod-chart");
  const readout = document.getElementById("overview-prod-readout");
  const W = 312;
  const H = 134;
  const padL = 8;
  const padR = 8;
  const padT = 22;
  const padB = 22;
  const maxVal = Math.max(...prodYears.map((d) => d.units_added)) * 1.08;
  const barW = (W - padL - padR) / prodYears.length;
  const normY = padT + (1 - prodNorm / maxVal) * (H - padT - padB);

  const bars = prodYears
    .map((d, idx) => {
      const h = (d.units_added / maxVal) * (H - padT - padB);
      const x = padL + idx * barW + 2;
      const y = H - padB - h;
      const isSelected = d.yr === selectedProdYr;
      const fill = isSelected ? "#b23225" : d.yr === 2026 ? "#96520e" : "#1b4d3e";
      const showLabel = d.yr % 2 === 0 || d.yr === 2026;
      return `
        <g class="chart-bar-hit" data-yr="${d.yr}" role="button" tabindex="0" aria-label="${d.yr}: ${fmtNum(d.units_added)} housing units issued">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(barW - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${fill}" opacity="${isSelected ? 1 : 0.78}" />
          ${showLabel ? `<text x="${(x + (barW - 4) / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#565149">${String(d.yr).slice(2)}</text>` : ""}
        </g>
      `;
    })
    .join("");

  wrap.innerHTML = `
    <svg class="mini-chart-svg" viewBox="0 0 ${W} ${H}" aria-label="Annual Seattle housing units issued from 2014 to 2026">
      <line x1="${padL}" y1="10" x2="${padL + 16}" y2="10" stroke="#234e70" stroke-width="1.4" stroke-dasharray="3 2" />
      <text x="${padL + 21}" y="13" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#234e70">10-yr norm: 10,814/yr</text>
      <line x1="${padL}" y1="${normY.toFixed(1)}" x2="${W - padR}" y2="${normY.toFixed(1)}" stroke="#234e70" stroke-width="1.2" stroke-dasharray="4 3" />
      ${bars}
    </svg>
  `;

  const row = prodYears.find((d) => d.yr === selectedProdYr) || prodYears[prodYears.length - 1];
  const diffPct = Math.round(((row.units_added - prodNorm) / prodNorm) * 100);
  readout.innerHTML = `
    <span>${row.yr}${row.yr === 2026 ? " YTD" : ""} · ${fmtNum(row.cnt)} permits</span>
    <strong>${fmtNum(row.units_added)} units (${diffPct >= 0 ? "+" : ""}${diffPct}%)</strong>
  `;

  wrap.querySelectorAll(".chart-bar-hit").forEach((el) => {
    const pick = () => {
      selectedProdYr = Number(el.dataset.yr);
      renderOverviewProdChart();
    };
    el.addEventListener("click", pick);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick();
      }
    });
  });
}
renderOverviewProdChart();

// 2. Timelines Tab: Building Type Comparison + Clickable Annual Review Trend
function renderTimelinesByType() {
  const bpClass = SEATTLE_SNAPSHOT.buildingPermits.processingTimes.byClass;
  const luClass = SEATTLE_SNAPSHOT.landUsePermits.reviewTimes.appToIssuedByClass;
  const items = [
    {
      name: "Single Family & Townhomes",
      sample: "n = 45,256",
      bars: [
        { label: "Bldg review", days: bpClass["Single Family/Duplex"].app_to_iss.median, color: "#1b4d3e" },
        { label: "Construction", days: bpClass["Single Family/Duplex"].iss_to_comp.median, color: "#234e70" }
      ]
    },
    {
      name: "Multifamily / Apartments",
      sample: "n = 8,274",
      bars: [
        { label: "Land Use MUP", days: luClass["Multifamily"].median, color: "#b23225" },
        { label: "Bldg review", days: bpClass["Multifamily"].app_to_iss.median, color: "#96520e" },
        { label: "Construction", days: bpClass["Multifamily"].iss_to_comp.median, color: "#234e70" }
      ]
    },
    {
      name: "Business Buildings",
      sample: "n = 15,023",
      bars: [
        { label: "Bldg review", days: bpClass["Commercial"].app_to_iss.median, color: "#1b4d3e" },
        { label: "Tenant build", days: bpClass["Commercial"].iss_to_comp.median, color: "#234e70" }
      ]
    }
  ];

  const maxD = 430;
  document.getElementById("timelines-by-type").innerHTML = items
    .map(
      (it) => `
      <div class="type-row">
        <div class="type-row-head">
          <h3>${it.name}</h3>
          <span>${it.sample}</span>
        </div>
        <div class="stage-bars">
          ${it.bars
            .map(
              (b) => `
            <div class="stage-bar-line">
              <span>${b.label}</span>
              <div class="stage-track"><div class="stage-fill" style="width:${Math.min(100, (b.days / maxD) * 100).toFixed(1)}%;background:${b.color}"></div></div>
              <span class="val">${Math.round(b.days)}d</span>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `
    )
    .join("");
}
renderTimelinesByType();

let trendKind = "bp";
let selectedTrendYr = "2026";

function renderTimelinesTrendChart() {
  const wrap = document.getElementById("timelines-trend-chart");
  const readout = document.getElementById("timelines-trend-readout");
  const src =
    trendKind === "bp"
      ? Object.entries(SEATTLE_SNAPSHOT.buildingPermits.processingTimes.byYear).map(([yr, v]) => ({
          yr,
          median: v.app_to_iss.median,
          mean: v.app_to_iss.mean
        }))
      : Object.entries(SEATTLE_SNAPSHOT.landUsePermits.reviewTimes.appToIssuedByYear).map(([yr, v]) => ({
          yr,
          median: v.median,
          mean: v.mean
        }));

  const W = 312;
  const H = 122;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 22;
  const maxVal = Math.max(...src.map((d) => d.median)) * 1.15;
  const barW = (W - padL - padR) / src.length;

  const bars = src
    .map((d, idx) => {
      const h = (d.median / maxVal) * (H - padT - padB);
      const x = padL + idx * barW + 3;
      const y = H - padB - h;
      const isSelected = d.yr === selectedTrendYr;
      const fill = isSelected ? "#b23225" : trendKind === "bp" ? "#234e70" : "#96520e";
      return `
        <g class="chart-bar-hit" data-yr="${d.yr}" role="button" tabindex="0" aria-label="${d.yr}: ${d.median} median days">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(barW - 6).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${fill}" opacity="${isSelected ? 1 : 0.78}" />
          ${Number(d.yr) % 2 === 0 ? `<text x="${(x + (barW - 6) / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#565149">${d.yr.slice(2)}</text>` : ""}
        </g>
      `;
    })
    .join("");

  wrap.innerHTML = `<svg class="mini-chart-svg" viewBox="0 0 ${W} ${H}" aria-label="Median review days by year">${bars}</svg>`;

  const cur = src.find((d) => d.yr === selectedTrendYr) || src[src.length - 1];
  readout.innerHTML = `
    <span>${cur.yr} ${trendKind === "bp" ? "Building" : "Land Use MUP"} review (mean ${cur.mean.toFixed(0)}d)</span>
    <strong>${cur.median}d med</strong>
  `;

  wrap.querySelectorAll(".chart-bar-hit").forEach((el) => {
    const pick = () => {
      selectedTrendYr = el.dataset.yr;
      renderTimelinesTrendChart();
    };
    el.addEventListener("click", pick);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick();
      }
    });
  });
}

document.querySelectorAll("[data-trend]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-trend]").forEach((b) => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    trendKind = btn.dataset.trend;
    renderTimelinesTrendChart();
  });
});
renderTimelinesTrendChart();

// 3. Pipeline Tab: Searchable Active Projects Linked to 3D Towers
const pipeSearch = document.getElementById("pipe-search");
const pipeStageFilter = document.getElementById("pipe-stage-filter");
const pipeListEl = document.getElementById("pipe-list");
const pipeCountTag = document.getElementById("pipe-count-tag");

function renderPipelineList() {
  const q = (pipeSearch.value || "").trim().toLowerCase();
  const stage = pipeStageFilter.value;

  const filtered = activePermits
    .filter((p) => {
      if (stage !== "all" && p.stage !== stage) return false;
      if (!q) return true;
      return (
        p.permitnum.toLowerCase().includes(q) ||
        (p.address || "").toLowerCase().includes(q) ||
        (p.zip || "").toLowerCase().includes(q) ||
        (p.neighborhood || "").toLowerCase().includes(q) ||
        (p.status || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.units - a.units);

  pipeCountTag.textContent = `${fmtNum(filtered.length)} sites`;
  pipeListEl.innerHTML = "";

  for (const p of filtered.slice(0, 35)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pipe-row";
    btn.innerHTML = `
      <div class="pipe-row-top">
        <span class="pipe-addr">${p.address}</span>
        <span class="pipe-units">${fmtNum(p.units)} units</span>
      </div>
      <div class="pipe-meta">
        <span>${p.permitnum} · ${p.zip}</span>
        <span class="status-badge ${p.stage}">${p.status}</span>
      </div>
    `;
    btn.addEventListener("click", () => {
      if (currentMode === "zoning") {
        currentMode = "gap";
        document.querySelectorAll("[data-mode]").forEach((m) => m.classList.toggle("is-active", m.dataset.mode === "gap"));
        applyState();
      }
      flyToLatLng(p.lat, p.lng, 2.55);
      placeSelectionRing(p.lat, p.lng, 1.0);
      map2d.selectPermit(p.permitnum, p.lat, p.lng);
      renderInspector({ type: "permit", data: p }, true);
    });
    pipeListEl.appendChild(btn);
  }

  if (!filtered.length) {
    pipeListEl.innerHTML = `<div class="story-note">No active permit sites match that search. Try a Seattle ZIP like 98105 or 98107.</div>`;
  }
}

pipeSearch.addEventListener("input", renderPipelineList);
pipeStageFilter.addEventListener("change", renderPipelineList);
renderPipelineList();

// 4. Inspector Tab: Detailed Permit Tower or One Seattle Plan Zoning Center
function findNearestZone(lat, lng) {
  let best = null;
  let bestDist = Infinity;
  for (const z of DENSITY_ZONES) {
    const d = Math.hypot(lat - z.lat, lng - z.lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

function findPermitsInZone(z) {
  return activePermits
    .filter(
      (p) =>
        Math.abs(p.lat - z.lat) <= z.heightDegLat * 0.85 &&
        Math.abs(p.lng - z.lng) <= z.widthDegLng * 0.85
    )
    .sort((a, b) => b.units - a.units)
    .slice(0, 5);
}

function renderInspector({ type, data }, activateTab = true) {
  const container = document.getElementById("inspector-content");

  if (type === "permit") {
    const nearZone = findNearestZone(data.lat, data.lng);
    const costStr = data.estCost ? `$${(data.estCost / 1e6).toFixed(1)}M est.` : "Not listed";
    container.innerHTML = `
      <div class="insp-header">
        <h2 class="insp-title">${data.address}</h2>
        <p class="insp-subtitle">${data.permitnum} · ${data.neighborhood} (${data.zip})</p>
      </div>
      <div class="insp-grid">
        <div class="insp-stat"><span>Gross Units</span><strong>${fmtNum(data.units)} units</strong></div>
        <div class="insp-stat"><span>Status</span><strong><span class="status-badge ${data.stage}">${data.status}</span></strong></div>
        <div class="insp-stat"><span>Permit Class</span><strong>${data.permitclass}</strong></div>
        <div class="insp-stat"><span>Valuation</span><strong>${costStr}</strong></div>
      </div>
      <p class="insp-desc">${data.description}</p>
      <a class="insp-action" href="${data.link}" target="_blank" rel="noopener noreferrer">Open Official SDCI Record</a>
      ${
        nearZone
          ? `
        <div style="margin-top:8px;padding-top:10px;border-top:1px solid var(--atlas-rule)">
          <div class="group-heading-row"><h3 class="group-heading" style="font-size:0.9rem">Surrounding 2026 Center</h3></div>
          <button type="button" class="hub-item" id="insp-jump-zone">
            <div class="hub-top">
              <span class="hub-name">${nearZone.name}</span>
              <span class="hub-metric is-gap">+${fmtNum(nearZone.gapUnits)} room</span>
            </div>
            <div class="hub-meta">
              <span>${nearZone.maxHeightFt} ft cap (${nearZone.tier})</span>
              <span>${nearZone.utilizationPct}% permitted</span>
            </div>
          </button>
        </div>
      `
          : ""
      }
    `;
    const jumpZoneBtn = container.querySelector("#insp-jump-zone");
    if (jumpZoneBtn && nearZone) {
      jumpZoneBtn.addEventListener("click", () => {
        flyToLatLng(nearZone.lat, nearZone.lng, 2.2);
        placeSelectionRing(nearZone.lat, nearZone.lng, 2.3);
        renderInspector({ type: "zone", data: nearZone }, true);
      });
    }
  } else {
    const nearby = findPermitsInZone(data);
    container.innerHTML = `
      <div class="insp-header">
        <h2 class="insp-title">${data.name}</h2>
        <p class="insp-subtitle">${data.tier} · ${data.zoningCode}</p>
      </div>
      <div class="insp-grid">
        <div class="insp-stat"><span>Max Height / FAR</span><strong>${data.maxHeightFt} ft (${data.maxFar})</strong></div>
        <div class="insp-stat"><span>Active Pipeline</span><strong>${fmtNum(data.activeUnits)} units</strong></div>
        <div class="insp-stat"><span>Untapped Headroom</span><strong style="color:var(--atlas-vermilion)">+${fmtNum(data.gapUnits)} units</strong></div>
        <div class="insp-stat"><span>Permitted Share</span><strong>${data.utilizationPct}% of ceiling</strong></div>
      </div>
      <div>
        <div class="bar-track" style="height:8px;margin-bottom:5px"><div class="bar-fill" style="width:${data.utilizationPct}%"></div></div>
        <p class="insp-desc"><strong>Transit:</strong> ${data.transitNote}. ${data.highlight}</p>
      </div>
      ${
        nearby.length
          ? `
        <div style="margin-top:6px;padding-top:10px;border-top:1px solid var(--atlas-rule)">
          <div class="group-heading-row"><h3 class="group-heading" style="font-size:0.9rem">Major Active Permits Here</h3></div>
          <div class="pipe-list" id="insp-nearby-list"></div>
        </div>
      `
          : ""
      }
    `;
    const nearList = container.querySelector("#insp-nearby-list");
    if (nearList) {
      for (const p of nearby) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pipe-row";
        b.innerHTML = `
          <div class="pipe-row-top">
            <span class="pipe-addr">${p.address}</span>
            <span class="pipe-units">${fmtNum(p.units)} units</span>
          </div>
          <div class="pipe-meta">
            <span>${p.permitnum}</span>
            <span class="status-badge ${p.stage}">${p.status}</span>
          </div>
        `;
        b.addEventListener("click", () => {
          flyToLatLng(p.lat, p.lng, 2.6);
          placeSelectionRing(p.lat, p.lng, 1.0);
          renderInspector({ type: "permit", data: p }, true);
        });
        nearList.appendChild(b);
      }
    }
  }

  if (activateTab) {
    switchRightTab("inspector", true);
  }
}

// Pre-populate Inspector tab with Northgate (Seattle's #1 untapped transit hub)
renderInspector({ type: "zone", data: ZONE_MAP.get("northgate") }, false);

// =========================================================================
// RAYCASTING, LABELS, KEYBOARD, AND ON-DEMAND RENDER LOOP
// =========================================================================

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPt = null;

function pickAtEvent(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, activeCamera);

  const targets = [];
  if (permitsGroup.visible) targets.push(...permitPickables);
  if (zoningGroup.visible) targets.push(...zonePickables);
  const hits = raycaster.intersectObjects(targets, false);
  if (!hits.length) return null;
  const permitHit = hits.find((h) => h.object.userData.type === "permit");
  return permitHit || hits[0];
}

renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.buttons > 0) {
    hoverTip.hidden = true;
    return;
  }
  const hit = pickAtEvent(e);
  if (!hit) {
    renderer.domElement.style.cursor = "grab";
    hoverTip.hidden = true;
    return;
  }
  renderer.domElement.style.cursor = "pointer";
  const { type, data } = hit.object.userData;
  if (type === "permit") {
    hoverTip.innerHTML = `<strong>${data.address}</strong> (${fmtNum(data.units)} units)<br>${data.status} · Click to inspect`;
  } else {
    hoverTip.innerHTML = `<strong>${data.name}</strong> (${data.maxHeightFt} ft cap)<br>+${fmtNum(data.gapUnits)} room to grow · Click details`;
  }
  hoverTip.style.left = `${Math.min(window.innerWidth - 255, e.clientX + 14)}px`;
  hoverTip.style.top = `${Math.max(60, e.clientY - 12)}px`;
  hoverTip.hidden = false;
});

renderer.domElement.addEventListener("pointerleave", () => {
  hoverTip.hidden = true;
});

renderer.domElement.addEventListener("pointerdown", (e) => {
  downPt = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener("pointerup", (e) => {
  if (!downPt || Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) > 5) return;
  const hit = pickAtEvent(e);
  if (!hit) return;
  const { type, data } = hit.object.userData;
  placeSelectionRing(data.lat, data.lng, type === "permit" ? 1.0 : 2.2);
  renderInspector(hit.object.userData, true);
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.key === "r" || e.key === "R") resetView();
  if (e.key === "1") document.querySelector('[data-mode="gap"]').click();
  if (e.key === "2") document.querySelector('[data-mode="permits"]').click();
  if (e.key === "3") document.querySelector('[data-mode="zoning"]').click();
});

window.addEventListener("resize", () => {
  const w = host.clientWidth;
  const h = Math.max(1, host.clientHeight);
  aspect = w / h;
  orthoCam.left = (-frustumSize * aspect) / 2;
  orthoCam.right = (frustumSize * aspect) / 2;
  orthoCam.top = frustumSize / 2;
  orthoCam.bottom = -frustumSize / 2;
  orthoCam.updateProjectionMatrix();
  perspCam.aspect = aspect;
  perspCam.updateProjectionMatrix();
  renderer.setSize(w, h);
  positionPlacesBar();
  requestRender();
});

function updateLabels() {
  const w = host.clientWidth;
  const h = host.clientHeight;
  const bounds = getOpenViewportBounds();
  const placedRects = [];

  const sortedLabels = [...labelItems].sort((a, b) => a.priority - b.priority);
  for (const item of sortedLabels) {
    tmpVec.copy(item.vec).project(activeCamera);
    const sx = (tmpVec.x * 0.5 + 0.5) * w;
    const sy = (-tmpVec.y * 0.5 + 0.5) * h;

    const bw = item.kind === "water" ? 115 : 176;
    const bh = item.subSpan ? 42 : 24;
    const inBounds =
      tmpVec.z < 1 &&
      sx - bw / 2 >= bounds.left &&
      sx + bw / 2 <= bounds.right &&
      sy - bh / 2 >= bounds.top &&
      sy + bh / 2 <= bounds.bottom;

    if (!inBounds) {
      item.el.style.display = "none";
      continue;
    }

    const box = { l: sx - bw / 2, r: sx + bw / 2, t: sy - bh / 2, b: sy + bh / 2 };
    const collides =
      item.kind !== "water" &&
      placedRects.some((r) => !(box.r < r.l || box.l > r.r || box.b < r.t || box.t > r.b));

    if (collides) {
      item.el.style.display = "none";
      continue;
    }

    if (item.kind !== "water") placedRects.push(box);
    item.el.style.display = "block";
    item.el.style.left = `${sx}px`;
    item.el.style.top = `${sy}px`;
  }
}

function renderFrame(now) {
  renderRequested = false;
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  let keepGoing = false;

  if (animTarget) {
    controls.target.lerp(animTarget.target, 0.14);
    activeCamera.position.lerp(animTarget.pos, 0.14);
    if (activeCamera === orthoCam) {
      orthoCam.zoom += (animTarget.zoom - orthoCam.zoom) * 0.14;
      orthoCam.updateProjectionMatrix();
    }
    if (
      controls.target.distanceTo(animTarget.target) < 0.08 &&
      activeCamera.position.distanceTo(animTarget.pos) < 0.16 &&
      (activeCamera !== orthoCam || Math.abs(orthoCam.zoom - animTarget.zoom) < 0.02)
    ) {
      animTarget = null;
    } else {
      keepGoing = true;
    }
  }

  if (animateTrains) {
    for (const tr of trainTracks) {
      tr.t = (tr.t + dt * tr.speed) % 1;
      const pos = tr.curve.getPointAt(tr.t);
      const next = tr.curve.getPointAt((tr.t + 0.01) % 1);
      tr.mesh.position.copy(pos);
      tr.mesh.position.y += 0.15;
      tr.mesh.lookAt(next.x, next.y + 0.15, next.z);
    }
    keepGoing = true;
  }

  controls.update();
  renderer.render(scene, activeCamera);
  updateLabels();

  if (keepGoing) {
    requestRender();
  }
}

// Initialize cleanly
isInitialized = true;
syncPanelButtons();

const initHash = location.hash.replace("#", "");
if (initHash) {
  const matchedZone = ZONE_MAP.get(initHash);
  const matchedPlace = PLACES.find((p) => p.id === initHash);
  if (matchedZone) {
    flyToLatLng(matchedZone.lat, matchedZone.lng, 2.2);
    placeSelectionRing(matchedZone.lat, matchedZone.lng, 2.2);
    renderInspector({ type: "zone", data: matchedZone }, true);
  } else if (matchedPlace && matchedPlace.id !== "overview") {
    flyToLatLng(matchedPlace.lat, matchedPlace.lng, matchedPlace.zoom);
  }
}

applyState();
