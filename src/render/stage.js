import { Color, Vector3 } from 'three';
import { AU_KM, TAU, EARTH_MASS, gm } from '../sim/constants.js';
import { lunarPosition } from '../sim/moon.js';
import { osculatingOrbit, solveKepler } from '../sim/kepler.js';
import { MOONS, PROBES } from '../data/bodies.js';
import { raDecToEcliptic } from '../sim/orientation.js';
import { dateToDays } from '../sim/time.js';
import { settings } from '../core/store.js';
import { emit } from '../core/events.js';
import { BORN, CLUMPS_AT, growth, merged, newMoon, orbitBorn } from '../sim/birth.js';
import { PlanetView } from './planet.js';
import { StarView } from './star.js';
import { CometView } from './comet.js';
import { BlackHoleView } from './blackhole.js';
import { OrbitLine } from './orbit.js';
import { Belts } from './belts.js';
import { loadTexture, planetTexture } from './textures.js';
import { Sky } from './sky.js';
import { Trails } from './trails.js';
import { Vectors } from './vectors.js';
import { GravityGrid } from './gravitygrid.js';
import { Effects } from './effects.js';
import { Crafts } from './craft.js';
import { Flare } from './flare.js';
import { Gorilla } from './gorilla.js';
import { makeEnvironment } from './environment.js';
import { StrayComets } from './stray.js';
import { CalmAngle } from './calm.js';
import { lights, MAX_CASTERS, MAX_STARS } from './lights.js';
import { dirToScene, moonDistance, toScene, UNITS, starScale, KM } from './space.js';

const v = new Vector3(), A = new Vector3(), B = new Vector3();
const PROBE_EPOCH = dateToDays(new Date('2025-01-01T00:00:00Z'));
const makeView = data => data.type === 'star' ? new StarView(data) : data.type === 'blackhole' ? new BlackHoleView(data) : data.type === 'comet' ? new CometView(data) : new PlanetView(data);

// Everything you can look at is a target: bodies of the simulation, moons, probes and telescopes
class Target {
    constructor(stage, data, kind) {
        this.stage = stage;
        this.data = data;
        this.kind = kind; // body | moon | craft | probe
        this.id = data.id;
        this.scene = new Vector3();
        this.pos = [0, 0, 0];
        this.color = data.color ?? '#ffffff';
        this.visible = true;
    }

    get name() { return this.data.name; }
    get type() { return this.data.type; }
    get body() { return this.stage.system.get(this.id); }
    get closest() { return this.type === 'star' ? 0.25 : this.type === 'comet' ? 1.2 : this.kind === 'craft' ? 0.5 : 0.04; }
    get view() { return this.type === 'star' ? 6 : this.type === 'comet' ? 60 : this.type === 'blackhole' ? 14 : this.data.ring && this.data.ring.outer > 1.9 ? 6.2 : this.kind === 'craft' ? 3 : 4; }
    position() { return this.pos; }
    radius() {
        const s = this.stage.scale;
        if (this.size) return this.size;
        const r = (this.body?.radius ?? this.data.radius) * KM * (this.type === 'star' || this.type === 'blackhole' ? starScale(s) : s);
        if (this.data.born) return r * growth(this.data.born.age);
        return this.type === 'comet' ? Math.max(r, 3 * KM * s) : r;
    }
    // how far the camera turns away from the lit side when it arrives
    get phase() { return this.data.l2 ? 2.35 : 0.75; }
    sunDirection() {
        let best = null, d = Infinity;
        for (const s of this.stage.starBodies) {
            const k = Math.hypot(...s.pos.map((x, i) => x - this.pos[i]));
            if (k > 1e-9 && k < d) { d = k; best = s; }
        }
        return best ? dirToScene(best.pos.map((x, i) => x - this.pos[i]), new Vector3()) : new Vector3();
    }
}

export class Stage {
    constructor(engine, system) {
        this.engine = engine;
        this.system = system;
        this.scene = engine.scene;
        this.scale = settings.bodyScale;
        this.targets = new Map();
        this.views = new Map();
        this.orbits = new Map();
        this.starBodies = [];
        this.calm = new Map();
        this.sky = new Sky();
        this.belts = new Belts();
        this.trails = new Trails();
        this.vectors = new Vectors();
        this.grid = new GravityGrid();
        this.effects = new Effects();
        this.crafts = new Crafts(this);
        this.strays = new StrayComets();
        this.gorilla = new Gorilla();
        this.flare = new Flare();
        this.scene.add(this.flare);
        this.scene.environment = makeEnvironment(engine.renderer);
        this.scene.environmentIntensity = 0.55;
        this.scene.add(this.sky.group, this.belts.group, this.trails.group, this.vectors.group, this.grid.mesh, this.effects.group, this.crafts.group, this.strays.group, this.gorilla.group);
        for (const p of PROBES) this.addTarget(new Target(this, p, 'probe'));
        this.crafts.targets(Target).forEach(t => this.addTarget(t));
        this.sync();
    }

