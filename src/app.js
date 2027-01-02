import { Vector3 } from 'three';
import { Engine } from './render/engine.js';
import { Stage } from './render/stage.js';
import { CameraRig } from './render/camera.js';
import { dirToScene, fromScene, KM, toScene } from './render/space.js';
import { lights } from './render/lights.js';
import { System } from './sim/system.js';
import { dateToDays, formatDate } from './sim/time.js';
import { SUN_MASS } from './sim/constants.js';
import { CATALOGUE } from './data/bodies.js';
import { DEFAULT_STEP, nextStep, rateOf } from './core/rates.js';
import { emit, on } from './core/events.js';
import { settings } from './core/store.js';
import { Placer } from './modes/placer.js';
import { Compare } from './modes/compare.js';
import { Photo } from './modes/photo.js';
import { Ship } from './modes/ship.js';
import { Surface } from './modes/surface.js';
import { LightPulse } from './modes/lightpulse.js';
import { Galaxy } from './modes/galaxy.js';
import { Drift } from './modes/drift.js';
import { Tour } from './modes/tour.js';
import { UI } from './ui/ui.js';
import { listen } from './ui/shortcuts.js';
import { readLink } from './core/link.js';

const MAX_UNDO = 20;
export const OVERVIEW = { distance: 520, yaw: 0.5, pitch: 0.62 };

// the living version of a target, targets are replaced when a body changes its nature
const stageTarget = (app, target) => target && app.stage.target(target.id);

// The state of the program: what time it is, what you look at and what you changed
export class App {
    constructor(container, overlay) {
        this.system = new System(CATALOGUE);
        this.system.reset(dateToDays(new Date()));
        this.engine = new Engine(container);
        this.stage = new Stage(this.engine, this.system);
        this.rig = new CameraRig(this.engine.camera, this.engine.canvas);
        this.step = DEFAULT_STEP;
        this.paused = false;
        this.history = [];
        this.modes = [];
        this.selected = this.stage.target('sun');
        this.overview = true;
        this.system.onCollision = impact => this.collided(impact);
        this.stage.locate(this.system.t, 0, 0.016);
        this.rig.flyTo(this.selected, { ...OVERVIEW, distance: 2600, instant: true });
        this.rig.onTap = (x, y, e) => this.tap(x, y, e);
        this.follow = true;
        // zooming out beyond the edge leads on to the stars
        this.rig.onEdge = () => { if (!this.mode && !this.tour) this.toggleGalaxy(); };
        this.placer = new Placer(this);
        this.pulse = new LightPulse(this);
        this.ui = new UI(this, overlay);
        on('born', ({ moon, parent }) => {
            emit('bodies');
            emit('toast', `${parent.name} has a new moon`);
            if (moon.pixels > 2) emit('sound', 'ignite');
        });
        listen(this);
    }

    // ---- looking around

    // a mode (ship, size comparison) takes over camera and picture while it is active
    get mode() { return this.modes.at(-1) ?? null; }

    select(id, options = {}) {
        const target = this.stage.target(id);
        if (!target) return Promise.resolve();
        if (this.mode?.select) return this.mode.select(target);
        if (this.tour && !options.tour) this.stopTour();
        return this.look(target, options);
    }

    // something to look at, whatever has happened. the probes are always out there
    fallback() {
        const { stage } = this, same = stage.target(this.selected?.id);
        return same ?? stage.target('sun') ?? [...stage.targets.values()].find(x => x.kind === 'body') ?? stage.target('voyager1');
    }

    look(target, options = {}) {
        target = stageTarget(this, target) ?? this.fallback();
        this.touched = true;
        this.task = null; // a scenario that waited for its flight is off
        this.selected = target;
        this.overview = !!options.overview;
        this.setFollow(true);
        emit('select', target);
        emit('sound', 'fly');
        return this.rig.flyTo(target, options);
    }

    // the camera moves along with the body or stays behind
    setFollow(on) {
        if (this.follow === on) return;
        this.follow = on;
        this.rig.hold = !on;
        emit('toast', on ? 'Camera follows' : 'Camera stays where it is');
    }

