import { BufferAttribute, BufferGeometry, Mesh, Quaternion, Vector3 } from 'three';
import { origin } from '../render/space.js';
import { lights } from '../render/lights.js';
import { h, iconButton } from '../ui/dom.js';
import { set, settings } from '../core/store.js';
import { emit } from '../core/events.js';
import { DEG } from '../sim/constants.js';

// places with solid ground and a view. latitude, longitude (east)
const SITES = {
    earth: [['Swiss Alps', 46.5, 8], ['Grand Canyon', 36.1, -112.1], ['Sahara', 23.4, 10], ['Himalaya', 28, 86.9], ['Andes', -32.6, -70], ['Australian outback', -25.3, 131], ['Iceland', 64.6, -18.5], ['Mount Fuji', 35.4, 138.7], ['Kilimanjaro', -3.1, 37.4], ['Patagonia', -50, -73], ['Alaska', 63, -151], ['Siberia', 62, 105]],
    moon: [['Sea of Tranquility, Apollo 11', 0.7, 23.5], ['Hadley Rille, Apollo 15', 26.1, 3.6], ['Tycho', -41, -11], ['Taurus-Littrow, Apollo 17', 20.2, 30.8], ['Ocean of Storms, Apollo 12', -3, -23.4]],
    mars: [['Gale crater, Curiosity', -4.6, 137.4], ['Jezero crater, Perseverance', 18.4, 77.5], ['Valles Marineris', -13.9, -59.2], ['Olympus Mons', 18.6, -134], ['Viking 1', 22.5, -50]],
    pluto: [['Edge of the heart', 10, 165], ['Tombaugh Regio', 20, 178]],
    titan: [['Landing site of Huygens', -10.6, 167.7]],
};
const GAS = ['jupiter', 'saturn', 'uranus', 'neptune'];

