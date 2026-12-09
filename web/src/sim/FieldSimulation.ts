import * as THREE from 'three';
import { fakeGps, formatGps, metres, sideOf, turnFor } from './guidance';
import { IRRIGATION, IrrigationController, type HistoryPoint, type IrrigationEvent, type IrrigationSnapshot } from './irrigation';

/**
 * Simulation 3D d'un champ (mil + arachide) : drone qui survole, détection, guidage vocal, arrosage automatique.
 * TOUT EST SIMULÉ : aucune donnée, aucun capteur ni drone réels. Adapté du prototype fourni (scène three.js),
 * découplé de l'interface : le moteur ne produit que des événements structurés, que React met en forme et traduit.
 */
export type Crop = 'mil' | 'ara';
export type CameraMode = 'free' | 'drone' | 'farmer';
export type FlightState = 'idle' | 'fly';
export type FarmerState = 'home' | 'walk' | 'arrived';

export type SimEvent =
  | { k: 'ready' }
  | { k: 'takeoff' }
  | { k: 'resurvey' }
  | { k: 'landed'; analyzed: number; toCheck: number }
  | { k: 'lowConfidence'; conf: number }
  | { k: 'detected'; crop: Crop; conf: number; gps: string }
  | { k: 'guideStart'; crop: Crop; m: number }
  | { k: 'arrived' }
  | { k: 'treated' }
  | { k: 'irrigation'; e: IrrigationEvent };

export interface SimSpeech { key: string; params?: Record<string, number | string>; cancel?: boolean; remaining?: number }
export interface Observation { crop: Crop; conf: number; gps: string }
export interface Stats { analyzed: number; detected: number; treated: number; water: number }

export interface SimCallbacks {
  onEvent(e: SimEvent, t: number): void;
  onSpeak(s: SimSpeech): void;
  /** Étape « Photo / IA / GPS / Voix » active (0 à 3). */
  onStep(i: number, on: boolean): void;
  onStats(s: Stats): void;
  onFlight(s: FlightState): void;
  onFarmer(s: FarmerState): void;
  /** Un guidage est possible (cultivateur à la maison et au moins un signe non traité). */
  onGuideAvailable(ok: boolean): void;
  onObservation(o: Observation | null): void;
  onIrrigation(s: IrrigationSnapshot, history: readonly HistoryPoint[]): void;
  onDistance(m: number): void;
  onUnsupported(): void;
}
export interface SimOptions { labels: { mil: string; ara: string } }

interface Plant {
  g: THREE.Group; mat: THREE.MeshStandardMaterial; type: Crop; x: number; z: number;
  sick: boolean; scanned: boolean; flagged: boolean; treated: boolean; conf: number; gps: string;
  pin: { g: THREE.Group; h: THREE.Mesh; ring: THREE.Mesh } | null;
}

const COLORS = { forest: '#123A26', gold: '#E3A62F', green: '#2F7D3B', red: '#C2492E', sky: '#DCEBF0' } as const;

export class FieldSimulation {
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private readonly ro: ResizeObserver;
  private raf = 0;
  private last = performance.now();
  private disposed = false;

  private speed = 1.5;
  private time = 0;
  private camMode: CameraMode = 'free';
  private readonly stats: Stats = { analyzed: 0, detected: 0, treated: 0, water: 0 };
  private readonly small: boolean;
  private readonly cam: { theta: number; phi: number; r: number; target: THREE.Vector3 };

  private readonly plants: Plant[] = [];
  private readonly soilMat = new THREE.MeshStandardMaterial({ color: '#C99A62', roughness: 0.9 });
  private readonly DRY = new THREE.Color('#D2A66C');
  private readonly WET = new THREE.Color('#6E4C2E');
  private readonly SICK = new THREE.Color('#B59A36');
  private readonly HEALTHY: Record<Crop, THREE.Color> = { mil: new THREE.Color('#6E9A3A'), ara: new THREE.Color('#4E8E3A') };

  private readonly drone = new THREE.Group();
  private readonly dBody = new THREE.Group();
  private readonly rotors: THREE.Mesh[] = [];
  private readonly beam: THREE.Mesh;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly scanRing: THREE.Mesh;
  private D = { state: 'idle' as FlightState, path: [] as THREE.Vector3[], i: 0, pause: 0, yaw: 0 };

  private readonly farmer = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly HOME = new THREE.Vector3(-5.5, 0, 14);
  private F = { state: 'home' as FarmerState | 'walk', path: [] as THREE.Vector3[], seg: 0, heading: new THREE.Vector2(0, -1), target: null as Plant | null, almost: false, phase: 0, mode: 'go' as 'go' | 'back' };

