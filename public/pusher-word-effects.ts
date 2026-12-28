import * as THREE from 'three';

type Completion = {
    sprite?: any;
    tier: 'common' | 'silver' | 'gold';
    earned: number;
    burstTier: 'silver' | 'gold' | null;
};

type Ghost = {
    sprite: THREE.Sprite;
    age: number;
    position: THREE.Vector3;
    scale: THREE.Vector3;
    opacity: number;
    color: THREE.Color;
    sparkCount: number;
    lifetime: number;
};

const GHOST_LIMIT = 16;
const SPARKS_PER_WORD = 24;
const SPARK_LIMIT = GHOST_LIMIT * (SPARKS_PER_WORD + 1); // one +1 glyph per clean word

/** Scene-local completion feedback. The caller owns the original word sprite. */
export class PusherWordEffects {
    private ghosts: Ghost[] = [];
    private pool: Ghost[] = [];
    private disposed = false;
    private sparks: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;

    constructor(private scene: any) {}

    get activeCount(): number { return this.ghosts.length; }

    complete(word: Completion): void {
        const source = word.sprite;
        if (this.disposed || !source?.isSprite || !source.material?.map?.image) return;
        if (this.ghosts.length === GHOST_LIMIT) this.release(this.ghosts.shift()!);
        const map = new THREE.CanvasTexture(source.material.map.image);
        // Texture.clone/copy flags the shared Source during the copy itself.
        // Supply our own Source so even its version counter stays independent.
        map.copy({ ...source.material.map, source: map.source });
        const material = source.material.clone();
        material.map = map;
        material.transparent = true;
        material.opacity *= .45;
        material.depthTest = false;
        material.depthWrite = false;
        const ghost = this.pool.pop() || {
            sprite: new THREE.Sprite(material), age: 0,
            position: new THREE.Vector3(), scale: new THREE.Vector3(), opacity: 1,
            color: new THREE.Color(), sparkCount: 0, lifetime: .64
        };
        const sprite = ghost.sprite;
        sprite.material = material;
        sprite.position.copy(source.position);
        sprite.quaternion.copy(source.quaternion);
        sprite.scale.copy(source.scale);
        sprite.center.copy(source.center);
        // Completed words stay behind the next active word, even during rapid input.
        sprite.renderOrder = source.renderOrder - 1;
        ghost.age = 0;
        ghost.position.copy(sprite.position);
        ghost.scale.copy(sprite.scale);
        ghost.opacity = material.opacity;
        const minted = Number.isFinite(word.earned) && word.earned > 0;
        const palette = word.burstTier || (word.tier === 'common' ? (minted ? 'gold' : 'common') : word.tier);
        ghost.color.setHex(palette === 'gold' ? 0xffc65c : palette === 'silver' ? 0xbde8ff : 0xc8e2dd);
        ghost.sparkCount = word.burstTier === 'gold' ? 24 : word.burstTier === 'silver' ? 18 : minted ? 10 : word.tier === 'common' ? 4 : 8;
        ghost.lifetime = word.burstTier ? .72 : .64;
        this.ghosts.push(ghost);
        this.scene.add(sprite);
        this.drawSparks();
    }

    update(deltaSeconds: number): void {
        if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
        const dt = Math.min(.1, deltaSeconds);
        for (let i = this.ghosts.length - 1; i >= 0; i--) {
            const ghost = this.ghosts[i];
            ghost.age += dt;
            if (ghost.age >= ghost.lifetime) {
                this.release(ghost);
                this.ghosts.splice(i, 1);
                continue;
            }
            const t = ghost.age / ghost.lifetime;
            // A quick restrained pop, then a gentle rise in logical scene units.
            const pop = 1 + .08 * Math.sin(Math.PI * Math.min(1, ghost.age / .32));
            ghost.sprite.scale.copy(ghost.scale).multiplyScalar(pop);
            ghost.sprite.position.y = ghost.position.y + 40 * (1 - (1 - t) ** 2);
            ghost.sprite.material.opacity = ghost.opacity * (1 - t * t);
        }
        this.drawSparks();
    }

