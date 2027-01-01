import { Vector3 } from 'three';
import { h } from './dom.js';
import { settings } from '../core/store.js';

const RANK = { star: 0, blackhole: 0, planet: 1, comet: 3, dwarf: 3, moon: 4, craft: 5, probe: 5 };
const v = new Vector3();

// names next to everything that matters right now. they make room for each other
export class Labels {
    constructor(app, root) {
        this.app = app;
        this.root = root;
        this.items = new Map();
    }

    item(t) {
        if (!this.items.has(t.id)) {
            const el = h('button.label', { type: 'button', tabIndex: -1, onclick: () => this.app.select(t.id) }, h('i'), h('span', {}, t.name));
            el.style.setProperty('--c', t.color);
            this.root.append(el);
            this.items.set(t.id, { el, t, on: false });
        }
        const item = this.items.get(t.id);
        if (item.t !== t) { item.t = t; item.el.lastChild.textContent = t.name; item.el.style.setProperty('--c', t.color); }
        return item;
    }

    update() {
        const { stage, engine, selected, mode } = this.app, { camera, width, height } = engine;
        const show = settings.labels && !mode?.hideLabels;
        for (const [id, item] of this.items) if (!stage.targets.has(id)) { item.el.remove(); this.items.delete(id); }
        const wanted = [];
        if (show) for (const t of stage.targets.values()) {
            t.labelled = false;
            if (stage.sky.dim < 0.35 && !['star', 'moon'].includes(t.type)) continue; // bright daylight
            if (mode?.target === t) continue; // the ship marks its target itself
            if (!t.visible || t.shown === false) continue;
            if (t.type === 'dwarf' && !settings.dwarfs && t !== selected) continue;
            if (t.kind === 'probe' && !settings.probes && t !== selected) continue;
            v.copy(t.scene).project(camera);
            if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
            if (t.kind === 'moon' || t.kind === 'craft') {
                // moons only get a name when their system fills a part of the picture
                const parent = stage.target(t.data.parent ?? 'earth'), a = t.orbit?.a ?? t.halo?.size ?? 0;
                if (!parent || a * 100 / (parent.distance * engine.pixelAngle) < (t.kind === 'craft' ? 70 : 46)) continue;
                if (t.kind === 'craft' && parent.pixels > 400) continue;
            }
            if (t.pixels > height * (t.type === 'blackhole' ? 0.02 : 0.16)) continue; // large enough to speak for itself
            wanted.push({ t, x: (v.x + 1) / 2 * width, y: (1 - v.y) / 2 * height, rank: (t === selected ? -1 : RANK[t.type] ?? 4) + t.distance * 1e-7, hidden: mode?.hides?.(t.scene) || this.behind(t) });
        }
        wanted.sort((a, b) => a.rank - b.rank);
        const boxes = [], visible = new Set(), panel = this.app.ui?.panel.el;
        // the panel has priority over names behind it
        if (panel && !panel.hidden && !mode) { const r = panel.getBoundingClientRect(); boxes.push([r.left, r.top, r.right, r.bottom]); }
        for (const w of wanted) {
            if (w.hidden) continue;
            const item = this.item(w.t), wide = item.width ??= item.el.offsetWidth || 60, r = Math.min(w.t.pixels, 300);
            const box = [w.x - 7, w.y - 9, w.x + r + wide, w.y + 9];
            if (boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
            boxes.push(box);
            visible.add(w.t.id);
            w.t.labelled = true;
            item.el.style.transform = `translate(${w.x.toFixed(1)}px, ${w.y.toFixed(1)}px)`;
            item.el.style.setProperty('--r', `${Math.max(0, r - 3).toFixed(0)}px`);
            item.el.classList.toggle('dot', r < 2.5);
            item.el.classList.toggle('selected', w.t === selected);
        }
        for (const [id, item] of this.items) { const on = visible.has(id); if (on !== item.on) { item.on = on; item.el.classList.toggle('on', on); } }
    }

    // hidden by the body in the middle of the picture
    behind(t) {
        const { stage, engine } = this.app;
        for (const o of stage.targets.values()) {
            if (o === t || o.pixels < 12 || o.kind === 'craft') continue;
            const cam = engine.camera.position, d = v.copy(t.scene).sub(cam), L = d.length(); d.divideScalar(L);
            const c = o.scene.clone().sub(cam), along = c.dot(d);
            if (along > 0 && along < L && c.addScaledVector(d, -along).length() < o.radius() * (o.type === 'blackhole' ? 3 : 1)) return true;
        }
        return false;
    }
}
