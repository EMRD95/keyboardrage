const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, 'public/pusher-deluxe-machine.ts');
const source = fs.readFileSync(sourcePath, 'utf8');

// A compile-time frozen contract, NOT a simulated physics implementation.
const contract = `
export type DeluxeBody={id:number;kind:number;position:[number,number,number];rotation:[number,number,number,number]};
export type DeluxeSnapshot={time:number;pusherZ:number;coins:number;collected:number;lost:number;clawPhase:number;wheelPhase:number;wheelAngle:number;clawX:number;clawY:number;clawZ:number;clawGrip:number;slotA:number;slotB:number;slotC:number;slotPhase:number;snake:number;safeMask:number;vaultOpen:number;barrier:number;towerPending:number;clawQueued:number;spinQueued:number;coinPending:number;bonus:number;version:number;skillStop:number;tiltCooldown:number;skillCooldown:number;hopperX:number;combo:number;capacitor:number;reelAngleA:number;reelAngleB:number;reelAngleC:number;reelsQueued:number;reelsActive:number;eventCode:number;flipperAngle:number;overdriveTime:number;towersBuilt:number;wordCount:number;pointerAngle:number;hopperTargetX:number;cleanWords:number;reserved:number;poolCapacity:number;rainPending:number;jackpotMeter:number;plinkoMask:number;plinkoLastBin:number;rouletteBallActive:number;rouletteBallX:number;rouletteBallY:number;rouletteBallZ:number;wheelSector:number;plinkoActiveCount:number;wheelSectors:number;plinkoBinCount:number;reelAngleD:number;reelAngleE:number;slotD:number;slotE:number;bonusHighlight:number;readerR:number;readerG:number;readerB:number;snakeJackpot:number;slotWin:number;upperShelfZ:number};
export declare class DeluxePusherRuntime {
static create(onCollect:(count:number)=>void):Promise<DeluxePusherRuntime>;
wordEvent(tier:number,clean:boolean,chars:number):boolean; update(seconds:number):void; dropCoin(free?:boolean):boolean; triggerClaw():boolean; triggerSpin():boolean;
setSkillStop(value:boolean):void; tilt():void; tryTilt():boolean; trySkillStop():boolean; snapshot():DeluxeSnapshot; bodies():DeluxeBody[]; dispose():void;
}`;

test('renderer typechecks against the frozen native API without needing WASM', () => {
    const options = { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, noEmit: true, skipLibCheck: true };
    const host = ts.createCompilerHost(options);
    const runtimePath = path.join(root, 'public/pusher-deluxe-runtime.ts');
    const originalRead = host.readFile.bind(host), originalExists = host.fileExists.bind(host);
    host.fileExists = file => file === runtimePath || originalExists(file);
    host.readFile = file => file === runtimePath ? contract : originalRead(file);
    const program = ts.createProgram([sourcePath], options, host);
    const diagnostics = ts.getPreEmitDiagnostics(program).filter(d => d.file?.fileName === sourcePath);
    assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: f => f, getCurrentDirectory: () => root, getNewLine: () => '\n' }));
});

test('emitted renderer loads only Three and native runtime, never legacy Cannon', () => {
    const result = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 }, reportDiagnostics: true });
    assert.equal(result.diagnostics.length, 0);
    const file = ts.createSourceFile('renderer.js', result.outputText, ts.ScriptTarget.ES2020, true);
    const imports = file.statements.filter(ts.isImportDeclaration).map(node => node.moduleSpecifier.text);
    assert.deepEqual(imports, ['/node_modules/three/build/three.module.js', './pusher-deluxe-runtime.js','./pusher-physx.js']);
});

test('renderer has no private scheduling, network, randomness, input controller or iframe', () => {
    const file = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.ES2020, true);
    const forbidden = new Set(['setTimeout', 'setInterval', 'requestAnimationFrame', 'fetch', 'XMLHttpRequest']);
    function visit(node) {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) assert.ok(!forbidden.has(node.expression.text), node.expression.text);
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) assert.notEqual(node.expression.getText(file), 'Math.random');
        if (ts.isStringLiteral(node)) assert.ok(!['iframe', 'input', 'keydown', 'keyup', 'pointerdown'].includes(node.text), node.text);
        ts.forEachChild(node, visit);
    }
    visit(file);
});

