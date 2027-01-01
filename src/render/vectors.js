import { BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import { AUD_TO_KMS } from '../sim/constants.js';
import { dirToScene } from './space.js';

const MAX = 64, SEG = 4; // segments per arrow: shaft, two heads, spare
const dir = new Vector3(), side = new Vector3(), tip = new Vector3(), view = new Vector3();
const VELOCITY = new Color('#54ff9f'), GRAVITY = new Color('#ff5d5d'), AXIS = new Color('#6ab7ff');

// velocity (green), pull (red) and rotation axis (blue) of every body, as on the original
export class Vectors {
    constructor() {
        const g = new BufferGeometry();
        this.position = new BufferAttribute(new Float32Array(MAX * 3 * SEG * 2 * 3), 3);
        this.color = new BufferAttribute(new Float32Array(MAX * 3 * SEG * 2 * 3), 3);
        g.setAttribute('position', this.position); g.setAttribute('color', this.color);
        this.lines = new LineSegments(g, new LineBasicMaterial({ vertexColors: true }));
        this.lines.frustumCulled = false;
        this.group = new Group().add(this.lines);
    }

    push(a, b, c) {
        for (const p of [a, b]) { this.position.setXYZ(this.n, p.x, p.y, p.z); this.color.setXYZ(this.n, c.r, c.g, c.b); this.n++; }
    }

    arrow(from, d, length, color, camera) {
        tip.copy(from).addScaledVector(d, length);
        this.push(from, tip, color);
        side.crossVectors(d, view.copy(camera.position).sub(from)).normalize();
        const back = tip.clone().addScaledVector(d, -length * 0.14);
        this.push(tip, back.clone().addScaledVector(side, length * 0.06), color);
        this.push(tip, back.addScaledVector(side, -length * 0.06), color);
    }

    update(stage, visible, camera, pixelAngle) {
        this.group.visible = visible;
        if (!visible) return;
        this.n = 0;
        for (const b of stage.system.bodies.slice(0, MAX)) {
            const x = stage.target(b.id);
            if (!x?.shown || this.n > this.position.count - 20) continue;
            const px = x.distance * pixelAngle, base = Math.max(x.radius() * 1.05, px * 2);
            const speed = Math.hypot(...b.vel) * AUD_TO_KMS, pull = Math.hypot(...b.acc);
            if (speed > 0.05) { dirToScene(b.vel, dir).normalize(); this.arrow(x.scene, dir, base + px * 26 * Math.sqrt(speed), VELOCITY, camera); }
            if (pull > 0 && b.type !== 'star') { dirToScene(b.acc, dir).normalize(); this.arrow(x.scene, dir, base + px * Math.min(150, 150 + 12 * Math.log10(pull / 3e-4)), GRAVITY, camera); }
            const pole = stage.views.get(b.id)?.pole;
            if (pole && x.pixels > 6) this.push(x.scene.clone().addScaledVector(pole, -x.radius() * 1.7), x.scene.clone().addScaledVector(pole, x.radius() * 1.7), AXIS);
        }
        this.position.needsUpdate = this.color.needsUpdate = true;
        this.lines.geometry.setDrawRange(0, this.n);
    }
}
