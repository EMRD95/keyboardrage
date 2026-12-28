// Original procedural KeyboardRage cabinet. The game owns time, input and rewards.
// @ts-ignore served by the local application
import * as THREE from '/node_modules/three/build/three.module.js';
import type { MachineCounters, MachineFeedback } from './pusher-machine.js';
import { DeluxePusherRuntime } from './pusher-deluxe-runtime.js';
import { roulettePlateGeometry, rouletteRimGeometry } from './pusher-physx.js';
import type { DeluxeBody, DeluxeSnapshot } from './pusher-deluxe-runtime.js';

type Batch = { mesh: any; detail: any; count: number; offset: number; sphere?:boolean };
const CAPACITY = 500;
const EMPTY_COUNTERS: MachineCounters = { wallet: 0, cleanProgress: 0, silverProgress: 0, goldProgress: 0, queuedDrops: 0, totalCollected: 0 };
const PALETTE = [0xe7b94e, 0xdbe2e7, 0xf0c957, 0xd9555e, 0x73a692, 0x7196bb, 0xdf684d, 0x9c8ab4, 0x91aeb0];

/** Passive 3D adapter; every moving mechanical pose comes from the native world. */
export class PusherMachine {
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.OrthographicCamera(-6, 6, 6, -6, .1, 80);
    private readonly renderer: any;
    private readonly resources = new Set<any>();
    private readonly batches: Batch[] = [];
    private readonly dummy = new THREE.Object3D();
    private readonly matrix = new THREE.Matrix4();
    private readonly offsetMatrix = new THREE.Matrix4();
    private readonly lowerFace: any;
    private readonly upperDeck: any;
    private readonly claw = new THREE.Group();
    private readonly fingers: any[] = [];
    private readonly armUpper:any;
    private readonly armFore:any;
    private readonly armElbow:any;
    private readonly wheel = new THREE.Group();
    private readonly wheelBall: any;
    private readonly shieldLeft: any;
    private readonly shieldRight: any;
    private readonly trail: any[] = [];
    private readonly safeLamps: any[] = [];
    private readonly bonusLamps: any[] = [];
    private readonly reels: any[] = [];
    private readonly wordLamps: any[] = [];
    private readonly loading: Promise<void>;
    private native?: DeluxePusherRuntime;
    private disposed = false;
    private failed = false;
    private readonly motionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    private reducedMotion = this.motionQuery?.matches ?? false;
    private readonly onMotion = (event: MediaQueryListEvent) => { this.reducedMotion = event.matches; this.resetEffects(); };
    private counters: MachineCounters = { ...EMPTY_COUNTERS };
    private counterKey = '';
    private displayMap: any;
    private silverMap: any;
    private goldMap: any;
    private stateMap: any;
    private stateText = 'LOADING';
    private feedbackTime = 0;
    private feedbackKind: MachineFeedback | null = null;