test('all required passive-machine entry points remain exported', () => {
    const file = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.ES2020, true);
    const machine = file.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'PusherMachine');
    assert.ok(machine);
    const names = machine.members.filter(ts.isMethodDeclaration).map(node => node.name.getText(file));
    for (const method of ['ready', 'resize', 'update', 'dropCoin', 'triggerClaw', 'triggerSpin', 'triggerTilt', 'triggerSkillStop', 'feedback', 'setCounters', 'resetEffects', 'wordEvent', 'dispose']) assert.ok(names.includes(method), method);
});

const vm = require('node:vm');
const THREE = require('three');
const geometryExports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'public/pusher-physx.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:geometryExports,require:()=>({default:()=>{throw Error('SDK must not initialize in geometry-only tests');}})});
const emitted = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
const moduleExports = {};
vm.runInNewContext(emitted, {exports:moduleExports, require: id => {
    if (id.includes('three.module')) return THREE;
    if(id==='./pusher-physx.js')return geometryExports;
    if (id === './pusher-deluxe-runtime.js') return {DeluxePusherRuntime:class {}};
    throw Error('unexpected runtime dependency: '+id);
}});
const PusherMachine = moduleExports.PusherMachine;
function poseFixture() {
    const machine = Object.create(PusherMachine.prototype);
    const object = () => new THREE.Object3D();
    Object.assign(machine, {lowerFace:object(),upperFace:object(),upperDeck:object(),claw:object(),clawCable:object(),
        fingers:[],wheel:object(),wheelBall:object(),shieldLeft:object(),shieldRight:object(),
        safeLamps:[],trail:[],bonusLamps:[],reels:[object(),object(),object(),object(),object()],
        reducedMotion:false,dummy:object(),offsetMatrix:new THREE.Matrix4(),matrix:new THREE.Matrix4()});
    const geometry = new THREE.CylinderGeometry(.15,.15,.055,20), material = new THREE.MeshBasicMaterial();
    machine.batches = Array.from({length:9},()=>({mesh:new THREE.InstancedMesh(geometry,material,500),detail:new THREE.InstancedMesh(geometry,material,500),count:0,offset:.03}));
    const snapshot = {};
    const bodyType = contract.match(/export type DeluxeSnapshot=\{([^}]+)\}/)[1];
    for(const part of bodyType.split(';')) if(part.includes(':'))snapshot[part.split(':')[0]]=0;
    snapshot.poolCapacity=500;
    return {machine,snapshot,dispose(){geometry.dispose();material.dispose();machine.batches.forEach(b=>{b.mesh.dispose();b.detail.dispose();});}};
}
test('500 genuine snapshot bodies use exact poses, with a global defensive cap',()=>{
    const f=poseFixture();
    const bodies=Array.from({length:501},(_,id)=>({id,kind:0,position:[id*.001,.03,2],rotation:[0,0,0,1]}));
    f.machine.sync(f.snapshot,bodies);
    assert.equal(f.machine.batches.reduce((sum,b)=>sum+b.mesh.count,0),500);
    const matrix=new THREE.Matrix4();f.machine.batches[0].mesh.getMatrixAt(499,matrix);
    assert.ok(Math.abs(matrix.elements[12]-.499)<1e-6);
    assert.ok(Math.abs(matrix.elements[13]-.03)<1e-6);
    f.machine.sync(f.snapshot,[]);assert.equal(f.machine.batches[0].mesh.count,0);
    f.dispose();
});
test('all mechanical visuals track native angles, including reduced-motion mode',()=>{
    const f=poseFixture();Object.assign(f.snapshot,{reelAngleA:.6,reelAngleB:1.7,reelAngleC:-2.4,reelAngleD:.9,reelAngleE:-1.2,wheelAngle:2.1,pusherZ:-1.5,upperShelfZ:-2.405,rouletteBallActive:1,rouletteBallX:-4,rouletteBallY:1.3,rouletteBallZ:.6});
    for(const reduced of [false,true]) {
        f.machine.reducedMotion=reduced;f.machine.sync(f.snapshot,[]);
        assert.deepEqual(f.machine.reels.map(r=>r.rotation.x),[.6,1.7,-2.4,.9,-1.2]);
        assert.equal(f.machine.wheel.rotation.y,2.1);assert.equal(f.machine.wheel.rotation.z,0);
        assert.equal(f.machine.wheelBall.visible,true);assert.deepEqual(f.machine.wheelBall.position.toArray(),[-4,1.3,.6]);
        assert.equal(f.machine.upperDeck.position.z,-2.405);assert.ok(Math.abs(f.machine.lowerFace.position.z-(f.snapshot.upperShelfZ+2.295))<1e-9);
    }
    f.snapshot.rouletteBallActive=0;f.machine.sync(f.snapshot,[]);assert.equal(f.machine.wheelBall.visible,false);
    f.dispose();
});
test('word events delegate receipt acceptance, never create renderer rewards',()=>{
    const machine=Object.create(PusherMachine.prototype), receipts=[];
    assert.equal(machine.wordEvent(2,true,12),false);
    machine.native={wordEvent(...args){receipts.push(args);return args[1];}};
    assert.equal(machine.wordEvent(2,true,12),true);assert.equal(machine.wordEvent(1,false,3),false);
    assert.deepEqual(receipts,[[2,true,12],[1,false,3]]);
    machine.disposed=true;assert.equal(machine.wordEvent(0,true,4),false);assert.equal(receipts.length,2);
});
test('counter snapshots are copied and identical counters do not redraw',()=>{
    const machine=Object.create(PusherMachine.prototype);let draws=0;machine.drawCounters=()=>draws++;
    const counters={wallet:10,cleanProgress:0,silverProgress:2,goldProgress:1,queuedDrops:3,totalCollected:4};
    machine.setCounters(counters);machine.setCounters({...counters});assert.equal(draws,1);
    counters.wallet=99;assert.equal(machine.counters.wallet,10);
    machine.setCounters(counters);assert.equal(draws,2);
});
test('native frames do not rewrite compact readout textures',()=>{
    const f=poseFixture();let draws=0;f.machine.drawCounters=()=>draws++;f.machine.drawStatus=()=>draws++;
    f.machine.sync(f.snapshot,[]);f.snapshot.safeMask=7;f.machine.sync(f.snapshot,[]);
    assert.equal(draws,0);f.dispose();
});
function lifecycleFixture(create) {
    const canvases=[];
    const document={createElement(tag){assert.equal(tag,'canvas');const canvas={width:0,height:0,style:{},setAttribute(){},remove(){this.removed=true;},getContext(){return {fillRect(){},clearRect(){},strokeRect(){},fillText(){}};}};canvases.push(canvas);return canvas;}};
    class Renderer {
        constructor(){this.domElement=document.createElement('canvas');this.capabilities={getMaxAnisotropy:()=>1};}
        setPixelRatio(){} setSize(){} render(){} dispose(){this.disposed=true;}
    }
    const exports={};
    vm.runInNewContext(emitted,{exports,document,require:id=>id.includes('three.module')?{...THREE,WebGLRenderer:Renderer}:id==='./pusher-physx.js'?geometryExports:{DeluxePusherRuntime:{create}}});
    const host={clientWidth:390,clientHeight:844,appendChild(canvas){this.canvas=canvas;}};
    return {machine:new exports.PusherMachine(host,()=>{}),host,canvases};
}
test('five-drum housing overlaps every reel and keeps its red trim attached',async(t)=>{
    const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});
    try {
        // Inspect actual constructor meshes and Three world bounds, not copied dimensions.
        const rootMesh=(color,y)=>f.machine.scene.children.find(o=>o.isMesh&&o.geometry.type==='ExtrudeGeometry'&&o.material.color.getHex()===color&&o.position.x===0&&o.position.y===y);
        const housing=rootMesh(0xeeeae1,5.05),trim=rootMesh(0xd94750,5.36);
        assert.ok(housing,'ivory drum housing');assert.ok(trim,'red housing trim');
        f.machine.scene.updateMatrixWorld(true);
        const housingBounds=new THREE.Box3().setFromObject(housing),trimBounds=new THREE.Box3().setFromObject(trim);
        const reelBounds=Array.from(f.machine.reels,reel=>new THREE.Box3().setFromObject(reel));
        t.diagnostic(JSON.stringify({housingZ:[housingBounds.min.z,housingBounds.max.z],drumZ:[reelBounds[0].min.z,reelBounds[0].max.z],trimZ:[trimBounds.min.z,trimBounds.max.z]}));
        assert.equal(reelBounds.length,5);
        reelBounds.forEach((bounds,i)=>{
            assert.ok(housingBounds.intersectsBox(bounds),`housing must overlap drum ${i}, not float in front of it`);
            assert.ok(housingBounds.min.x<=bounds.min.x&&housingBounds.max.x>=bounds.max.x,`housing spans drum ${i}`);
            assert.ok(housingBounds.min.z<bounds.min.z,'housing sits behind the exposed drum faces');
        });
        assert.ok(housingBounds.intersectsBox(trimBounds),'red trim must touch the housing');
        assert.ok(Math.abs(trim.position.z-housing.position.z-.26)<1e-9,'original trim depth offset is preserved');
        assert.ok(Math.abs(trim.position.y-housing.position.y-.31)<1e-9,'original trim height offset is preserved');
    } finally { f.machine.dispose(); }
});