  private readonly irrigation = new IrrigationController(55);
  private readonly history: HistoryPoint[] = [];
  private histTimer = 0;
  private readonly pumpLamp: THREE.Mesh;
  private readonly sensLamp: THREE.Mesh;
  private readonly heads: THREE.Vector3[] = [];
  private readonly NP = 900;
  private readonly pPos = new Float32Array(900 * 3);
  private readonly pVel = new Float32Array(900 * 3);
  private readonly pGeo = new THREE.BufferGeometry();

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private readonly cleanups: Array<() => void> = [];

  constructor(host: HTMLElement, private readonly cb: SimCallbacks, private readonly opts: SimOptions) {
    this.small = host.clientWidth < 700;
    this.cam = { theta: 0.35, phi: 0.95, r: this.small ? 80 : 62, target: new THREE.Vector3(0, 0, 1) };
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      this.renderer = null;
      this.ro = new ResizeObserver(() => {});
      this.beam = new THREE.Mesh(); this.beamMat = new THREE.MeshBasicMaterial(); this.scanRing = new THREE.Mesh();
      this.pumpLamp = new THREE.Mesh(); this.sensLamp = new THREE.Mesh();
      cb.onUnsupported();
      return;
    }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.display = 'block';
    r.domElement.style.touchAction = 'none';
    host.appendChild(r.domElement);
    this.scene.background = new THREE.Color(COLORS.sky);
    this.scene.fog = new THREE.Fog(COLORS.sky, 90, 190);

