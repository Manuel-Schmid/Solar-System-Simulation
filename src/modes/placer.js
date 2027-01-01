import { AdditiveBlending, BufferAttribute, BufferGeometry, Line, LineBasicMaterial } from 'three';
import { GM_SUN, SUN_MASS } from '../sim/constants.js';
import { toScene, UNITS } from '../render/space.js';
import { emit } from '../core/events.js';

const STEPS = 900;

// Throw something into the system: press where it should appear, pull to give it speed.
// Without pulling it gets the speed of a circular orbit.
export class Placer {
    constructor(app) {
        this.app = app;
        this.template = null;
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(STEPS * 3), 3));
        this.line = new Line(g, new LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0.85, blending: AdditiveBlending, depthTest: false }));
        this.line.frustumCulled = false;
        this.line.visible = false;
        app.stage.scene.add(this.line);
        const el = app.engine.canvas;
        el.addEventListener('pointerdown', e => {
            if (!this.template || this.start || e.button !== 0) return;
            const at = app.pointOnPlane(e.clientX, e.clientY);
            if (!at) return;
            e.stopImmediatePropagation();
            el.setPointerCapture(e.pointerId);
            app.rig.enabled = false;
            this.start = at; this.from = [e.clientX, e.clientY];
            this.vel = this.circular(at);
            this.wasPaused = app.paused;
            app.setPaused(true);
            this.preview();
        }, { capture: true });
        el.addEventListener('pointermove', e => {
            if (!this.template || !this.start) return;
            const d = Math.hypot(e.clientX - this.from[0], e.clientY - this.from[1]), to = app.pointOnPlane(e.clientX, e.clientY);
            if (d < 12 || !to) this.vel = this.circular(this.start);
            else {
                // 200 pixels are the speed Earth has around the Sun
                const dir = to.map((x, i) => x - this.start[i]), L = Math.hypot(...dir) || 1, v = 0.0172 * (d - 12) / 200, p = this.strongest(this.start);
                this.vel = dir.map((x, i) => x / L * v + (p?.vel[i] ?? 0));
            }
            this.preview();
        });
        const end = e => {
            if (!this.start) return;
            if (e.type === 'pointerup' && this.template) {
                app.spawn(this.template, this.start, this.vel);
                emit('toast', `${this.template.name} is on its way`);
                emit('sound', 'launch');
            }
            this.release();
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
    }

    release() {
        if (!this.start) return;
        this.start = null;
        this.app.rig.enabled = !this.app.mode;
        this.line.visible = false;
        this.app.setPaused(this.wasPaused);
    }

    arm(template) {
        this.release(); // Escape in the middle of a throw
        this.template = template;
        this.app.engine.canvas.classList.toggle('placing', !!template);
        emit('placing', template);
    }

    strongest(p) {
        let best = null, pull = 0;
        for (const b of this.app.system.massive) { const f = b.mass / (Math.hypot(...b.pos.map((x, i) => x - p[i])) ** 2 + 1e-9); if (f > pull) { pull = f; best = b; } }
        return best;
    }

    circular(p) {
        const b = this.strongest(p);
        if (!b) return [0, 0, 0];
        const r = p.map((x, i) => x - b.pos[i]), R = Math.hypot(...r), v = Math.sqrt(GM_SUN * (b.mass + this.template.mass) / SUN_MASS / R), L = Math.hypot(r[0], r[1]) || 1;
        return [b.vel[0] - r[1] / L * v, b.vel[1] + r[0] / L * v, b.vel[2]];
    }

    // flies the path ahead while all other bodies stay where they are
    preview() {
        const { system } = this.app, a = this.line.geometry.attributes.position, p = [...this.start], v = [...this.vel], b = this.strongest(p), acc = [0, 0, 0];
        toScene(this.start, this.line.position);
        let n = 0;
        for (; n < STEPS; n++) {
            a.setXYZ(n, (p[0] - this.start[0]) * UNITS, (p[2] - this.start[2]) * UNITS, -(p[1] - this.start[1]) * UNITS);
            system.fieldAt(p, acc);
            const g = Math.hypot(...acc) || 1e-9, dt = Math.min(60, 0.02 * Math.sqrt(Math.hypot(...p.map((x, i) => x - (b?.pos[i] ?? 0))) / g) + 0.02);
            for (let i = 0; i < 3; i++) { v[i] += acc[i] * dt; p[i] += (v[i] - (b?.vel[i] ?? 0)) * dt; }
        }
        a.needsUpdate = true;
        this.line.geometry.setDrawRange(0, n);
        this.line.visible = true;
    }
}
