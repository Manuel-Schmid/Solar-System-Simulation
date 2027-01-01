import { Vector3 } from 'three';
import { h, icon, iconButton } from './dom.js';
import { distance, duration, speed } from '../core/format.js';
import { AU_KM, C_KMS } from '../sim/constants.js';
import { settings } from '../core/store.js';
import { UNITS } from '../render/space.js';
import { count, found } from '../core/discoveries.js';

const v = new Vector3();

export class Hud {
    constructor(ship) {
        this.ship = ship;
        this.reticle = h('div.reticle', {}, h('i'));
        this.marker = h('div.target', {}, h('i'), h('div', {}, h('strong'), h('span')));
        this.number = h('strong'); this.unit = h('span'); this.bar = h('i');
        this.near = h('p'); this.mode = h('p.mode');
        this.scan = h('div.scan', {}, h('span'), h('i'));
        this.log = h('p.log');
        const hold = (code, label, name) => {
            const b = h('button.hold', { type: 'button', 'aria-label': label }, name ? icon(name) : label);
            b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); ship.keys.add(code); });
            for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => ship.keys.delete(code));
            return b;
        };
        this.raceInfo = h('div.race', { hidden: true }, h('strong'), h('span'));
        this.hint = h('div.ship-hint', {}, h('dl', {}, ...[['Mouse', 'steer'], ['W S', 'forwards, backwards'], ['Shift', 'boost'], ['Space', 'brake'], ['Tab', 'next target'], ['R', 'autopilot'], ['J', 'jump'], ['Hold F', 'scan'], ['Click', 'fire'], ['Enter', 'leave the ship']].map(([k, t]) => h('div', {}, h('dt', {}, h('kbd', {}, k)), h('dd', {}, t)))));
        this.auto = h('button.pill', { type: 'button', onclick: () => ship.toggleAuto() }, 'Autopilot');
        this.jump = h('button.pill', { type: 'button', title: 'Hyperspace jump to the target (J)', onclick: () => ship.jump() }, 'Jump');
        this.physics = h('button.pill', { type: 'button', title: 'Only thrust and gravity, no brakes (G)', onclick: () => ship.togglePhysics() }, 'Real physics');
        this.cockpit = h('button.pill', { type: 'button', onclick: () => { ship.cockpit = !ship.cockpit; } }, 'Cockpit');
        this.el = h('div.hud', {}, this.reticle, this.marker,
            h('div.hud-speed', {}, h('div.readout', {}, this.number, this.unit), h('div.bar', {}, this.bar), this.near, this.mode),
            h('div.hud-tools', {}, this.scan, this.log, h('div.pills', {}, this.auto, this.jump, this.physics, this.cockpit, h('button.pill', { type: 'button', onclick: () => ship.nextTarget(1) }, 'Next target'), iconButton('close', 'Leave the ship (Enter)', () => ship.app.toggleShip()))),
            h('div.touch', {}, hold('Thrust', 'Thrust', 'faster'), hold('Boost', 'Boost'), hold('Brake', 'Brake'), hold('Scan', 'Scan'), hold('FireButton', 'Fire')), this.hint, this.raceInfo);
    }

    welcome() { this.hint.classList.remove('gone'); clearTimeout(this.timer); this.timer = setTimeout(() => this.hint.classList.add('gone'), 12000); }

    bodies() { return [...this.ship.app.stage.targets.values()].filter(t => t.kind !== 'probe' && !t.id.startsWith('new-')).map(t => t.id); }

    update() {
        const { ship } = this, { engine, stage } = ship.app, km = ship.shownSpeed, c = km / C_KMS;
        this.reticle.firstChild.style.transform = `translate(${ship.steer.x * 46}px, ${ship.steer.y * 46}px)`;
        const [n, u] = ship.warp ? ['Jump', ''] : ship.physics ? speed(km).split(' km') : c < 0.01 ? speed(km).split(' km') : [c < 10 ? c.toFixed(2) : Math.round(c).toLocaleString('en-US').replace(/,/g, ' '), ''];
        this.number.textContent = n; this.unit.textContent = ship.warp ? '' : u ? `km${u}` : '× light speed';
        this.bar.style.setProperty('--p', ship.physics ? 0 : Math.min(1, Math.abs(ship.speed) / (ship.limit || 1)));
        const t = ship.scanTarget, near = ship.near;
        this.near.textContent = ship.inField === 'ring' ? 'Inside the rings of Saturn' : ship.inField === 'belt' ? 'Inside the asteroid belt' : near ? `${near.name}, ${distance(Math.max(0, ship.gap) / UNITS * AU_KM, settings.unit)} away` : '';
        const o = ship.path;
        this.mode.textContent = ship.physics && o && ship.home ? (o.bound ? `Orbit around ${ship.home.name}: ${duration(o.period)}` : `Leaving ${ship.home.name}`) : '';
        this.auto.classList.toggle('on', !!ship.auto); this.physics.classList.toggle('on', ship.physics); this.cockpit.classList.toggle('on', ship.cockpit);

        const scanning = ship.scan > 0, known = t && found(t.id);
        this.scan.hidden = !ship.canScan || known;
        if (!this.scan.hidden) { this.scan.firstChild.textContent = scanning ? `Scanning ${t.name}` : `Hold F to scan ${t.name}`; this.scan.lastChild.style.setProperty('--p', ship.scan ?? 0); }
        if ((this.skip = ((this.skip ?? 0) + 1) % 30) === 1) { const all = this.bodies(); this.log.textContent = `Logbook ${count(all)} / ${all.length}`; }

        const g = ship.race?.target ?? ship.target;
        this.marker.hidden = !g || !!ship.warp || (!ship.race && !stage.targets.has(g.id));
        if (this.marker.hidden) return;
        v.copy(g.scene).applyMatrix4(engine.camera.matrixWorldInverse);
        const ahead = v.z < 0;
        v.applyMatrix4(engine.camera.projectionMatrix);
        let x = v.x * (ahead ? 1 : -1), y = v.y * (ahead ? 1 : -1);
        const wide = 1 - Math.min(0.4, 130 / engine.width), off = !ahead || Math.abs(x) > wide || Math.abs(y) > 0.86;
        if (off) { const k = Math.max(Math.abs(x) / wide, Math.abs(y) / 0.86) || 1; x /= k; y /= k; this.marker.style.setProperty('--turn', `${Math.atan2(x, y)}rad`); }
        this.marker.classList.toggle('off', off);
        this.marker.style.transform = `translate(${((x + 1) / 2 * engine.width).toFixed(1)}px, ${((1 - y) / 2 * engine.height).toFixed(1)}px)`;
        this.marker.style.setProperty('--c', g.color);
        this.marker.style.setProperty('--size', `${Math.min(engine.height * 0.7, Math.max(26, g.pixels * 2.15)).toFixed(0)}px`);
        const D = Math.max(0, g.scene.length() - (ship.race ? 0 : g.radius())), eta = ship.speed > 0 && !ship.physics ? D / ship.speed : Infinity;
        this.marker.querySelector('strong').textContent = g.name;
        this.marker.querySelector('span').textContent = `${distance(D / UNITS * AU_KM, settings.unit)}${eta < 600 ? `, ${Math.ceil(eta)} s` : ''}`;
    }
}