    showAll() { return this.select(this.stage.target('sun') ? 'sun' : this.fallback().id, { ...OVERVIEW, overview: true }); }
    showTop() { return this.select(this.stage.target('sun') ? 'sun' : this.fallback().id, { distance: 1100, pitch: 1.55, yaw: 0, overview: true }); }

    setSunLock(on) { this.rig.setSunLock(on); emit('camera'); }

    // the body closest to a point on the screen
    pick(x, y) {
        const v = new Vector3(), { camera, width, height } = this.engine;
        let best = null, score = Infinity;
        for (const t of this.stage.targets.values()) {
            if (t.shown === false || !t.visible) continue;
            v.copy(t.scene).project(camera);
            if (v.z > 1) continue;
            const d = Math.hypot((v.x + 1) / 2 * width - x, (1 - v.y) / 2 * height - y), reach = Math.max(t.pixels, 16);
            if (t.pixels < 0.6 && !t.labelled && t.kind !== 'body') continue;
            if (d < reach && d / reach + t.distance * 1e-6 - (t.type === 'planet' ? 0.3 : 0) < score) { score = d / reach + t.distance * 1e-6 - (t.type === 'planet' ? 0.3 : 0); best = t; }
        }
        return best;
    }

    tap(x, y, event) {
        if (this.mode) return this.mode.tap?.(x, y, event);
        const t = this.pick(x, y);
        if (t && (t !== this.selected || this.overview)) this.select(t.id);
    }

    // ---- time

    get t() { return this.system.t; }

    setPaused(paused) { if (this.paused !== paused) { this.paused = paused; emit('time'); } }
    // a mode may run time differently. the returned function restores speed and pause
    borrowTime(step) {
        const before = [this.step, this.paused];
        this.setStep(step);
        return () => { [this.step, this.paused] = before; emit('time'); };
    }
    setStep(step) { this.step = step; this.paused = false; emit('time'); }
    changeStep(by) { this.setStep(nextStep(this.step, by)); }

    // real positions for that date. changes you made are lost, undo brings them back
    goTo(t, { keepStep = true } = {}) {
        if (!Number.isFinite(t)) return;
        this.task = null;
        if (this.system.modified) this.remember();
        const changed = this.system.modified;
        this.system.reset(t);
        if (!keepStep) this.step = DEFAULT_STEP;
        this.afterJump();
        emit('time');
        if (changed) emit('toast', 'Back to the real Solar System');
    }

    now() { this.goTo(dateToDays(new Date())); }

    afterJump() {
        this.stage.sync();
        this.stage.jumped();
        if (this.stage.target(this.selected?.id) !== this.selected) this.reselect();
        emit('changed');
    }

    reselect() {
        const t = this.fallback(), gone = t.id !== this.selected?.id;
        this.selected = t;
        if (gone) { this.overview = false; this.rig.flyTo(t); } else this.rig.target = t;
        emit('select', t);
    }

    // ---- sandbox

    remember() {
        this.task = null; // you changed something, an experiment that is still on its way would find another system
        this.history.push(this.system.snapshot());
        if (this.history.length > MAX_UNDO) this.history.shift();
        emit('changed');
    }

    undo() {
        const snap = this.history.pop();
        if (!snap) return;
        this.system.restore(snap);
        this.afterJump();
        emit('time');
    }

    touch() { this.system.modified = true; this.system.accelerate(); emit('changed'); }

    setMass(id, kg) { const b = this.system.get(id); if (b) { b.mass = kg; if (b.massless) { b.massless = false; this.system.reindex(); } this.touch(); } }

    // speed relative to what the body orbits
    scaleVelocity(id, factor) {
        const b = this.system.get(id), p = b && this.system.primaryOf(b);
        if (!b) return;
        const around = p?.vel ?? [0, 0, 0];
        b.vel = b.vel.map((v, i) => around[i] + (v - around[i]) * factor);
        this.touch();
    }