    this.buildLights(); this.buildGround(); this.buildPlants(); this.buildDecor();
    const irr = this.buildIrrigation();
    this.pumpLamp = irr.pumpLamp; this.sensLamp = irr.sensLamp;
    const dr = this.buildDrone();
    this.beam = dr.beam; this.beamMat = dr.beamMat; this.scanRing = dr.scanRing;
    this.buildFarmer();
    this.bindInput();

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      r.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    };
    this.ro = new ResizeObserver(resize); this.ro.observe(host); resize();

    this.emit({ k: 'ready' });
    this.pushStats(); this.pushIrrigation();
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ------------------------------------------------------------ commandes publiques */
  get unsupported() { return this.renderer === null; }
  setSpeed(v: number) { this.speed = v; }
  setCamera(m: CameraMode) { this.camMode = m; this.cam.r = m === 'free' ? (this.small ? 80 : 62) : m === 'drone' ? 30 : 20; }
  /** Pilotage clavier / boutons : rotation (radians) et facteur de zoom. */
  nudgeCamera(dTheta: number, dPhi: number, zoom = 1) {
    this.cam.theta += dTheta;
    this.cam.phi = THREE.MathUtils.clamp(this.cam.phi + dPhi, 0.25, 1.45);
    this.cam.r = THREE.MathUtils.clamp(this.cam.r * zoom, 14, 120);
  }
  toggleManual() { this.irrEvents(this.irrigation.toggleManual()); this.pushIrrigation(); }
  toggleFault() {
    const ev = this.irrigation.toggleFault();
    if (ev[0]?.kind === 'sensor_repaired') this.setLamp(this.sensLamp, COLORS.green);
    this.irrEvents(ev); this.pushIrrigation();
  }

  startFlight() {
    if (this.D.state !== 'idle' || !this.renderer) return;
    if (this.stats.analyzed > 0) {
      this.plants.forEach((p) => { if (!p.flagged) p.scanned = false; });
      this.stats.analyzed = this.plants.filter((p) => p.scanned).length;
      this.infect(2); this.emit({ k: 'resurvey' });
    }
    this.D.state = 'fly'; this.D.path = this.dronePath(); this.D.i = 0;
    this.cb.onFlight('fly'); this.cb.onStep(0, true); this.emit({ k: 'takeoff' });
  }

  guide() {
    const list = this.plants.filter((p) => p.flagged && !p.treated);
    if (!list.length || this.F.state !== 'home') return;
    const from = this.farmer.position;
    list.sort((a, b) => from.distanceTo(new THREE.Vector3(a.x, 0, a.z)) - from.distanceTo(new THREE.Vector3(b.x, 0, b.z)));
    const p = list[0]!;
    this.F.target = p; this.F.mode = 'go'; this.F.almost = false;
    const aisleX = Math.round((p.x + 1) / 2) * 2;
    this.F.path = this.cleanPath([from.clone(), new THREE.Vector3(aisleX, 0, 13), new THREE.Vector3(aisleX, 0, p.z)]); this.F.path.shift();
    this.F.seg = 0; this.F.heading.set(0, -1); this.F.state = 'walk';
    this.cb.onFarmer('walk'); this.updateGuideAvailable();
    const m = metres(this.remaining());
    this.cb.onSpeak({ key: 'sim.say.guideStart', params: { m }, cancel: true });
    this.emit({ k: 'guideStart', crop: p.type, m });
    this.startSegment();
  }

  markTreated() {
    const p = this.F.target; if (!p) return;
    p.treated = true; p.flagged = false; p.sick = false; p.mat.color.copy(this.HEALTHY[p.type]);
    if (p.pin) {
      const g = p.pin.g;
      g.children.forEach((c) => { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) m.color.set(COLORS.green); });
      setTimeout(() => this.scene.remove(g), 1500);
      p.pin = null;
    }
    this.stats.treated++; this.pushStats(); this.cb.onObservation(null);
    this.emit({ k: 'treated' });
    this.cb.onSpeak({ key: 'sim.say.treated', cancel: true });
    this.F.mode = 'back';
    this.F.path = this.cleanPath([this.farmer.position.clone(), new THREE.Vector3(this.farmer.position.x, 0, 13), this.HOME.clone()]); this.F.path.shift();
    this.F.seg = 0; this.F.state = 'walk'; this.cb.onFarmer('walk');
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.cleanups.forEach((f) => f());
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose?.(); x.dispose(); });
    });
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer?.domElement.remove();
  }

  /* ------------------------------------------------------------ construction de la scène */
  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.scene, shadow = true) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
  }
  private M(c: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
  }
  private label(text: string, x: number, y: number, z: number) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = COLORS.forest; g.beginPath(); g.roundRect(8, 8, 496, 112, 56); g.fill();
      g.fillStyle = COLORS.gold; g.font = '900 56px "Segoe UI Black","Arial Black",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); s.position.set(x, y, z); s.scale.set(8, 2, 1); this.scene.add(s);
  }

  private buildLights() {
    this.scene.add(new THREE.HemisphereLight('#FFF6E0', '#B08A55', 1.3));
    const sun = new THREE.DirectionalLight('#FFF0CC', 2.2);
    sun.position.set(30, 45, 22); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 }); sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private buildGround() {
    const ground = this.mesh(new THREE.PlaneGeometry(320, 320), this.M('#E4C590'), 0, 0, 0, this.scene, false); ground.rotation.x = -Math.PI / 2;
    const soil = this.mesh(new THREE.PlaneGeometry(54, 23), this.soilMat, 0, 0.02, 0, this.scene, false); soil.rotation.x = -Math.PI / 2;
    for (let r = 0; r < 10; r++) this.mesh(new THREE.BoxGeometry(52, 0.12, 0.7), this.soilMat, 0, 0.06, -9 + r * 2, this.scene, false);
    this.label(`🌾 ${this.opts.labels.mil}`, -12, 5, -12.5);
    this.label(`🥜 ${this.opts.labels.ara}`, 12, 5, -12.5);
  }

  private buildPlants() {
    const stalkGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.8, 6); stalkGeo.translate(0, 0.9, 0);
    const headGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.6, 8); headGeo.translate(0, 2.1, 0);
    const leafGeo = new THREE.BoxGeometry(0.9, 0.03, 0.2); leafGeo.translate(0.45, 0, 0);
    const bushGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const headMat = this.M('#C8A15A');
    for (let r = 0; r < 10; r++) for (let c = 0; c < 24; c++) {
      const x = -23 + c * 2, z = -9 + r * 2, type: Crop = x < 0 ? 'mil' : 'ara';
      const g = new THREE.Group(); g.position.set(x + (Math.random() - 0.5) * 0.3, 0, z + (Math.random() - 0.5) * 0.3);
      const mat = this.M(this.HEALTHY[type].clone());
      if (type === 'mil') {
        this.mesh(stalkGeo, mat, 0, 0, 0, g); this.mesh(headGeo, headMat, 0, 0, 0, g);
        [0.6, 1.0, 1.4].forEach((h, i) => { const l = this.mesh(leafGeo, mat, 0, h, 0, g); l.rotation.set(0, i * 2.1, 0.35); });
        g.scale.setScalar(0.85 + Math.random() * 0.3);
      } else {
        ([[0, 0.3, 0], [0.35, 0.25, 0.2], [-0.3, 0.25, -0.2], [0.05, 0.22, -0.38]] as const).forEach(([a, b, cc]) => { const s = this.mesh(bushGeo, mat, a, b, cc, g); s.scale.set(1, 0.55, 1); });
        g.scale.setScalar(0.8 + Math.random() * 0.3);
      }
      g.rotation.y = Math.random() * Math.PI * 2; this.scene.add(g);
      this.plants.push({ g, mat, type, x: g.position.x, z: g.position.z, sick: false, scanned: false, flagged: false, treated: false, conf: 0, gps: '', pin: null });
    }
    this.infect(4);
    const pick = (t: Crop) => { const arr = this.plants.filter((p) => p.type === t && !p.sick); const p = arr[Math.floor(Math.random() * arr.length)]; if (p) { p.sick = true; p.mat.color.copy(this.SICK); } };
    pick('mil'); pick('ara'); // au moins un cas par culture
  }

  private infect(n: number) {
    const pool = this.plants.filter((p) => !p.sick && !p.flagged);
    for (let i = 0; i < n && pool.length; i++) {
      const p = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!;
      p.sick = true; p.treated = false; p.mat.color.copy(this.SICK);
    }
  }

  private buildDecor() {
    const hut = new THREE.Group(); hut.position.set(-9, 0, 15.5); this.scene.add(hut);
    this.mesh(new THREE.CylinderGeometry(2, 2, 2.3, 20), this.M('#C9A57A'), 0, 1.15, 0, hut);
    this.mesh(new THREE.ConeGeometry(2.7, 1.9, 20), this.M('#9C7B3E'), 0, 3.25, 0, hut);
    this.mesh(new THREE.BoxGeometry(0.9, 1.4, 0.1), this.M('#5B3E26'), 0, 0.7, 2.0, hut);
    const baobab = (x: number, z: number, s: number) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); this.scene.add(g);
      const bm = this.M('#8C6E55'); this.mesh(new THREE.CylinderGeometry(0.9, 1.5, 5, 10), bm, 0, 2.5, 0, g);
      for (let i = 0; i < 5; i++) {
        const b = this.mesh(new THREE.CylinderGeometry(0.15, 0.35, 2.6, 6), bm, 0, 5.4, 0, g); b.rotation.set(0.7, i * 1.26, 0); b.position.set(Math.sin(i * 1.26) * 0.8, 5.6, Math.cos(i * 1.26) * 0.8);
        const cn = this.mesh(new THREE.SphereGeometry(1.4, 10, 8), this.M('#6F8F3F'), Math.sin(i * 1.26) * 1.9, 6.8, Math.cos(i * 1.26) * 1.9, g); cn.scale.set(1, 0.55, 1);
      }
    };
    baobab(-36, -8, 1.1); baobab(37, 4, 1.25); baobab(-30, 22, 0.9); baobab(28, -24, 1); baobab(10, 30, 0.85);
    this.mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.1, 32), this.M(COLORS.gold), 0, 0.05, 14, this.scene, false);
    this.mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 32), this.M(COLORS.forest), 0, 0.06, 14, this.scene, false);
  }

  private buildIrrigation() {
    const pipeMat = this.M('#5E7180', { roughness: 0.5 });
    [-18, -6, 6, 18].forEach((x) => [-5, 5].forEach((z) => this.heads.push(new THREE.Vector3(x, 1.25, z))));
    const pumpG = new THREE.Group(); pumpG.position.set(9, 0, 14); this.scene.add(pumpG);
    this.mesh(new THREE.BoxGeometry(2.2, 1.6, 1.6), this.M('#2F5E86', { roughness: 0.6 }), 0, 0.8, 0, pumpG);
    const pumpLamp = this.mesh(new THREE.SphereGeometry(0.25, 12, 10), new THREE.MeshStandardMaterial({ color: COLORS.red, emissive: COLORS.red, emissiveIntensity: 1 }), 0, 1.85, 0, pumpG, false);
    const pipe = (a: THREE.Vector3, b: THREE.Vector3) => {
      const d = new THREE.Vector3().subVectors(b, a), l = d.length();
      const m = this.mesh(new THREE.CylinderGeometry(0.09, 0.09, l, 8), pipeMat, 0, 0, 0, this.scene, false);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    };
    pipe(new THREE.Vector3(9, 0.15, 13), new THREE.Vector3(9, 0.15, 11.5));
    pipe(new THREE.Vector3(-18, 0.15, 11.5), new THREE.Vector3(18, 0.15, 11.5));
    [-18, -6, 6, 18].forEach((x) => pipe(new THREE.Vector3(x, 0.15, 11.5), new THREE.Vector3(x, 0.15, -5)));
    this.heads.forEach((h) => { pipe(new THREE.Vector3(h.x, 0.1, h.z), new THREE.Vector3(h.x, 1.2, h.z)); this.mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.2, 10), this.M(COLORS.gold), h.x, 1.25, h.z); });
    const sensor = new THREE.Group(); sensor.position.set(1, 0, 1); this.scene.add(sensor);
    this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6), this.M('#333'), 0, 0.5, 0, sensor);
    this.mesh(new THREE.BoxGeometry(0.5, 0.35, 0.25), this.M('#FFFDF8'), 0, 1.25, 0, sensor);
    const sensLamp = this.mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshStandardMaterial({ color: COLORS.green, emissive: COLORS.green, emissiveIntensity: 1.2 }), 0, 1.5, 0, sensor, false);
    for (let i = 0; i < this.NP; i++) this.pPos[i * 3 + 1] = -50;
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    const drops = new THREE.Points(this.pGeo, new THREE.PointsMaterial({ color: '#4FA3E0', size: 0.22, transparent: true, opacity: 0.85, depthWrite: false }));
    drops.frustumCulled = false; this.scene.add(drops);
    return { pumpLamp, sensLamp };
  }

  private buildDrone() {
    this.scene.add(this.drone); this.drone.add(this.dBody);
    this.mesh(new THREE.BoxGeometry(1.4, 0.36, 1.4), this.M('#FFFFFF', { roughness: 0.4 }), 0, 0, 0, this.dBody);
    this.mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), this.M(COLORS.gold, { roughness: 0.4 }), 0, 0.24, 0, this.dBody);
    [45, -45].forEach((a) => { const arm = this.mesh(new THREE.BoxGeometry(3, 0.1, 0.16), this.M('#2A2F2C'), 0, 0, 0, this.dBody); arm.rotation.y = THREE.MathUtils.degToRad(a); });
    ([[1.06, 1.06], [-1.06, 1.06], [1.06, -1.06], [-1.06, -1.06]] as const).forEach(([x, z]) => {
      this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 8), this.M('#2A2F2C'), x, 0.12, z, this.dBody);
      this.rotors.push(this.mesh(new THREE.BoxGeometry(1.3, 0.03, 0.12), this.M('#2A2F2C'), x, 0.27, z, this.dBody));
      this.mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.01, 24), new THREE.MeshBasicMaterial({ color: '#222', transparent: true, opacity: 0.12, depthWrite: false }), x, 0.27, z, this.dBody, false);
    });
    this.mesh(new THREE.SphereGeometry(0.2, 12, 10), this.M('#111', { roughness: 0.2 }), 0, -0.25, 0, this.dBody);
    const beamGeo = new THREE.ConeGeometry(2.3, 6, 32, 1, true); beamGeo.translate(0, -3, 0);
    const beamMat = new THREE.MeshBasicMaterial({ color: COLORS.gold, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(beamGeo, beamMat); this.drone.add(beam); beam.visible = false;
    const scanRing = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.3, 40), new THREE.MeshBasicMaterial({ color: COLORS.gold, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    scanRing.rotation.x = -Math.PI / 2; this.scene.add(scanRing); scanRing.visible = false;
    this.drone.position.set(0, 0.45, 14);
    return { beam, beamMat, scanRing };
  }

  private buildFarmer() {
    const f = this.farmer; f.scale.setScalar(1.25); this.scene.add(f);
    this.legL.position.set(-0.13, 0.85, 0); this.legR.position.set(0.13, 0.85, 0); f.add(this.legL, this.legR);
    const legGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.85, 8); legGeo.translate(0, -0.42, 0);
    this.mesh(legGeo, this.M('#3B2B22'), 0, 0, 0, this.legL); this.mesh(legGeo, this.M('#3B2B22'), 0, 0, 0, this.legR);
    this.mesh(new THREE.CylinderGeometry(0.27, 0.36, 0.95, 12), this.M('#D9822B'), 0, 1.3, 0, f);
    const armGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8); armGeo.translate(0, -0.35, 0);
    this.armL.position.set(-0.34, 1.7, 0); this.armR.position.set(0.34, 1.7, 0); f.add(this.armL, this.armR);
    this.mesh(armGeo, this.M('#D9822B'), 0, 0, 0, this.armL); this.mesh(armGeo, this.M('#D9822B'), 0, 0, 0, this.armR);
    this.mesh(new THREE.SphereGeometry(0.22, 14, 12), this.M('#6B4A33'), 0, 1.98, 0, f);
    this.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 20), this.M('#E3C47A'), 0, 2.14, 0, f);
    this.mesh(new THREE.ConeGeometry(0.26, 0.3, 16), this.M('#E3C47A'), 0, 2.3, 0, f);
    f.position.copy(this.HOME); f.rotation.y = Math.PI;
  }

  /* ------------------------------------------------------------ entrées (souris, tactile, clavier) */
  private bindInput() {
    const el = this.renderer!.domElement;
    const pd = () => { const [a, b] = [...this.pointers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    const on = <K extends keyof HTMLElementEventMap>(t: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(t, fn as EventListener, opts); this.cleanups.push(() => el.removeEventListener(t, fn as EventListener));
    };
    on('pointerdown', (e) => { this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture?.(e.pointerId); if (this.pointers.size === 2) this.pinch = pd(); });
    on('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId); if (!prev) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) { const d = pd(); if (this.pinch && d) this.cam.r = THREE.MathUtils.clamp((this.cam.r * this.pinch) / d, 14, 120); this.pinch = d; return; }
      this.nudgeCamera(-(e.clientX - prev.x) * 0.006, -(e.clientY - prev.y) * 0.005);
    });
    const up = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.pinch = 0; };
    on('pointerup', up); on('pointercancel', up);
    on('wheel', (e) => { e.preventDefault(); this.nudgeCamera(0, 0, 1 + e.deltaY * 0.001); }, { passive: false });
  }

  /* ------------------------------------------------------------ événements vers l'interface */
  private emit(e: SimEvent) { this.cb.onEvent(e, this.time); }
  private irrEvents(ev: IrrigationEvent[]) {
    for (const e of ev) {
      if (e.kind === 'pump_on' || e.kind === 'pump_off_high' || e.kind === 'pump_off_manual' || e.kind === 'pump_off_safety') this.setLamp(this.pumpLamp, e.kind === 'pump_on' ? '#2F9BE0' : COLORS.red);
      if (e.kind === 'sensor_alert') this.setLamp(this.sensLamp, COLORS.red);
      this.emit({ k: 'irrigation', e });
    }
  }
  private setLamp(m: THREE.Mesh, color: string) { const mat = m.material as THREE.MeshStandardMaterial; mat.color.set(color); mat.emissive.set(color); }
  private pushStats() { this.cb.onStats({ ...this.stats }); }
  private pushIrrigation() { this.cb.onIrrigation(this.irrigation.snapshot(), [...this.history]); }
  private updateGuideAvailable() { this.cb.onGuideAvailable(this.F.state === 'home' && this.plants.some((p) => p.flagged && !p.treated)); }

  /* ------------------------------------------------------------ drone */
  private dronePath() {
    const P = [new THREE.Vector3(0, 6, 14)];
    [-8, -4, 0, 4, 8].forEach((z, i) => { const a = i % 2 ? 25 : -25; P.push(new THREE.Vector3(a, 6, z), new THREE.Vector3(-a, 6, z)); });
    P.push(new THREE.Vector3(0, 6, 14), new THREE.Vector3(0, 0.45, 14));
    return P;
  }

  private detect(p: Plant) {
    this.D.pause = 1.0; p.flagged = true; this.stats.detected++;
    let conf = 68 + Math.random() * 28;
    this.cb.onStep(1, true); setTimeout(() => this.cb.onStep(1, false), 1600);
    setTimeout(() => { this.cb.onStep(2, true); setTimeout(() => this.cb.onStep(2, false), 1600); }, 500);
    if (conf < 78) { this.emit({ k: 'lowConfidence', conf: Math.round(conf) }); conf = Math.min(97, conf + 14); }
    p.conf = Math.round(conf); p.gps = formatGps(fakeGps(p.x, p.z));
    const pin = new THREE.Group(); pin.position.set(p.x, 0, p.z); this.scene.add(pin);
    const red = new THREE.MeshStandardMaterial({ color: COLORS.red, emissive: COLORS.red, emissiveIntensity: 0.5 });
    const sGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6); sGeo.translate(0, 1.6, 0);
    this.mesh(sGeo, red, 0, 0, 0, pin);
    const h = this.mesh(new THREE.SphereGeometry(0.34, 14, 12), red, 0, 3.4, 0, pin);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 32), new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; pin.add(ring);
    p.pin = { g: pin, h, ring };
    this.emit({ k: 'detected', crop: p.type, conf: p.conf, gps: p.gps });
    if (this.F.state === 'home') this.cb.onSpeak({ key: 'sim.say.anomaly', cancel: true });
    this.pushStats(); this.updateGuideAvailable();
  }

  private updateDrone(dt: number, rdt: number) {
    const D = this.D;
    this.rotors.forEach((r, i) => { r.rotation.y += rdt * (D.state === 'idle' ? 0 : 45) * (i % 2 ? 1 : -1); });
    if (D.state === 'idle') { this.beam.visible = this.scanRing.visible = false; return; }
    const pos = this.drone.position;
    if (D.pause > 0) { D.pause -= dt; this.beamMat.opacity = 0.5; } else {
      this.beamMat.opacity = 0.15;
      const tgt = D.path[D.i]!; const dir = new THREE.Vector3().subVectors(tgt, pos); const dist = dir.length();
      const sp = (Math.abs(dir.y) > 0.5 ? 3 : 6) * dt;
      if (dist <= sp) {
        pos.copy(tgt); D.i++;
        if (D.i >= D.path.length) {
          D.state = 'idle'; this.cb.onFlight('idle'); this.cb.onStep(0, false);
          this.emit({ k: 'landed', analyzed: this.stats.analyzed, toCheck: this.plants.filter((p) => p.flagged && !p.treated).length });
          return;
        }
      } else {
        pos.addScaledVector(dir, sp / dist);
        if (Math.abs(dir.x) + Math.abs(dir.z) > 0.1) { const ty = Math.atan2(dir.x, dir.z); let d = ty - D.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); D.yaw += d * Math.min(1, rdt * 4); }
      }
    }
    this.drone.rotation.y = D.yaw; this.dBody.rotation.x = D.pause > 0 ? 0 : 0.12;
    const scanning = pos.y > 5 && Math.abs(pos.x) <= 25.5 && pos.z < 10;
    this.beam.visible = this.scanRing.visible = scanning;
    if (scanning) {
      this.scanRing.position.set(pos.x, 0.15, pos.z);
      let changed = false;
      for (const p of this.plants) {
        if (p.scanned) continue;
        const dx = p.x - pos.x, dz = p.z - pos.z;
        if (dx * dx + dz * dz < 5.3) { p.scanned = true; this.stats.analyzed++; changed = true; if (p.sick && !p.flagged) this.detect(p); }
      }
      if (changed) this.pushStats();
    }
  }

  /* ------------------------------------------------------------ cultivateur */
  private cleanPath(pts: THREE.Vector3[]) { const out = [pts[0]!]; for (let i = 1; i < pts.length; i++) if (pts[i]!.distanceTo(out[out.length - 1]!) > 0.3) out.push(pts[i]!); return out; }
  private remaining() { let d = 0, prev = this.farmer.position; for (let i = this.F.seg; i < this.F.path.length; i++) { d += prev.distanceTo(this.F.path[i]!); prev = this.F.path[i]!; } return d; }

  private startSegment() {
    const F = this.F; const a = this.farmer.position, b = F.path[F.seg]!;
    const d = new THREE.Vector2(b.x - a.x, b.z - a.z); const len = d.length(); d.normalize();
    const turn = turnFor({ x: F.heading.x, y: F.heading.y }, { x: d.x, y: d.y });
    const enter = F.seg === F.path.length - 1 && F.mode === 'go';
    F.heading.copy(d);
    if (F.mode === 'go') {
      this.cb.onSpeak({ key: `sim.say.${enter ? 'turnEnter' : 'turn'}.${turn}`, params: { m: metres(len) }, remaining: metres(this.remaining()) });
      this.cb.onStep(3, true);
    }
  }

  private arrive() {
    const F = this.F;
    if (F.mode === 'go') {
      F.state = 'arrived'; this.cb.onFarmer('arrived'); const p = F.target!;
      const side = sideOf(p.x, this.farmer.position.x);
      this.cb.onSpeak({ key: side === 'left' ? 'sim.say.arrivedLeft' : 'sim.say.arrivedRight' });
      this.emit({ k: 'arrived' }); this.cb.onStep(3, false);
      this.cb.onObservation({ crop: p.type, conf: p.conf, gps: p.gps });
    } else {
      F.state = 'home'; this.cb.onFarmer('home'); F.heading.set(0, -1); this.farmer.rotation.y = Math.PI; this.updateGuideAvailable();
    }
  }

  private updateFarmer(dt: number) {
    const F = this.F;
    if (F.state !== 'walk') { this.legL.rotation.x = this.legR.rotation.x = this.armL.rotation.x = this.armR.rotation.x = 0; return; }
    const tgt = F.path[F.seg]!, pos = this.farmer.position; const dx = tgt.x - pos.x, dz = tgt.z - pos.z, dist = Math.hypot(dx, dz); const sp = 1.8 * dt;
    if (dist <= sp) { pos.set(tgt.x, 0, tgt.z); F.seg++; if (F.seg >= F.path.length) { this.arrive(); return; } this.startSegment(); } else {
      pos.x += (dx / dist) * sp; pos.z += (dz / dist) * sp;
      const ty = Math.atan2(dx, dz); let d = ty - this.farmer.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.farmer.rotation.y += d * Math.min(1, dt * 8);
    }
    F.phase += dt * 9; const s = Math.sin(F.phase) * 0.6;
    this.legL.rotation.x = s; this.legR.rotation.x = -s; this.armL.rotation.x = -s * 0.7; this.armR.rotation.x = s * 0.7;
    if (F.mode === 'go') {
      const r = metres(this.remaining()); this.cb.onDistance(r);
      if (r <= 4 && !F.almost) { F.almost = true; this.cb.onSpeak({ key: 'sim.say.almost', remaining: r }); }
    }
  }

  /* ------------------------------------------------------------ arrosage */
  private updateIrrigation(dt: number) {
    this.irrEvents(this.irrigation.step(dt));
    const s = this.irrigation.snapshot();
    this.stats.water = s.litres;
    this.soilMat.color.copy(this.DRY).lerp(this.WET, (s.moisture - IRRIGATION.MIN) / (IRRIGATION.MAX - IRRIGATION.MIN));
    this.histTimer += dt;
    if (this.histTimer > 0.4) {
      this.histTimer = 0; this.history.push({ moisture: s.moisture, pump: s.pump }); if (this.history.length > 120) this.history.shift();
      this.pushIrrigation(); this.pushStats();
    }
    return s.pump;
  }

  private updateDrops(dt: number, pumping: boolean) {
    const { pPos, pVel, NP } = this;
    for (let i = 0; i < NP; i++) {
      const k = i * 3;
      if (pPos[k + 1]! < 0) {
        if (pumping && Math.random() < 0.25) {
          const hd = this.heads[i % this.heads.length]!, a = Math.random() * Math.PI * 2, s = 1.8 + Math.random() * 3.2;
          pPos[k] = hd.x; pPos[k + 1] = 1.35; pPos[k + 2] = hd.z; pVel[k] = Math.cos(a) * s; pVel[k + 1] = 3.2 + Math.random() * 2.6; pVel[k + 2] = Math.sin(a) * s;
        } else { pPos[k + 1] = -50; pVel[k] = pVel[k + 1] = pVel[k + 2] = 0; }
        continue;
      }
      pVel[k + 1]! -= 9.8 * dt; pPos[k]! += pVel[k]! * dt; pPos[k + 1]! += pVel[k + 1]! * dt; pPos[k + 2]! += pVel[k + 2]! * dt;
    }
    (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateCamera(rdt: number) {
    const want = this.camMode === 'drone' ? new THREE.Vector3(this.drone.position.x, this.drone.position.y * 0.5, this.drone.position.z)
      : this.camMode === 'farmer' ? this.farmer.position.clone().setY(1) : new THREE.Vector3(0, 0, 1);
    const { cam } = this; cam.target.lerp(want, Math.min(1, rdt * 3));
    const sp = Math.sin(cam.phi);
    this.camera.position.set(cam.target.x + cam.r * sp * Math.sin(cam.theta), cam.target.y + cam.r * Math.cos(cam.phi), cam.target.z + cam.r * sp * Math.cos(cam.theta));
    this.camera.lookAt(cam.target);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const rdt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const dt = rdt * this.speed; this.time += dt;
    this.updateDrone(dt, rdt); this.updateFarmer(dt);
    const pumping = this.updateIrrigation(dt); this.updateDrops(dt, pumping);
    for (const p of this.plants) {
      if (!p.pin) continue;
      p.pin.h.position.y = 3.4 + Math.sin(now * 0.004) * 0.25;
      const k = (now * 0.0015) % 1, s = 1 + k * 0.8; p.pin.ring.scale.set(s, s, s); (p.pin.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
    this.updateCamera(rdt); this.renderer!.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };
}