test('native initialization rejection retains the cabinet until explicit disposal',async()=>{
    const error=Error('actual module unavailable');
    const f=lifecycleFixture(()=>Promise.reject(error));
    await assert.rejects(f.machine.ready(),/actual module unavailable/);
    assert.equal(f.machine.failed,true);assert.equal(f.host.canvas.removed,undefined);
    assert.equal(f.machine.dropCoin(),false);assert.match(f.machine.stateText,/UNAVAILABLE/);
    f.machine.dispose();assert.equal(f.host.canvas.removed,true);assert.equal(f.machine.resources.size,0);
});
test('late native creation after theme exit is immediately disposed without rendering',async()=>{
    let resolve,disposed=0;
    const f=lifecycleFixture(()=>new Promise(r=>resolve=r));
    f.machine.dispose();resolve({dispose(){disposed++;}});await f.machine.ready();
    assert.equal(disposed,1);assert.equal(f.host.canvas.removed,true);
    f.machine.dispose();assert.equal(disposed,1);
});
test('disposal releases each registered GPU resource exactly once',async()=>{
    const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});
    const counts=new Map();for(const resource of f.machine.resources){counts.set(resource,0);resource.addEventListener('dispose',()=>counts.set(resource,counts.get(resource)+1));}
    f.machine.dispose();f.machine.dispose();
    assert.ok(counts.size>50);assert.ok([...counts.values()].every(n=>n===1));
});
test('wheel holes remain open through every plate layer and lower edges have no blocking trim',async()=>{
    const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});
    f.machine.scene.updateMatrixWorld(true);
    for(let i=0;i<6;i++) {
        const a=i*Math.PI/3,ray=new THREE.Raycaster(new THREE.Vector3(-4.2+Math.cos(a)*.73,2,.25+Math.sin(a)*.73),new THREE.Vector3(0,-1,0),0,1.1);
        assert.equal(ray.intersectObject(f.machine.wheel,true).length,0,'through-hole '+i);
    }
    // A coin leaving a side/front edge must not appear to pass through an ivory rail.
    for(const [origin,direction] of [[[-3.5,.12,1.5],[1,0,0]],[[3.5,.12,1.5],[-1,0,0]],[[0,.12,3.8],[0,0,-1]]]) {
        const ray=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction),0,.6);
        const hits=ray.intersectObjects(f.machine.scene.children,true).filter(h=>h.object.visible&&h.object.type==='Mesh');
        assert.equal(hits.length,0,'open deck edge '+origin);
    }
    for(const [width,height] of [[1440,1000],[390,844]]) {
        f.host.clientWidth=width;f.host.clientHeight=height;f.machine.resize();
        for(const world of [[-5.65,1.1,.25],[5.73,4.3,-1.65],[0,5.7,-2.9],[0,-1.2,3.6]]) {
            const projected=new THREE.Vector3(...world).project(f.machine.camera);
            assert.ok(Math.abs(projected.x)<=1&&Math.abs(projected.y)<=1,'camera fit '+world);
        }
    }
    f.machine.dispose();
});

