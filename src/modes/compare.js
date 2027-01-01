import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { DWARFS, MOONS, PLANETS, SUN } from '../data/bodies.js';
import { lights } from '../render/lights.js';
import { PlanetView } from '../render/planet.js';
import { StarView } from '../render/star.js';
import { KM } from '../render/space.js';
import { h, iconButton } from '../ui/dom.js';
import { emit } from '../core/events.js';
import { Sky } from '../render/sky.js';

// every body at its true size, side by side from small to large
export class Compare {
    constructor(app) {
        this.app = app;
        this.exclusive = true;
        this.hideLabels = true;
        this.scene = new Scene();
        this.camera = new PerspectiveCamera(30, 1, 1e-6, 1e5);
        this.sky = new Sky();
        this.scene.add(this.sky.group);
        const pick = [...MOONS.filter(m => m.radius > 150), ...DWARFS, ...PLANETS, SUN].sort((a, b) => a.radius - b.radius);
        let x = 0, last = 0;
        this.items = pick.map(data => {
            const r = data.radius * KM, wide = r * (data.ring?.outer > 1.9 ? data.ring.outer : 1);
            x += last + Math.max(wide, last) * 0.28 + wide;
            last = wide;
            const view = data.type === 'star' ? new StarView(data) : new PlanetView(data);
            this.scene.add(view.group);
            return { data, view, r, wide, x };
        });
        // all stand on the same ground
        this.index = this.items.findIndex(i => i.data.id === 'earth');
        this.el = h('div.compare', {}, h('div.compare-names'), h('div.compare-info', {}, iconButton('back', 'Smaller', () => this.go(-1)), h('div', {}, h('h2'), h('p')), iconButton('next', 'Larger', () => this.go(1))));
        this.names = this.el.firstChild;
        for (const i of this.items) { i.label = h('button', { type: 'button', onclick: () => this.show(this.items.indexOf(i)) }, i.data.name); this.names.append(i.label); }
        this.zoom = this.zoomGoal = 1;
    }

    enter() {
        this.app.ui.root.append(this.el);
        this.saved = { stars: lights.uStars.value.map(s => s.clone()), colors: lights.uStarColors.value.map(c => c.clone()), count: lights.uStarCount.value, ambient: lights.uAmbient.value };
        this.app.engine.show(this.scene, this.camera);
        this.cx = this.items[this.index].x; this.span = null;
        this.show(this.index);
        const el = this.app.engine.canvas;
        this.wheel = e => { e.preventDefault(); e.stopImmediatePropagation(); this.zoomGoal = Math.min(12, Math.max(0.25, this.zoomGoal * Math.exp(e.deltaY * 0.0015))); };
        let x0 = null;
        this.down = e => { x0 = e.clientX; }; this.move = e => { if (x0 !== null && Math.abs(e.clientX - x0) > 110) { this.go(e.clientX < x0 ? 1 : -1); x0 = e.clientX; } }; this.up = () => { x0 = null; };
        el.addEventListener('wheel', this.wheel, { capture: true, passive: false });
        el.addEventListener('pointerdown', this.down); addEventListener('pointermove', this.move); addEventListener('pointerup', this.up);
        this.app.rig.enabled = false;
    }

