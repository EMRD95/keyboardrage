// Served directly by the local server; these are browser module URLs.
// @ts-ignore browser module URL
import * as THREE from '/node_modules/three/build/three.module.js';
// @ts-ignore browser module URL
import * as CANNON from '/node_modules/cannon-es/dist/cannon-es.js';

export const COIN_LIMIT = 160;
export const COIN_RADIUS = .235;
export const COIN_THICKNESS = .075;
// One source of truth for both collision support and the visible cabinet.
export const PUSHER_LAYOUT = {
    lowerDeck: { half: [2.85, .13, 3.255], position: [0, -.13, -.105] },
    upperDeck: { half: [2.85, .08, 2.355], position: [0, .57, -1.005] },
    lowerFace: { half: [2.8, .23, .12], offset: [0, 0, 1.63] },
    upperFace: { half: [2.8, .27, .1], offset: [0, .69, .35] },
    motorY: .23
};
export type PusherStats = { coins: number; collected: number; lost: number };
export type MachineCounters = { wallet: number; cleanProgress: number; silverProgress: number; goldProgress: number; queuedDrops: number; totalCollected: number };
export type MachineFeedback = 'word' | 'bonus' | 'collect' | 'mint' | 'silver' | 'gold';
type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; age: number };
type Coin = { body: any; exit?: 'front' | 'side' };

// Cannon 0.20 keeps both e and -e in uniqueEdges. Their SAT cross
// products are the same unoriented axis: remove only those duplicates,
// not hull vertices/faces, to avoid ~4x redundant edge-pair projections.
function deduplicateHullEdges(hull: any): void {
    hull.uniqueEdges = hull.uniqueEdges.filter((edge: any, i: number, edges: any[]) =>
        !edges.slice(0, i).some(other => Math.abs(edge.dot(other)) > 1 - 1e-10));
}