test('articulated arm stays inside the cabinet during every tray pickup',async()=>{
 const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});
 for(const x of [3.5,4.2,4.9])for(const z of [-1.15,-.65,-.15]){f.machine.poseArm(x,1.48,z);const e=f.machine.armElbow.position;assert.ok(e.x<5.8&&e.x> -3&&e.y>1.1&&e.y<5.8&&Math.abs(e.z)<3.75,`elbow outside machine: ${e.toArray()}`);}
 f.machine.dispose();
});

test('silver readout is not occluded by the arm pedestal',async()=>{
 const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});let panel;f.machine.scene.traverse(o=>{if(o.material?.map===f.machine.silverMap)panel=o;});assert.ok(panel);f.machine.scene.updateMatrixWorld(true);const p=panel.getWorldPosition(new THREE.Vector3()),d=f.machine.camera.getWorldDirection(new THREE.Vector3()),ray=new THREE.Raycaster(p.clone().addScaledVector(d,-30),d),hits=ray.intersectObjects(f.machine.scene.children,true).filter(h=>h.object.material?.opacity>=.7);assert.equal(hits[0]?.object===panel,true,'the center of the silver readout must be visible from the actual orthographic camera');f.machine.dispose();
});

test('sliding shelf keeps rigid dimensions and a surface reference attached to its own UVs',async()=>{
 const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});const shelf=f.machine.upperDeck,materials=Array.isArray(shelf.material)?shelf.material:[shelf.material],top=materials[2];assert.ok(top?.map?.isCanvasTexture,'moving metal needs fixed surface detail rather than a featureless expanding-looking silhouette');const map=top.map,version=map.version,geometry=shelf.geometry,uv=Array.from(geometry.attributes.uv.array);let size;
 for(const z of [-1.005,-1.705,-2.405,-1.005]){shelf.position.z=z;shelf.updateMatrixWorld(true);const current=new THREE.Box3().setFromObject(shelf).getSize(new THREE.Vector3()).toArray();if(size)assert.deepEqual(current,size);else size=current;assert.deepEqual(shelf.scale.toArray(),[1,1,1]);assert.equal(shelf.geometry,geometry);assert.equal(top.map,map);assert.equal(map.version,version);assert.deepEqual(Array.from(geometry.attributes.uv.array),uv);}f.machine.dispose();
});

