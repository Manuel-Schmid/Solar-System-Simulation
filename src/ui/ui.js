import { choiceRow, h, icon, iconButton, sliderRow, toggleRow } from './dom.js';
import { Labels } from './labels.js';
import { Panel } from './panel.js';
import { Dock } from './dock.js';
import { Search } from './search.js';
import { EVENTS, SCENARIOS, TEMPLATES, TOURS } from '../data/explore.js';
import { resetSettings, set, settings, watch } from '../core/store.js';
import { on } from '../core/events.js';
import { dateToDays, formatDate } from '../sim/time.js';
import { makeLink } from '../core/link.js';
import { SHORTCUTS } from './shortcuts.js';
import { Lagrange } from '../render/lagrange.js';
import { count, found } from '../core/discoveries.js';

export class UI {
    constructor(app, root) {
        this.app = app;
        this.root = root;
        this.labelLayer = h('div.labels');
        this.labels = new Labels(app, this.labelLayer);
        this.panel = new Panel(app);
        this.dock = new Dock(app);
        this.search = new Search(app);
        this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
        this.tools = {};
        const tool = (key, name, label, action) => (this.tools[key] = iconButton(name, label, action, { className: 'icon-button tool' }));
        this.rail = h('nav.rail', { 'aria-label': 'Tools' },
            tool('search', 'search', 'Search (/)', () => this.search.open()),
            tool('explore', 'compass', 'Tours and moments', () => this.toggleDrawer('explore')),
            tool('sandbox', 'flask', 'Sandbox', () => this.toggleDrawer('sandbox')),
            tool('ship', 'ship', 'Fly the spaceship (Enter)', () => app.toggleShip()),
            tool('sizes', 'sizes', 'Compare sizes', () => app.toggleCompare()),
            tool('photo', 'camera', 'Photo mode', () => app.togglePhoto()),
            tool('share', 'share', 'Copy link to this view', () => this.share()),
            tool('view', 'eye', 'View settings', () => this.toggleDrawer('view')),
            tool('help', 'help', 'Help (?)', () => this.toggleDrawer('help')));
        this.drawer = h('aside.drawer', { hidden: true });
        root.append(this.labelLayer, this.scrim = h('div.scrim'), this.panel.el, this.rail, this.drawer, this.dock.el, this.search.el, this.toasts);

        on('toast', text => this.toast(text));
        this.points = new Lagrange(this.labelLayer);
        on('frame', () => { this.labels.update(); this.points.update(app.stage, app.engine, settings.lagrange && !app.mode?.hideLabels); });
        on('discovery', d => d && this.card(d));
        on('changed', () => { if (this.openDrawer === 'sandbox') this.syncSandbox(); });
        on('placing', t => { for (const [k, b] of Object.entries(this.templates ?? {})) b.classList.toggle('on', t?.key === k); });
        on('mode', mode => {
            document.body.dataset.mode = mode ?? '';
            for (const k of ['ship', 'sizes', 'photo']) this.tools[k].classList.toggle('on', mode === k);
            if (mode) this.toggleDrawer(null);
        });
        this.panel.fill();
    }

    async share() {
        const link = makeLink(this.app);
        history.replaceState(null, '', link);
        try { await navigator.clipboard.writeText(link); this.toast('Link copied. It opens exactly this view'); } catch { this.toast('The link is in the address bar'); }
    }

