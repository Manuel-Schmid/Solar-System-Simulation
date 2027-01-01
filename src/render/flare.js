import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';

// place on the line from the star through the middle of the picture, size, colour, 1 = ring
const GHOSTS = [[0.35, 0.05, '#7fb4ff', 0], [0.62, 0.025, '#ffd9a0', 0], [0.9, 0.11, '#8f7bff', 1], [1.25, 0.04, '#9dffcf', 0], [1.5, 0.19, '#ff9a5a', 1], [1.85, 0.07, '#6fa8ff', 0]];
const v = new Vector3();

// reflections inside the lens when a star is in the picture, gone as soon as something covers it
export class Flare extends Mesh {
    constructor() {
        const pos = [], info = [], col = [], idx = [], c = new Color();
        GHOSTS.forEach(([at, size, color, ring], i) => {
            c.set(color);
            for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); info.push(at, size, ring); col.push(c.r, c.g, c.b); }
            idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        });
        const g = new BufferGeometry();
        for (const [name, data] of [['position', pos], ['aInfo', info], ['aColor', col]]) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3));
        g.setIndex(idx);
        super(g, new ShaderMaterial({
            transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
            uniforms: { uSun: { value: new Vector2() }, uAspect: { value: 1 }, uPower: { value: 0 } },
            vertexShader: 'attribute vec3 aInfo, aColor; uniform vec2 uSun; uniform float uAspect; varying vec2 vP; varying vec3 vC; varying float vR; void main() { vP = position.xy; vC = aColor; vR = aInfo.z; gl_Position = vec4(uSun * (1. - aInfo.x) + position.xy * aInfo.y * vec2(1. / uAspect, 1.), 0., 1.); }',
            fragmentShader: 'uniform float uPower; varying vec2 vP; varying vec3 vC; varying float vR; void main() { float d = length(vP), disc = (1. - smoothstep(.85, 1., d)) * (.35 + .65 * d * d), k = (d - .88) * 14., ring = exp(-k * k); gl_FragColor = vec4(vC * mix(disc, ring, vR) * uPower * .04, 1.); }',
        }));
        this.frustumCulled = false;
        this.renderOrder = 50;
        this.power = 0;
    }

    update(stage, camera, dt) {
        const star = stage.starBodies[0] && stage.target(stage.starBodies[0].id);
        let goal = 0;
        if (star) {
            v.copy(star.scene).project(camera);
            const inside = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
            if (inside && star.pixels < stage.engine.height * 0.2) {
                goal = Math.min(1, 0.35 + star.pixels / 40);
                const d = star.scene.clone().sub(camera.position), L = d.length(); d.divideScalar(L);
                for (const t of stage.targets.values()) {
                    if (t === star || t.pixels < 2) continue;
                    const c = t.scene.clone().sub(camera.position), along = c.dot(d);
                    if (along > 0 && along < L) goal *= Math.min(1, Math.max(0, (c.addScaledVector(d, -along).length() / t.radius() - 0.98) * 25));
                }
                this.material.uniforms.uSun.value.set(v.x, v.y);
            }
        }
        this.power += (goal - this.power) * Math.min(1, dt * 12);
        this.visible = this.power > 0.01;
        this.material.uniforms.uPower.value = this.power;
        this.material.uniforms.uAspect.value = camera.aspect;
    }
}
