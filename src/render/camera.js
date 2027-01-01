import { Vector3 } from 'three';
import { origin, UNITS } from './space.js';
import { TAU } from '../sim/constants.js';

const RHO = 1.35;
const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const turn = a => a - Math.round(a / TAU) * TAU;

// Zoom out, glide over, zoom in: the smoothest way between two views (van Wijk & Nuij, 2003).
// returns f(s in 0..1) -> { u: part of the way, w: viewing distance }
export function smoothPath(w0, w1, d) {
    if (d < 1e-6 * Math.max(w0, w1)) {
        const k = Math.log(w1 / w0);
        return Object.assign(s => ({ u: s, w: w0 * Math.exp(k * s) }), { span: Math.abs(k) / RHO });
    }
    const r2 = RHO * RHO, b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d);
    const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1), S = (r1 - r0) / RHO;
    return Object.assign(s => {
        const r = RHO * s * S + r0;
        return { u: Math.min(1, Math.max(0, w0 / r2 * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0)) / d)), w: w0 * Math.cosh(r0) / Math.cosh(r) };
    }, { span: S });
}

// Orbits the camera around a target. The target is any object with position() in AU and radius() in scene units.
export class CameraRig {
    constructor(camera, element) {
        this.camera = camera;
        this.element = element;
        this.target = null;
        this.focus = [0, 0, 0];
        this.pan = new Vector3();
        this.panGoal = new Vector3();
        this.yaw = this.yawGoal = 0.6;
        this.pitch = this.pitchGoal = 0.5;
        this.height = this.heightGoal = 400; // distance to the surface of the target
        this.flight = null;
        this.sunLock = false;
        this.autoSpin = 0;
        this.enabled = true;
        this.fov = 45;
        this.shake = 0;
        this.onTap = null;
        this.onInput = null;
        this.listen();
    }