    toast(text) {
        const el = h('div.toast', {}, text);
        this.toasts.append(el);
        while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
        setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 2600 + text.length * 28);
    }

    // a new page in the logbook
    card({ name, fact }) {
        const el = h('div.discovery', {}, icon('trophy'), h('div', {}, h('strong', {}, name), h('p', {}, fact ?? 'Added to your logbook')));
        this.root.append(el);
        setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 6500);
    }

    logbook() {
        const all = [...this.app.stage.targets.values()].filter(t => t.kind !== 'probe' && !t.id.startsWith('new-'));
        return h('section.group', {}, h('h3', {}, `Logbook, ${count(all.map(t => t.id))} of ${all.length}`), h('p.hint', {}, 'Fly close to a body with the ship and hold F to scan it.'),
            h('div.logbook', {}, ...all.map(t => h('button', { type: 'button', className: found(t.id) ? 'known' : '', style: { '--c': t.color }, title: t.name, onclick: () => this.app.select(t.id) }, h('i'), t.name))));
    }

    toggleDrawer(name) {
        const open = name && this.openDrawer !== name ? name : null;
        this.openDrawer = open;
        this.app.placer?.arm(null);
        for (const k of ['explore', 'sandbox', 'view', 'help']) { this.tools[k].classList.toggle('on', k === open); this.tools[k].setAttribute('aria-expanded', k === open); }
        document.body.classList.toggle('drawer-open', !!open);
        this.drawer.hidden = !open;
        this.unwatch?.forEach(f => f()); this.unwatch = [];
        if (!open) return;
        const [title, ...content] = this[open]();
        this.drawer.setAttribute('aria-label', title);
        this.drawer.replaceChildren(h('header', {}, h('h2', {}, title), iconButton('close', 'Close (Esc)', () => this.toggleDrawer(null))), h('div.drawer-body', {}, ...content));
        this.drawer.scrollTop = 0;
    }

    bind(key, row) { this.unwatch.push(watch(key, v => row.set(v), false)); return row; }
    switchFor(key, label, hint) { return this.bind(key, toggleRow(label, settings[key], v => set(key, v), hint)); }

    view() {
        const group = (title, ...rows) => h('section.group', {}, h('h3', {}, title), ...rows);
        return ['View',
            group('Size of the planets', this.bind('bodyScale', sliderRow('Enlarged', { min: 1, max: 60, value: settings.bodyScale, format: v => v === 1 ? 'true size' : `× ${v}`, oninput: v => set('bodyScale', v) })), h('p.hint', {}, 'At true size everything is tiny and far apart. That is what space is like.')),
            group('Lines', this.switchFor('orbits', 'Orbits'), this.switchFor('moonOrbits', 'Orbits of moons'), this.switchFor('trails', 'Trails', 'The path each body really took'), this.switchFor('vectors', 'Forces', 'Green: speed, red: pull, blue: axis'), this.switchFor('grid', 'Gravity grid', 'How mass bends space'), this.switchFor('lagrange', 'Lagrange points', 'Where the Sun and Earth balance')),
            group('Show', this.switchFor('labels', 'Names'), this.switchFor('belts', 'Asteroid belts'), this.switchFor('dwarfs', 'Dwarf planets'), this.switchFor('comets', 'Comets'), this.switchFor('strayComets', 'Passing comets'), this.switchFor('probes', 'Distant probes')),
            group('Sky', this.switchFor('milkyWay', 'Milky Way'), this.switchFor('constellations', 'Constellations'), this.switchFor('skyGrid', 'Sky grid and ecliptic')),
            group('Picture', this.switchFor('realisticLight', 'Real light', 'Off: the night side is lit too'), this.switchFor('bloom', 'Glow'), this.bind('quality', choiceRow('Quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Mid'], ['high', 'High'], ['ultra', 'Ultra']], settings.quality, v => set('quality', v))),
                this.bind('unit', choiceRow('Distance in', [['km', 'km'], ['au', 'AU'], ['light', 'light']], settings.unit, v => set('unit', v)))),
            group('Sound', this.switchFor('sound', 'Sound'), this.bind('volume', sliderRow('Volume', { min: 0, max: 1, step: 0.01, value: settings.volume, format: v => `${Math.round(v * 100)}%`, oninput: v => set('volume', v) }))),
            h('button.wide', { type: 'button', onclick: () => { resetSettings(); this.toast('Settings are back to normal'); } }, 'Reset settings')];
    }

    explore() {
        const { app } = this;
        return ['Explore',
            h('section.group', {}, h('h3', {}, 'Tours'), ...TOURS.map(t => h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.startTour(t); } }, h('strong', {}, t.title), h('span', {}, t.text), h('small', {}, t.length)))),
            h('section.group', {}, h('h3', {}, 'Try this'), h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.toggleGalaxy(); } }, h('strong', {}, 'The Milky Way'), h('span', {}, 'Leave the Solar System and keep going. You can also just zoom out.')), h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.startDrift(); } }, h('strong', {}, 'Just drift'), h('span', {}, 'Sit back. The camera wanders from view to view until you touch something.')), h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.startRace(); } }, h('strong', {}, 'Ring race'), h('span', {}, 'Fly the ship through twelve gates around Saturn, as fast as you can.')), h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.pulse.start(); } }, h('strong', {}, 'How fast is light?'), h('span', {}, 'The Sun sends out a flash. Wait for it to arrive.')), h('button.card', { type: 'button', onclick: () => { this.toggleDrawer(null); app.selected = app.stage.target('io') ?? app.selected; app.land(); } }, h('strong', {}, 'Stand on Io'), h('span', {}, 'With Jupiter above the horizon.'))),
            h('section.group', {}, h('h3', {}, 'Moments'), ...EVENTS.map(e => h('button.card.moment', { type: 'button', onclick: () => app.visit(e) }, h('small', {}, formatDate(dateToDays(new Date(e.date)))), h('strong', {}, e.title), h('span', {}, e.text)))),
            this.logbook()];
    }

    sandbox() {
        const { app } = this;
        this.templates = {};
        this.undoButton = h('button.wide', { type: 'button', onclick: () => app.undo() }, icon('undo'), 'Undo');
        this.resetButton = h('button.wide', { type: 'button', onclick: () => { app.goTo(app.t); } }, icon('reset'), 'Repair everything');
        const content = ['Sandbox',
            h('div.pair', {}, this.undoButton, this.resetButton),
            h('section.group', {}, h('h3', {}, 'Throw something in'), h('p.hint', {}, 'Pick one, then press in space and pull. Without pulling it starts on a round orbit.'),
                h('div.templates', {}, ...TEMPLATES.map(t => (this.templates[t.key] = h('button.template', { type: 'button', style: { '--c': t.color }, onclick: () => app.placer.arm(app.placer.template === t ? null : t) }, h('i', { className: t.type }), h('span', {}, t.name)))))),
            h('section.group', {}, h('h3', {}, 'What if...'), ...SCENARIOS.map(s => h('button.card', { type: 'button', onclick: () => app.runScenario(s) }, h('strong', {}, s.title), h('span', {}, s.text)))),
            h('p.hint', {}, 'To change a single planet, select it and open Change.')];
        this.syncSandbox();
        return content;
    }

    syncSandbox() { this.undoButton.disabled = !this.app.history.length; this.resetButton.disabled = !this.app.system.modified; }

    help() {
        return ['Help',
            h('section.group', {}, h('h3', {}, 'Mouse and touch'), h('dl.keys', {}, ...[['Drag', 'look around'], ['Scroll or pinch', 'zoom'], ['Right drag', 'move sideways'], ['Click', 'fly to a body']].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))),
            ...SHORTCUTS.map(([title, keys]) => h('section.group', {}, h('h3', {}, title), h('dl.keys', {}, ...keys.map(([k, v]) => h('div', {}, h('dt', {}, ...k.split(' ').map(x => h('kbd', {}, x))), h('dd', {}, v)))))),
            h('section.group.credits', {}, h('h3', {}, 'About'), h('p', {}, 'Positions come from NASA JPL orbital elements, gravity is calculated between all bodies. Planet maps: Solar System Scope (CC BY 4.0) and NASA. Sky: NASA Deep Star Maps, d3-celestial. Spacecraft: NASA. Gorilla: hendrikReyneke (CC BY 4.0).'), h('a', { href: 'https://github.com/Manuel-Schmid/Solar-System-Simulation', target: '_blank', rel: 'noopener' }, 'Source on GitHub'))];
    }
}
