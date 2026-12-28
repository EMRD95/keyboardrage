// Original KeyboardRage cabinet. Browser module URLs, no legacy physics import.
// @ts-ignore served by the local application
import * as THREE from '/node_modules/three/build/three.module.js';
import type { MachineCounters, MachineFeedback } from './pusher-machine.js';
import { NativePusherRuntime } from './pusher-native-runtime.js';
import type { NativeBody, NativeSnapshot } from './pusher-native-runtime.js';

type Batch = { mesh: any; detail: any; count: number; offset: number };
const CAPACITY = 1024;
const EMPTY_COUNTERS: MachineCounters = { wallet: 0, cleanProgress: 0, silverProgress: 0, goldProgress: 0, queuedDrops: 0, totalCollected: 0 };
const PALETTE = [0xba873d, 0xc9e6eb, 0xffd36a, 0xfa5374, 0x58ddb0, 0x638eff, 0xff6b35, 0xa278ff, 0x38d7e7];

/** A passive full-screen background: the existing game owns input, time and UI. */
export class PusherMachine {
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 80);
    private readonly renderer: any;
    private readonly resources = new Set<any>();
    private readonly batches: Batch[] = [];
    private readonly dummy = new THREE.Object3D();
    private readonly matrix = new THREE.Matrix4();
    private readonly offsetMatrix = new THREE.Matrix4();
    private readonly lowerFace: any;
    private readonly upperFace: any;
    private readonly claw = new THREE.Group();
    private readonly fingers: any[] = [];
    private readonly clawCable: any;
    private readonly wheel = new THREE.Group();
    private readonly vaultLeft: any;
    private readonly vaultRight: any;
    private readonly shieldLeft: any;
    private readonly shieldRight: any;
    private readonly trail: any[] = [];
    private readonly safeLamps: any[] = [];
    private readonly slotMaps: any[] = [];
    private readonly slotPanels: any[] = [];
    private readonly slotValues = [-1, -1, -1];
    private readonly loading: Promise<void>;
    private native?: NativePusherRuntime;
    private disposed = false;
    private failed = false;
    private readonly motionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    private reducedMotion = this.motionQuery?.matches ?? false;
    private readonly onMotion = (event: MediaQueryListEvent) => { this.reducedMotion = event.matches; this.resetEffects(); };
    private counters: MachineCounters = { ...EMPTY_COUNTERS };
    private counterKey = '';
    private displayMap: any;
    private stateMap: any;
    private stateText = 'PHYSX / LOADING';
    private feedbackTime = 0;
    private feedbackKind: MachineFeedback | null = null;
    private snapshotKey = '';
    private lastSnapshot?: NativeSnapshot;

    constructor(private host: HTMLElement, onCollect: (count: number) => void) {
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.75));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.35;
        const canvas = this.renderer.domElement;
        canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'KeyboardRage circuit cabinet; PhysX is loading');
        this.host.appendChild(canvas);
        this.motionQuery?.addEventListener('change', this.onMotion);
        this.scene.add(new THREE.HemisphereLight(0xc8eaff, 0x242039, 3.2));
        const key = new THREE.DirectionalLight(0xffe0a5, 4.5); key.position.set(-4, 9, 7); this.scene.add(key);
        const rim = new THREE.DirectionalLight(0x57c9ff, 2.5); rim.position.set(4, 4, -5); this.scene.add(rim);
        this.camera.position.set(0, 8.7, 14.8); this.camera.lookAt(0, 1.1, -.1);

        const dark = this.material(0x111b2a, .55, .38);
        const deck = this.material(0x304354, .7, .4);
        const chrome = this.material(0xa5bac4, .85, .24);
        const cyan = this.material(0x3cd9df, .45, .27, 0x0a636c);
        const pink = this.material(0xfb4d85, .35, .35, 0x761c43);
        // A split ergonomic-keyboard chassis, not an arcade cabinet silhouette.
        // The open negative-space spine deliberately leaves the word lane quiet.
        this.box([6.55, .28, 7.1], [0, -.51, -.02], dark);
        this.box([5.7, .26, 6.51], [0, -.13, -.105], deck);
        this.box([5.7, .16, 4.71], [0, .57, -1.005], deck);
        this.lowerFace = this.box([5.6, .46, .24], [0, .23, -.12], chrome);
        this.upperFace = this.box([5.6, .54, .2], [0, .92, -1.65], chrome);
        // Inlays sit on front faces, never masquerade as extra collision decks.
        this.box([5.35, .035, .012], [0, .1, .126], cyan, this.lowerFace, true);
        this.box([5.35, .035, .012], [0, .13, .106], pink, this.upperFace, true);
        this.box([6.1, 1.4, .24], [0, .65, -3.48], dark);
        for (const side of [-1, 1]) {
            this.box([.24, 1, 3.3], [side * 2.98, .95, -1.85], dark);
            // Three staggered key modules form each cheek; no enclosing glass wall.
            for (let i = 0; i < 3; i++) {
                const cheek = this.box([.38, .38 + i * .12, 1.65], [side * 3.08, -.1 + i * .17, 2.05 - i * 1.8], dark);
                cheek.rotation.z = -side * .12;
                this.box([.06, .045, 1.35], [side * 3.28, .15 + i * .3, 2.05 - i * 1.8], i % 2 ? pink : cyan);
            }
            // Exposed back-plane risers with a split bridge around the center lane.
            this.box([.2, 4.35, .22], [side * 3.03, 2.15, -3.34], chrome);
            this.box([2.65, .18, .28], [side * 1.7, 4.4, -3.3], dark);
            for (let i = 0; i < 7; i++) {
                const lamp = this.box([.12, .035, .16], [side * 2.77, .034, 2.95 - i * .34], this.material(0x243b48, .2, .5, 0x12323b));
                this.trail.push(lamp);
            }
        }
        // Visible payout throat: the physical collection line is z=3.15.
        this.box([5.7, .2, .35], [0, -.37, 3.28], this.material(0x030b13, .1, .8));
        this.box([6.3, 1.08, .36], [0, -.99, 3.36], dark);
        this.displayMap = this.canvasMap(1536, 256);
        this.panel(this.displayMap, 6.05, 1.05, [0, -1.0, 3.55]);
        this.stateMap = this.canvasMap(1024, 96);
        this.panel(this.stateMap, 5.5, .20, [0, -.28, 3.60]);

        // LEFT: physical 3x3 prize bay and an overhead three-finger gantry.
        this.box([2.3, .2, 1.5], [-1.55, 2.05, -2.5], dark);
        const bayGlass = new THREE.MeshPhysicalMaterial({ color: 0x67cfd6, transparent: true, opacity: .14, roughness: .3, depthWrite: false });
        this.resources.add(bayGlass);
        this.box([.16, .5, 1.64], [-2.78, 2.3, -2.5], bayGlass);
        this.box([.16, .5, 1.64], [-.32, 2.3, -2.5], bayGlass);
        this.box([2.6, .5, .16], [-1.55, 2.3, -3.32], bayGlass);
        this.box([2.6, .5, .16], [-1.55, 2.3, -1.68], bayGlass);
        this.box([2.42, .05, .05], [-1.55, 2.18, -1.74], cyan);
        this.label('01 / CLAW CACHE', [-1.55, 4.12, -3.15], 2.35, .3, '#8df8eb');
        this.box([2.45, .09, .09], [-1.55, 4.04, -2.5], chrome);
        this.scene.add(this.claw);
        this.box([.36, .2, .36], [0, 0, 0], cyan, this.claw, true);
        for (let i = 0; i < 3; i++) {
            const hinge = new THREE.Group(); hinge.rotation.y = i * Math.PI * 2 / 3;
            const finger = new THREE.Group(); hinge.add(finger); this.claw.add(hinge);
            this.box([.065, .4, .075], [.2, -.2, 0], chrome, finger, true);
            this.box([.16, .065, .075], [.15, -.4, 0], chrome, finger, true);
            this.fingers.push(finger);
        }
        this.claw.position.set(-1.55, 4, -2.5);
        this.clawCable = this.box([.026, .1, .026], [-1.55, 4.05, -2.5], chrome);

        // RIGHT: vertical detented circuit rotor; angle comes ONLY from native state.
        this.wheel.position.set(1.6, 3.25, -2.65); this.scene.add(this.wheel);
        const rotor = this.mesh(this.geometry(new THREE.CylinderGeometry(.95, .95, .12, 48)), dark, this.wheel);
        rotor.rotation.x = Math.PI / 2;
        const sectorLabels = ['2','3','4','6','8','12','3','5','SH','4','OC','8','15','3','AU','6'];
        for (let i = 0; i < 16; i++) {
            const angle = (i + .5) * Math.PI / 8;
            const tooth = this.box([.22, .25, .08], [Math.sin(angle) * .77, Math.cos(angle) * .77, .09], this.material(PALETTE[i % 3], .65, .3), this.wheel, true);
            tooth.rotation.z = -angle;
            const map = this.canvasMap(128, 128), ctx = map.image.getContext('2d')!;
            ctx.fillStyle = '#0b1524'; ctx.fillRect(0, 0, 128, 128); ctx.fillStyle = '#fff0b2';
            ctx.font = '800 66px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(sectorLabels[i], 64, 68, 122); map.needsUpdate = true;
            const labelMaterial = new THREE.MeshBasicMaterial({ map, toneMapped: false }); this.resources.add(labelMaterial);
            const label = this.mesh(this.geometry(new THREE.PlaneGeometry(.21, .19)), labelMaterial, this.wheel);
            label.position.set(Math.sin(angle) * .77, Math.cos(angle) * .77, .14); label.rotation.z = -angle;
        }
        this.box([.25, .25, .2], [0, 0, .15], chrome, this.wheel, true).rotation.z = Math.PI / 4;
        const pointer = this.box([.15, .22, .13], [1.6, 4.24, -2.52], pink); pointer.rotation.z = Math.PI / 4;
        this.label('02 / ROTOR', [1.6, 4.46, -3.14], 2.2, .3, '#ffd984');

        // The three physical-state slot windows nest under the rotor.
        for (let i = 0; i < 3; i++) {
            this.box([.55, .49, .18], [.97 + i * .63, 1.9, -2.02], dark);
            const map = this.canvasMap(128, 128); this.slotMaps.push(map);
            this.slotPanels.push(this.panel(map, .46, .43, [.97 + i * .63, 1.91, -1.92]));
        }
        // RGB vault and door leaves, beside rather than over the falling-word lane.
        this.box([1.85, .63, .38], [1.62, 1.31, -2.62], dark);
        const vaultInside = this.material(0x161d2a, .7, .25, 0x12212d);
        this.box([1.65, .48, .15], [1.62, 1.31, -2.39], vaultInside);
        this.vaultLeft = this.box([.8, .5, .12], [1.2, 1.31, -2.27], chrome);
        this.vaultRight = this.box([.8, .5, .12], [2.04, 1.31, -2.27], chrome);
        for (let i = 0; i < 3; i++) this.safeLamps.push(this.box([.28, .065, .06], [1.2 + i * .42, 1.7, -2.32], this.material(PALETTE[3 + i], .2, .3)));
        this.label('RGB VAULT', [1.62, .94, -2.26], 1.8, .23, '#bdcad4');
        this.shieldLeft = this.box([.2, 1.4, 1.8], [-2.97, -1.8, 2.25], cyan);
        this.shieldRight = this.box([.2, 1.4, 1.8], [2.97, -1.8, 2.25], cyan);
        this.buildTokens();
        this.drawCounters(); this.drawStatus(); this.resize();
        this.loading = NativePusherRuntime.create((count: number) => {
            if (this.disposed) return;
            this.feedback('collect'); onCollect(count);
        }).then((runtime: NativePusherRuntime) => {
            if (this.disposed) { runtime.dispose(); return; }
            this.native = runtime;
            this.stateText = 'PHYSX / READY';
            canvas.setAttribute('aria-label', 'KeyboardRage native PhysX coin pusher with claw, rotor, slots and RGB vault');
            this.sync(runtime.snapshot(), runtime.bodies()); this.drawStatus(); this.render();
        }).catch((error: unknown) => {
            this.native?.dispose(); this.native = undefined;
            if (!this.disposed) {
                this.failed = true; this.stateText = 'PHYSX UNAVAILABLE / RETRY THEME';
                canvas.setAttribute('aria-label', 'PhysX cabinet failed to load. No simulation or credits consumed.');
                this.drawStatus(); this.render();
            }
            throw error;
        });
        // ready() still rejects; this observer merely prevents an unhandled rejection
        // when a theme exits before its caller awaits loading.
        void this.loading.catch(() => {});
    }

    ready(): Promise<void> { return this.loading; }
    private geometry(geometry: any): any { this.resources.add(geometry); return geometry; }
    private material(color: number, metalness = .3, roughness = .4, emissive = 0): any {
        const material = new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity: .7 });
        this.resources.add(material); return material;
    }
    private mesh(geometry: any, material: any, parent: any = this.scene): any {
        const mesh = new THREE.Mesh(geometry, material); parent.add(mesh); return mesh;
    }
    private box(size: number[], position: number[], material: any, parent: any = this.scene, local = false): any {
        const mesh = this.mesh(this.geometry(new THREE.BoxGeometry(...size)), material, parent);
        mesh.position.set(...position); return mesh;
    }
    private canvasMap(width: number, height: number): any {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy()); this.resources.add(map); return map;
    }
    private panel(map: any, width: number, height: number, position: number[]): any {
        const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false }); this.resources.add(mat);
        const mesh = this.mesh(this.geometry(new THREE.PlaneGeometry(width, height)), mat);
        mesh.position.set(...position); return mesh;
    }
    private label(text: string, position: number[], width: number, height: number, color: string): void {
        const map = this.canvasMap(768, 96), ctx = map.image.getContext('2d')!;
        ctx.fillStyle = '#101b29'; ctx.fillRect(0, 0, 768, 96);
        ctx.font = '700 48px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
        ctx.fillText(text, 384, 50, 730); map.needsUpdate = true; this.panel(map, width, height, position);
    }
    private buildTokens(): void {
        // All visual children use the exact rigid-body pose. Coins are Y cylinders.
        const coin = this.geometry(new THREE.CylinderGeometry(.235, .235, .075, 24));
        const ring = this.geometry(new THREE.TorusGeometry(.163, .014, 5, 20)); ring.rotateX(Math.PI / 2);
        const cap = this.geometry(new THREE.BoxGeometry(.32, .2, .32));
        const capTop = this.geometry(new THREE.BoxGeometry(.27, .014, .27));
        const bomb = this.geometry(new THREE.CylinderGeometry(.27, .27, .13, 20));
        const tower = this.geometry(new THREE.BoxGeometry(.36, .26, .36));
        const shield = this.geometry(new THREE.BoxGeometry(.36, .26, .36));
        for (let kind = 0; kind < 9; kind++) {
            const geometry = kind < 3 ? coin : kind < 6 ? cap : kind === 6 ? bomb : kind === 7 ? tower : shield;
            const material = this.material(PALETTE[kind], kind < 3 ? .8 : .4, .3);
            const detailMaterial = this.material(kind < 3 ? 0xfff0bc : 0x101d31, .6, .28);
            if (kind >= 3) {
                const map = this.canvasMap(128, 128), ctx = map.image.getContext('2d')!;
                ctx.fillStyle = '#b7d3dc'; ctx.fillRect(0, 0, 128, 128);
                ctx.strokeStyle = '#233646'; ctx.lineWidth = 7; ctx.strokeRect(9, 9, 110, 110);
                ctx.fillStyle = '#102132'; ctx.font = '900 38px Inter, Arial, sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(['ESC', 'CTRL', 'ENT', 'OC!', '|||', '<>'][kind - 3], 64, 66, 112);
                map.needsUpdate = true; detailMaterial.map = map; detailMaterial.color.setHex(0xffffff);
            }
            const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
            const detail = new THREE.InstancedMesh(kind < 3 ? ring : capTop, detailMaterial, CAPACITY);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = detail.count = 0; mesh.frustumCulled = detail.frustumCulled = false;
            this.scene.add(mesh, detail); this.resources.add(mesh); this.resources.add(detail);
            this.batches.push({ mesh, detail, count: 0, offset: kind < 3 ? .043 : kind < 6 ? .106 : kind === 6 ? .071 : .136 });
        }
    }
    private sync(snapshot: NativeSnapshot, bodies: NativeBody[]): void {
        this.lastSnapshot = snapshot;
        this.lowerFace.position.z = snapshot.pusherZ + 1.63;
        this.upperFace.position.z = snapshot.pusherZ + .10;
        for (const batch of this.batches) batch.count = 0;
        for (const body of bodies) {
            const batch = this.batches[body.kind];
            if (!batch || batch.count >= CAPACITY) continue;
            this.dummy.position.set(...body.position); this.dummy.quaternion.set(...body.rotation);
            this.dummy.scale.set(1, 1, 1); this.dummy.updateMatrix();
            batch.mesh.setMatrixAt(batch.count, this.dummy.matrix);
            this.offsetMatrix.makeTranslation(0, batch.offset, 0);
            this.matrix.multiplyMatrices(this.dummy.matrix, this.offsetMatrix);
            batch.detail.setMatrixAt(batch.count, this.matrix); batch.count++;
        }
        for (const batch of this.batches) {
            batch.mesh.count = batch.detail.count = batch.count;
            batch.mesh.instanceMatrix.needsUpdate = batch.detail.instanceMatrix.needsUpdate = true;
        }
        this.claw.position.set(snapshot.clawX, snapshot.clawY, snapshot.clawZ);
        this.clawCable.position.set(snapshot.clawX, (4.05 + snapshot.clawY) / 2, snapshot.clawZ);
        this.clawCable.scale.y = Math.max(.05, 4.05 - snapshot.clawY) / .1;
        for (const finger of this.fingers) finger.rotation.z = -.65 * (1 - Math.max(0, Math.min(1, snapshot.clawGrip)));
        this.wheel.rotation.z = snapshot.wheelAngle;
        const opening = Math.max(0, Math.min(1, snapshot.vaultOpen));
        this.vaultLeft.position.x = 1.2 - opening * .68;
        this.vaultRight.position.x = 2.04 + opening * .68;
        this.shieldLeft.position.y = this.shieldRight.position.y = snapshot.barrier > 0 ? .60 : -1.8;
        this.shieldLeft.visible = this.shieldRight.visible = snapshot.barrier > 0;
        for (let i = 0; i < this.safeLamps.length; i++) {
            const enabled = Boolean(snapshot.safeMask & (1 << i));
            this.safeLamps[i].material.emissive.setHex(enabled ? PALETTE[3 + i] : 0);
        }
        for (let i = 0; i < this.trail.length; i++) {
            const lit = (i % 7) < Math.max(0, Math.min(7, snapshot.snake));
            this.trail[i].material.emissive.setHex(lit ? 0xa2dbe5 : 0x08212b);
            this.trail[i].material.color.setHex(lit ? 0xd3f7ff : 0x243b48);
        }
        [snapshot.slotA, snapshot.slotB, snapshot.slotC].forEach((value, i) => {
            // Native remaining slot time drives the shutter, never invented outcomes.
            this.slotPanels[i].scale.y = snapshot.slotPhase > 0 && !this.reducedMotion ? .88 + .12 * Math.cos(snapshot.slotPhase * 24 + i) : 1;
            if (this.slotValues[i] === value) return;
            this.slotValues[i] = value;
            const map = this.slotMaps[i], ctx = map.image.getContext('2d')!;
            ctx.fillStyle = '#07101e'; ctx.fillRect(0, 0, 128, 128);
            const names = ['R', 'G', 'B', '7', '!', 'KR'];
            ctx.fillStyle = ['#ff7292', '#77efb7', '#8bb3ff', '#ffdc7c', '#ff9b67', '#ccadff'][((value % 6) + 6) % 6];
            ctx.font = '800 72px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(names[((value % 6) + 6) % 6], 64, 68); map.needsUpdate = true;
        });
        const key = [snapshot.clawPhase, snapshot.wheelPhase, snapshot.slotPhase > 0 ? 1 : 0, snapshot.clawQueued, snapshot.spinQueued, snapshot.coinPending, snapshot.bonus, snapshot.towerPending, snapshot.skillStop > 0 ? 1 : 0, snapshot.tiltCooldown > 0 ? 1 : 0].join(':');
        if (key !== this.snapshotKey) {
            this.snapshotKey = key;
            this.stateText = snapshot.clawPhase ? 'CLAW / ACTIVE' : snapshot.wheelPhase ? 'ROTOR / ACTIVE' : snapshot.slotPhase > 0 ? 'SLOTS / ACTIVE' : snapshot.skillStop > 0 ? 'CLUTCH / ACTIVE' : snapshot.tiltCooldown > 0 ? 'TILT / RECOVERY' : 'PHYSX / READY';
            this.drawStatus();
        }
    }
    setCounters(state: MachineCounters): void {
        if (this.disposed) return;
        const key = [state.wallet, state.cleanProgress, state.silverProgress, state.goldProgress, state.queuedDrops, state.totalCollected].join(':');
        if (key === this.counterKey) return;
        this.counterKey = key; this.counters = { ...state }; this.drawCounters();
    }
    private drawCounters(): void {
        const ctx = this.displayMap.image.getContext('2d')!, c = this.counters;
        ctx.fillStyle = '#081421'; ctx.fillRect(0, 0, 1536, 256);
        const entries = [['NORMAL', c.cleanProgress, '#8ce9df', 'COIN'], ['SILVER', c.silverProgress, '#d1edff', 'CLAW'], ['GOLD', c.goldProgress, '#ffdb83', 'SPIN']];
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        entries.forEach(([name, value, color, mechanism], i) => {
            const x = 256 + i * 512;
            ctx.fillStyle = String(color); ctx.font = '700 62px Inter, Arial, sans-serif'; ctx.fillText(String(name), x, 36);
            ctx.font = '800 62px Inter, Arial, sans-serif'; ctx.fillText(`${Math.max(0, Math.min(3, Number(value)))} / 3`, x, 101);
            ctx.font = '700 44px Inter, Arial, sans-serif'; ctx.fillText(String(mechanism), x, 157);
            for (let j = 0; j < 3; j++) { ctx.fillStyle = j < Number(value) ? String(color) : '#243544'; ctx.fillRect(x - 144 + j * 100, 186, 88, 7); }
        });
        ctx.fillStyle = '#c5d4de'; ctx.font = '600 44px Inter, Arial, sans-serif';
        ctx.fillText(`RESERVE ${c.wallet}   /   FEED ${c.queuedDrops}   /   RETURN ${c.totalCollected}`, 768, 231, 1460);
        this.displayMap.needsUpdate = true;
    }
    private drawStatus(): void {
        const ctx = this.stateMap.image.getContext('2d')!;
        ctx.fillStyle = '#101a29'; ctx.fillRect(0, 0, 1024, 96);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '600 36px Inter, Arial, sans-serif';
        ctx.fillStyle = this.failed ? '#ff9b9b' : '#92cfdd';
        const s = this.lastSnapshot;
        const queues = s ? `  C${s.clawQueued} R${s.spinQueued} +${s.coinPending}${s.towerPending ? ' CACHE ' + s.towerPending : ''}` : '';
        const feedback = this.feedbackTime > 0 ? ` / ${this.feedbackKind === 'silver' ? 'SILVER CLEAN' : this.feedbackKind === 'gold' ? 'GOLD CLEAN' : this.feedbackKind === 'collect' ? 'PHYSICAL RETURN' : 'CLEAN'}` : '';
        ctx.fillText('KEYBOARDRAGE / ' + this.stateText + queues + feedback, 512, 50, 1000); this.stateMap.needsUpdate = true;
    }
    feedback(event: MachineFeedback): void {
        if (this.disposed || this.failed) return;
        this.feedbackKind = event; this.feedbackTime = this.reducedMotion ? .35 : .8;
        this.drawStatus();
    }
    resetEffects(): void {
        this.feedbackTime = 0; this.feedbackKind = null;
        if (!this.disposed) this.drawStatus();
    }
    dropCoin(free = false): boolean { return !this.disposed && (this.native?.dropCoin(free) ?? false); }
    triggerClaw(): boolean { return !this.disposed && (this.native?.triggerClaw() ?? false); }
    triggerSpin(): boolean { return !this.disposed && (this.native?.triggerSpin() ?? false); }
    triggerTilt(): boolean { return !this.disposed && (this.native?.tryTilt() ?? false); }
    triggerSkillStop(): boolean { return !this.disposed && (this.native?.trySkillStop() ?? false); }
    update(seconds: number): void {
        if (this.disposed || !Number.isFinite(seconds) || seconds <= 0) return;
        const dt = Math.min(.1, seconds);
        if (this.native) { this.native.update(dt); this.sync(this.native.snapshot(), this.native.bodies()); }
        if (this.feedbackTime > 0) {
            this.feedbackTime = Math.max(0, this.feedbackTime - dt);
            if (!this.feedbackTime) this.drawStatus();
        }
        this.render();
    }
    resize(): void {
        if (this.disposed) return;
        const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
        this.renderer.setSize(width, height, false);
        this.camera.updateMatrixWorld(true);
        // Fit all cabinet corners in camera space, including foreground fascia and
        // claw crown, in both aspect ratios. No portrait clipping or CSS scaling.
        const inverse = this.camera.matrixWorldInverse;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const x of [-3.5, 3.5]) for (const y of [-1.6, 4.65]) for (const z of [-3.7, 3.7]) {
            const corner = new THREE.Vector3(x, y, z).applyMatrix4(inverse);
            minX = Math.min(minX, corner.x); maxX = Math.max(maxX, corner.x);
            minY = Math.min(minY, corner.y); maxY = Math.max(maxY, corner.y);
        }
        const aspect = width / height, centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
        const halfHeight = Math.max((maxY - minY) / 2, (maxX - minX) / (2 * aspect)) * 1.04;
        this.camera.left = centerX - halfHeight * aspect; this.camera.right = centerX + halfHeight * aspect;
        this.camera.top = centerY + halfHeight; this.camera.bottom = centerY - halfHeight;
        this.camera.updateProjectionMatrix(); this.render();
    }
    private render(): void { if (!this.disposed) this.renderer.render(this.scene, this.camera); }
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true; this.native?.dispose(); this.native = undefined;
        this.motionQuery?.removeEventListener('change', this.onMotion);
        for (const resource of this.resources) resource.dispose();
        this.resources.clear(); this.scene.clear();
        this.renderer.dispose(); this.renderer.domElement.remove();
    }
}
