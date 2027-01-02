import { GM_SUN, SUN_MASS, AU_KM } from './constants.js';
import { elementsAt, elementsToState, osculatingOrbit } from './kepler.js';

const MAX_STEP = 1; // days
const MAX_SUBSTEPS = 240; // per advance() call, keeps a frame affordable
const CHECK_ORDER = 0.06; // fraction of the shortest dynamical time used as step

// Yoshida 4th order symplectic integrator: three leapfrog steps with these weights
const W1 = 1 / (2 - Math.cbrt(2));
const W0 = -Math.cbrt(2) * W1;
const YOSHIDA = [W1, W0, W1];

/**
 * N-body system. Every body attracts every other one unless it is marked `massless`
 * (comets, probes), those only feel gravity.
 * Units: AU, days, kg. Frame: ecliptic J2000, centred on the barycentre at the start.
 */
export class System {
    constructor(catalogue) {
        this.catalogue = catalogue;
        this.bodies = [];
        this.byId = new Map();
        this.t = 0;
        this.modified = false;
        this.collisionScale = 1;
        this.starCollisionScale = null; // stars are enlarged less than planets
        this.onCollision = null;
    }

    // places every body where it really is at time t
    reset(t) {
        this.t = t;
        this.modified = false;
        this.bodies = this.catalogue.map(data => {
            const body = {
                id: data.id, name: data.name, type: data.type, data,
                mass: data.mass, radius: data.radius, massless: !!data.massless,
                pos: [0, 0, 0], vel: [0, 0, 0], acc: [0, 0, 0],
            };
            if (data.jpl || data.orbit) {
                const mu = GM_SUN * (1 + (data.massless ? 0 : data.mass / SUN_MASS));
                const state = elementsToState(elementsAt(data, t, mu), mu);
                body.pos = state.pos;
                body.vel = state.vel;
            }
            return body;
        });
        this.removeDrift();
        this.reindex();
    }

    reindex() {
        this.byId = new Map(this.bodies.map(b => [b.id, b]));
        this.massive = this.bodies.filter(b => !b.massless);
        this.accelerate();
    }

    // heliocentric elements -> barycentric, so the whole system does not wander off
    removeDrift() {
        let m = 0;
        const c = [0, 0, 0], v = [0, 0, 0];
        for (const b of this.bodies) {
            if (b.massless) continue;
            m += b.mass;
            for (let i = 0; i < 3; i++) { c[i] += b.mass * b.pos[i]; v[i] += b.mass * b.vel[i]; }
        }
        if (!m) return;
        for (const b of this.bodies) for (let i = 0; i < 3; i++) { b.pos[i] -= c[i] / m; b.vel[i] -= v[i] / m; }
    }

    get(id) { return this.byId.get(id); }

    add(body) {
        this.bodies.push({ massless: false, acc: [0, 0, 0], ...body });
        this.modified = true;
        this.reindex();
        return this.byId.get(body.id);
    }

    remove(id) {
        this.bodies = this.bodies.filter(b => b.id !== id);
        this.modified = true;
        this.reindex();
    }

    accelerate() {
        const all = this.bodies, heavy = this.massive, scale = GM_SUN / SUN_MASS;
        for (const b of all) b.acc[0] = b.acc[1] = b.acc[2] = 0;
        for (let i = 0; i < heavy.length; i++) {
            const a = heavy[i];
            for (let j = i + 1; j < heavy.length; j++) {
                const b = heavy[j];
                const dx = b.pos[0] - a.pos[0], dy = b.pos[1] - a.pos[1], dz = b.pos[2] - a.pos[2];
                const r2 = dx * dx + dy * dy + dz * dz + 1e-12, f = scale / (r2 * Math.sqrt(r2));
                const fa = f * b.mass, fb = f * a.mass;
                a.acc[0] += fa * dx; a.acc[1] += fa * dy; a.acc[2] += fa * dz;
                b.acc[0] -= fb * dx; b.acc[1] -= fb * dy; b.acc[2] -= fb * dz;
            }
        }
        for (const b of all) if (b.massless) this.fieldAt(b.pos, b.acc);
    }

    // gravitational acceleration at any point, AU / day^2
    fieldAt(p, out = [0, 0, 0]) {
        const scale = GM_SUN / SUN_MASS;
        out[0] = out[1] = out[2] = 0;
        for (const b of this.massive) {
            const dx = b.pos[0] - p[0], dy = b.pos[1] - p[1], dz = b.pos[2] - p[2];
            const r2 = dx * dx + dy * dy + dz * dz + 1e-12, f = scale * b.mass / (r2 * Math.sqrt(r2));
            out[0] += f * dx; out[1] += f * dy; out[2] += f * dz;
        }
        return out;
    }