test('calibrated cabinet puts the sloped pegboard between left wheel and right claw',async()=>{
    const f=lifecycleFixture(()=>Promise.reject(Error('offline')));await f.machine.ready().catch(()=>{});
    const board=f.machine.scene.getObjectByName('physical-pegboard');assert.ok(board,'central pegboard');
    assert.deepEqual(board.position.toArray(),[0,3.15,-2.50]);assert.equal(board.rotation.x,.86);
    assert.deepEqual(f.machine.wheel.position.toArray(),[-4.2,1.05,.25]);
    assert.deepEqual(f.machine.claw.position.toArray(),[4.2,3.8,-.65]);
    const heights=[];f.machine.wheel.traverse(o=>{const p=o.geometry?.getAttribute('position');if(p)for(let i=0;i<p.count;i++)heights.push(p.getY(i));});
    assert.ok(Math.max(...heights)>=.399,'visible wheel includes the actual raised dish rim, not a flat substitute');
    assert.deepEqual(Array.from(f.machine.reels,r=>r.position.toArray()),[[-1.26,5.05,-4.05],[-.63,5.05,-4.05],[0,5.05,-4.05],[.63,5.05,-4.05],[1.26,5.05,-4.05]]);
    const plate=f.machine.scene.getObjectByName('perforated-wheel-plate');assert.ok(plate);
    assert.ok(!f.machine.scene.getObjectByName('claw-overhead-track'),'no disconnected overhead scaffold');
    assert.ok(f.machine.scene.getObjectByName('claw-arm-upper'));assert.ok(f.machine.scene.getObjectByName('claw-arm-fore'),'automatic articulated arm connects to the claw');
    const letters=[];board.traverse(o=>{if(o.name==='bonus-letter')letters.push(o);});
    assert.equal(letters.length,5);assert.ok(letters.every(o=>o.material.map.image.width===128),'single letters fill their texture');
    const pegs=[];board.traverse(o=>{if(o.name==='physical-peg')pegs.push(o);});assert.equal(pegs.length,60);
    assert.doesNotMatch(source,/OVERDRIVE|TOKEN FOUNDRY|COMBO|CHARGE|drawTelemetry|this\.pointer|this\.hopper|this\.flipper/);
    f.machine.dispose();
});