    // gives a body a new nature but keeps its place and motion
    transform(id, data, { mass = data.mass, radius = data.radius } = {}) {
        const b = this.system.get(id);
        if (!b) return;
        Object.assign(b, { type: data.type, data: { ...data, id, name: data.name ?? b.name }, mass, radius, massless: false });
        b.name = b.data.name;
        this.system.modified = true;
        this.system.reindex();
        this.stage.sync();
        const view = this.stage.views.get(id);
        if (view && 'born' in view) view.born = lights.uTime.value;
        this.reselect();
        emit('changed');
    }

    ignite(id) {
        const b = this.system.get(id);
        if (!b || b.type === 'star') return;
        this.remember();
        this.boom(b, 26);
        this.transform(id, { type: 'star', name: `${b.name}`, color: b.data.color, temperature: 3200 + Math.random() * 6000, mass: SUN_MASS, radius: 695700 * 0.8, tagline: 'Was a planet until a moment ago', facts: ['A second star changes every orbit. Watch the lines.'], stats: {} });
        emit('sound', 'ignite');
    }

    collapse(id) {
        const b = this.system.get(id);
        if (!b || b.type === 'blackhole') return;
        this.remember();
        const mass = Math.max(b.mass, SUN_MASS);
        this.boom(b, b.type === 'star' ? 60 : 20);
        this.transform(id, {
            type: 'blackhole', name: b.name, color: '#ffb37a', mass, radius: 92000, tagline: 'Nothing gets out again, not even light', stats: { 'True horizon': `${(2.95 * mass / SUN_MASS).toFixed(1)} km`, Shown: 'about 30 000 × larger' },
            facts: ['A black hole does not suck things in. From afar it pulls exactly like a star of the same mass.', 'The ring above and below the shadow is the far side of the disk. Its light is bent around the hole.', 'One side is brighter because the gas there races towards you.'],
        }, { mass, radius: 92000 });
        emit('sound', 'collapse');
    }

    destroy(id) {
        const b = this.system.get(id);
        if (!b) return;
        this.remember();
        this.boom(b, 12);
        this.system.remove(id);
        this.stage.sync();
        // its moons are gone too
        if (this.stage.target(this.selected?.id) !== this.selected) this.reselect();
        emit('sound', 'impact');
        emit('changed');
    }

    spawn(template, pos, vel) {
        this.remember();
        const id = `new-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`;
        const body = this.system.add({ id, name: template.name, type: template.type, data: { ...template, id }, mass: template.mass, radius: template.radius, pos: [...pos], vel: [...vel] });
        this.stage.sync();
        emit('changed');
        return body;
    }

    boom(body, size) {
        const t = this.stage.target(body.id), r = t?.radius() ?? 1;
        this.stage.effects.explode({ pos: [...body.pos], follow: body, size: Math.max(r * 2.5, Math.min(size, r * 60)), color: body.data.color });
    }

    collided({ winner, loser, pos, energy }) {
        const r = (loser.radius + winner.radius * 0.2) * KM * this.stage.scale;
        this.stage.effects.explode({ pos, follow: winner, size: Math.max(r * 5, 0.3), color: loser.data.color });
        winner.struck = { name: loser.name, radius: loser.radius };
        this.stage.views.get(winner.id)?.hit?.(dirToScene(pos.map((x, i) => x - winner.pos[i])), loser.radius / winner.radius * 1.5, winner.struck);
        this.stage.sync();
        if (this.stage.target(this.selected?.id) !== this.selected) {
            if (this.selected.id === loser.id || this.selected.data.parent === loser.id) this.selected = this.stage.target(winner.id) ?? this.selected;
            this.reselect();
            if (!this.mode) this.rig.flyTo(this.selected);
        }
        const near = this.stage.target(winner.id);
        if (near && near.pixels > 5) this.rig.shake = 1;
        emit('toast', `${loser.name} crashed into ${winner.name} on ${formatDate(this.t)}`);
        emit('sound', 'impact');
        emit('collision', { winner, loser, energy });
        emit('changed');
    }

