const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, 'public/pusher-native-machine.ts');
const source = fs.readFileSync(sourcePath, 'utf8');

// A compile-time frozen contract, NOT a simulated physics implementation.
const contract = `
export type NativeBody={id:number;kind:number;position:[number,number,number];rotation:[number,number,number,number]};
export type NativeSnapshot={time:number;pusherZ:number;coins:number;collected:number;lost:number;clawPhase:number;wheelPhase:number;wheelAngle:number;clawX:number;clawY:number;clawZ:number;clawGrip:number;slotA:number;slotB:number;slotC:number;slotPhase:number;snake:number;safeMask:number;vaultOpen:number;barrier:number;towerPending:number;clawQueued:number;spinQueued:number;coinPending:number;bonus:number;version:number;skillStop:number;tiltCooldown:number;skillCooldown:number};
export declare class NativePusherRuntime {
static create(onCollect:(count:number)=>void):Promise<NativePusherRuntime>;
update(seconds:number):void; dropCoin(free?:boolean):boolean; triggerClaw():boolean; triggerSpin():boolean;
setSkillStop(value:boolean):void; tilt():void; tryTilt():boolean; trySkillStop():boolean; snapshot():NativeSnapshot; bodies():NativeBody[]; dispose():void;
}`;

test('renderer typechecks against the frozen native API without needing WASM', () => {
    const options = { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, noEmit: true, skipLibCheck: true };
    const host = ts.createCompilerHost(options);
    const runtimePath = path.join(root, 'public/pusher-native-runtime.ts');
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
    assert.deepEqual(imports, ['/node_modules/three/build/three.module.js', './pusher-native-runtime.js']);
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
    for (const method of ['ready', 'resize', 'update', 'dropCoin', 'triggerClaw', 'triggerSpin', 'triggerTilt', 'triggerSkillStop', 'feedback', 'setCounters', 'resetEffects', 'dispose']) assert.ok(names.includes(method), method);
});
