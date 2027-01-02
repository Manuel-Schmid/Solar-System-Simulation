import { Vector3 } from 'three';
import { UNITS, moonDistance, toScene } from './space.js';
import { h } from '../ui/dom.js';

const INFO = { L1: 'L1, where SOHO watches the Sun', L2: 'L2, home of James Webb', L3: 'L3, behind the Sun', L4: 'L4, 60° ahead', L5: 'L5, 60° behind' };
const v = new Vector3();

// the five places where a small thing stays put between the Sun and Earth
export class Lagrange {
    constructor(root) { this.root = root; this.items = Object.entries(INFO).map(([id, text]) => { const el = h('div.point', { title: text }, h('i'), h('span', {}, id), h('small', {}, text.slice(4))); root.append(el); return { id, el }; }); }

    update(stage, engine, visible) {
        const earth = stage.target('earth'), sun = stage.target('sun'), show = visible && earth?.body && sun?.body;
        for (const { id, el } of this.items) {
            if (!show) { el.classList.remove('on'); continue; }
            const s = sun.pos, r = earth.pos.map((p, i) => p - s[i]), R = Math.hypot(...r), near = moonDistance(1.5e6, 6371, stage.scale) / UNITS / R;
            const turn = a => [r[0] * Math.cos(a) - r[1] * Math.sin(a), r[0] * Math.sin(a) + r[1] * Math.cos(a), r[2]];
            const k = { L1: r.map(x => x * (1 - near)), L2: r.map(x => x * (1 + near)), L3: r.map(x => -x), L4: turn(Math.PI / 3), L5: turn(-Math.PI / 3) }[id];
            toScene(k.map((x, i) => x + s[i]), v).project(engine.camera);
            const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && !((id === 'L1' || id === 'L2') && near * R * UNITS / (earth.distance * engine.pixelAngle) < 30);
            el.classList.toggle('on', on);
            if (on) el.style.transform = `translate(${((v.x + 1) / 2 * engine.width).toFixed(1)}px, ${((1 - v.y) / 2 * engine.height).toFixed(1)}px)`;
        }
    }
}