    async runScenario(s) {
        this.stopTour();
        if (this.mode) this.leaveMode();
        if (this.system.modified) this.goTo(this.t);
        if (!this.stage.target(s.view.target)) return;
        this.setStep(3);
        emit('toast', s.title);
        const flight = this.look(this.stage.target(s.view.target), { ...s.view, overview: s.view.target === 'sun' && s.view.distance > 200 }), task = this.task = {};
        await flight;
        // somebody did something else in the meantime
        if (this.task !== task || this.mode || this.tour) return;
        this.task = null;
        s.run(this);
        this.setStep(s.step);
        emit('scenario', s);
    }

    visit(event) {
        this.stopTour();
        if (this.mode) this.leaveMode();
        this.goTo(dateToDays(new Date(event.date)));
        this.stage.locate(this.t, 0, 0.016);
        this.setStep(event.step);
        const target = this.stage.target(event.target) ?? this.fallback(), view = { distance: event.distance, pitch: event.pitch, overview: event.target === 'sun' };
        if (event.sunny) Object.assign(view, { yaw: this.rig.lightYaw(target, 0.3), pitch: 0.25 });
        if (event.sunLine) Object.assign(view, { yaw: this.rig.lightYaw(target, Math.PI + 0.06), pitch: 0.06 });
        emit('toast', event.title);
        emit('event', event);
        return this.look(target, view);
    }

    startTour(tour) {
        this.stopTour();
        if (this.mode) this.leaveMode();
        if (this.system.modified) this.goTo(this.t);
        this.tour = new Tour(this, tour);
        this.tour.start();
    }

    startDrift() {
        this.stopTour();
        if (this.mode) this.leaveMode();
        this.tour = new Drift(this);
        this.tour.start();
    }

    startRace() {
        if (this.mode?.name === 'ship') this.leaveMode();
        if (!this.stage.target('saturn')) this.goTo(this.t);
        this.selected = this.stage.target('saturn'); this.overview = false;
        this.toggleShip();
        this.ship.startRace();
    }

    stopTour() { const t = this.tour; this.tour = null; t?.stop(); }

    enterMode(name, mode) {
        this.task = null;
        this.stopTour();
        while (this.mode) this.leaveMode();
        mode.name = name;
        this.modes.push(mode);
        mode.enter?.();
        emit('mode', name);
    }

    leaveMode() {
        const mode = this.modes.pop();
        mode?.leave?.();
        emit('mode', this.mode?.name ?? null);
        this.reselect();
    }

    toggleMode(name, make) { if (this.mode?.name === name) this.leaveMode(); else this.enterMode(name, make()); }
    toggleGalaxy() { this.toggleMode('galaxy', () => (this.galaxy ??= new Galaxy(this))); }
    toggleCompare() { this.toggleMode('sizes', () => (this.compare ??= new Compare(this))); }
    land() {
        if (this.mode?.name === 'surface') return this.leaveMode();
        if (!Surface.possible(this.selected)) return emit('toast', `You cannot stand on ${this.selected.name}`);
        this.enterMode('surface', new Surface(this, this.selected));
    }
    togglePhoto() { this.toggleMode('photo', () => new Photo(this)); }
    toggleShip() { this.toggleMode('ship', () => (this.ship ??= new Ship(this))); }
    toggleGorilla() {
        this.stage.gorilla.toggle();
        if (this.stage.gorilla.on && !this.mode) this.look(this.selected, { distance: this.selected.radius() * 8, pitch: 0.12 });
    }

    // closes one thing after the other
    escape() {
        if (!this.ui.search.el.hidden) return this.ui.search.close();
        if (document.body.classList.contains('bare')) return document.body.classList.remove('bare');
        if (this.placer.template) return this.placer.arm(null);
        if (this.ui.openDrawer) return this.ui.toggleDrawer(null);
        if (this.tour) return this.stopTour();
        if (this.mode) return this.leaveMode();
        this.showAll();
    }