/** The renderer has no say in payouts: this owns the real rigid bodies. */
export class PusherPhysics {
    readonly world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    readonly coins: Coin[] = [];
    readonly pusher: any;
    private coinMaterial = new CANNON.Material('brass');
    private deckMaterial = new CANNON.Material('deck');
    private cylinder = new CANNON.Cylinder(COIN_RADIUS, COIN_RADIUS, COIN_THICKNESS, 16);
    private collected = 0;
    private lost = 0;
    constructor(private onCollect: (count: number) => void, private onLost: (count: number) => void = () => {}) {
        deduplicateHullEdges(this.cylinder);
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.solver.iterations = 10;
        this.world.allowSleep = true;
        // Wake only bodies actually meeting another moving body. Slow pressure
        // must propagate into a resting pile, without waking the whole cabinet.
        this.world.addEventListener('beginContact', ({ bodyA: a, bodyB: b }: any) => {
            if (a.type === CANNON.Body.STATIC || b.type === CANNON.Body.STATIC) return;
            if (a.type === CANNON.Body.DYNAMIC) a.wakeUp();
            if (b.type === CANNON.Body.DYNAMIC) b.wakeUp();
        });
        this.world.addContactMaterial(new CANNON.ContactMaterial(this.coinMaterial, this.deckMaterial, { friction: .08, restitution: .02 }));
        this.world.addContactMaterial(new CANNON.ContactMaterial(this.coinMaterial, this.coinMaterial, { friction: .08, restitution: .05 }));
        // Both shelves are stationary and have exactly the same contact material.
        // Only the two vertical pushing faces move; there is no conveyor floor.
        this.box(PUSHER_LAYOUT.lowerDeck.half, PUSHER_LAYOUT.lowerDeck.position);
        this.box(PUSHER_LAYOUT.upperDeck.half, PUSHER_LAYOUT.upperDeck.position);
        this.box([3.05, .7, .12], [0, .65, -3.48]);
        this.box([.12, .5, 1.65], [-2.98, .95, -1.85]);
        this.box([.12, .5, 1.65], [2.98, .95, -1.85]);
        this.pusher = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0, material: this.deckMaterial });
        this.pusher.position.set(0, PUSHER_LAYOUT.motorY, -1.75);
        for (const face of [PUSHER_LAYOUT.lowerFace, PUSHER_LAYOUT.upperFace]) {
            const shape = new CANNON.Box(new CANNON.Vec3(...face.half));
            deduplicateHullEdges(shape.convexPolyhedronRepresentation);
            this.pusher.addShape(shape, new CANNON.Vec3(...face.offset));
        }
        this.world.addBody(this.pusher);
        // Stable, non-overlapping initial piles with room for the normal stroke.
        // No seed is deliberately placed beyond a collection or support edge.
        for (let row = 0; row < 3; row++) for (let col = 0; col < 10; col++)
            this.spawn(-2.34 + col * .52, .69, .15 + row * .5);
        for (let row = 0; row < 4; row++) for (let col = 0; col < 10 + row % 2; col++)
            this.spawn(-(9 + row % 2) * .25 + col * .5, .04, 1.9 + row * .4);
    }
    private box(half: number[], position: number[], type = CANNON.Body.STATIC): any {
        const b = new CANNON.Body({ type, mass: 0, material: this.deckMaterial });
        const shape = new CANNON.Box(new CANNON.Vec3(...half));
        deduplicateHullEdges(shape.convexPolyhedronRepresentation);
        b.addShape(shape);
        b.position.set(...position); this.world.addBody(b); return b;
    }
    private spawn(x: number, y: number, z: number): boolean {
        if (this.disposed || this.coins.length >= COIN_LIMIT) return false;
        const body = new CANNON.Body({ mass: .035, material: this.coinMaterial, linearDamping: .12, angularDamping: .18, sleepSpeedLimit: .035, sleepTimeLimit: 1 });
        body.addShape(this.cylinder); // cannon-es 0.20 cylinders are already Y-axis aligned.
        body.position.set(x, y, z);
        this.world.addBody(body); this.coins.push({ body }); return true;
    }
    dropCoin(_free = false): boolean {
        // The feed bay opens during retraction. Never drop behind an advancing
        // face or trap a falling coin in its return stroke; callers retain credit.
        const phase = this.elapsed % 4;
        if (phase > .2 && phase < 3.4) return false;
        if (!this.spawn((Math.random() - .5) * 4.6, 2.4 + Math.random() * .15, -1.15 + Math.random() * 1.9)) return false;
        const b = this.coins[this.coins.length - 1].body;
        b.quaternion.setFromEuler(.25 + Math.random() * .6, Math.random() * Math.PI, .15);
        b.velocity.set((Math.random() - .5) * .18, -.5, .35);
        b.angularVelocity.set(1.2, .5, .7); return true;
    }
    burst(count: number): number {
        let n = 0; const limit = Number.isFinite(count) ? Math.min(COIN_LIMIT, Math.max(0, Math.floor(count))) : 0;
        while (n < limit && this.dropCoin(true)) n++; return n;
    }
    private disposed = false;
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        for (const b of [...this.world.bodies]) this.world.removeBody(b);
        this.coins.length = 0;
    }
    private resolveExits(): void {
        let collected = 0, lost = 0;
        for (let i = this.coins.length - 1; i >= 0; i--) {
            const c = this.coins[i], p = c.body.position;
            // Record the FIRST unsupported edge, so a side spill cannot drift
            // into the front collector and turn into a payout in mid-air.
            if (!c.exit && Math.abs(p.x) > 2.85) c.exit = 'side';
            if (!c.exit && p.z > 3.15 && Math.abs(p.x) <= 2.85) c.exit = 'front';
            if ((c.exit && p.y < -.28) || p.y < -4 || p.z < -5) {
                if (c.exit === 'front') collected++; else lost++;
                this.world.removeBody(c.body); this.coins.splice(i, 1);
            }
        }
        // Commit counters/removal before callbacks: callers may synchronously drop again.
        this.collected += collected; this.lost += lost;
        if (collected) this.onCollect(collected);
        if (lost) this.onLost(lost);
    }
    private accumulator = 0;
    private elapsed = 0;
    update(deltaSeconds: number): void {
        if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
        this.accumulator += Math.min(.1, deltaSeconds);
        const dt = 1 / 60;
        while (this.accumulator + 1e-10 >= dt) {
            this.elapsed += dt;
            const target = -1.75 + 1.4 * (.5 - .5 * Math.cos(this.elapsed * Math.PI / 2));
            // Kinematic bodies are integrated by Cannon: setting only position would
            // teleport the faces and transfer no velocity to the pile.
            this.pusher.velocity.set(0, 0, (target - this.pusher.position.z) / dt);
            // Cannon wakes sleeping coins when the moving slab or another coin
            // actually hits them. Waking the whole tray defeats its sleep filter.
            this.world.step(dt);
            this.resolveExits();
            this.accumulator -= dt;
        }
    }
    stats(): PusherStats { return { coins: this.coins.length, collected: this.collected, lost: this.lost }; }
}