    // largest step that still resolves the tightest encounter
    safeStep() {
        let min = Infinity;
        for (const a of this.massive) {
            for (const b of this.bodies) {
                if (a === b) continue;
                const d2 = (a.pos[0] - b.pos[0]) ** 2 + (a.pos[1] - b.pos[1]) ** 2 + (a.pos[2] - b.pos[2]) ** 2;
                const t2 = d2 * Math.sqrt(d2) / (GM_SUN * (a.mass + (b.massless ? 0 : b.mass)) / SUN_MASS);
                if (t2 < min) min = t2;
            }
        }
        return Math.min(MAX_STEP, Math.max(1e-4, CHECK_ORDER * Math.sqrt(min)));
    }

    step(dt) {
        for (const w of YOSHIDA) {
            const h = w * dt, half = h / 2;
            for (const b of this.bodies) for (let i = 0; i < 3; i++) {
                b.vel[i] += b.acc[i] * half;
                b.pos[i] += b.vel[i] * h;
            }
            this.accelerate();
            for (const b of this.bodies) for (let i = 0; i < 3; i++) b.vel[i] += b.acc[i] * half;
        }
        this.t += dt;
    }

    // moves the system by dt days (negative = back in time). returns the days that were really simulated
    advance(dt) {
        if (!dt) return 0;
        const sign = Math.sign(dt);
        let left = Math.abs(dt);
        const start = this.t;
        // something may have been put right into something else
        if (this.modified) for (let i = 0; i < 50 && this.collide(); i++);
        for (let i = 0; i < MAX_SUBSTEPS && left > 1e-12; i++) {
            const h = Math.min(left, this.safeStep());
            this.step(h * sign);
            left -= h;
            if (this.modified) this.collide();
        }
        return this.t - start;
    }

    collide() {
        for (let i = 0; i < this.massive.length; i++) {
            for (let j = i + 1; j < this.massive.length; j++) {
                const a = this.massive[i], b = this.massive[j];
                const size = x => x.radius * (x.type === 'star' || x.type === 'blackhole' ? this.starCollisionScale ?? this.collisionScale : this.collisionScale);
                const reach = (size(a) + size(b)) / AU_KM;
                const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
                if (d < reach) { this.merge(a, b); return true; }
            }
        }
        return false;
    }

    // the heavier body swallows the lighter one, mass and momentum are kept
    merge(a, b) {
        const [big, small] = a.mass >= b.mass ? [a, b] : [b, a];
        const m = big.mass + small.mass;
        const impact = { winner: big, loser: small, pos: [...small.pos], energy: 0 };
        const dv = Math.hypot(...big.vel.map((v, i) => v - small.vel[i]));
        impact.energy = 0.5 * big.mass * small.mass / m * dv * dv;
        for (let i = 0; i < 3; i++) {
            big.pos[i] = (big.pos[i] * big.mass + small.pos[i] * small.mass) / m;
            big.vel[i] = (big.vel[i] * big.mass + small.vel[i] * small.mass) / m;
        }
        if (big.type !== 'blackhole') big.radius = Math.cbrt(big.radius ** 3 + small.radius ** 3);
        big.mass = m;
        this.bodies = this.bodies.filter(x => x !== small);
        this.reindex();
        this.onCollision?.(impact);
    }

    // the body whose pull dominates
    primaryOf(body) {
        let best = null, pull = 0;
        for (const other of this.massive) {
            if (other === body || (!body.massless && other.mass < body.mass)) continue;
            const d2 = (other.pos[0] - body.pos[0]) ** 2 + (other.pos[1] - body.pos[1]) ** 2 + (other.pos[2] - body.pos[2]) ** 2;
            const f = other.mass / d2;
            if (f > pull) { pull = f; best = other; }
        }
        return best;
    }

    orbitOf(body, primary = this.primaryOf(body)) {
        if (!primary) return null;
        const mu = GM_SUN * (primary.mass + (body.massless ? 0 : body.mass)) / SUN_MASS;
        const orbit = osculatingOrbit(body.pos.map((x, i) => x - primary.pos[i]), body.vel.map((x, i) => x - primary.vel[i]), mu);
        return orbit && Object.assign(orbit, { primary });
    }

    energy() {
        let e = 0;
        const g = GM_SUN / SUN_MASS;
        this.massive.forEach((a, i) => {
            e += 0.5 * a.mass * (a.vel[0] ** 2 + a.vel[1] ** 2 + a.vel[2] ** 2);
            for (let j = i + 1; j < this.massive.length; j++) {
                const b = this.massive[j];
                e -= g * a.mass * b.mass / Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);
            }
        });
        return e;
    }

    snapshot() {
        return {
            t: this.t, modified: this.modified,
            bodies: this.bodies.map(b => ({ ...b, pos: [...b.pos], vel: [...b.vel], acc: [0, 0, 0] })),
        };
    }

    restore(snap) {
        this.t = snap.t;
        this.modified = snap.modified;
        this.bodies = snap.bodies.map(b => ({ ...b, pos: [...b.pos], vel: [...b.vel], acc: [0, 0, 0] }));
        this.reindex();
    }
}