    private createSparks(): void {
        const geometry = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['color', 3], ['alpha', 1], ['glyph', 1]] as const) {
            geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(SPARK_LIMIT * size), size).setUsage(THREE.DynamicDrawUsage));
        }
        const material = new THREE.ShaderMaterial({
            transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
            vertexShader: `
                attribute vec3 color;
                attribute float alpha;
                attribute float glyph;
                varying float vGlyph;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    vColor = color;
                    vAlpha = alpha;
                    vGlyph = glyph;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = glyph > 0.5 ? 34.0 + 5.0 * alpha : 5.0;
                }`,
            fragmentShader: `
                varying vec3 vColor;
                varying float vAlpha;
                varying float vGlyph;
                float rect(vec2 p, vec2 center, vec2 halfSize) {
                    vec2 edge = abs(p - center) - halfSize;
                    return 1.0 - smoothstep(-0.014, 0.014, max(edge.x, edge.y));
                }
                void main() {
                    float glow = 1.0 - smoothstep(0.12, 0.5, length(gl_PointCoord - 0.5));
                    if (vGlyph > 0.5) {
                        vec2 p = gl_PointCoord;
                        float plus = max(rect(p, vec2(0.28, 0.5), vec2(0.17, 0.036)), rect(p, vec2(0.28, 0.5), vec2(0.036, 0.17)));
                        float one = max(rect(p, vec2(0.71, 0.5), vec2(0.04, 0.23)), rect(p, vec2(0.71, 0.73), vec2(0.14, 0.035)));
                        one = max(one, rect(p, vec2(0.66, 0.29), vec2(0.085, 0.035)));
                        glow = max(plus, one);
                    }
                    gl_FragColor = vec4(vColor, vAlpha * glow);
                    #include <colorspace_fragment>
                }`
        });
        this.sparks = new THREE.Points(geometry, material);
        this.sparks.frustumCulled = false;
    }

    /** All word showers share one fixed-capacity draw and allocation-free ticks. */
    private drawSparks(): void {
        if (!this.ghosts.length) {
            if (this.sparks) {
                this.sparks.geometry.setDrawRange(0, 0);
                this.scene.remove(this.sparks);
            }
            return;
        }
        if (!this.sparks) this.createSparks();
        const sparks = this.sparks!;
        const positions = sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
        const colors = sparks.geometry.getAttribute('color') as THREE.BufferAttribute;
        const alphas = sparks.geometry.getAttribute('alpha') as THREE.BufferAttribute;
        const glyphs = sparks.geometry.getAttribute('glyph') as THREE.BufferAttribute;
        let count = 0;
        sparks.renderOrder = 101;
        for (const ghost of this.ghosts) {
            const age = ghost.age, t = age / ghost.lifetime;
            const cx = ghost.position.x + (.5 - ghost.sprite.center.x) * ghost.scale.x;
            const cy = ghost.position.y + (.5 - ghost.sprite.center.y) * ghost.scale.y;
            const rx = Math.min(90, Math.abs(ghost.scale.x) * .46);
            const ry = Math.min(24, Math.abs(ghost.scale.y) * .48);
            sparks.renderOrder = Math.max(sparks.renderOrder, ghost.sprite.renderOrder + 1);
            for (let i = 0; i < ghost.sparkCount; i++, count++) {
                const angle = i * 2.399963229728653 + .4;
                const x = Math.cos(angle), y = Math.sin(angle);
                const speed = 24 + (i % 4) * 8;
                positions.setXYZ(count, cx + x * (rx + speed * age), cy + y * (ry + speed * age) + 40 * age - 24 * age * age, ghost.position.z);
                colors.setXYZ(count, ghost.color.r, ghost.color.g, ghost.color.b);
                alphas.setX(count, .75 * (1 - t) ** 1.3); glyphs.setX(count, 0);
            }
            // The +1 is a small vector glyph inside the SAME Points draw.
            // It means one clean word, not an extra coin or wallet credit.
            positions.setXYZ(count, cx, cy + Math.min(30, Math.abs(ghost.scale.y) * .4) + 16 + 55 * age, ghost.position.z);
            colors.setXYZ(count, ghost.color.r, ghost.color.g, ghost.color.b);
            alphas.setX(count, .95 * (1 - t)); glyphs.setX(count, 1); count++;
        }
        sparks.geometry.setDrawRange(0, count);
        positions.needsUpdate = colors.needsUpdate = alphas.needsUpdate = glyphs.needsUpdate = true;
        if (sparks.parent !== this.scene) this.scene.add(sparks);
    }

    private release(ghost: Ghost): void {
        this.scene.remove(ghost.sprite);
        ghost.sprite.material.map?.dispose();
        ghost.sprite.material.map = null;
        ghost.sprite.material.dispose();
        // THREE.Sprite's built-in quad is shared, not owned by this effect.
        this.pool.push(ghost);
    }

    reset(): void {
        for (const ghost of this.ghosts) this.release(ghost);
        this.ghosts.length = 0;
        if (this.sparks) {
            this.scene.remove(this.sparks);
            this.sparks.geometry.dispose();
            this.sparks.material.dispose();
            this.sparks = null;
        }
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.reset();
        this.pool.length = 0;
    }
}
