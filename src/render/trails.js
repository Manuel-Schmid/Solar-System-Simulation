import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Line, ShaderMaterial } from 'three';
import { toScene, UNITS } from './space.js';

const MAX = 1400;

// The real path behind every body. A ring buffer of fixed size, so it can run for days.
export class Trails {
    constructor() { this.group = new Group(); this.lines = new Map(); }

    make(color) {
        const g = new BufferGeometry();
        // every point is stored twice, that way the visible part is always one piece of memory
        g.setAttribute('position', new BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
        const index = new Float32Array(MAX * 2).map((_, i) => i);
        g.setAttribute('aIndex', new BufferAttribute(index, 1));
        const line = new Line(g, new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uColor: { value: new Color(color) }, uStart: { value: 0 }, uCount: { value: 1 } },
            vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aIndex; uniform float uStart, uCount; varying float vAge;
void main() { vAge = (aIndex - uStart) / uCount; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
            fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; varying float vAge; void main() {
#include <logdepthbuf_fragment>
gl_FragColor = vec4(uColor * vAge * .9, 1.); }`,
        }));
        line.frustumCulled = false;
        line.renderOrder = -2;
        this.group.add(line);
        return { line, head: 0, count: 0, last: null };
    }

    update(system, visible, targets) {
        this.group.visible = visible;
        if (!visible) { if (this.lines.size) this.clear(); return; }
        toScene([0, 0, 0], this.group.position);
        for (const [id, trail] of this.lines) if (!system.get(id)) { trail.line.removeFromParent(); trail.line.geometry.dispose(); this.lines.delete(id); }
        for (const b of system.bodies) {
            if (!this.lines.has(b.id)) this.lines.set(b.id, this.make(targets.get(b.id)?.color ?? '#fff'));
            const trail = this.lines.get(b.id), p = b.pos, l = trail.last;
            const far = Math.hypot(...p), step = l ? Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) : Infinity;
            const a = trail.line.geometry.attributes.position, write = i => a.setXYZ(i, p[0] * UNITS, p[2] * UNITS, -p[1] * UNITS);
            if (step > 0.006 * far + 1e-5) {
                trail.head = (trail.head + 1) % MAX;
                trail.count = Math.min(MAX, trail.count + 1);
                trail.last = [...p];
            }
            write(trail.head); write(trail.head + MAX);
            a.needsUpdate = true;
            const start = trail.head + MAX - trail.count + 1;
            trail.line.geometry.setDrawRange(start, trail.count);
            trail.line.material.uniforms.uStart.value = start;
            trail.line.material.uniforms.uCount.value = Math.max(1, trail.count);
        }
    }

    clear() { for (const { line } of this.lines.values()) { line.removeFromParent(); line.geometry.dispose(); line.material.dispose(); } this.lines.clear(); }
}