    leave() {
        this.el.remove();
        for (const i of this.items) i.view.setDetail(false);
        const el = this.app.engine.canvas;
        el.removeEventListener('wheel', this.wheel, { capture: true }); el.removeEventListener('pointerdown', this.down); removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.up);
        this.app.engine.show(null);
        this.saved.stars.forEach((s, i) => lights.uStars.value[i].copy(s)); this.saved.colors.forEach((c, i) => lights.uStarColors.value[i].copy(c));
        lights.uStarCount.value = this.saved.count; lights.uAmbient.value = this.saved.ambient;
        this.app.rig.enabled = true;
    }

    select(target) { const i = this.items.findIndex(x => x.data.id === target.id); if (i >= 0) this.show(i); }
    go(by) { this.show(Math.min(this.items.length - 1, Math.max(0, this.index + by))); }

    show(index) {
        this.index = index; this.zoomGoal = 1;
        const { data } = this.items[index], [title, text] = this.el.lastChild.children[1].children, earth = 6371 / data.radius;
        title.textContent = data.name;
        const volume = (data.radius / 6371) ** 3;
        text.textContent = data.id === 'earth' ? '12 742 km wide. Everything else is measured against this.' : data.radius > 6371
            ? `${(1 / earth).toFixed(1)} times as wide as Earth. ${volume >= 2 ? `${Math.round(volume).toLocaleString('en-US').replace(/,/g, ' ')} Earths would fit inside.` : 'Nearly the same size.'}`
            : `${Math.round(data.radius * 2).toLocaleString('en-US').replace(/,/g, ' ')} km wide. You could fit ${Math.round(1 / volume).toLocaleString('en-US').replace(/,/g, ' ')} of them inside Earth.`;
        document.documentElement.style.setProperty('--accent', data.color);
        emit('sound', 'tick');
    }

    key(event) {
        if (event.key === 'ArrowRight') this.go(1); else if (event.key === 'ArrowLeft') this.go(-1); else return false;
        return true;
    }

    frame(dt) {
        const { engine } = this.app, item = this.items[this.index], k = 1 - Math.exp(-dt * 3.4);
        // wide enough to see the neighbours too
        const goal = item.wide * 5.2;
        this.span = this.span === null ? goal : this.span * Math.exp(Math.log(goal / this.span) * k);
        this.zoom *= Math.exp(Math.log(this.zoomGoal / this.zoom) * k);
        // the position follows the zoom, so large steps do not race past everything
        this.cx += (item.x - this.cx) * k;
        const span = this.span * this.zoom, cam = this.camera;
        cam.aspect = engine.width / engine.height;
        const fit = Math.max(span, span * 1.5 / cam.aspect);
        const d = fit / 2 / Math.tan(cam.fov * Math.PI / 360) / Math.max(1, cam.aspect * 0.62);
        const ground = item.r;
        cam.near = d * 0.02; cam.far = d * 400 + 3000;
        // scene is shifted so that the camera stays at the centre
        cam.position.set(0, ground * 0.12, d);
        cam.lookAt(0, -ground * 0.02, 0);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        lights.uTime.value += dt;
        lights.uStarCount.value = 1; lights.uAmbient.value = 0.03;
        lights.uStars.value[0].set(-d * 300, d * 130, d * 210, d * 0.5);
        lights.uStarColors.value[0].set(1.15, 1.12, 1.08);
        const angle = 2 * Math.tan(cam.fov * Math.PI / 360) / engine.height, p = new Vector3();
        this.turn = (this.turn ?? 0) + dt;
        for (const i of this.items) {
            p.set(i.x - this.cx, i.r - ground, -i.r * 0.5 + ground * 0.5);
            i.view.calm && (i.view.data.spin ??= [0, 100]);
            i.view.update({ position: p, scale: 1, t: this.turn * 20 / (i.data.spin?.[1] || 100), dtReal: dt, camera: cam, pixelSize: p.distanceTo(cam.position) * angle });
            // its glow would drown all the small ones
            if (i.view.corona) i.view.corona.visible = i === item;
            i.view.setDetail(i === item && i.data.type !== 'star');
            const s = p.clone().setY(p.y - i.r * 1.02).project(cam), x = (s.x + 1) / 2 * engine.width, size = i.r / (d * angle);
            const on = Math.abs(s.x) < 1.1 && size > 9;
            i.label.classList.toggle('on', on); i.label.classList.toggle('selected', i === item);
            if (on) i.label.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(engine.height - 150, (1 - s.y) / 2 * engine.height + 8).toFixed(1)}px) translateX(-50%)`;
        }
        this.sky.update(cam, dt, { milkyWay: true, constellations: false, skyGrid: false }, engine.pixelRatio);
    }
}