    // what you see first: the sky, the sun and the planets
    ready() { return Promise.allSettled([this.sky.ready, loadTexture('sky/milkyway.webp'), ...['mercury', 'venus_atmosphere', 'earth', 'mars', 'jupiter', 'saturn'].map(n => planetTexture(n))]); }

    addTarget(t) { this.targets.set(t.id, t); return t; }
    target(id) { return this.targets.get(id); }

    // matches targets and views to the bodies that exist right now
    sync() {
        const alive = new Set(['iss', 'jwst', 'hubble', ...PROBES.map(p => p.id)]);
        for (const body of this.system.bodies) {
            alive.add(body.id);
            const old = this.targets.get(body.id);
            if (!old || old.data !== body.data) this.addTarget(new Target(this, body.data, 'body'));
            if (body.type === 'star' || body.type === 'blackhole') continue;
            for (const m of [...MOONS, ...(body.moons ?? [])]) {
                if (m.parent !== body.id) continue;
                alive.add(m.id);
                if (this.targets.get(m.id)?.data !== m) this.addTarget(new Target(this, m, 'moon')).visible = !(m.born?.age < BORN);
            }
        }
        const earth = this.system.get('earth');
        if (!earth || earth.type !== 'planet') for (const id of ['iss', 'jwst', 'hubble']) alive.delete(id);
        for (const id of [...this.targets.keys()]) if (!alive.has(id)) this.targets.delete(id);
        for (const [id, view] of this.views) {
            const t = this.targets.get(id);
            if (t && t.data === view.data) continue;
            view.dispose(); this.views.delete(id);
            this.orbits.get(id)?.dispose(); this.orbits.delete(id);
        }
        for (const t of this.targets.values()) {
            if (this.views.has(t.id) || t.kind === 'craft' || t.kind === 'probe') continue;
            const view = makeView(t.data);
            this.views.set(t.id, view);
            this.scene.add(view.group);
            if (t.type !== 'star' || t.id !== 'sun') {
                const line = new OrbitLine(new Color(t.color), t.kind === 'moon' ? 1 : 1.5);
                this.orbits.set(t.id, line);
                this.scene.add(line.mesh);
            }
        }
        // crafts need Earth to come back after a reset
        if (earth && earth.type === 'planet') this.crafts.targets(Target).forEach(t => { if (!this.targets.has(t.id)) this.addTarget(t); });
        this.starBodies = this.system.bodies.filter(b => b.type === 'star');
        emit('bodies');
    }

    // orbit of a moon around its planet in AU, distances already adjusted to the scale
    moonOrbit(target, t, dt, dtReal) {
        const d = target.data, parent = this.targets.get(d.parent), view = this.views.get(d.parent);
        if (d.born) return this.bornOrbit(target, parent, dt, dtReal);
        let calm = this.calm.get(d.id);
        if (!calm) this.calm.set(d.id, calm = new CalmAngle(3.2));
        const n = TAU / d.period, change = n * dt;
        let orbit;
        if (d.lunar) {
            const p = lunarPosition(t), q = lunarPosition(t + 0.01), mu = gm(EARTH_MASS + d.mass);
            orbit = osculatingOrbit(p, p.map((x, i) => (q[i] - x) / 0.01), mu);
            if (Math.abs(change) > calm.limit * dtReal || calm.detached) {
                orbit.anomaly = calm.update(orbit.anomaly, change, dtReal);
                calm.detached = Math.abs(change) > calm.limit * dtReal;
            } else orbit.anomaly = calm.update(orbit.anomaly, change, dtReal);
        } else {
            const { pole, node, east } = view.frame, flip = (parent.data.spin?.[1] ?? 1) < 0 ? -1 : 1, i = d.inc * Math.PI / 180;
            const M = calm.update((d.phase * Math.PI / 180 + n * t) % TAU, change, dtReal);
            const q = east.map((x, k) => (x * Math.cos(i)) * flip + pole[k] * Math.sin(i));
            orbit = { a: d.a / AU_KM, e: d.e, p: node, q, anomaly: solveKepler(M, d.e) };
            orbit.b = orbit.a * Math.sqrt(1 - d.e * d.e);
        }
        const k = moonDistance(d.a, parent.body?.radius ?? parent.data.radius, this.scale) / UNITS / orbit.a;
        orbit.a *= k; orbit.b *= k;
        return orbit;
    }

