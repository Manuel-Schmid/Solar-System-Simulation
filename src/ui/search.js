import { h, icon } from './dom.js';
import { EVENTS, SCENARIOS, TOURS } from '../data/explore.js';

const plain = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');

// one field that finds bodies, moments, tours and experiments
export class Search {
    constructor(app) {
        this.app = app;
        this.input = h('input', { type: 'search', placeholder: 'Planets, moons, moments...', 'aria-label': 'Search', autocomplete: 'off', spellcheck: false, oninput: () => this.find(), onkeydown: e => this.key(e) });
        this.list = h('ul', { role: 'listbox' });
        this.el = h('div.search', { hidden: true, onclick: e => { if (e.target === this.el) this.close(); } }, h('div.search-box', {}, h('div.search-field', {}, icon('search'), this.input), this.list));
    }

    entries() {
        const { app } = this, kind = { star: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', moon: 'Moon', comet: 'Comet', craft: 'Spacecraft', probe: 'Space probe', blackhole: 'Black hole' };
        return [
            ...[...app.stage.targets.values()].filter(t => t.visible || !t.data.born).map(t => ({ name: t.name, note: t.data.parent ? `Moon of ${app.stage.target(t.data.parent)?.name}` : kind[t.type], color: t.color, run: () => app.select(t.id) })),
            ...TOURS.map(t => ({ name: t.title, note: 'Tour', run: () => app.startTour(t) })),
            ...EVENTS.map(e => ({ name: e.title, note: e.date.slice(0, 4), run: () => app.visit(e) })),
            ...SCENARIOS.map(s => ({ name: s.title, note: 'What if...', run: () => app.runScenario(s) })),
            { name: 'Compare sizes', note: 'Tool', run: () => app.toggleCompare() }, { name: 'Spaceship', note: 'Tool', run: () => app.toggleShip() }, { name: 'The Milky Way', note: 'Zoom out', run: () => app.toggleGalaxy() }, { name: 'Photo mode', note: 'Tool', run: () => app.togglePhoto() },
        ];
    }

    open() { this.el.hidden = false; this.all = this.entries(); this.input.value = ''; this.find(); this.input.focus(); }
    close() { this.el.hidden = true; this.input.blur(); }

    find() {
        const q = plain(this.input.value.trim());
        const score = e => { const n = plain(e.name); return !q ? 1 : n.startsWith(q) ? 3 : n.split(' ').some(w => w.startsWith(q)) ? 2 : n.includes(q) || plain(e.note).startsWith(q) ? 1 : 0; };
        this.hits = this.all.map(e => [score(e), e]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 9).map(([, e]) => e);
        this.active = 0;
        this.list.replaceChildren(...(this.hits.length ? this.hits.map((e, i) => h('li', { role: 'option', onclick: () => this.pick(i), onpointermove: () => this.mark(i) }, h('i', { style: { '--c': e.color ?? '#8d97a8' } }), h('span', {}, e.name), h('small', {}, e.note))) : [h('li.none', {}, 'Nothing found. Try "Titan" or "eclipse".')]));
        this.mark(0);
    }

    mark(i) { this.active = i; [...this.list.children].forEach((li, k) => { li.classList.toggle('on', k === i); li.setAttribute('aria-selected', k === i); }); }
    pick(i) { const e = this.hits[i]; if (!e) return; this.close(); e.run(); }

    key(e) {
        e.stopPropagation();
        if (e.key === 'Escape') this.close();
        else if (e.key === 'Enter') this.pick(this.active);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = this.hits.length; if (n) this.mark((this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    }
}