    listen() {
        const el = this.element, pointers = new Map();
        let moved = 0, pinch = 0, downAt = 0;
        el.addEventListener('pointerdown', e => {
            if (!this.enabled) return;
            el.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
            moved = pointers.size > 1 ? 99 : 0;
            downAt = performance.now();
            pinch = 0;
            this.onInput?.();
        });
        el.addEventListener('pointermove', e => {
            const p = pointers.get(e.pointerId);
            if (!p || !this.enabled) return;
            const dx = e.clientX - p.x, dy = e.clientY - p.y;
            p.x = e.clientX; p.y = e.clientY;
            moved += Math.abs(dx) + Math.abs(dy);
            if (moved < 4) return;
            if (pointers.size === 2) {
                const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
                if (pinch > 1 && d > 1) this.zoom(Math.log(pinch / d) * 1.4);
                pinch = d;
                this.drag(dx / 2, dy / 2);
            } else if (p.button === 2 || e.shiftKey) this.slide(dx, dy);
            else this.drag(dx, dy);
        });
        const up = e => {
            const p = pointers.get(e.pointerId);
            pointers.delete(e.pointerId);
            pinch = 0;
            if (p && e.type === 'pointerup' && moved < 6 && p.button === 0 && performance.now() - downAt < 450) this.onTap?.(e.clientX, e.clientY, e);
        };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId));
        el.addEventListener('contextmenu', e => e.preventDefault());
        el.addEventListener('wheel', e => {
            e.preventDefault();
            if (!this.enabled) return;
            const unit = e.deltaMode === 1 ? 30 : 1;
            this.zoom(Math.max(-0.5, Math.min(0.5, e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0016))));
            this.onInput?.();
        }, { passive: false });
    }

    radius() { return this.target?.radius() ?? 1; }

    drag(dx, dy) {
        // close to the ground a drag moves the ground, not the whole globe
        const k = Math.min(1, 0.12 + this.height / this.radius() * 0.6) * 4.2 / (this.element.clientHeight || 1);
        this.yawGoal -= dx * k;
        this.pitchGoal = Math.max(-1.55, Math.min(1.55, this.pitchGoal + dy * k));
    }

    slide(dx, dy) {
        const k = 2 * Math.tan(this.fov * Math.PI / 360) * (this.height + this.radius()) / (this.element.clientHeight || 1);
        const x = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), y = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
        this.panGoal.addScaledVector(x, -dx * k).addScaledVector(y, dy * k);
        const max = 20 * (this.height + this.radius());
        if (this.panGoal.length() > max) this.panGoal.setLength(max);
    }

    zoom(amount) {
        if (!Number.isFinite(amount)) return;
        const r = this.radius();
        if (amount > 0 && this.heightGoal >= 12000 && !this.flight) { this.push = (this.push ?? 0) + amount; if (this.push > 0.5) { this.push = 0; this.onEdge?.(); } } else this.push = 0;
        this.heightGoal = Math.min(12000, Math.max(r * (this.target?.closest ?? 0.06), this.heightGoal * Math.exp(amount)));
    }

    // yaw under which the sunlit side of the target shows with a nice edge of darkness
    lightYaw(target, phase = target.phase ?? 0.75) {
        const sun = target.sunDirection?.();
        return sun && sun.lengthSq() > 0 ? Math.atan2(sun.x, sun.z) + phase : this.yaw;
    }

    flyTo(target, { distance, yaw, pitch, duration, instant = false } = {}) {
        const r = target.radius(), narrow = Math.max(1, 1.15 / this.camera.aspect), w1 = distance ? distance * Math.max(1, 1 / this.camera.aspect) ** 0.5 : r * (target.view ?? 3.6) * narrow;
        // links and callers may ask for anything, the camera stays outside of the body and inside the system
        const far = Math.min(13000, Math.max(w1, r * 1.05));
        const old = this.target;
        const from = { target: old, focus: [...this.focus], offset: this.focus.map((f, i) => f - (old?.position()[i] ?? 0) + this.panAU()[i]) };
        const yawFrom = this.sunLock ? this.yaw + this.lockAngle() : this.yaw;
        this.sunLock = false;
        this.target = target;
        this.yaw = yawFrom;
        this.yawGoal = yawFrom + turn((yaw ?? this.lightYaw(target)) - yawFrom);
        this.pitchGoal = Math.max(-1.55, Math.min(1.55, pitch ?? 0.22));
        this.pan.set(0, 0, 0); this.panGoal.set(0, 0, 0);
        if (instant) {
            this.yaw = this.yawGoal; this.pitch = this.pitchGoal;
            this.height = this.heightGoal = Math.max(far - r, r * 0.05);
            this.cancel();
            return Promise.resolve();
        }
        const to = target.position(), d = Math.hypot(...to.map((x, i) => x - this.focus[i])) * UNITS;
        const path = smoothPath(this.height + (old?.radius() ?? 1), far, d);
        this.flight?.done?.();
        return new Promise(done => {
            this.flight = { from, path, t: 0, duration: duration ?? Math.min(4.2, Math.max(1.3, 0.9 + path.span * 0.2)), yaw0: this.yaw, pitch0: this.pitch, done };
        });
    }

    // stops a flight where it is
    cancel() {
        const f = this.flight;
        if (!f) return;
        this.flight = null;
        this.heightGoal = this.height; this.yawGoal = this.yaw; this.pitchGoal = this.pitch;
        f.done();
    }

    panAU() { return [this.pan.x / UNITS, -this.pan.z / UNITS, this.pan.y / UNITS]; }

    lockAngle() {
        const sun = this.target?.sunDirection?.();
        return sun && sun.lengthSq() > 0 ? Math.atan2(sun.x, sun.z) : 0;
    }

    setSunLock(on) {
        if (on === this.sunLock) return;
        const a = this.lockAngle() * (on ? -1 : 1);
        this.sunLock = on;
        this.yaw += a; this.yawGoal += a;
    }

    update(dt) {
        const k = 1 - Math.exp(-dt * 9);
        const at = this.target?.position() ?? [0, 0, 0], r = this.radius();
        let distance;
        if (this.flight) {
            const f = this.flight;
            f.t = Math.min(1, f.t + dt / f.duration);
            const e = ease(f.t), { u, w } = f.path(e);
            const start = f.from.target?.position() ?? [0, 0, 0];
            for (let i = 0; i < 3; i++) this.focus[i] = (start[i] + f.from.offset[i]) * (1 - u) + at[i] * u;
            this.yaw = f.yaw0 + (this.yawGoal - f.yaw0) * e;
            this.pitch = f.pitch0 + (this.pitchGoal - f.pitch0) * e;
            distance = w;
            this.height = Math.max(w - r, r * 0.05);
            if (f.t === 1) { this.heightGoal = this.height; this.flight = null; f.done(); }
        } else {
            this.yawGoal += this.autoSpin * dt;
            this.yaw += (this.yawGoal - this.yaw) * k;
            this.pitch += (this.pitchGoal - this.pitch) * k;
            this.height *= Math.exp(Math.log(this.heightGoal / this.height) * k);
            this.pan.lerp(this.panGoal, k);
            if (!this.hold) for (let i = 0; i < 3; i++) this.focus[i] = at[i];
            distance = this.height + r;
        }
        const pan = this.panAU();
        for (let i = 0; i < 3; i++) origin[i] = this.focus[i] + pan[i];
        const yaw = this.yaw + (this.sunLock ? this.lockAngle() : 0), c = Math.cos(this.pitch);
        const cam = this.camera;
        cam.position.set(Math.sin(yaw) * c, Math.sin(this.pitch), Math.cos(yaw) * c).multiplyScalar(distance);
        cam.up.set(0, 1, 0);
        cam.lookAt(0, 0, 0);
        if (this.roll) cam.rotateZ(this.roll);
        if (this.shake > 0.001) {
            cam.rotateZ((Math.random() - 0.5) * this.shake * 0.05);
            cam.rotateX((Math.random() - 0.5) * this.shake * 0.03);
            this.shake *= Math.exp(-dt * 3);
        }
        this.lens(dt, this.fov);
    }

    lens(dt, fov) {
        const cam = this.camera, next = cam.fov + (fov - cam.fov) * (1 - Math.exp(-dt * 7));
        const near = Math.max(1e-7, Math.min(0.1, (this.nearest ?? 1) * 0.05));
        if (Math.abs(next - cam.fov) > 1e-3 || Math.abs(near / cam.near - 1) > 0.1) { cam.fov = next; cam.near = near; cam.updateProjectionMatrix(); }
    }
}