    // a moon that formed from debris stays next to where the disk was drawn, however large the planet is shown
    bornOrbit(target, parent, dt, dtReal) {
        const d = target.data, before = d.born.age, orbit = orbitBorn(d, dt ? dtReal : 0, dt), { age } = d.born;
        orbit.a *= this.scale; orbit.b *= this.scale;
        target.visible = age >= BORN;
        if (before !== age && merged(before, age) && target.pixels > 2) this.effects.explode({ pos: target.pos, follow: target, size: target.radius() * (age >= BORN ? 1.7 : 0.8), color: '#ff9a4a', life: 4 });
        if (before < BORN && age >= BORN) emit('born', { moon: target, parent });
        return orbit;
    }

    // a disk of debris that is old enough starts to form a moon. only the first one, later disks fall back
    formMoons() {
        let changed = false;
        for (const body of this.system.bodies) {
            const ring = this.views.get(body.id)?.debris;
            if (!ring || ring.age < CLUMPS_AT || !body.struck || body.moons?.includes(ring.moon)) continue;
            if (body.moons) { ring.moon = null; continue; }
            const [p, q] = ring.plane.map(k => [k.x, -k.z, k.y]);
            // after an undo the disk may be older than the moon it has lost
            ring.moon = newMoon(body, { p, q, age: ring.birth, angle: ring.moon?.born.angle, by: body.struck });
            body.moons = [ring.moon];
            changed = true;
        }
        if (changed) this.sync();
    }

    // step 1: where is everything (AU)
    locate(t, dt, dtReal) {
        this.scale *= Math.exp(Math.log(settings.bodyScale / this.scale) * (1 - Math.exp(-dtReal * 5)));
        this.system.collisionScale = this.scale;
        this.system.starCollisionScale = starScale(this.scale);
        this.formMoons();
        for (const body of this.system.bodies) { const x = this.targets.get(body.id); if (x) x.pos = body.pos; }
        for (const x of this.targets.values()) {
            if (x.kind === 'moon') {
                const o = x.orbit = this.moonOrbit(x, t, dt, dtReal), c = Math.cos(o.anomaly) - o.e, s = Math.sin(o.anomaly), parent = this.targets.get(x.data.parent).pos;
                x.pos = parent.map((p, i) => p + o.p[i] * o.a * c + o.q[i] * o.b * s);
            } else if (x.kind === 'probe') {
                const years = (t - PROBE_EPOCH) / 365.25, r = x.data.dist + x.data.speed * years;
                x.visible = r > 12;
                x.pos = raDecToEcliptic(...x.data.dir).map(k => k * Math.max(r, 1));
            }
        }
        this.crafts.locate(t, dt, dtReal);
    }

