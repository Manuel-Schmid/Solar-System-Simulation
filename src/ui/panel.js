import { h, icon, sliderRow } from './dom.js';
import { Surface } from '../modes/surface.js';
import { on } from '../core/events.js';
import { set, settings, watch } from '../core/store.js';
import { AU_KM, AUD_TO_KMS } from '../sim/constants.js';
import { crossSection, INSIDE } from './inside.js';
import * as format from '../core/format.js';

const TYPE = { star: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', comet: 'Comet', moon: 'Moon', craft: 'Spacecraft', probe: 'Space probe', blackhole: 'Black hole' };
const UNITS = ['km', 'au', 'light'];

// Name, live numbers and facts of the selected body, plus the tools to change it
export class Panel {
    constructor(app) {
        this.app = app;
        this.type = h('p.kind');
        this.title = h('h1');
        this.tagline = h('p.tagline');
        this.live = h('dl.live');
        this.body = h('div.panel-body');
        this.tabs = h('div.tabs', { role: 'tablist' });
        this.moons = h('div.moons');
        this.el = h('section.panel', { 'aria-live': 'off', 'aria-label': 'Selected body' },
            h('header', {}, this.type, this.title, this.tagline), this.landButton = h('button.land', { type: 'button', onclick: () => app.land() }, icon('land'), 'Land here'), this.live, this.moons, this.tabs, this.body);
        this.tab = 'facts';
        on('select', () => this.fill());
        on('changed', () => this.syncSliders());
        on('bodies', () => { if (this.target && this.app.selected) this.fillMoons(); });
        watch('unit', () => this.refresh(), false);
        let last = 0;
        on('frame', () => { const now = performance.now(); if (now - last > 120) { last = now; this.refresh(); } });
    }

    fill() {
        const t = this.target = this.app.selected, d = t.data, parent = d.parent && this.app.stage.target(d.parent);
        document.documentElement.style.setProperty('--accent', t.color);
        this.el.hidden = this.app.overview;
        this.type.textContent = parent ? `Moon of ${parent.name}` : TYPE[t.type] ?? '';
        this.title.textContent = t.name;
        this.tagline.textContent = d.tagline ?? '';
        this.cells = {};
        this.landButton.hidden = !Surface.possible(t);
        this.landButton.lastChild.textContent = d.banded ? 'Dive to the clouds' : 'Land here';
        const cell = (key, label, title, onclick) => {
            const value = h(onclick ? 'button' : 'span', onclick ? { type: 'button', title, onclick } : {}, '–');
            this.cells[key] = value;
            return h('div', {}, h('dt', {}, label), h('dd', {}, value));
        };
        const nextUnit = () => set('unit', UNITS[(UNITS.indexOf(settings.unit) + 1) % UNITS.length]);
        this.live.replaceChildren(
            ...(t.id === 'sun' ? [] : [cell('distance', parent ? `From ${parent.name}` : t.kind === 'craft' ? 'From Earth' : 'From the Sun', 'Change unit', nextUnit)]),
            ...(t.id === 'earth' || t.kind === 'moon' || t.kind === 'craft' ? [] : [cell('earth', 'From Earth', 'Change unit', nextUnit)]),
            ...(t.id === 'sun' ? [] : [cell('speed', 'Speed')]),
            ...(t.body || d.mass ? [cell('mass', 'Mass')] : []),
            ...(t.body && t.id !== 'sun' ? [cell('period', 'Orbit')] : []),
            ...(t.radius && d.radius && !['craft', 'probe', 'blackhole'].includes(t.type) ? [cell('size', 'Diameter')] : []),
        );
        const tabs = [['facts', 'Facts'], ...(Object.keys(d.stats ?? {}).length ? [['data', 'Data']] : []), ...(INSIDE[t.id] ? [['inside', 'Inside']] : []), ...(t.kind === 'body' ? [['change', 'Change']] : [])];
        if (!tabs.some(([k]) => k === this.tab)) this.tab = 'facts';
        this.tabs.replaceChildren(...tabs.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === this.tab), onclick: () => { this.tab = k; this.fill(); } }, label)));
        this.tabs.hidden = tabs.length < 2;
        this.fillMoons();
        this.fillBody();
        this.refresh();
        this.el.classList.remove('enter'); void this.el.offsetWidth; this.el.classList.add('enter');
    }

    fillMoons() {
        const t = this.target, id = t.kind === 'moon' ? t.data.parent : t.id;
        const list = [...this.app.stage.targets.values()].filter(x => x.data.parent === id || (id === 'earth' && x.kind === 'craft'));
        const parent = t.kind === 'moon' ? this.app.stage.target(id) : null;
        this.moons.replaceChildren(...[parent, ...list].filter(x => x && x !== t && (x.visible || !x.data.born)).map(x => h('button.chip', { type: 'button', style: { '--c': x.color }, onclick: () => this.app.select(x.id) }, x.name)));
        this.moons.hidden = !this.moons.children.length;
    }

    fillBody() {
        const t = this.target, d = t.data, app = this.app;
        this.sliders = null;
        if (this.tab === 'data') return this.body.replaceChildren(h('dl.stats', {}, ...Object.entries(d.stats).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))));
        if (this.tab === 'inside') return this.body.replaceChildren(crossSection(INSIDE[t.id]));
        if (this.tab === 'facts') return this.body.replaceChildren(h('ul.facts', {}, ...(d.facts ?? []).map(f => h('li', {}, f))));
        const b = t.body;
        if (!b) return this.body.replaceChildren();
        // one undo step per movement of a slider, also with the keyboard
        this.edited = b;
        const mass = b.mass;
        let moving = false, factor = 1;
        const begin = () => { if (!moving) { moving = true; app.remember(); } }, end = () => { moving = false; };
        const massSlider = sliderRow('Mass', { min: -3, max: 4, step: 0.01, value: 0, format: v => `× ${Number((10 ** v).toPrecision(2))}`, oninput: v => { begin(); app.setMass(t.id, mass * 10 ** v); }, onend: end });
        const speedSlider = sliderRow('Speed', { min: 0, max: 2, step: 0.01, value: 1, format: v => `× ${v.toFixed(2)}`, oninput: v => {
            begin();
            // relative to the last position, the body has moved on in the meantime. never exactly zero, or there is no way back
            const next = Math.max(v, 0.001);
            app.scaleVelocity(t.id, next / factor);
            factor = next;
        }, onend: () => { end(); factor = 1; setTimeout(() => speedSlider.set(1), 600); } });
        this.body.replaceChildren(h('div.change', {}, massSlider, speedSlider, h('p.hint', {}, 'The orbit line shows where your change leads.'),
            h('div.actions', {},
                t.type !== 'star' && h('button.action', { type: 'button', onclick: () => app.ignite(t.id) }, icon('star'), 'Turn into a star'),
                t.type !== 'blackhole' && h('button.action', { type: 'button', onclick: () => app.collapse(t.id) }, icon('hole'), 'Turn into a black hole'),
                h('button.action.danger', { type: 'button', onclick: () => app.destroy(t.id) }, icon('trash'), 'Destroy'))));
    }

    syncSliders() {
        if (!this.target || this.app.selected !== this.target) return;
        // after an undo the sliders belong to a body that no longer exists
        if (this.tab === 'change' && this.target.body && this.target.body !== this.edited) this.fillBody();
        this.refresh();
    }

    refresh() {
        const t = this.target, c = this.cells;
        if (!t || !c || this.el.hidden || !this.el.isConnected) return;
        const { system } = this.app, b = t.body, put = (k, v) => { if (c[k] && c[k].textContent !== v) c[k].textContent = v; };
        const gap = (a, p) => Math.hypot(...a.map((x, i) => x - p[i])) * AU_KM, sun = system.get('sun') ?? system.massive[0], earth = system.get('earth');
        if (t.kind === 'moon') {
            const o = t.orbit;
            if (!o) return; // just appeared, it has no position yet
            const r = t.data.a * (1 - o.e * Math.cos(o.anomaly));
            put('distance', format.distance(r, settings.unit));
            put('speed', format.speed(2 * Math.PI * t.data.a / t.data.period / 86400));
            put('mass', format.mass(t.data.mass));
        } else if (t.kind === 'craft') {
            put('distance', format.distance(t.data.altitude ?? 1.5e6, settings.unit));
            put('speed', format.speed(t.data.l2 ? 0.2 : 2 * Math.PI * (6371 + t.data.altitude) / t.data.period / 86400));
        } else {
            if (sun) put('distance', format.distance(gap(t.pos, sun.pos), settings.unit));
            if (earth) put('earth', format.distance(gap(t.pos, earth.pos), settings.unit));
            if (b) {
                const p = t.orbit?.primary ?? sun, v = p && p !== b ? b.vel.map((x, i) => x - p.vel[i]) : b.vel;
                put('speed', format.speed(Math.hypot(...v) * AUD_TO_KMS));
                put('mass', format.mass(b.mass));
                put('period', t.orbit ? format.duration(t.orbit.period) : '–');
            } else if (t.kind === 'probe') put('speed', format.speed(t.data.speed * AU_KM / 365.25 / 86400));
        }
        put('size', format.distance((b?.radius ?? t.data.radius) * 2, 'km'));
    }
}