    // where a click hits the plane of the planets, in AU
    pointOnPlane(x, y) {
        const { camera, width, height } = this.engine, v = new Vector3(x / width * 2 - 1, 1 - y / height * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        const plane = toScene([0, 0, 0], new Vector3()).y, k = (plane - camera.position.y) / v.y;
        return k > 0 && k < 2e5 ? fromScene(camera.position.clone().addScaledVector(v, k)) : null;
    }

    // ---- main loop

    async start() {
        const shared = readLink();
        if (shared?.t !== undefined) { this.system.reset(shared.t); this.stage.sync(); this.stage.locate(this.t, 0, 0.016); }
        if (shared?.step) this.step = shared.step;
        emit('time');
        this.run();
        // a link pasted into the address bar of the open app
        addEventListener('hashchange', () => this.followLink());
        // the picture appears once the first maps are there, or after a few seconds on a slow line
        await Promise.race([Promise.all([this.stage.ready(), this.engine.warmUp().catch(() => {})]), new Promise(r => setTimeout(r, 6000))]);
        document.body.classList.add('ready');
        if (this.touched) return; // somebody was faster than the intro
        const target = shared?.id && this.stage.target(shared.id);
        if (target) this.look(target, { distance: shared.distance, yaw: shared.yaw, pitch: shared.pitch });
        else this.look(this.stage.target('sun'), { ...OVERVIEW, overview: true, duration: settings.reducedMotion ? 0.1 : 3.4 });
        this.greet();
    }

    followLink() {
        const link = readLink(), target = link && this.stage.target(link.id);
        if (!link || (link.t === undefined && !target)) return;
        this.stopTour();
        if (this.mode) this.leaveMode();
        if (link.t !== undefined) this.goTo(link.t);
        if (link.step) this.setStep(link.step);
        this.stage.locate(this.t, 0, 0.016);
        if (target) this.look(target, { distance: link.distance, yaw: link.yaw, pitch: link.pitch });
    }

    // three short hints on the very first visit
    greet() {
        try { if (localStorage.getItem('solar-system-seen')) return; localStorage.setItem('solar-system-seen', '1'); } catch { return; }
        const coarse = matchMedia('(pointer: coarse)').matches;
        ['These are the real positions of today', coarse ? 'Drag to look around, pinch to zoom' : 'Drag to look around, scroll to zoom', 'Pick a planet to fly there'].forEach((text, i) => setTimeout(() => { if (!this.mode && !this.tour) emit('toast', text); }, 3600 + i * 3400));
    }

    run() {
        let last = performance.now();
        this.engine.renderer.setAnimationLoop(now => {
            const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000));
            last = now;
            try { this.frame(dt); this.failures = 0; } catch (error) { this.recover(error); }
        });
    }

    // one bad frame must not stop the picture. if it happens again and again, go back to something that works
    recover(error) {
        this.failures = (this.failures ?? 0) + 1;
        if (this.failures === 1) console.error(error);
        if (this.failures === 30) { try { this.stopTour(); while (this.mode) this.leaveMode(); } catch { this.modes.length = 0; this.engine.show(null); this.rig.enabled = true; } }
        if (this.failures === 60) { try { this.history.length = 0; this.now(); this.showAll(); emit('toast', 'Something went wrong, everything is repaired'); } catch { /* tried everything */ } }
    }

    frame(dtReal) {
        const mode = this.mode;
        if (mode?.exclusive) { mode.frame(dtReal); this.engine.render(dtReal); emit('frame', dtReal); return; }
        const dt = this.paused ? 0 : this.system.advance((mode?.rate?.() ?? rateOf(this.step)) * dtReal);
        this.stage.locate(this.system.t, dt, dtReal);
        this.rig.nearest = this.stage.nearest;
        if (mode) mode.frame(dtReal, dt); else this.rig.update(dtReal);
        this.stage.flying = !!this.rig.flight;
        this.stage.update(this.system.t, dt, dtReal, this.engine.camera, mode?.target ?? this.selected);
        mode?.afterUpdate?.(dtReal, dt);
        this.tour?.frame(dtReal);
        this.pulse.frame(dtReal);
        this.engine.adapt(dtReal);
        this.engine.render(dtReal);
        emit('frame', dtReal);
    }
}