    constructor(private host: HTMLElement, onCollect: (count: number) => void) {
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.75));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1;
        const canvas = this.renderer.domElement;
        canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'KeyboardRage coin pusher, loading');
        this.host.appendChild(canvas);
        this.motionQuery?.addEventListener('change', this.onMotion);
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7079, 2.7));
        const key = new THREE.DirectionalLight(0xffffff, 3.8); key.position.set(-4, 10, 6); this.scene.add(key);
        const fill = new THREE.DirectionalLight(0xf1f5ff, 1.6); fill.position.set(5, 5, -3); this.scene.add(fill);
        this.camera.position.set(0, 9.6, 15); this.camera.lookAt(0, 1.8, -.2);

        const graphite = this.material(0x272b32, .25, .44);
        const ivory = this.material(0xeeeae1, .12, .34);
        const aluminium = this.material(0xbcc5cd, .65, .35);
        const chrome = this.material(0xe1e7eb, .8, .23);
        const red = this.material(0xd94750, .18, .36);
        const glass = new THREE.MeshPhysicalMaterial({ color: 0xf3fbff, transparent: true, opacity: .07, roughness: .18, depthWrite: false });
        this.resources.add(glass);

        // Molded plinths end BELOW the open native deck edges. No decorative side rails.
        this.rounded([6.18, .45, 7.12], [0, -.56, -.04], .18, graphite);
        this.rounded([6.05, .22, 6.95], [0, -.34, -.05], .10, ivory);
        this.box([5.7, .26, 6.51], [0, -.13, -.105], aluminium).name = 'fixed-lower-deck';
        this.upperDeck = this.box([5.7, .16, 4.71], [0, .57, -1.005], aluminium); this.upperDeck.name = 'moving-upper-shelf';
        // Engraved surface references slide with the rigid plate, into the fixed rear casing.
        // A featureless partially hidden slab otherwise reads as a changing-length surface.
        const shelfMap = this.canvasMap(512, 512), shelfInk = shelfMap.image.getContext('2d')!;
        shelfInk.fillStyle = '#bdc6cc'; shelfInk.fillRect(0, 0, 512, 512);
        for (let y = 32; y < 512; y += 32) {
            shelfInk.fillStyle = y % 128 === 0 ? '#87949e' : '#a3afb8'; shelfInk.fillRect(12, y, 488, 2);
        }
        shelfMap.needsUpdate = true;
        const shelfMetal = this.material(0xffffff, .65, .40); shelfMetal.map = shelfMap;
        this.upperDeck.material = [aluminium, aluminium, shelfMetal, aluminium, aluminium, aluminium];
        this.lowerFace = this.box([5.7, .65, .12], [0, .325, 1.29], chrome);
        this.box([6.1, .68, .24], [0, 1.01, -3.48], ivory).name = 'native-rear-case-upper';
        this.box([6.1, .52, .24], [0, .21, -3.48], ivory).name = 'native-rear-case-lower';
        for (const side of [-1, 1]) {
            this.box([.24, 1, 3.3], [side * 2.98, .95, -1.85], ivory).name = 'native-upper-sidewall';
        }
        this.shieldLeft = this.box([.2, 1.4, 1.8], [-2.97, -1.8, 2.25], glass);
        this.shieldRight = this.box([.2, 1.4, 1.8], [2.97, -1.8, 2.25], glass);
        this.shieldLeft.visible = this.shieldRight.visible = false;
        this.shieldLeft.name = this.shieldRight.name = 'native-retractable-sidegate';

        // The center is a real sloping board, not an upright decorative light wall.
        const board = new THREE.Group(); board.name = 'physical-pegboard';
        board.position.set(0, 3.15, -2.50); board.rotation.x = .86; this.scene.add(board);
        this.rounded([5.64, 3.94, .17], [0, -.065, 0], .10, ivory, board).rotation.x = -Math.PI / 2;
        this.box([5.5, .11, 3.8], [0, 0, 0], this.material(0xcdd6dc, .45, .4), board).name = 'native-board-surface';
        for (let row = 0; row < 7; row++) {
            const count = row % 2 === 0 ? 9 : 8;
            for (let col = 0; col < count; col++) {
                const peg = this.mesh(this.geometry(new THREE.CylinderGeometry(.045, .045, .12, 12)), chrome, board);
                peg.position.set(-(count - 1) * .27 + col * .54, .115, -1.35 + row * .45);
                peg.name = 'physical-peg';
            }
        }
        for (const side of [-1, 1]) this.box([.12, .26, 3.8], [side * 2.78, 0, 0], ivory, board);
        this.box([5.5, .05, 3.8], [0, .23, 0], glass, board).name = 'native-acrylic-cover';
        // Fixed entry collars mark the admission region; they never pretend to aim a drop.
        for (let i = 0; i < 5; i++) {
            const port = this.mesh(this.geometry(new THREE.TorusGeometry(.12, .022, 6, 24)), graphite, board);
            port.rotation.x = Math.PI / 2; port.position.set((i - 2) * 1.06, .25, -1.72);
            const lamp = this.box([1.0, .018, .24], [(i - 2) * 1.06, .27, 1.78], this.material(0xe7e5db, .1, .4), board);
            this.bonusLamps.push(lamp);
            const label = this.label('BONUS'[i], [(i - 2) * 1.06, .283, 1.78], .35, .20, '#343941', board);
            label.rotation.x = -Math.PI / 2; label.name = 'bonus-letter';
        }

        // Five motor-driven drums sit above the board, never behind a vault box.
        this.rounded([3.52, .66, .43], [0, 5.05, -4.25], .14, ivory);
        const names = ['R', 'G', 'B', '7'];
        for (let i = 0; i < 5; i++) {
            const reel = new THREE.Group(); reel.position.set((i - 2) * .63, 5.05, -4.05);
            this.scene.add(reel); this.reels.push(reel);
            const drum = this.mesh(this.geometry(new THREE.CylinderGeometry(.24, .24, .36, 36)), chrome, reel);
            drum.rotation.z = Math.PI / 2;
            for (let j = 0; j < 4; j++) {
                const map = this.canvasMap(128, 128), ctx = map.image.getContext('2d')!;
                ctx.fillStyle = '#f5f2e9'; ctx.fillRect(0, 0, 128, 128);
                ctx.fillStyle = ['#b83d49', '#397557', '#41648d', '#a27b25'][j];
                ctx.font = '700 70px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(names[j], 64, 68, 120); map.needsUpdate = true;
                const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false }); this.resources.add(mat);
                const tileGeometry = this.geometry(new THREE.CylinderGeometry(.243, .243, .33, 12, 1, true, -Math.PI / 4, Math.PI / 2));
                tileGeometry.rotateZ(Math.PI / 2);
                const uv = tileGeometry.getAttribute('uv');
                for (let k = 0; k < uv.count; k++) { const u = uv.getX(k), v = uv.getY(k); uv.setXY(k, 1 - v, u); }
                const tile = this.mesh(tileGeometry, mat, reel); tile.rotation.x = -j * Math.PI / 2;
            }
        }
        this.label('KEYBOARDRAGE', [0, 5.56, -4.28], 2.7, .23, '#e6e7e9');
        this.rounded([.30, .055, .10], [0, 5.36, -3.99], .025, red);
        for (let i = 0; i < 3; i++) this.safeLamps.push(this.rounded([.13, .07, .065], [-.20 + i * .2, 4.63, -3.96], .025, this.material(0x777e83, .25, .4)));
        for (let i = 0; i < 7; i++) this.trail.push(this.rounded([.08, .07, .065], [-2.55, 4.62 - i * .15, -4.05], .02, this.material(0x777e83, .25, .4)));

        // LEFT: horizontal six-hole wheel. Extrusion retains genuine open holes.
        this.wheel.position.set(-4.2, 1.05, .25); this.scene.add(this.wheel);
        // Render the exact native prism vertices, including the annular dish
        // and beveled retaining lip. No flat substitute beneath the ball.
        const plateRoot=new THREE.Group();plateRoot.name='perforated-wheel-plate';this.wheel.add(plateRoot);
        const sectorColors=[0xe0bd53,0xc85a62,0xe0bd53,0x73a692,0xe0bd53,0x7196bb];
        const buckets:number[][]=Array.from({length:6},()=>[]);
        for(const prism of roulettePlateGeometry(1.15,6,.24,.73)){
            let x=0,z=0;for(let i=0;i<prism.length;i+=3){x+=prism[i];z+=prism[i+2];}
            const sector=Math.floor(((Math.atan2(z,x)+Math.PI/6+Math.PI*2)%(Math.PI*2))/(Math.PI/3));
            buckets[sector].push(...this.prismTriangles(prism));
        }
        for(let i=0;i<6;i++){
            const geometry=this.geometry(new THREE.BufferGeometry());geometry.setAttribute('position',new THREE.Float32BufferAttribute(buckets[i],3));geometry.computeVertexNormals();
            this.mesh(geometry,this.material(sectorColors[i],.42,.36),plateRoot);
        }
        const rimPositions:number[]=[];for(const prism of rouletteRimGeometry(1.15))rimPositions.push(...this.prismTriangles(prism));
        const rimGeometry=this.geometry(new THREE.BufferGeometry());rimGeometry.setAttribute('position',new THREE.Float32BufferAttribute(rimPositions,3));rimGeometry.computeVertexNormals();
        this.mesh(rimGeometry,chrome,this.wheel).name='native-wheel-retaining-lip';
        // Annular molded well, open from plate down to Y=.2; no tabletop plugs its holes.
        const well = this.mesh(this.geometry(new THREE.LatheGeometry([
            new THREE.Vector2(1.25, .2), new THREE.Vector2(1.25, 1.03),
            new THREE.Vector2(1.32, 1.10), new THREE.Vector2(1.42, 1.03),
            new THREE.Vector2(1.44, .28), new THREE.Vector2(1.36, .2)
        ], 64)), ivory); well.position.set(-4.2, 0, .25); well.name = 'open-wheel-well';
        const wellFloor = this.mesh(this.geometry(new THREE.CylinderGeometry(1.35, 1.35, .08, 64)), graphite);
        wellFloor.position.set(-4.2, .16, .25);
        this.wheelBall = this.mesh(this.geometry(new THREE.SphereGeometry(.13, 24, 16)), this.material(0xf4d075, .72, .2));
        this.wheelBall.name = 'native-roulette-ball'; this.wheelBall.visible = false;
        this.goldMap = this.canvasMap(768, 128); this.panel(this.goldMap, 2.2, .32, [-4.2, .56, 1.55]);

        // RIGHT: collider-sized prize tray and an overhead carriage ABOVE all drums.
        this.rounded([2.55, .56, 2.0], [4.2, .66, -.65], .18, ivory);
        this.box([2.3, .2, 1.7], [4.2, .95, -.65], aluminium).name = 'native-claw-floor';
        for (const side of [-1, 1]) {
            this.box([.14, .5, 1.84], [4.2 + side * 1.15, 1.3, -.65], glass).name = 'native-claw-wall';
            this.box([2.3, .5, .14], [4.2, 1.3, -.65 + side * .85], glass).name = 'native-claw-wall';
        }
        // A compact automatic arm folds from its supported side pedestal.
        this.rounded([.65,.24,1.0],[4.2,.70,.30],.10,ivory);
        this.rounded([.32,1.55,.32],[4.2,1.53,.65],.08,ivory);
        this.armUpper=this.mesh(this.geometry(new THREE.CylinderGeometry(.105,.13,1,12)),ivory);this.armUpper.name='claw-arm-upper';
        this.armFore=this.mesh(this.geometry(new THREE.CylinderGeometry(.085,.105,1,12)),chrome);this.armFore.name='claw-arm-fore';
        this.armElbow=this.mesh(this.geometry(new THREE.SphereGeometry(.17,16,12)),graphite);this.armElbow.name='claw-elbow';
        this.scene.add(this.claw);
        this.rounded([.36, .2, .36], [0, 0, 0], .04, graphite, this.claw);
        for (let i = 0; i < 3; i++) {
            const hinge = new THREE.Group(); hinge.rotation.y = i * Math.PI * 2 / 3;
            const finger = new THREE.Group(); hinge.add(finger); this.claw.add(hinge);
            this.rounded([.065, .4, .075], [.2, -.2, 0], .025, chrome, finger);
            this.rounded([.16, .065, .075], [.15, -.4, 0], .025, chrome, finger);
            this.fingers.push(finger);
        }
        this.claw.position.set(4.2, 3.8, -.65);
        this.poseArm(4.2,3.8,-.65);
        this.rounded([2.4,.42,.55],[4.2,.69,.60],.08,ivory);
        this.silverMap = this.canvasMap(768, 128); this.panel(this.silverMap, 2.2, .32, [4.2, .69, .89]);

        // Compact front lip, below the payout edge. Nothing spans the falling word lane.
        this.rounded([6.12, .55, .32], [0, -.76, 3.37], .12, ivory);
        this.displayMap = this.canvasMap(1536, 128); this.panel(this.displayMap, 5.55, .39, [0, -.74, 3.54]);
        this.stateMap = this.canvasMap(768, 96); this.panel(this.stateMap, 2.0, .20, [0, -1.14, 3.49]);
        for (let i = 0; i < 3; i++) this.wordLamps.push(this.rounded([.18, .035, .07], [(i - 1) * .25, -.42, 3.36], .015, this.material(i === 0 ? 0xeee9db : PALETTE[i], .2, .4)));
        this.buildTokens(); this.drawCounters(); this.drawStatus(); this.resize();
        this.loading = DeluxePusherRuntime.create((count: number) => {
            if (this.disposed) return;
            this.feedback('collect'); onCollect(count);
        }).then((runtime: DeluxePusherRuntime) => {
            if (this.disposed) { runtime.dispose(); return; }
            this.native = runtime; this.stateText = '';
            canvas.setAttribute('aria-label', 'KeyboardRage: central pegboard, left horizontal ball wheel, right claw and physical coin bed');
            this.sync(runtime.snapshot(), runtime.bodies()); this.drawStatus(); this.render();
        }).catch((error: unknown) => {
            this.native?.dispose(); this.native = undefined;
            if (!this.disposed) {
                this.failed = true; this.stateText = 'UNAVAILABLE · RETRY THEME';
                canvas.setAttribute('aria-label', 'Cabinet failed to load. No simulation or credits consumed.');
                this.drawStatus(); this.render();
            }
            throw error;
        });
        void this.loading.catch(() => {});
    }

    ready(): Promise<void> { return this.loading; }
    private geometry(geometry: any): any { this.resources.add(geometry); return geometry; }
    private material(color: number, metalness = .3, roughness = .4): any {
        const material = new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive: 0, emissiveIntensity: .5 });
        this.resources.add(material); return material;
    }
    private mesh(geometry: any, material: any, parent: any = this.scene): any {
        const mesh = new THREE.Mesh(geometry, material); parent.add(mesh); return mesh;
    }
    private poseArm(x:number,y:number,z:number):void{
        const base=new THREE.Vector3(4.2,2.3,.65),target=new THREE.Vector3(x,y,z),direction=target.clone().sub(base);
        const distance=Math.min(5.799,Math.max(.01,direction.length()));direction.normalize();
        const bend=new THREE.Vector3(0,1,0).addScaledVector(direction,-direction.y);if(bend.lengthSq()<1e-8)bend.set(0,0,1);bend.normalize();
        const elbow=base.clone().addScaledVector(direction,distance/2).addScaledVector(bend,Math.sqrt(Math.max(0,2.9*2.9-distance*distance/4)));
        const link=(mesh:any,a:any,b:any)=>{const d=b.clone().sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.y=d.length();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());};
        link(this.armUpper,base,elbow);link(this.armFore,elbow,target);this.armElbow.position.copy(elbow);
    }
    private prismTriangles(vertices:number[]):number[]{
        const n=vertices.length/6,out:number[]=[];
        const tri=(a:number,b:number,c:number)=>{for(const i of [a,b,c])out.push(vertices[i*3],vertices[i*3+1],vertices[i*3+2]);};
        for(let i=1;i<n-1;i++){tri(0,i,i+1);tri(n,n+i+1,n+i);}
        for(let i=0;i<n;i++){const j=(i+1)%n;tri(i,n+i,n+j);tri(i,n+j,j);}return out;
    }
    private box(size: number[], position: number[], material: any, parent: any = this.scene): any {
        const mesh = this.mesh(this.geometry(new THREE.BoxGeometry(...size)), material, parent); mesh.position.set(...position); return mesh;
    }
    /** True extruded rounded outline and beveled edges, rather than box-only trim. */
    private rounded(size: number[], position: number[], radius: number, material: any, parent: any = this.scene): any {
        const [w, h, d] = size, r = Math.min(radius, w / 3, h / 3, d / 3), x = -w / 2 + r, y = -h / 2 + r;
        const shape = new THREE.Shape();
        shape.moveTo(x + r, y); shape.lineTo(x + w - 3 * r, y);
        shape.quadraticCurveTo(x + w - 2 * r, y, x + w - 2 * r, y + r);
        shape.lineTo(x + w - 2 * r, y + h - 3 * r);
        shape.quadraticCurveTo(x + w - 2 * r, y + h - 2 * r, x + w - 3 * r, y + h - 2 * r);
        shape.lineTo(x + r, y + h - 2 * r); shape.quadraticCurveTo(x, y + h - 2 * r, x, y + h - 3 * r);
        shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
        const geometry = this.geometry(new THREE.ExtrudeGeometry(shape, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, steps: 1, curveSegments: 8 }));
        geometry.translate(0, 0, -d / 2 + r);
        const mesh = this.mesh(geometry, material, parent); mesh.position.set(...position); return mesh;
    }
    private canvasMap(width: number, height: number): any {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy()); this.resources.add(map); return map;
    }
    private panel(map: any, width: number, height: number, position: number[], parent: any = this.scene): any {
        const mat = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }); this.resources.add(mat);
        const mesh = this.mesh(this.geometry(new THREE.PlaneGeometry(width, height)), mat, parent); mesh.position.set(...position); return mesh;
    }
    private label(text: string, position: number[], width: number, height: number, color: string, parent: any = this.scene): any {
        const map = this.canvasMap(text.length === 1 ? 128 : 768, 96), ctx = map.image.getContext('2d')!;
        ctx.fillStyle = color; ctx.font = '600 72px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, map.image.width / 2, 50, map.image.width - 24); map.needsUpdate = true; return this.panel(map, width, height, position, parent);
    }
    private buildTokens(): void {
        const coin = this.geometry(new THREE.CylinderGeometry(.15, .15, .055, 32));
        const ring = this.geometry(new THREE.TorusGeometry(.139, .003, 4, 32)); ring.rotateX(Math.PI / 2);
        const cap = this.geometry(new THREE.BoxGeometry(.32, .2, .32));
        const capTop = this.geometry(new THREE.BoxGeometry(.27, .014, .27));
        const bomb = this.geometry(new THREE.SphereGeometry(.20, 24, 16));
        const goldBall = this.geometry(new THREE.SphereGeometry(.15,24,16));
        const tower = this.geometry(new THREE.BoxGeometry(.36, .26, .36));
        for (let kind = 0; kind < 9; kind++) {
            const sphere=kind===2||kind===6;
            const geometry = kind===2?goldBall:kind<2?coin:kind<6?cap:kind===6?bomb:tower;
            const material = this.material(PALETTE[kind], kind < 3 ? .62 : .35, kind < 3 ? .30 : .4);
            const detailMaterial = this.material(kind < 3 ? 0xf5d479 : 0xf2eee5, .4, .35);
            let bodyMaterial: any = material;
            if (kind < 2) {
                const map = this.canvasMap(128, 128), ctx = map.image.getContext('2d')!;
                ctx.fillStyle = ['#e7b94e', '#dbe2e7', '#f0c957'][kind]; ctx.fillRect(0, 0, 128, 128);
                ctx.fillStyle = ['#9b7429', '#82909b', '#aa812a'][kind]; ctx.font = '600 66px Inter, Arial, sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('K', 64, 66); map.needsUpdate = true;
                const face = this.material(0xffffff, .52, .34); face.map = map;
                bodyMaterial = [material, face, face];
            } else if(!sphere) {
                const map = this.canvasMap(128, 128), ctx = map.image.getContext('2d')!;
                ctx.fillStyle = '#f2eee5'; ctx.fillRect(0, 0, 128, 128);
                ctx.strokeStyle = '#64717c'; ctx.lineWidth = 5; ctx.strokeRect(9, 9, 110, 110);
                ctx.fillStyle = '#303b45'; ctx.font = '600 36px Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(['ESC', 'CTRL', 'ENT', '*', 'III', '<>'][kind - 3], 64, 66, 112);
                map.needsUpdate = true; detailMaterial.map = map; detailMaterial.color.setHex(0xffffff);
            }
            const mesh = new THREE.InstancedMesh(geometry, bodyMaterial, CAPACITY);
            const detail = new THREE.InstancedMesh(kind < 3 ? ring : capTop, detailMaterial, CAPACITY);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = detail.count = 0; mesh.frustumCulled = detail.frustumCulled = false;
            this.scene.add(mesh, detail); this.resources.add(mesh); this.resources.add(detail);
            this.batches.push({ mesh, detail, count: 0, sphere, offset: kind < 3 ? .028 : kind < 6 ? .106 : kind === 6 ? .056 : .136 });
        }
    }
    private sync(snapshot: DeluxeSnapshot, bodies: DeluxeBody[]): void {
        this.upperDeck.position.z = snapshot.upperShelfZ; this.lowerFace.position.z = snapshot.upperShelfZ + 2.295;
        for (const batch of this.batches) batch.count = 0;
        for (let index = 0; index < Math.min(CAPACITY, bodies.length); index++) {
            const body = bodies[index], batch = this.batches[body.kind];
            if (!batch || batch.count >= CAPACITY) continue;
            this.dummy.position.set(...body.position); this.dummy.quaternion.set(...body.rotation); this.dummy.scale.set(1, 1, 1); this.dummy.updateMatrix();
            batch.mesh.setMatrixAt(batch.count, this.dummy.matrix); this.offsetMatrix.makeTranslation(0, batch.offset, 0);
            this.matrix.multiplyMatrices(this.dummy.matrix, this.offsetMatrix); batch.detail.setMatrixAt(batch.count, this.matrix); batch.count++;
        }
        for (const batch of this.batches) {
            batch.mesh.count=batch.count;batch.detail.count=batch.sphere?0:batch.count; batch.mesh.instanceMatrix.needsUpdate = batch.detail.instanceMatrix.needsUpdate = true;
        }
        this.claw.position.set(snapshot.clawX, snapshot.clawY, snapshot.clawZ);
        if(this.armUpper)this.poseArm(snapshot.clawX,snapshot.clawY,snapshot.clawZ);
        for (const finger of this.fingers) finger.rotation.z = -.65 * (1 - Math.max(0, Math.min(1, snapshot.clawGrip)));
        this.wheel.rotation.y = snapshot.wheelAngle;
        this.wheelBall.visible = Boolean(snapshot.rouletteBallActive);
        if (this.wheelBall.visible) this.wheelBall.position.set(snapshot.rouletteBallX, snapshot.rouletteBallY, snapshot.rouletteBallZ);
        this.shieldLeft.position.y = this.shieldRight.position.y = snapshot.barrier > 0 ? .60 : -1.8;
        this.shieldLeft.visible = this.shieldRight.visible = snapshot.barrier > 0;
        for (let i = 0; i < this.safeLamps.length; i++) this.safeLamps[i].material.emissive.setHex(snapshot.safeMask & (1 << i) ? PALETTE[3 + i] : 0);
        for (let i = 0; i < this.trail.length; i++) this.trail[i].material.emissive.setHex(i < snapshot.snake ? 0xb9d6df : 0);
        for (let i = 0; i < this.bonusLamps.length; i++) this.bonusLamps[i].material.emissive.setHex((snapshot.plinkoMask ?? 0) & (1 << i) ? 0x34ad72 : snapshot.bonusHighlight===i?0xe0b643:0);
        this.reels[0].rotation.x = snapshot.reelAngleA; this.reels[1].rotation.x = snapshot.reelAngleB; this.reels[2].rotation.x = snapshot.reelAngleC;this.reels[3].rotation.x=snapshot.reelAngleD;this.reels[4].rotation.x=snapshot.reelAngleE;
    }
    setCounters(state: MachineCounters): void {
        if (this.disposed) return;
        const key = [state.wallet, state.cleanProgress, state.silverProgress, state.goldProgress, state.queuedDrops, state.totalCollected].join(':');
        if (key === this.counterKey) return;
        this.counterKey = key; this.counters = { ...state }; this.drawCounters();
    }
    private drawCounters(): void {
        const c = this.counters;
        const draw = (map: any, text: string, color: string) => {
            const ctx = map.image.getContext('2d')!; ctx.clearRect(0, 0, map.image.width, map.image.height);
            ctx.fillStyle = '#272b32'; ctx.fillRect(0, 0, map.image.width, map.image.height);
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.font = '500 66px Inter, Arial, sans-serif';
            ctx.fillText(text, map.image.width / 2, 68, map.image.width - 48); map.needsUpdate = true;
        };
        draw(this.displayMap, `NORMAL +1 / WORD        WALLET ${c.wallet}`, '#f1eee5');
        draw(this.silverMap, `SILVER ${Math.max(0, Math.min(3, c.silverProgress))} / 3`, '#dbe2e7');
        draw(this.goldMap, `GOLD ${Math.max(0, Math.min(3, c.goldProgress))} / 3`, '#efd079');
    }
    private drawStatus(): void {
        const ctx = this.stateMap.image.getContext('2d')!; ctx.clearRect(0, 0, 768, 96);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '500 36px Inter, Arial, sans-serif';
        ctx.fillStyle = this.failed ? '#e97c82' : '#c1c6cc'; ctx.fillText(this.stateText, 384, 50, 740); this.stateMap.needsUpdate = true;
    }
    feedback(event: MachineFeedback): void {
        if (this.disposed || this.failed) return;
        this.feedbackKind = event; this.feedbackTime = this.reducedMotion ? .35 : .8;
    }
    resetEffects(): void {
        this.feedbackTime = 0; this.feedbackKind = null;
        for (const lamp of this.wordLamps) lamp.material.emissive.setHex(0);
    }
    wordEvent(tier: number, clean: boolean, chars: number): boolean { return !this.disposed && (this.native?.wordEvent(tier, clean, chars) ?? false); }
    dropCoin(free = false): boolean { return !this.disposed && (this.native?.dropCoin(free) ?? false); }
    triggerClaw(): boolean { return !this.disposed && (this.native?.triggerClaw() ?? false); }
    triggerSpin(): boolean { return !this.disposed && (this.native?.triggerSpin() ?? false); }
    triggerTilt(): boolean { return !this.disposed && (this.native?.tryTilt() ?? false); }
    triggerSkillStop(): boolean { return !this.disposed && (this.native?.trySkillStop() ?? false); }
    update(seconds: number): void {
        if (this.disposed || !Number.isFinite(seconds) || seconds <= 0) return;
        const dt = Math.min(.1, seconds);
        if (this.native) { this.native.update(dt); this.sync(this.native.snapshot(), this.native.bodies()); }
        this.feedbackTime = Math.max(0, this.feedbackTime - dt);
        for (let i = 0; i < this.wordLamps.length; i++) {
            const selected = this.feedbackKind === 'silver' ? 1 : this.feedbackKind === 'gold' ? 2 : 0;
            this.wordLamps[i].material.emissive.setHex(this.feedbackTime > 0 && i === selected ? 0xdac694 : 0);
            this.wordLamps[i].material.emissiveIntensity = this.reducedMotion ? .25 : .5;
        }
        this.render();
    }
    resize(): void {
        if (this.disposed) return;
        const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
        this.renderer.setSize(width, height, false); this.camera.updateMatrixWorld(true);
        // Camera-space fit includes both side mechanisms in portrait without CSS cropping.
        const inverse = this.camera.matrixWorldInverse;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const x of [-5.8, 5.8]) for (const y of [-1.32, 6.18]) for (const z of [-5.2, 3.75]) {
            const corner = new THREE.Vector3(x, y, z).applyMatrix4(inverse);
            minX = Math.min(minX, corner.x); maxX = Math.max(maxX, corner.x); minY = Math.min(minY, corner.y); maxY = Math.max(maxY, corner.y);
        }
        const aspect = width / height, centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
        const halfHeight = Math.max((maxY - minY) / 2, (maxX - minX) / (2 * aspect)) * 1.035;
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
        this.resources.clear(); this.scene.clear(); this.renderer.dispose(); this.renderer.domElement.remove();
    }
}