/** Standalone machine. No wallet, game engine, networking, or animation loop. */
export class PusherMachine {
    private readonly physics: PusherPhysics;
    private readonly renderer: any;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(37, 1, .1, 100);
    private readonly slab = new THREE.Group();
    private readonly coins: any[] = [];
    private readonly transform = new THREE.Object3D();
    private readonly textures: any[] = [];
    private readonly lamps: any[] = [];
    private disposed = false;
    private reducedMotion = false;
    private flash = 0;
    private time = 0;
    private counterMap: any;
    private counterKey = '';
    private counters: MachineCounters = { wallet: 0, cleanProgress: 0, silverProgress: 0, goldProgress: 0, queuedDrops: 0, totalCollected: 0 };
    private announcement = '';
    private announcementTime = 0;
    private readonly meterFlashes: { mesh: any; remaining: number }[] = [];
    private sparkMesh: any;
    private sparkCursor = 0;
    private readonly sparkColor = new THREE.Color();
    private readonly sparks: Spark[] = Array.from({ length: 96 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, age: 0 }));

    constructor(private host: HTMLElement, onCollect: (count: number) => void, onLost?: (count: number) => void) {
        this.physics = new PusherPhysics(n => { this.feedback('collect'); onCollect(n); }, onLost);
        this.reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.75));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.25;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        const canvas = this.renderer.domElement;
        canvas.style.width = '100%'; canvas.style.height = '100%'; canvas.style.display = 'block';
        canvas.setAttribute('aria-label', '3D brass coin pusher: two moving shelves, front collection slot and side gutters');
        canvas.setAttribute('role', 'img');
        this.host.appendChild(canvas);
        this.buildEnvironment();
        this.buildCabinet();
        this.buildCoins();
        this.buildEffects();
        this.sync();
        this.resize(); // Includes the first render. The parent owns all subsequent RAFs.
    }
    private texture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): any {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) draw(ctx);
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4; this.textures.push(texture); return texture;
    }
    private buildEnvironment(): void {
        // A local procedural studio reflection map gives metal something to reflect.
        const faces = Array.from({ length: 6 }, (_, i) => {
            const c = document.createElement('canvas'); c.width = c.height = 128;
            const x = c.getContext('2d');
            if (x) {
                x.fillStyle = i === 2 ? '#c5d8e9' : '#344154'; x.fillRect(0, 0, 128, 128);
                x.fillStyle = '#f6e5be'; x.fillRect(20, 0, 23, 128);
                x.fillStyle = i % 2 ? '#64e6e5' : '#d8d9e7'; x.fillRect(83, 12, 14, 104);
            }
            return c;
        });
        const env = new THREE.CubeTexture(faces); env.needsUpdate = true;
        env.colorSpace = THREE.SRGBColorSpace; this.textures.push(env); this.scene.environment = env;
        this.scene.add(new THREE.HemisphereLight(0xd7efff, 0x5b4054, 2));
        const key = new THREE.DirectionalLight(0xffe4b4, 3.5); key.position.set(-3, 8, 5);
        key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
        Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .5, far: 22 });
        key.shadow.bias = -.0005; key.shadow.normalBias = .025; this.scene.add(key);
        const fill = new THREE.DirectionalLight(0x89dfff, 2.2); fill.position.set(5, 4, -2); this.scene.add(fill);
        const rim = new THREE.PointLight(0xff468d, 15, 12, 2); rim.position.set(-4, 2, -2); this.scene.add(rim);
    }
    private material(color: number, metalness = .5, roughness = .3): any {
        return new THREE.MeshStandardMaterial({ color, metalness, roughness });
    }
    private box(w: number, h: number, d: number, x: number, y: number, z: number, material: any, parent = this.scene): any {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    }
    private neon(color: number): any {
        const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2, roughness: .23, metalness: .25 });
        this.lamps.push(m); return m;
    }
    private panel(text: string, sub: string, width: number, height: number): any {
        const map = this.texture(1024, 256, ctx => {
            ctx.fillStyle = '#0a1423'; ctx.fillRect(0, 0, 1024, 256);
            ctx.strokeStyle = '#46e4dc'; ctx.lineWidth = 5; ctx.strokeRect(14, 14, 996, 228);
            ctx.fillStyle = '#f6d891'; ctx.textAlign = 'center';
            ctx.font = '800 98px Inter, system-ui, sans-serif'; ctx.fillText(text, 512, 128);
            ctx.fillStyle = '#83e7e3'; ctx.font = '600 29px Inter, system-ui, sans-serif'; ctx.fillText(sub, 512, 191);
            for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#ef6492' : '#eac578'; ctx.fillRect(55 + i * 79, 214, 45, 4); }
        });
        return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .55, roughness: .4 }));
    }
    private buildCabinet(): void {
        const navy = this.material(0x132338, .65, .28), black = this.material(0x050b14, .3, .35);
        const chrome = this.material(0x9baabd, .9, .18), brass = this.material(0xc29648, .83, .28);
        const deck = this.material(0x30445a, .72, .32), teal = this.neon(0x43eadb), pink = this.neon(0xee5288);
        this.box(6.8, .65, 7.6, 0, -.95, .05, navy);
        this.box(6.95, .12, 7.7, 0, -.58, .05, chrome);
        this.box(6.55, .12, 7.3, 0, -1.32, .05, black);
        // Visible surfaces use the exact same dimensions as their colliders.
        for (const [name, support] of [['fixed-lower-deck', PUSHER_LAYOUT.lowerDeck], ['fixed-upper-deck', PUSHER_LAYOUT.upperDeck]] as const) {
            const h = support.half, p = support.position;
            const mesh = this.box(h[0] * 2, h[1] * 2, h[2] * 2, p[0], p[1], p[2], deck);
            mesh.name = name;
        }
        for (const [name, face] of [['lower-pusher-face', PUSHER_LAYOUT.lowerFace], ['upper-pusher-face', PUSHER_LAYOUT.upperFace]] as const) {
            const h = face.half, p = face.offset;
            const mesh = this.box(h[0] * 2, h[1] * 2, h[2] * 2, p[0], p[1], p[2], chrome, this.slab);
            mesh.name = name;
            this.box(5.45, .024, .016, p[0], p[1] + h[1] - .06, p[2] + h[2] + .009, teal, this.slab);
        }
        this.scene.add(this.slab);
        // Recessed black side gutters: never added to the physics support surface.
        for (const side of [-1, 1]) {
            this.box(.48, .08, 4.1, side * 3.12, -.43, 1.2, black);
            this.box(.045, .035, 6.7, side * 3.34, -.49, .1, pink);
            this.box(.16, .68, 3.3, side * 2.98, .95, -1.85, navy);
            this.box(.055, .05, 3.3, side * 2.98, 1.31, -1.85, teal);
            this.box(.21, 3.6, .28, side * 3.18, .48, -3.48, navy);
            this.box(.035, 3.3, .035, side * 3.18, .48, -3.31, pink);
        }
        this.box(6.1, 1.4, .24, 0, .65, -3.48, navy);
        this.box(6.6, 1.4, .38, 0, 2.5, -3.48, navy);
        this.box(6.65, .05, .4, 0, 3.23, -3.48, teal);
        this.counterMap = this.texture(1536, 512, () => {});
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.25, 1.27), new THREE.MeshBasicMaterial({ map: this.counterMap, toneMapped: false }));
        sign.name = 'pusher-counters';
        sign.position.set(0, 2.51, -3.27); this.scene.add(sign);
        this.drawCounters();
        const flashGeometry = new THREE.PlaneGeometry(1.38, 1.03);
        ['normal', 'silver', 'gold'].forEach((tier, i) => {
            const material = new THREE.MeshBasicMaterial({ color: [0x83ffcc, 0xb8e4ff, 0xffd675][i], transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
            const mesh = new THREE.Mesh(flashGeometry, material);
            mesh.name = 'pusher-meter-flash-' + tier;
            mesh.position.set((582 + i * 372) / 1536 * 6.25 - 3.125, 2.51, -3.245);
            mesh.visible = false; mesh.renderOrder = 2; this.scene.add(mesh);
            this.meterFlashes.push({ mesh, remaining: 0 });
        });
        // Front collector sits BELOW the open lip so coins visibly fall into it.
        this.box(5.9, .09, .62, 0, -.45, 3.5, black);
        this.box(6.4, .38, .17, 0, -.68, 3.86, navy);
        this.box(5.9, .045, .055, 0, -.43, 3.83, teal);
        this.box(5.75, .035, .04, 0, -.17, 3.17, brass);
        const collection = this.panel('COLLECT', 'FRONT EDGE ONLY', 2.2, .46);
        collection.position.set(0, -.84, 3.96); this.scene.add(collection);
        for (const x of [-2.77, 2.77]) {
            this.box(.5, .06, .36, x, -.45, 3.52, brass);
            for (let i = 0; i < 3; i++) this.box(.035, .02, .22, x - .1 + i * .1, -.41, 3.52, black);
        }
        // Small screw heads, bolts and deck registration marks keep scale readable.
        const screwGeometry = new THREE.CylinderGeometry(.045, .045, .025, 12);
        for (const x of [-3.1, 3.1]) for (const z of [-2.8, 0, 2.8]) {
            const screw = new THREE.Mesh(screwGeometry, chrome); screw.position.set(x, -.495, z); this.scene.add(screw);
        }
        for (let x = -2.4; x < 2.5; x += .48) this.box(.18, .009, .035, x, .006, 2.94, brass);
    }
    setCounters(value: MachineCounters): void {
        if (this.disposed) return;
        const bounded = (n: number, cap: number) => Number.isFinite(n) ? Math.min(cap, Math.max(0, Math.floor(n))) : 0;
        const next: MachineCounters = { wallet: bounded(value.wallet, 100000), cleanProgress: bounded(value.cleanProgress, 2), silverProgress: bounded(value.silverProgress, 2), goldProgress: bounded(value.goldProgress, 2), queuedDrops: bounded(value.queuedDrops, Number.MAX_SAFE_INTEGER), totalCollected: bounded(value.totalCollected, 1000000000) };
        const key = JSON.stringify(next);
        if (key === this.counterKey) return;
        this.counterKey = key; this.counters = next; this.drawCounters();
    }
    private drawCounters(): void {
        const ctx = this.counterMap?.image.getContext('2d');
        if (!ctx) return;
        const s = this.counters;
        ctx.fillStyle = '#071322'; ctx.fillRect(0, 0, 1536, 512);
        ctx.strokeStyle = '#47daca'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 1516, 492);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#91b8c8'; ctx.font = '700 32px Inter, system-ui, sans-serif';
        ctx.fillText('KEY // PUSH', 768, 49);
        const cells = [
            { label: 'COINS', value: String(s.wallet), color: '#70f5db', progress: 0, max: 0, hint: 'RESERVE' },
            { label: 'NORMAL', value: `${s.cleanProgress}/3`, color: '#9bffe0', progress: s.cleanProgress, max: 3, hint: '+1 COIN' },
            { label: 'SILVER', value: `${s.silverProgress}/3`, color: '#b8e4ff', progress: s.silverProgress, max: 3, hint: '12 FREE DROPS' },
            { label: 'GOLD', value: `${s.goldProgress}/3`, color: '#ffd675', progress: s.goldProgress, max: 3, hint: '32 FREE DROPS' }
        ];
        cells.forEach((cell, i) => {
            const x = 210 + i * 372;
            ctx.fillStyle = cell.color; ctx.font = '800 41px Inter, system-ui, sans-serif'; ctx.fillText(cell.label, x, 119);
            ctx.font = `800 ${i === 0 && cell.value.length > 4 ? 85 : 112}px Inter, system-ui, sans-serif`; ctx.fillText(cell.value, x, 224);
            for (let n = 0; n < cell.max; n++) {
                ctx.fillStyle = n < cell.progress ? cell.color : '#213548';
                ctx.fillRect(x - (cell.max * 43 - 10) / 2 + n * 43, 302, 33, 17);
            }
            ctx.fillStyle = '#97b2c2'; ctx.font = '700 25px Inter, system-ui, sans-serif'; ctx.fillText(cell.hint, x, 364);
        });
        ctx.fillStyle = this.announcement ? '#ffe299' : '#84b9c4'; ctx.font = '800 34px Inter, system-ui, sans-serif';
        ctx.fillText(this.announcement || `QUEUED ${s.queuedDrops}   /   COLLECTED ${s.totalCollected}   /   LOCAL COINS ONLY`, 768, 450);
        this.counterMap.needsUpdate = true;
        this.renderer.domElement.setAttribute('aria-label', `Coin pusher. ${s.wallet} coins. Normal ${s.cleanProgress} of 3. Silver ${s.silverProgress} of 3, 12 free drops. Gold ${s.goldProgress} of 3, 32 free drops. ${s.queuedDrops} drops queued. ${this.announcement}`);
    }
    private buildEffects(): void {
        this.sparkMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.055, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }), this.sparks.length);
        this.sparkMesh.name = 'pusher-sparks'; this.sparkMesh.count = 0;
        this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.sparkMesh.frustumCulled = false;
        this.scene.add(this.sparkMesh);
    }
    private updateEffects(dt: number): void {
        for (const flash of this.meterFlashes) {
            flash.remaining = Math.max(0, flash.remaining - dt);
            flash.mesh.visible = flash.remaining > 0;
            flash.mesh.material.opacity = .22 * flash.remaining / .45;
        }
        if (this.announcementTime > 0) {
            this.announcementTime = Math.max(0, this.announcementTime - dt);
            if (this.announcementTime === 0) { this.announcement = ''; this.drawCounters(); }
        }
        let count = 0;
        for (const p of this.sparks) {
            if (p.age >= p.life) continue;
            p.age += dt; p.vy -= dt * 2.7;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            const size = Math.max(0, 1 - p.age / p.life);
            this.transform.position.set(p.x, p.y, p.z); this.transform.quaternion.set(0, 0, 0, 1);
            this.transform.scale.setScalar(size); this.transform.updateMatrix();
            this.sparkMesh.setMatrixAt(count, this.transform.matrix);
            // Gold and cyan interleaved sparks do not require per-particle materials.
            this.sparkColor.setHex(p.life > 1.2 ? 0xffd46e : 0xb8efff);
            this.sparkMesh.setColorAt(count, this.sparkColor); count++;
        }
        this.transform.scale.setScalar(1);
        this.sparkMesh.count = count;
        if (count) { this.sparkMesh.instanceMatrix.needsUpdate = true; this.sparkMesh.instanceColor.needsUpdate = true; }
    }
    private buildCoins(): void {
        const face = this.texture(256, 256, ctx => {
            ctx.fillStyle = '#d5a442'; ctx.fillRect(0, 0, 256, 256);
            const gradient = ctx.createRadialGradient(92, 78, 10, 128, 128, 150);
            gradient.addColorStop(0, '#ffe7a1'); gradient.addColorStop(1, '#b57b27');
            ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 256);
            ctx.strokeStyle = '#8c5e22'; ctx.lineWidth = 3;
            for (const r of [114, 103, 78]) { ctx.beginPath(); ctx.arc(128, 128, r, 0, Math.PI * 2); ctx.stroke(); }
            for (let i = 0; i < 40; i++) {
                const a = i * Math.PI / 20;
                ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 107, 128 + Math.sin(a) * 107);
                ctx.lineTo(128 + Math.cos(a) * 113, 128 + Math.sin(a) * 113); ctx.stroke();
            }
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 124px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#98631f'; ctx.fillText('K', 130, 136);
            ctx.fillStyle = '#ffe8a2'; ctx.fillText('K', 127, 132);
            ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#81551d'; ctx.fillText('BRASS  •  01', 128, 220);
        });
        const reeds = this.texture(128, 8, ctx => {
            ctx.fillStyle = '#bc8a30'; ctx.fillRect(0, 0, 128, 8);
            for (let x = 0; x < 128; x += 4) { ctx.fillStyle = '#ffe2a0'; ctx.fillRect(x, 0, 1, 8); ctx.fillStyle = '#80571c'; ctx.fillRect(x + 2, 0, 1, 8); }
        });
        const edge = new THREE.MeshStandardMaterial({ color: 0xf1bd56, map: reeds, metalness: .83, roughness: .26 });
        const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xffd57a, map: face, metalness: .76, roughness: .32 });
        const edgeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_THICKNESS, 32), edge, COIN_LIMIT);
        const faceMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(COIN_RADIUS * .9, COIN_RADIUS * .9, COIN_THICKNESS + .0025, 32), [edge, faceMaterial, faceMaterial], COIN_LIMIT);
        for (const mesh of [edgeMesh, faceMesh]) {
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
            mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh); this.coins.push(mesh);
        }
    }
    private sync(): void {
        this.slab.position.copy(this.physics.pusher.position);
        for (let i = 0; i < this.physics.coins.length; i++) {
            const body = this.physics.coins[i].body;
            this.transform.position.copy(body.position); this.transform.quaternion.copy(body.quaternion);
            this.transform.updateMatrix();
            for (const mesh of this.coins) mesh.setMatrixAt(i, this.transform.matrix);
        }
        for (const mesh of this.coins) { mesh.count = this.physics.coins.length; mesh.instanceMatrix.needsUpdate = true; }
    }
    dropCoin(free = false): boolean { return !this.disposed && this.physics.dropCoin(free); }
    burst(count: number): number { return this.disposed ? 0 : this.physics.burst(count); }
    update(deltaSeconds: number): void {
        if (this.disposed) return;
        const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(.1, deltaSeconds)) : 0;
        // The game still ticks its theme while paused. Keep the last WebGL frame;
        // resize() handles explicit redraws without burning GPU time every RAF.
        if (dt === 0) return;
        this.physics.update(dt); this.time += dt; this.flash = Math.max(0, this.flash - dt * 2);
        for (const lamp of this.lamps) lamp.emissiveIntensity = this.reducedMotion ? 1.7 : 1.7 + Math.sin(this.time * 1.8) * .13 + this.flash * .7;
        this.updateEffects(dt);
        this.sync(); this.renderer.render(this.scene, this.camera);
    }
    resize(): void {
        if (this.disposed) return;
        const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
        this.renderer.setSize(width, height, false); this.camera.aspect = width / height;
        // Fit the whole cabinet, including the marquee and front chute, on narrow hosts.
        const verticalFov = this.camera.fov * Math.PI / 180;
        const distance = Math.max(11, 4.5 / Math.tan(verticalFov / 2), 3.9 / (Math.tan(verticalFov / 2) * this.camera.aspect));
        this.camera.position.set(0, .88, 1.18).normalize().multiplyScalar(distance);
        this.camera.lookAt(0, .35, .05); this.camera.updateProjectionMatrix();
        this.renderer.render(this.scene, this.camera);
    }
    feedback(event: MachineFeedback): void {
        if (this.disposed) return;
        this.flash = Math.max(this.flash, event === 'gold' ? 1.4 : event === 'silver' || event === 'bonus' ? 1 : .45);
        const burst = event === 'gold' || event === 'silver';
        if (burst || (event === 'mint' && this.announcementTime <= 0)) {
            this.announcement = event === 'gold' ? 'GOLD CASCADE  /  32 FREE DROPS' : event === 'silver' ? 'SILVER RAIN  /  12 FREE DROPS' : '+1 COIN UNLOCKED';
            this.announcementTime = burst ? 3 : 1.4; this.drawCounters();
        }
        if (!this.reducedMotion) {
            const index = event === 'mint' ? 0 : event === 'silver' ? 1 : event === 'gold' ? 2 : -1;
            const flash = this.meterFlashes[index];
            if (flash) { flash.remaining = .45; flash.mesh.visible = true; flash.mesh.material.opacity = .22; }
        }
        if (this.reducedMotion || !this.sparkMesh || event === 'word') return;
        const count = event === 'gold' ? 80 : event === 'silver' ? 40 : event === 'mint' ? 18 : 10;
        for (let i = 0; i < count; i++) {
            const p = this.sparks[this.sparkCursor++ % this.sparks.length];
            p.x = (Math.random() - .5) * (burst ? 5 : 1.5);
            p.y = event === 'collect' ? -.2 : 2.1; p.z = event === 'collect' ? 3.4 : -2.1;
            p.vx = (Math.random() - .5) * 2.6; p.vy = 1.3 + Math.random() * 2.3; p.vz = .6 + Math.random();
            p.life = event === 'gold' ? 1.6 : 1.1; p.age = 0;
        }
    }
    resetEffects(): void {
        if (this.disposed) return;
        for (const p of this.sparks) p.life = p.age = 0;
        if (this.sparkMesh) this.sparkMesh.count = 0;
        for (const flash of this.meterFlashes) { flash.remaining = 0; flash.mesh.visible = false; flash.mesh.material.opacity = 0; }
        this.flash = 0; this.announcement = ''; this.announcementTime = 0; this.drawCounters();
    }
    setReducedMotion(reduced: boolean): void { this.reducedMotion = reduced; if (reduced) this.resetEffects(); }
    stats(): PusherStats { return this.physics.stats(); }
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true; this.physics.dispose();
        const geometries = new Set<any>(), materials = new Set<any>();
        this.scene.traverse((o: any) => {
            if (o.geometry) geometries.add(o.geometry);
            if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
            if (o.isLight && o.shadow?.map) o.shadow.map.dispose();
            if (o.isInstancedMesh) o.dispose();
        });
        for (const g of geometries) g.dispose(); for (const m of materials) m.dispose();
        for (const t of this.textures) t.dispose(); this.scene.clear();
        this.renderer.dispose(); this.renderer.domElement.remove();
    }
}