    // step 2: draw it relative to the camera target
    update(t, dt, dtReal, camera, focus) {
        const { engine, system, scale } = this, pixelAngle = engine.pixelAngle;
        lights.uTime.value += dtReal;
        const ambient = settings.realisticLight ? 0.012 : 0.75;
        lights.uAmbient.value += (ambient - lights.uAmbient.value) * Math.min(1, dtReal * 4);

        const stars = this.starBodies;
        lights.uStarCount.value = Math.min(MAX_STARS, stars.length);
        stars.slice(0, MAX_STARS).forEach((s, i) => {
            toScene(s.pos, v);
            // shadows use the true size of the star, an enlarged sun would wash out every eclipse
            lights.uStars.value[i].set(v.x, v.y, v.z, s.radius * KM);
            const view = this.views.get(s.id);
            if (view) lights.uStarColors.value[i].copy(view.color).lerp(new Color(1, 1, 1), 0.55).multiplyScalar(0.95);
        });

        let nearest = Infinity;
        for (const x of this.targets.values()) {
            toScene(x.pos, x.scene);
            x.distance = camera.position.distanceTo(x.scene);
            x.pixels = x.radius() / (x.distance * pixelAngle);
            const gap = x.distance - x.radius();
            if (x.pixels > 0.5) nearest = Math.min(nearest, Math.max(gap, x.radius() * 0.01));
        }
        this.nearest = nearest;

        // close to a body the lines of the whole system would only be in the way
        const near = Math.min(1, Math.max(0, ((focus?.pixels ?? 0) - 25) / 120)), calmDown = focus?.type === 'star' ? 1 - near * 0.6 : 1 - near * 0.88;

        const family = new Map();
        for (const x of this.targets.values()) if (x.kind === 'moon') {
            if (!family.has(x.data.parent)) family.set(x.data.parent, []);
            family.get(x.data.parent).push(x);
        }
        const sun = system.get('sun') ?? stars[0];
        const sunPos = sun ? sun.pos : [0, 0, 0];
        for (const x of this.targets.values()) {
            const view = this.views.get(x.id);
            if (!view) continue;
            const isMoon = x.kind === 'moon', parent = isMoon ? this.targets.get(x.data.parent) : null;
            let show = true;
            if (x.type === 'dwarf') show = settings.dwarfs || focus === x;
            if (x.type === 'comet') show = settings.comets || focus === x;
            if (isMoon) show = x.pixels > 0.2;
            x.shown = show;
            const pixelSize = x.distance * pixelAngle;
            view.group.visible = show;
            if (show) {
                // bodies grow when they swallow others
                const grown = x.body ? x.body.radius / x.data.radius : x.data.born ? growth(x.data.born.age) : 1, round = x.type === 'star' || x.type === 'blackhole';
                view.update({
                    position: x.scene, scale: round ? scale : scale * grown, grown, t, dtReal, flow: dt ? dtReal : 0, camera, pixelSize, pixelRatio: engine.pixelRatio, height: engine.height,
                    velocity: x.body ? dirToScene(x.body.vel, v) : null,
                    sunDistance: x.body && sun?.type === 'star' ? Math.hypot(...x.body.pos.map((p, i) => p - sunPos[i])) : 99,
                });
                if (isMoon) {
                    view.faceTowards(A.copy(parent.scene).sub(x.scene).normalize());
                    if (x.pixels > 1) view.setCasters([this.views.get(parent.id), ...family.get(parent.id).filter(m => m !== x).sort((a, b) => a.scene.distanceTo(x.scene) - b.scene.distanceTo(x.scene)).map(m => this.views.get(m.id))].filter(c => c?.radius && c.group).map(c => ({ position: c.group.position, radius: c.radius })).slice(0, MAX_CASTERS));
                } else if (x.pixels > 1 && family.has(x.id)) view.setCasters(family.get(x.id).map(m => ({ position: m.scene, radius: m.radius() })));
                // uploading a 8k map takes a moment, so it waits until the camera has arrived
                if (!this.flying || focus !== x) view.setDetail(settings.quality !== 'low' && focus === x && x.pixels > 130);
            } else view.setDetail(false);

            const line = this.orbits.get(x.id);
            if (!line) continue;
            line.mesh.visible = false;
            if (isMoon) {
                const size = x.orbit.a * UNITS / (parent.distance * pixelAngle);
                if (!settings.orbits || !settings.moonOrbits || size < 12) continue;
                const o = x.orbit;
                line.set(dirToScene(o.p, A).multiplyScalar(o.a * UNITS), dirToScene(o.q, B).multiplyScalar(o.b * UNITS), o.anomaly, x.scene);
                line.opacity = 0.4 * Math.min(1, (size - 12) / 50);
                line.mesh.visible = true;
            } else if (settings.orbits && show && x.body) {
                const orbit = x.orbit = system.orbitOf(x.body);
                if (!orbit || (!orbit.bound && orbit.e > 30)) continue;
                line.setFromOrbit(orbit, x.scene);
                const faint = x.type === 'planet' ? 0.75 : x.type === 'comet' ? 0.13 : 0.25;
                // next to a body its own orbit line steps back
                line.opacity = (focus === x ? 1 : x.type === 'star' || x.id.startsWith('new-') ? 0.75 : faint) * calmDown;
                line.mesh.visible = true;
            } else if (x.body) x.orbit = system.orbitOf(x.body);
        }

        const shared = { t, dt: dtReal, camera, pixelAngle, pixelRatio: engine.pixelRatio, height: engine.height, scale };
        this.belts.update({ ...shared, sunPosition: toScene(sunPos, v), visible: settings.belts && !!system.get('sun') });
        this.sky.update(camera, dtReal, settings, engine.pixelRatio);
        this.trails.update(system, settings.trails, this.targets);
        this.vectors.update(this, settings.vectors, camera, pixelAngle);
        this.grid.update(system, settings.grid, camera, dtReal, scale);
        this.effects.update(dtReal, camera, shared);
        this.crafts.update(camera, dtReal, shared);
        this.flare.update(this, camera, dtReal);
        this.gorilla.update(dtReal, focus, this.views.get(focus?.id)?.pole);
        this.strays.update(settings.strayComets && dt !== 0, dtReal, shared);
    }

    jumped() {
        for (const body of this.system.bodies) this.views.get(body.id)?.heal?.(body.struck);
        for (const c of this.calm.values()) c.snap(); for (const view of this.views.values()) view.calm?.snap(); this.trails.clear();
    }
}