const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z), m = (a, b, t) => a + (b - a) * t;
    return m(m(m(hash(X, Y, Z), hash(X + 1, Y, Z), u), m(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v), m(m(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), m(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w);
}
const ridge = (p, f) => { let s = 0, a = 0.5; for (let i = 0; i < 6; i++) { s += a * (1 - Math.abs(noise(p.x * f + 9, p.y * f, p.z * f) * 2 - 1)) ** 2; f *= 2.1; a *= 0.48; } return s; };

const v = new Vector3(), w = new Vector3(), q = new Quaternion();

// Stand on the ground and look up
export class Surface {
    constructor(app, target) {
        this.app = app;
        this.target = target;
        this.view = app.stage.views.get(target.id);
        this.gas = GAS.includes(target.id) || target.data.banded;
        this.title = h('strong'); this.place = h('span');
        this.el = h('div.standing', {}, h('div', {}, this.title, this.place), h('button.pill', { type: 'button', onclick: () => this.move() }, 'Another place'), this.nightButton = h('button.pill', { type: 'button', onclick: () => { this.night = !this.night; this.nightButton.textContent = this.night ? 'Day' : 'Night'; this.index = -1; this.move(); } }, 'Night'), iconButton('close', 'Take off (Esc)', () => app.leaveMode()));
    }

    static possible(target) { return target && ['planet', 'dwarf', 'moon'].includes(target.type) && !target.data.stretch; }

    local(lat, lon) { const a = lat * DEG, b = lon * DEG; return new Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)); }

    enter() {
        const { app } = this, rig = app.rig;
        this.savedStep = app.step; this.savedFov = app.engine.camera.fov;
        rig.enabled = false;
        app.setStep(3);
        app.ui.root.append(this.el);
        this.title.textContent = this.gas ? `Above the clouds of ${this.target.name}` : `On ${this.target.name === 'Moon' ? 'the Moon' : this.target.name}`;
        this.fov = 62; this.index = -1;
        const el = app.engine.canvas;
        let last = null;
        const down = e => { last = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); }, up = () => { last = null; };
        const move = e => { if (!last) return; const k = this.fov / innerHeight * DEG * 1.3; this.yaw -= (e.clientX - last[0]) * k; this.pitch = Math.max(-0.5, Math.min(1.5, this.pitch + (e.clientY - last[1]) * k)); last = [e.clientX, e.clientY]; };
        const wheel = e => { e.preventDefault(); this.fov = Math.max(6, Math.min(90, this.fov * Math.exp(e.deltaY * 0.001))); };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false });
        this.off = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
        this.view.stand(true);
        // globes that turned at a calm pace jump to where they really are
        app.stage.jumped();
        this.saved = settings.orbits;
        set('orbits', false);
        this.spot = new Vector3(0.8, 0.3, 0.5).normalize(); this.yaw = this.pitch = 0; this.eye = 0.01; this.wait = 2;
    }

    // directions in the turning frame of the body
    toLocal(direction) { return direction.clone().applyQuaternion(q.copy(this.view.surface.quaternion).invert()).normalize(); }

    sun() { const s = lights.uStars.value[0]; return this.toLocal(v.set(s.x, s.y, s.z).sub(this.target.scene)); }

    // finds somewhere with daylight, and next time another one
    move() {
        const sun = this.sun(), sites = SITES[this.target.id], parent = this.app.stage.target(this.target.data.parent);
        this.index++;
        let site;
        this.polar = !!this.night && !!this.view.aurora && !this.gas && this.index % 3 < 2;
        if (this.polar) {
            // the ring of auroras lies around the magnetic pole. stand just outside of it, where it is darkest
            const { latitude = 67, tilt = 10 } = this.view.data.aurora, ring = (90 - latitude + 3.4) * DEG, side = this.index % 2 ? -1 : 1;
            const pole = this.pole = new Vector3(-Math.sin(tilt * DEG), Math.cos(tilt * DEG), 0).multiplyScalar(side), a = new Vector3(1, 0, 0).cross(pole).normalize(), b = new Vector3().crossVectors(pole, a);
            let dark = Infinity;
            for (let i = 0; i < 120; i++) { const w_ = i / 120 * Math.PI * 2, p = pole.clone().multiplyScalar(Math.cos(ring)).addScaledVector(a, Math.sin(ring) * Math.cos(w_)).addScaledVector(b, Math.sin(ring) * Math.sin(w_)), l = p.dot(sun); if (l < dark) { dark = l; this.spot = p; } }
            site = [side > 0 ? 'Under the northern lights' : 'Under the southern lights'];
        } else if (sites) {
            const all = sites.map(s => [...s, this.local(s[1], s[2]).dot(sun)]), polar = s => this.view.aurora ? -Math.abs(Math.abs(s[1]) - 64) : 0;
            // at night the far north comes first, that is where the auroras are
            const bright = this.night ? all.filter(s => s[3] < -0.1).sort((a, b) => polar(b) - polar(a)) : all.filter(s => s[3] > 0.06).sort((a, b) => Math.abs(a[3] - 0.3) - Math.abs(b[3] - 0.3));
            const list = bright.length ? bright : sites;
            site = list[this.index % list.length];
            this.spot = this.local(site[1], site[2]);
        } else {
            // the edge of day, and for moons a place that sees the planet
            let best = null, score = -Infinity;
            for (let i = 0; i < 400; i++) {
                const p = new Vector3().randomDirection();
                if (Math.abs(p.y) > 0.75) continue;
                const light = p.dot(sun), up = parent ? p.x : 0.3; // +x looks at the planet
                const s = -Math.abs(light - (this.night ? -0.3 : 0.22)) * 2 - (parent ? Math.abs(up - 0.38) * 2.5 : 0) + Math.random() * 0.15;
                if (s > score) { score = s; best = p; }
            }
            this.spot = best;
        }
        const lat = Math.asin(this.spot.y) / DEG, lon = Math.atan2(-this.spot.z, this.spot.x) / DEG;
        this.place.textContent = site ? site[0] : `${Math.abs(lat).toFixed(0)}° ${lat < 0 ? 'south' : 'north'}, ${Math.abs(lon).toFixed(0)}° ${lon < 0 ? 'west' : 'east'}`;
        this.build();
        // face the planet, or the sun
        const goal = parent ? new Vector3(1, 0, 0) : sun, f = this.axes();
        this.yaw = Math.atan2(goal.dot(f.east), goal.dot(f.north)) + (parent ? 0 : 0.35);
        // a planet high above does not fit into one picture with the ground, so look at the landscape first
        const high = Math.asin(goal.dot(this.spot));
        this.pitch = parent ? (high > 0.95 ? 0.3 : Math.max(0.1, high * 0.7)) : 0.13;
        if (this.polar) { this.yaw = Math.atan2(this.pole.dot(f.east), this.pole.dot(f.north)); this.pitch = 0.42; }
        if (this.view.ceiling) this.view.ceiling.visible = !this.polar;
        emit('sound', 'fly');
    }

    axes() {
        const up = this.spot, east = new Vector3(0, 1, 0).cross(up).normalize();
        return { up, east, north: new Vector3().crossVectors(up, east) };
    }

    // a piece of landscape around the camera, drawn with the material of the planet
    build() {
        this.ground?.removeFromParent(); this.ground?.geometry.dispose();
        this.eye = 0.0011;
        if (this.gas) { this.eye = 0.012; return; }
        const { up, east, north } = this.axes(), R = 150, A = 260, pos = new Float32Array((R + 1) * (A + 1) * 3), uv = new Float32Array((R + 1) * (A + 1) * 2), idx = [];
        const rough = this.target.id === 'titan' || this.target.id === 'europa' ? 0.5 : this.target.id === 'venus' ? 0.6 : 1;
        const height = (p, d) => {
            const hills = ridge(p, 26), small = noise(p.x * 420, p.y * 420, p.z * 420) * 0.5 + noise(p.x * 1500, p.y * 1500, p.z * 1500) * 0.16;
            const far = Math.min(1, Math.max(0, (d - 0.005) / 0.028));
            return rough * (0.00032 * small + 0.038 * far * Math.max(0, hills - 0.2) ** 1.7);
        };
        let center = 0;
        this.horizon = new Float32Array(A).fill(-1);
        for (let i = 0; i <= R; i++) {
            const d = 0.16 * (i / R) ** 2.6;
            for (let j = 0; j <= A; j++) {
                const a = j / A * Math.PI * 2, k = i * (A + 1) + j;
                v.copy(up).multiplyScalar(Math.cos(d)).addScaledVector(east, Math.sin(d) * Math.cos(a)).addScaledVector(north, Math.sin(d) * Math.sin(a));
                const e = height(v, d) * (1 - Math.max(0, (d - 0.12) / 0.04)); if (i === 0) center = e;
                uv[k * 2] = Math.atan2(-v.z, v.x) / (Math.PI * 2) + 0.5; uv[k * 2 + 1] = Math.asin(v.y) / Math.PI + 0.5;
                // no jump where the map wraps around
                if (i && uv[k * 2] - uv[0] > 0.5) uv[k * 2] -= 1; else if (i && uv[k * 2] - uv[0] < -0.5) uv[k * 2] += 1;
                v.multiplyScalar(1.00002 + e);
                if (i) { const x = v.dot(up) - (1.0008 + center); this.horizon[j % A] = Math.max(this.horizon[j % A], Math.atan2(x, Math.sin(d))); }
                pos.set([v.x, v.y, v.z], k * 3);
                if (i < R && j < A) { const n = k + A + 1; idx.push(k, n, k + 1, k + 1, n, n + 1); }
            }
        }
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(idx);
        g.computeVertexNormals();
        this.eye = center + 0.00075;
        this.ground = new Mesh(g, this.view.material);
        this.ground.frustumCulled = false;
        this.view.group.add(this.ground);
        this.view.surface.visible = false; // the landscape reaches beyond the horizon, nobody sees the globe below
    }

    leave() {
        this.off();
        this.el.remove();
        this.ground?.removeFromParent(); this.ground?.geometry.dispose();
        this.view.surface.visible = true;
        this.view.stand(false);
        set('orbits', this.saved);
        this.app.stage.sky.dim = 1;
        for (const x of this.app.stage.views.values()) if (x.glare) x.glare(1);
        const { app } = this;
        app.rig.enabled = true;
        app.setStep(this.savedStep);
        app.look(app.stage.target(this.target.id) ?? app.stage.target('sun'), { duration: 1.6 });
    }

    // true if a mountain stands in front of something at this position in the scene
    hides(position) {
        if (!this.horizon || this.gas) return false;
        const d = this.toLocal(position.clone().sub(this.app.engine.camera.position)), { up, east, north } = this.axes(), n = this.horizon.length;
        return Math.asin(d.dot(up)) < this.horizon[Math.round(Math.atan2(d.dot(north), d.dot(east)) / (Math.PI * 2) * n + n) % n];
    }

    select(target) { if (target === this.target) return Promise.resolve(); this.app.leaveMode(); return this.app.look(target); }
    tap() {}

    frame(dt) {
        const t = this.target, cam = this.app.engine.camera, s = this.view.surface;
        if (!this.app.stage.targets.has(t.id) || this.app.stage.target(t.id) !== t) return this.app.leaveMode();
        for (let i = 0; i < 3; i++) origin[i] = t.pos[i];
        if (this.wait && --this.wait === 0) this.move();
        // no stars while the air is bright
        const air = t.data.atmosphere?.density ?? 0, high = this.sun().dot(this.spot), day = Math.min(1, Math.max(0, (high + 0.14) / 0.2));
        const u = this.view.uniforms, parent = this.app.stage.target(t.data.parent), color = t.data.atmosphere?.color;
        if (color) u.uSkyLight.value.set(...color).lerp(v.set(1, 1, 1), 0.35).multiplyScalar(0.42 * Math.min(1, air * 1.6) * day + 0.004);
        else {
            // a full Earth is bright enough to read on the Moon at night
            const lit = parent ? (1 - v.copy(parent.scene).sub(t.scene).normalize().dot(w.copy(parent.sunDirection()))) / 2 : 0, seen = parent ? Math.max(0, this.spot.x + 0.1) : 0;
            u.uSkyLight.value.setScalar(0.012 + 0.3 * lit * seen);
        }
        if (this.polar) u.uSkyLight.value.add(v.set(0.03, 0.13, 0.07).multiplyScalar((1 - day) * (0.8 + 0.2 * Math.sin(performance.now() * 0.0007))));
        u.uHaze.value = this.polar ? 0.25 : Math.min(0.85, air);
        this.app.stage.sky.dim = Math.max(0.0, 1 - Math.min(1, air * 3.2) * day) * (air > 1.05 ? 0 : 1);
        for (const x of this.app.stage.views.values()) if (x.glare) x.glare(air ? 4 : 2);
        const r = t.radius(), { up, east, north } = this.axes(), c = Math.cos(this.pitch);
        cam.position.copy(up).multiplyScalar(1 + this.eye).multiply(this.view.stretch).multiplyScalar(r).applyQuaternion(s.quaternion);
        w.copy(north).multiplyScalar(Math.cos(this.yaw) * c).addScaledVector(east, Math.sin(this.yaw) * c).addScaledVector(up, Math.sin(this.pitch)).applyQuaternion(s.quaternion);
        if (this.ground) { this.ground.quaternion.copy(s.quaternion); this.ground.scale.copy(s.scale); }
        cam.up.copy(up).applyQuaternion(s.quaternion);
        cam.lookAt(v.copy(cam.position).add(w));
        cam.updateMatrixWorld();
        const rig = this.app.rig, old = rig.nearest;
        rig.nearest = r * this.eye * 0.5;
        rig.lens(dt, this.fov);
        rig.nearest = old;
    }
}
