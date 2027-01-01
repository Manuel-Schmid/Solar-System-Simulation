import {
    AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, LineSegments, Matrix4, Mesh, MeshBasicMaterial,
    MeshStandardMaterial, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { AU_KM, AUD_TO_KMS, GM_SUN, SUN_MASS } from '../sim/constants.js';
import { osculatingOrbit } from '../sim/kepler.js';
import { loadModel } from '../render/models.js';
import { OrbitLine } from '../render/orbit.js';
import { fromScene, origin, toScene, UNITS } from '../render/space.js';
import { lights } from '../render/lights.js';
import { planetTexture } from '../render/textures.js';
import { rockGeometry } from '../data/rocks.js';
import { rateOf } from '../core/rates.js';
import { settings } from '../core/store.js';
import { emit, on } from '../core/events.js';
import { found, discover } from '../core/discoveries.js';
import { Hud } from '../ui/hud.js';
import { Warp } from './warp.js';
import { Race } from './race.js';
import * as sound from '../core/sound.js';

const MODEL_LENGTH = 17, DUST = 420, ROCKS = 260, BOLTS = 24;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const v = new Vector3(), w = new Vector3(), m = new Matrix4(), q = new Quaternion();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

// The spaceship. It flies relative to the closest body, so you never have to chase a planet that
// runs away from you, and its top speed depends on how much empty space is around it.
export class Ship {
    constructor(app) {
        this.app = app;
        this.keys = new Set();
        this.group = new Group(); // the ship sits at the origin of the scene
        this.hull = new Group();
        this.group.add(this.hull);
        this.quaternion = new Quaternion();
        this.speed = 0; // scene units per second, forwards
        this.turn = new Vector3(); // pitch, yaw, roll
        this.steer = { x: 0, y: 0 };
        this.cockpit = false;
        this.physics = false;
        this.score = 0;
        this.cameraOffset = new Vector3(0, 0.5, -2);
        this.cameraUp = new Vector3(0, 1, 0);
        this.buildEngines();
        this.buildDust();
        this.buildRocks();
        this.buildBolts();
        this.orbit = new OrbitLine(new Color('#b58cff'), 1.5);
        this.hud = new Hud(this);
        loadModel('spacecraft').then(({ scene }) => {
            scene.traverse(o => { if (o.isMesh) { o.material.envMapIntensity = 1; if (o.material.emissiveMap) o.material.emissiveIntensity = 2.2; } });
            this.hull.add(scene);
            this.model = scene;
        }).catch(() => emit('toast', 'The ship could not be loaded'));
    }

    get length() { return 1e-4 * this.app.stage.scale; }

    buildEngines() {
        const make = (x, y, z, r, l, back) => {
            const g = new ConeGeometry(1, 1, 24, 12, true);
            g.translate(0, 0.5, 0); g.rotateX(back ? -Math.PI / 2 : Math.PI / 2);
            const mesh = new Mesh(g, new ShaderMaterial({
                transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
                uniforms: { uTime: lights.uTime, uPower: { value: 0 }, uColor: { value: new Color(back ? '#2f7dff' : '#ff9a4a') } },
                vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying float vL; varying vec3 vN, vP; void main() { vL = abs(position.z); vec4 mv = modelViewMatrix * vec4(position, 1.); vP = mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
                fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uPower; uniform vec3 uColor; varying float vL; varying vec3 vN, vP; void main() {
#include <logdepthbuf_fragment>
    float soft = pow(abs(dot(normalize(vN + 1e-6), normalize(vP))) + 1e-4, 1.6), f = pow(max(1. - vL, 0.), 1.7), shock = .75 + .25 * sin(vL * 34. - uTime * 46.);
    gl_FragColor = vec4(mix(uColor, vec3(.85, .95, 1.), f * .8) * f * soft * shock * uPower * 3.2, 1.); }`,
            }));
            mesh.position.set(x, y, z);
            mesh.scale.set(r, r, l);
            mesh.userData = { r, l, back };
            this.hull.add(mesh);
            return mesh;
        };
        this.flames = [make(1.04, -1.2, -2.3, 0.55, 7, true), make(-1.04, -1.2, -2.3, 0.55, 7, true), make(0.55, -0.3, -2, 0.2, 3.5, true), make(-0.55, -0.3, -2, 0.2, 3.5, true)];
        this.retro = [make(1.5, -0.95, 6, 0.2, 2.6, false), make(-1.5, -0.95, 6, 0.2, 2.6, false)];
    }

    // specks that rush past and show how fast you are
    buildDust() {
        const g = new BufferGeometry(), a = new Float32Array(DUST * 6);
        this.dust = Array.from({ length: DUST }, () => new Vector3().random().subScalar(0.5));
        g.setAttribute('position', new BufferAttribute(a, 3));
        const end = new Float32Array(DUST * 2).map((_, i) => i % 2);
        g.setAttribute('aEnd', new BufferAttribute(end, 1));
        this.dustLines = new LineSegments(g, new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uOpacity: { value: 0 } },
            vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aEnd; varying float vA; void main() { vA = 1. - aEnd; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
            fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uOpacity; varying float vA; void main() {
#include <logdepthbuf_fragment>
gl_FragColor = vec4(vec3(.55, .72, 1.) * vA * uOpacity, 1.); }`,
        }));
        this.dustLines.frustumCulled = false;
        this.group.add(this.dustLines);
    }

    // rocks appear around the ship inside the asteroid belt, ice in the rings of Saturn
    buildRocks() {
        const material = new MeshStandardMaterial({ color: '#8f8171', roughness: 0.95, metalness: 0.05 });
        planetTexture('ceres').then(t => this.rocks.forEach(r => { r.material.map = t; r.material.bumpMap = t; r.material.bumpScale = 2; r.material.needsUpdate = true; })).catch(() => {});
        this.rocks = [1, 2, 3].map(s => {
            const mesh = new InstancedMesh(rockGeometry(4, s * 7.3), material.clone(), Math.ceil(ROCKS / 3));
            mesh.frustumCulled = false; mesh.visible = false;
            this.group.add(mesh);
            return mesh;
        });
        this.rockList = Array.from({ length: Math.ceil(ROCKS / 3) * 3 }, () => ({ p: new Vector3().random().subScalar(0.5), s: 0.35 + Math.random() ** 4 * 3.2, axis: new Vector3().randomDirection(), spin: Math.random() * 0.6, a: Math.random() * 6, gone: 0 }));
        this.field = 0;
    }

    buildBolts() {
        const g = new CylinderGeometry(1, 1, 1, 8);
        g.rotateX(Math.PI / 2);
        this.boltMesh = new InstancedMesh(g, new MeshBasicMaterial({ color: new Color(0.5, 5, 1.2) }), BOLTS * 2);
        this.boltMesh.frustumCulled = false;
        this.boltMesh.count = 0;
        this.group.add(this.boltMesh);
        this.bolts = [];
        this.cool = 0;
    }

    jump() {
        if (this.warp || this.race) return;
        if (!this.target || this.target === this.ref && this.gap < this.target.radius() * 8) return emit('toast', 'Pick a target farther away (Tab)');
        if (this.physics) this.togglePhysics();
        this.auto = null;
        this.warp = new Warp(this);
    }

    startRace() { this.race?.stop(); this.race = new Race(this); }

    // ---- getting in and out

    enter() {
        const { app } = this, { rig, stage } = app, start = app.selected;
        this.from = start;
        stage.scene.add(this.group, this.orbit.mesh);
        rig.enabled = false;
        this.returnTime = app.borrowTime(1);
        // start close to what you were looking at, on its bright side
        const near = start.type === 'star' || app.overview ? stage.target('earth') ?? start : start, r = near.radius();
        const yaw = rig.lightYaw(near, 0.9), side = new Vector3(Math.sin(yaw), 0.18, Math.cos(yaw)).normalize();
        this.ref = near;
        this.quaternion.setFromRotationMatrix(m.lookAt(v.set(0, 0, 0), side, Y));
        side.multiplyScalar(Math.max(r * 3.6, r + this.length * 9) / UNITS);
        this.rel = new Vector3(side.x, -side.z, side.y); // AU, in the frame of the simulation
        this.locate();
        // glance past the planet instead of straight at it
        this.quaternion.multiply(q.setFromAxisAngle(Y, 0.42));
        this.speed = 0; this.vel = null; this.physics = false; this.auto = null; this.fov = rig.fov;
        this.target = near;
        this.cameraOffset.set(0, 0.34, -1.5).multiplyScalar(this.length * 2.2).applyQuaternion(this.quaternion);
        this.cameraUp.set(0, 1, 0).applyQuaternion(this.quaternion);
        app.ui.root.append(this.hud.el);
        this.listen();
        this.hud.welcome();
        sound.engine(true);
    }

    leave() {
        const { app } = this;
        this.race?.stop(); this.race = null;
        this.warp?.stop(); this.warp = null;
        this.group.removeFromParent();
        this.orbit.mesh.removeFromParent();
        this.hud.el.remove();
        this.off.forEach(f => f());
        this.keys.clear();
        sound.engine(false);
        app.rig.enabled = true;
        app.rig.fov = this.fov;
        this.returnTime();
        app.look(this.nearestBody() ?? app.fallback(), { duration: 1.4 });
    }

    listen() {
        const el = this.app.engine.canvas, add = (t, e, f, o) => { t.addEventListener(e, f, o); return () => t.removeEventListener(e, f, o); };
        let touch = null;
        const aim = (x, y) => { this.steer.x = clamp(x, -1, 1); this.steer.y = clamp(y, -1, 1); };
        this.off = [
            add(window, 'keyup', e => this.keys.delete(e.code)),
            add(window, 'blur', () => { this.keys.clear(); aim(0, 0); }),
            add(document, 'visibilitychange', () => { this.keys.clear(); aim(0, 0); }),
            // a button that keeps the focus would be pressed again by Space
            add(this.hud.el, 'click', () => document.activeElement?.blur()),
            add(window, 'pointermove', e => {
                if (e.pointerType === 'touch') { if (touch?.id === e.pointerId) aim((e.clientX - touch.x) / 90, (e.clientY - touch.y) / 90); return; }
                // over a button the ship flies straight on
                if (e.target !== el) return aim(0, 0);
                const r = Math.min(innerWidth, innerHeight) * 0.42;
                aim((e.clientX - innerWidth / 2) / r, (e.clientY - innerHeight / 2) / r);
            }),
            add(el, 'pointerdown', e => { if (e.pointerType === 'touch') touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; else if (e.button === 0) { this.press = performance.now(); this.keys.add('Fire'); } }),
            add(window, 'pointerup', e => { if (touch?.id === e.pointerId) { touch = null; aim(0, 0); } this.keys.delete('Fire'); }),
            add(document, 'mouseleave', () => aim(0, 0)),
            on('bodies', () => {
                const { stage } = this.app;
                if (!stage.targets.has(this.ref.id)) { const now = this.pos; this.ref = this.nearestBody(now) ?? this.ref; this.rel.set(...now.map((x, i) => x - this.ref.pos[i])); }
                this.ref = stage.target(this.ref.id) ?? this.ref;
                this.target = stage.target(this.target?.id) ?? null;
                this.auto = this.auto && (stage.target(this.auto.id) ?? null);
                if (this.warp) this.warp.target = stage.target(this.warp.target.id) ?? this.warp.target;
                if (this.race && stage.target('saturn') !== this.race.saturn) { this.race.stop(); this.race = null; }
            }),
        ];
    }

    key(e) {
        if (e.ctrlKey && !['ControlLeft', 'ControlRight'].includes(e.code)) return false;
        const first = !e.repeat;
        this.keys.add(e.code);
        switch (e.code) {
            case 'KeyR': if (first) this.toggleAuto(); return true;
            case 'KeyB': if (first) { this.cockpit = !this.cockpit; } return true;
            case 'KeyJ': if (first) this.jump(); return true;
            case 'KeyG': if (first) this.togglePhysics(); return true;
            case 'Tab': this.nextTarget(e.shiftKey ? -1 : 1); return true;
            case 'Enter': if (first) this.app.toggleShip(); return true;
            case 'KeyW': case 'KeyA': case 'KeyS': case 'KeyD': case 'KeyF': case 'KeyQ': case 'Space': case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight':
            case 'ShiftLeft': case 'ShiftRight': case 'ControlLeft': case 'ControlRight': return true;
            default: return false;
        }
    }

    get hideLabels() { return !!this.warp; }
    down(...codes) { return codes.some(c => this.keys.has(c)); }
    select(target) { this.setTarget(target); return Promise.resolve(); }
    tap() {}

    setTarget(t) { this.target = t; if (this.auto) this.auto = t; emit('sound', 'tick'); emit('toast', `Target: ${t.name}`); }

    nextTarget(by) {
        const list = [...this.app.stage.targets.values()].filter(t => ['star', 'planet', 'dwarf', 'comet', 'blackhole'].includes(t.type)), i = list.indexOf(this.target);
        if (list.length) this.setTarget(list[(i + by + list.length) % list.length]);
    }

    toggleAuto() {
        if (this.warp || this.race) return;
        if (!this.target) return emit('toast', 'Pick a target first (Tab)');
        if (this.physics) this.togglePhysics();
        this.auto = this.auto ? null : this.target;
        emit('toast', this.auto ? `Autopilot to ${this.target.name}` : 'Autopilot off');
    }

    // real physics: no brakes, no speed limit, only thrust and gravity
    togglePhysics() {
        if (this.warp || this.race) return;
        if (!this.physics && !this.app.system.massive.length) return emit('toast', 'There is nothing left that could pull you');
        this.physics = !this.physics;
        this.auto = null;
        if (this.physics) {
            const p = this.pos, body = this.ref.body ?? this.app.system.get(this.ref.data.parent ?? 'earth') ?? this.app.system.massive[0];
            const r = p.map((x, i) => x - body.pos[i]), R = Math.hypot(...r), fwd = this.forward(), f = [fwd.x + 1e-6, -fwd.z + 1e-6, fwd.y];
            // start on a round orbit in the direction you are looking
            const radial = f.reduce((s, x, i) => s + x * r[i], 0) / R / R, t = f.map((x, i) => x - r[i] * radial), T = Math.hypot(...t) || 1, c = Math.sqrt(GM_SUN * body.mass / SUN_MASS / R);
            this.vel = body.vel.map((x, i) => x + t[i] / T * c);
            this.absolute = [...p];
            emit('toast', `Real physics on. You are in orbit around ${body.name}`);
        } else { this.speed = 0; emit('toast', 'Real physics off'); }
    }

    forward(out = new Vector3()) { return out.set(0, 0, 1).applyQuaternion(this.quaternion); }

    nearestBody(p = this.pos) {
        let best = null, d = Infinity;
        for (const t of this.app.stage.targets.values()) {
            if (!['body', 'moon', 'craft'].includes(t.kind)) continue;
            const gap = Math.hypot(...t.pos.map((x, i) => x - p[i])) * UNITS - t.radius();
            if (gap < d) { d = gap; best = t; }
        }
        this.gap = d; this.near = best;
        return best;
    }

    locate() {
        if (this.physics) this.pos = [...this.absolute];
        else this.pos = this.ref.pos.map((x, i) => x + this.rel.getComponent(i));
        for (let i = 0; i < 3; i++) origin[i] = this.pos[i];
    }

    // ---- every frame

    rate() { return rateOf(this.app.step); }

    frame(dt, days) {
        const { app } = this, L = this.length;
        // the frame of reference is what you are closest to, measured in its own size
        let best = this.ref, pull = -Infinity;
        for (const t of app.stage.targets.values()) {
            if (t.kind !== 'body' && t.kind !== 'moon' && t.kind !== 'craft') continue;
            const d = Math.hypot(...t.pos.map((x, i) => x - this.pos[i])) * UNITS, f = (t.type === 'star' ? 1e-3 : 0) + (t.radius() / d) ** 2 * (t === this.ref ? 1.25 : 1) * (d < t.radius() * 40 || t.type === 'star' ? 1 : 0);
            if (f > pull) { pull = f; best = t; }
        }
        if (best !== this.ref && !this.physics && !this.warp) { const now = this.ref.pos.map((x, i) => x + this.rel.getComponent(i)); this.ref = best; this.rel.set(...now.map((x, i) => x - best.pos[i])); }

        if (this.warp) this.warp.frame(dt);
        else this.steerShip(dt);
        if (this.warp) this.nearestBody();
        else if (this.physics) this.fall(dt, days); else this.cruise(dt);
        this.locate();
        this.moveCamera(dt);

        const boost = this.boosting ? 1 : 0;
        this.hull.quaternion.copy(this.quaternion);
        // lean into the turn
        this.hull.quaternion.multiply(q.setFromAxisAngle(Z, this.turn.y * 0.35)).multiply(q.setFromAxisAngle(X, this.turn.x * 0.12));
        this.hull.scale.setScalar(L / MODEL_LENGTH);
        this.hull.visible = !this.cockpit;
        const thrust = this.thrust ?? 0;
        for (const f of this.flames) { const u = f.material.uniforms.uPower; u.value += (Math.max(0.12, thrust > 0 ? 0.75 + boost * 0.7 : 0.18) - u.value) * Math.min(1, dt * 8); f.scale.set(f.userData.r, f.userData.r, f.userData.l * (0.35 + u.value * 0.9)); }
        for (const f of this.retro) { const u = f.material.uniforms.uPower; u.value += ((thrust < 0 ? 1 : 0) - u.value) * Math.min(1, dt * 10); f.visible = u.value > 0.02; }
        sound.engineLevel(0.16 + Math.abs(thrust) * 0.45 + boost * 0.4);

        this.updateDust(dt, L);
        this.updateRocks(dt, L);
        this.updateBolts(dt, L);
        this.updateScan(dt);
        this.race?.frame(dt);
    }

    steerShip(dt) {
        const dead = x => Math.abs(x) < 0.09 ? 0 : (x - Math.sign(x) * 0.09) / 0.91;
        let pitch = dead(this.steer.y), yaw = -dead(this.steer.x), roll = 0;
        if (this.down('ArrowUp')) pitch = -0.7; if (this.down('ArrowDown')) pitch = 0.7;
        if (this.down('ArrowLeft')) yaw = 0.8; if (this.down('ArrowRight')) yaw = -0.8;
        if (this.down('KeyA')) roll = -1; if (this.down('KeyD')) roll = 1;
        const manual = Math.abs(pitch) + Math.abs(yaw) + Math.abs(roll) > 0.35 || this.down('KeyW', 'KeyS');
        if (this.auto && this.down('KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown') && manual) { this.auto = null; emit('toast', 'Autopilot off'); }
        const k = 1 - Math.exp(-dt * 5);
        if (this.auto) {
            // turn towards the target, around anything that stands in the way
            const goal = this.route(), dir = this.forward(v);
            w.copy(goal).normalize();
            const angle = dir.angleTo(w);
            m.lookAt(w, v.set(0, 0, 0), this.cameraUp);
            this.quaternion.slerp(q.setFromRotationMatrix(m), 1 - Math.exp(-dt * clamp(2.4 - angle * 0.3, 1.2, 2.4)));
            this.turn.lerp(v.set(0, 0, 0), k);
            this.aligned = angle;
            return;
        }
        this.turn.lerp(v.set(pitch * 1.05, yaw * 1.05, roll * 1.7), k);
        this.quaternion.multiply(q.setFromAxisAngle(X, this.turn.x * dt)).multiply(q.setFromAxisAngle(Y, this.turn.y * dt)).multiply(q.setFromAxisAngle(Z, this.turn.z * dt)).normalize();
    }

    route() {
        const goal = toScene(this.auto.pos, new Vector3()), D = goal.length(), dir = goal.clone().divideScalar(D);
        for (const t of this.app.stage.targets.values()) {
            if (t === this.auto || !['body', 'moon'].includes(t.kind)) continue;
            const c = toScene(t.pos, new Vector3()), along = c.dot(dir), safe = t.radius() * (t.type === 'star' ? 2 : 1.6);
            if (along <= 0 || along > D) continue;
            const off = c.clone().addScaledVector(dir, -along), miss = off.length();
            if (miss < safe) {
                if (miss < safe * 0.01) off.set(0, 1, 0);
                return c.sub(off.normalize().multiplyScalar(safe * 1.25));
            }
        }
        return goal;
    }

    cruise(dt) {
        this.nearestBody();
        const gap = Math.max(this.gap, 0), L = this.length, free = Math.min(clamp(gap * 0.9 + L * 1.5, L * 1.5, 130), this.cruiseLimit ?? Infinity); // a race has the same top speed everywhere
        this.boosting = this.down('ShiftLeft', 'ShiftRight', 'Boost') || !!this.auto;
        this.limit = free * (this.boosting ? (this.cruiseLimit ? 1.7 : 3.4) : 1);
        let goal = this.speed;
        this.thrust = 0;
        if (this.auto) {
            const t = this.auto, stop = t.radius() * (t.type === 'star' ? 3 : t.data.ring?.outer > 1.9 ? 4.2 : t.kind === 'craft' ? 3 : 2.9) + L * 4, left = toScene(t.pos, v).length() - stop;
            goal = this.aligned > 0.5 ? this.limit * 0.05 : Math.min(this.limit, Math.max(0, left) * 1.15);
            this.thrust = goal > this.speed * 0.9 ? 1 : 0;
            if (left < stop * 0.02) { this.auto = null; this.speed = 0; emit('toast', `Arrived at ${t.name}`); emit('sound', 'arrive'); }
        } else if (this.down('KeyW', 'Thrust')) { goal = this.limit; this.thrust = 1; }
        else if (this.down('KeyS')) { goal = -free * 0.35; this.thrust = -1; }
        else if (this.down('Space', 'Brake')) { goal = 0; this.thrust = this.speed > L * 0.1 ? -1 : 0; }
        goal = clamp(goal, -this.limit, this.limit);
        // brakes bite harder than the engine pulls
        const k = Math.abs(goal) < Math.abs(this.speed) ? 3.2 : this.boosting ? 1.5 : 1.1;
        this.speed += (goal - this.speed) * (1 - Math.exp(-dt * k));
        if (Math.abs(this.speed) < L * 0.01) this.speed = 0;
        const d = this.forward(v).multiplyScalar(this.speed * dt / UNITS);
        this.rel.x += d.x; this.rel.y -= d.z; this.rel.z += d.y;
        this.bounce();
    }

    fall(dt, days) {
        const system = this.app.system, push = this.down('KeyW', 'Thrust') ? 1 : this.down('KeyS', 'Space', 'Brake') ? -1 : 0, f = this.forward(v);
        this.boosting = this.down('ShiftLeft', 'ShiftRight', 'Boost');
        this.thrust = push;
        const a = push * 0.0016 * (this.boosting ? 4 : 1) * dt;
        this.vel[0] += f.x * a; this.vel[1] -= f.z * a; this.vel[2] += f.y * a;
        const n = Math.min(200, Math.max(1, Math.ceil(Math.abs(days) / 0.02))), h = days / n, acc = [0, 0, 0];
        for (let i = 0; i < n; i++) {
            system.fieldAt(this.absolute, acc);
            for (let k = 0; k < 3; k++) { this.vel[k] += acc[k] * h; this.absolute[k] += this.vel[k] * h; }
        }
        const body = system.primaryOf({ pos: this.absolute, massless: true });
        this.nearestBody(this.absolute);
        this.home = body;
        if (this.gap < 0) { const t = this.nearestBody(this.absolute); this.rel.set(...this.absolute.map((x, i) => x - t.pos[i])); this.ref = t; this.physics = false; this.speed = 0; this.bounce(); emit('toast', `You touched ${t.name}. Real physics off`); }
    }

    // the ground pushes back
    bounce() {
        const t = this.ref, r = t.radius() * (t.kind === 'craft' ? 1.2 : 1.012) + this.length * 0.6, d = this.rel.length() * UNITS;
        if (d < r) {
            this.rel.multiplyScalar(r / d);
            if (Math.abs(this.speed) > this.length * 2) { this.app.rig.shake = 0.5; emit('sound', 'bump'); }
            this.speed *= 0.5;
        }
    }

    moveCamera(dt) {
        const cam = this.app.engine.camera, L = this.length, rig = this.app.rig, fast = clamp(Math.abs(this.speed) / 260, 0, 1);
        if (this.cockpit) {
            cam.position.set(0, 0.06, 0.34).multiplyScalar(L).applyQuaternion(this.quaternion);
            this.cameraUp.set(0, 1, 0).applyQuaternion(this.quaternion);
        } else {
            // the camera hangs on a soft spring behind the ship
            const goal = v.set(-this.turn.y * 0.25, 0.38 + this.turn.x * 0.12, -1.5 - (this.boosting && this.thrust > 0 ? 0.45 : 0)).multiplyScalar(L * Math.max(1, 1.1 / cam.aspect) ** 0.75).applyQuaternion(this.quaternion);
            const k = 1 - Math.exp(-dt * 6.5);
            this.cameraOffset.lerp(goal, k).setLength(goal.length());
            cam.position.copy(this.cameraOffset);
            this.cameraUp.lerp(w.set(0, 1, 0).applyQuaternion(this.quaternion), k).normalize();
        }
        cam.up.copy(this.cameraUp);
        cam.lookAt(this.forward(w).multiplyScalar(L * 6).add(v.copy(this.cameraUp).multiplyScalar(this.cockpit ? L * 0.1 : L * 0.25)));
        if (this.boosting && this.thrust > 0 && !settings.reducedMotion) cam.rotateZ((Math.random() - 0.5) * 0.0025 * (1 + fast));
        if (rig.shake > 0.001) { cam.rotateZ((Math.random() - 0.5) * rig.shake * 0.05); cam.rotateX((Math.random() - 0.5) * rig.shake * 0.03); rig.shake *= Math.exp(-dt * 3); }
        cam.updateMatrixWorld();
        const old = rig.nearest;
        rig.nearest = Math.min(old, L * (this.cockpit ? 20 : 1.2));
        rig.lens(dt, this.warp ? this.warp.fov : 55 + (this.boosting && this.thrust > 0 ? 20 : 0) + fast * 8);
        rig.nearest = old;
    }

    updateDust(dt, L) {
        const speed = this.physics ? 0 : this.speed, box = Math.max(L * 26, Math.abs(speed) * 1.1), a = this.dustLines.geometry.attributes.position, d = this.forward(v).multiplyScalar(-speed * dt / box);
        const streak = this.forward(new Vector3()).multiplyScalar(-clamp(Math.abs(speed) * 0.045, L * 0.02, box * 0.06));
        this.dust.forEach((p, i) => {
            p.add(d);
            for (const k of ['x', 'y', 'z']) if (p[k] > 0.5) p[k] -= 1; else if (p[k] < -0.5) p[k] += 1;
            a.setXYZ(i * 2, p.x * box, p.y * box, p.z * box);
            a.setXYZ(i * 2 + 1, p.x * box + streak.x, p.y * box + streak.y, p.z * box + streak.z);
        });
        a.needsUpdate = true;
        this.dustLines.material.uniforms.uOpacity.value = clamp(Math.abs(speed) / (this.limit || 1), 0, 1) * 0.55;
    }

    updateRocks(dt, L) {
        const sun = this.app.system.get('sun'), sat = this.app.stage.target('saturn'), p = this.pos;
        let goal = 0, icy = false;
        if (sun) { const r = Math.hypot(p[0] - sun.pos[0], p[1] - sun.pos[1]); if (r > 2.15 && r < 3.3 && Math.abs(p[2] - sun.pos[2]) < 0.35) goal = 1; }
        if (sat?.data.ring && sat.scene) {
            const pole = this.app.stage.views.get('saturn').pole, c = toScene(sat.pos, v).negate(), h = Math.abs(c.dot(pole)), r = c.length() / sat.radius();
            if (h < sat.radius() * 0.06 && r > 1.24 && r < 2.33) { goal = 1; icy = true; }
        }
        this.field += (goal - this.field) * Math.min(1, dt * 1.5);
        const show = this.field > 0.02;
        for (const r of this.rocks) { r.visible = show; if (show) r.material.color.set(icy ? '#eef4fb' : '#b8a48e'); }
        this.inField = show ? (icy ? 'ring' : 'belt') : null;
        if (!show) return;
        // the field keeps the same density around the ship and slides past it
        const box = L * 60, move = this.forward(w).multiplyScalar(-clamp(this.speed, -L * 30, L * 30) * dt / box);
        this.rockBox = box;
        const per = this.rocks[0].count, s = new Vector3(), at = new Vector3();
        this.rockList.forEach((r, i) => {
            r.p.add(move);
            for (const k of ['x', 'y', 'z']) if (r.p[k] > 0.5) { r.p[k] -= 1; r.gone = 0; } else if (r.p[k] < -0.5) { r.p[k] += 1; r.gone = 0; }
            r.a += r.spin * dt;
            at.copy(r.p).multiplyScalar(box);
            const fade = clamp((0.5 - Math.max(Math.abs(r.p.x), Math.abs(r.p.y), Math.abs(r.p.z))) * 8, 0, 1), size = r.gone ? 0 : r.s * L * 0.42 * fade * this.field;
            r.size = size; r.at = at.clone();
            // rocks never sit inside the ship
            if (!r.gone && at.length() < size + L * 0.45) { r.p.addScaledVector(at.normalize(), 0.02); if (Math.abs(this.speed) > L * 4) { this.speed *= 0.6; this.app.rig.shake = 0.6; emit('sound', 'bump'); } }
            m.compose(at, q.setFromAxisAngle(r.axis, r.a), s.setScalar(Math.max(size, 1e-12)));
            this.rocks[Math.floor(i / per)].setMatrixAt(i % per, m);
        });
        for (const r of this.rocks) r.instanceMatrix.needsUpdate = true;
    }

    updateBolts(dt, L) {
        this.cool -= dt;
        const firing = this.down('KeyQ', 'ControlLeft', 'ControlRight') || (this.down('Fire') && performance.now() - this.press > 140) || this.down('FireButton');
        if (firing && this.cool <= 0 && this.bolts.length < BOLTS * 2 - 2) {
            this.cool = 0.13;
            const dir = this.forward(new Vector3());
            for (const x of [-0.27, 0.27]) this.bolts.push({ p: new Vector3(x, -0.03, 0.22).multiplyScalar(L).applyQuaternion(this.quaternion), dir, age: 0, q: this.quaternion.clone() });
            emit('sound', 'laser');
        }
        const fly = L * 75, s = new Vector3(L * 0.009, L * 0.009, L * 0.55);
        for (const b of this.bolts) {
            b.age += dt;
            const before = b.p.clone();
            b.p.addScaledVector(b.dir, fly * dt);
            if (this.field > 0.3) for (const r of this.rockList) {
                if (!r.size || r.gone) continue;
                const seg = v.copy(b.p).sub(before), t = clamp(r.at.clone().sub(before).dot(seg) / seg.lengthSq(), 0, 1);
                if (before.addScaledVector(seg, t).distanceTo(r.at) < r.size * 1.1) {
                    r.gone = 1; b.age = 9;
                    this.app.stage.effects.explode({ pos: fromScene(r.at), size: r.size * 2.4, color: '#ffc27a', life: 2.2 });
                    this.score++;
                    emit('sound', 'pop');
                    if (this.score === 1) emit('toast', 'Direct hit'); if (this.score === 25) discover('gunner', 'Asteroid miner: 25 rocks');
                    break;
                }
                before.addScaledVector(seg, -t);
            }
        }
        this.bolts = this.bolts.filter(b => b.age < 1.6);
        this.boltMesh.count = this.bolts.length;
        this.bolts.forEach((b, i) => this.boltMesh.setMatrixAt(i, m.compose(b.p, b.q, s)));
        this.boltMesh.instanceMatrix.needsUpdate = true;
    }

    // hold F near a body to add it to the logbook
    updateScan(dt) {
        // your target first, then whatever fills the most of your view
        let t = null, size = 0;
        for (const x of this.app.stage.targets.values()) {
            if (x.kind === 'probe' || x.id.startsWith('new-')) continue;
            const d = toScene(x.pos, v).length() / x.radius();
            if (d > (x.type === 'star' ? 8 : x.type === 'comet' ? 400 : 14)) continue;
            const s = 1 / d + (x === this.target ? 10 : 0) - (found(x.id) ? 20 : 0);
            if (!t || s > size) { t = x; size = s; }
        }
        this.scanTarget = t;
        this.canScan = !!t;
        const known = t && found(t.id);
        if (this.canScan && !known && this.down('KeyF', 'Scan')) {
            this.scan = (this.scan ?? 0) + dt / 1.8;
            if (this.scan >= 1) { this.scan = 0; discover(t.id, t.name, t.data.facts?.[0]); }
        } else this.scan = Math.max(0, (this.scan ?? 0) - dt * 2);
    }

    afterUpdate() {
        const o = this.orbit.mesh;
        o.visible = false;
        if (this.physics && this.home) {
            const b = this.home, orbit = osculatingOrbit(this.absolute.map((x, i) => x - b.pos[i]), this.vel.map((x, i) => x - b.vel[i]), GM_SUN * b.mass / SUN_MASS);
            this.path = orbit;
            if (orbit && orbit.e < 30) { this.orbit.setFromOrbit(orbit, v.set(0, 0, 0)); this.orbit.opacity = 0.9; o.visible = settings.orbits; }
        }
        this.hud.update();
    }

    // km/s, or how many times the speed of light
    get shownSpeed() {
        if (this.physics) { const b = this.home; return b ? Math.hypot(...this.vel.map((x, i) => x - b.vel[i])) * AUD_TO_KMS : 0; }
        return Math.abs(this.speed) / UNITS * AU_KM;
    }
}
