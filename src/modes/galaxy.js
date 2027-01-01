import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3 } from 'three';
import { blackbody } from '../render/lights.js';
import { h, iconButton } from '../ui/dom.js';
import { emit } from '../core/events.js';

const SUN_TO_CENTER = 26700, DEG = Math.PI / 180;
// name, right ascension, declination, distance in light years, temperature
const NEIGHBOURS = [
    ['Alpha Centauri', 219.9, -60.8, 4.37, 5800], ['Barnard\'s Star', 269.45, 4.69, 5.96, 3100], ['Sirius', 101.29, -16.72, 8.6, 9900], ['Epsilon Eridani', 53.23, -9.46, 10.5, 5080], ['Procyon', 114.83, 5.22, 11.5, 6500], ['Tau Ceti', 26.02, -15.94, 11.9, 5340],
    ['Altair', 297.7, 8.87, 16.7, 7700], ['Vega', 279.23, 38.78, 25, 9600], ['TRAPPIST-1, seven planets', 346.62, -5.04, 40.7, 2570], ['Arcturus', 213.92, 19.18, 36.7, 4290], ['Aldebaran', 68.98, 16.51, 65, 3900], ['Pleiades', 56.75, 24.12, 444, 12000],
    ['Betelgeuse', 88.79, 7.41, 550, 3500], ['Polaris', 37.95, 89.26, 433, 6000], ['Orion Nebula', 83.82, -5.39, 1344, 11000], ['Crab Nebula', 83.63, 22.01, 6500, 9000], ['Omega Centauri', 201.7, -47.48, 17000, 5000],
];
const SCALES = [
    [14, 'Our closest neighbours', 'Voyager 1 would need over 70 000 years to the nearest star.'],
    [90, 'The neighbourhood', 'Radio signals from Earth have only come about this far.'],
    [900, 'Stars you can see', 'Almost every star you see at night without a telescope is in this picture.'],
    [9000, 'The Orion Arm', 'We live in a small side arm of the galaxy.'],
    [40000, 'Between the arms', 'The Sun needs 230 million years for one round. It has made about 20 so far.'],
    [Infinity, 'The Milky Way', '100 000 light years wide, with over 100 billion stars. The black hole Sagittarius A* sits in the middle.'],
];

// equatorial -> galactic direction, x towards the centre, y north. the scene is x, y (up), z
function galactic(raDeg, decDeg) {
    const ra = raDeg * DEG, dec = decDeg * DEG, e = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
    const M = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]], [x, y, z] = M.map(r => r[0] * e[0] + r[1] * e[1] + r[2] * e[2]);
    return new Vector3(x, z, -y);
}

// Leave the Solar System behind and zoom out until the whole galaxy fits into the picture. Units: light years, the Sun is at 0.
export class Galaxy {
    constructor(app) {
        this.app = app;
        this.exclusive = true; this.hideLabels = true;
        this.scene = new Scene();
        this.camera = new PerspectiveCamera(48, 1, 0.05, 1e7);
        this.title = h('h2'); this.text = h('p'); this.scale = h('output');
        this.names = h('div.galaxy-names');
        this.el = h('div.galaxy', {}, this.names, h('div.galaxy-info', {}, this.scale, this.title, this.text), h('div.galaxy-tools', {}, h('button.pill', { type: 'button', onclick: () => { this.goal = Math.log(82000); } }, 'Whole galaxy'), h('button.pill', { type: 'button', onclick: () => { this.goal = Math.log(12); } }, 'Nearby stars'), iconButton('close', 'Back to the Solar System (Esc)', () => app.leaveMode())));
        const label = (name, at, color, min, max) => { const el = h('div.galaxy-name', { style: { '--c': color } }, h('i'), h('span', {}, name)); this.names.append(el); return { el, at, min, max }; };
        this.labels = [label('Sun, you are here', new Vector3(), '#ffcf7a', 0, Infinity), ...NEIGHBOURS.map(([name, ra, dec, d, k]) => label(name, galactic(ra, dec).multiplyScalar(d), `#${blackbody(k).getHexString()}`, d * 0.35, d * 4.5)),
            label('Sagittarius A*, the centre', new Vector3(SUN_TO_CENTER, 0, 0), '#ffd9a0', 24000, Infinity)];
        this.build();
    }

    points(count, fill, size, soft) {
        const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), s = new Float32Array(count), c = new Color(), p = new Vector3();
        for (let i = 0; i < count; i++) { s[i] = fill(p, c, i) * size; p.toArray(pos, i * 3); c.toArray(col, i * 3); }
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('aSize', new BufferAttribute(s, 1));
        const o = new Points(g, new ShaderMaterial({
            transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uHeight: { value: 900 }, uPixel: { value: 1 }, uFade: { value: 1 }, uSoft: { value: soft } },
            vertexShader: `attribute vec3 color; attribute float aSize; uniform float uHeight, uPixel, uSoft; varying vec3 vC;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; float s = aSize * uHeight / max(-mv.z, 1e-4), lim = uSoft > .5 ? 260. : 7.;
    vC = color * (uSoft > .5 ? smoothstep(420., 120., s) : min(1., .25 + s * .6)); gl_PointSize = clamp(s, 1.1, lim) * uPixel; if (mv.z > -.02) gl_PointSize = 0.; }`,
            fragmentShader: 'uniform float uFade, uSoft; varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = uSoft > .5 ? (1. - d) * (1. - d) : exp(-d * d * 3.); gl_FragColor = vec4(vC * a * uFade, 1.); }',
        }));
        o.frustumCulled = false;
        this.scene.add(o);
        return o;
    }

    build() {
        const R = Math.random, gauss = () => (R() + R() + R() + R() - 2) / 1.1, TAU = Math.PI * 2, center = new Vector3(SUN_TO_CENTER, 0, 0), PITCH = Math.tan(14 * DEG);
        // four arms and the short Orion spur we live in. angle 180 degrees is the side of the Sun
        const arm = (r, k) => Math.log(r / 9800) / PITCH + k * Math.PI / 2 + 0.55;
        const place = (p, r, a, height) => p.set(Math.cos(a) * r, gauss() * height, Math.sin(a) * r).add(center);
        const disc = (p, tight) => { let r; do r = 5200 - Math.log(1 - R() * 0.995) * 12500; while (r > 52000);
            // two strong arms, two weaker ones, all with ragged edges and a tail on the outer side
            const k = R() < 0.64 ? Math.floor(R() * 2) * 2 : Math.floor(R() * 2) * 2 + 1, w = gauss(), a = arm(r, k) + (w * Math.abs(w) * 1.5 + w * 0.35) * tight * (0.7 + 6500 / r) + Math.sin(r * 0.0009 + k) * 0.06; place(p, r, a, 300 + r * 0.012); return r; };
        const warm = new Color('#ffcf94'), blue = new Color('#9dbdff'), pink = new Color('#ff5f8f');
        this.stars = this.points(120000, (p, c, i) => {
            const t = i / 120000;
            if (t < 0.24) { // bulge with a bar
                const r = 9500 * R() ** 2.1, v = new Vector3().randomDirection().multiplyScalar(r); const x = v.x * 1.25, z = v.z * 0.72; p.set(x * 0.88 - z * 0.47, v.y * 0.55, x * 0.47 + z * 0.88).add(center); c.copy(warm).multiplyScalar(0.25 + R() * 0.4);
            } else if (t < 0.82) { const r = disc(p, 0.62); c.copy(warm).lerp(blue, Math.min(1, r / 24000)).multiplyScalar(0.24 + R() ** 5 * 1.6); } else { place(p, Math.min(52000, -Math.log(1 - R() * 0.99) * 12000), R() * TAU, 800); c.copy(warm).multiplyScalar(0.2); }
            return 60 + R() ** 8 * 210;
        }, 1, 0);
        this.haze = this.points(5200, (p, c, i) => {
            if (i < 620) { const r = 6800 * R() ** 1.4, v = new Vector3().randomDirection().multiplyScalar(r); p.set(v.x * 1.1, v.y * 0.5, v.z * 0.8).add(center); c.copy(warm).multiplyScalar(0.06); return 5600; }
            if (i < 1900) { const r = Math.min(46000, -Math.log(1 - R() * 0.99) * 11000); place(p, r, R() * TAU, 500); c.copy(warm).lerp(blue, r / 46000).multiplyScalar(0.013); return 6500; }
            const r = disc(p, 0.5); c.copy(blue).lerp(warm, Math.max(0, 1 - r / 20000)).multiplyScalar(0.022 + 0.022 * R()); return 2200 + R() * 4200;
        }, 1, 1);
        this.nebulae = this.points(1100, (p, c) => { disc(p, 0.3); c.copy(pink).lerp(blue, R() * 0.5).multiplyScalar(0.16 + R() * 0.2); return 240 + R() ** 2 * 900; }, 1, 1);
        // stars around us, denser towards the disc
        this.near = this.points(9000, (p, c) => { p.randomDirection().multiplyScalar(6 + 2600 * R() ** 2.2); p.y *= 0.55; blackbody(2800 + R() ** 3 * 9000, c).multiplyScalar(0.3 + R() ** 4 * 1.1); return Math.max(0.03, p.length() * 0.0022) * (0.6 + R()); }, 1, 0);
        this.known = this.points(NEIGHBOURS.length + 1, (p, c, i) => { if (!i) { p.set(0, 0, 0); blackbody(5772, c).multiplyScalar(4); return 0.25; } const [, ra, dec, d, k] = NEIGHBOURS[i - 1]; p.copy(galactic(ra, dec)).multiplyScalar(d); blackbody(k, c).multiplyScalar(3); return Math.max(0.2, d * 0.012); }, 1, 0);
    }

    enter() {
        const { app } = this, el = app.engine.canvas;
        app.engine.show(this.scene, this.camera);
        app.ui.root.append(this.el);
        app.rig.enabled = false;
        this.yaw = 2.4; this.pitch = 0.78; this.size = Math.log(3); this.goal = this.intro ? this.size : Math.log(82000); this.slow = true; this.stage = null;
        const pointers = new Map(); let pinch = 0;
        const down = e => { el.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
        const move = e => {
            const p = pointers.get(e.pointerId); if (!p) return;
            if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(Math.log(pinch / d) * 2.4); pinch = d; }
            else { this.yaw -= (e.clientX - p[0]) * 0.005; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + (e.clientY - p[1]) * 0.005)); }
            p[0] = e.clientX; p[1] = e.clientY;
        };
        const up = e => { pointers.delete(e.pointerId); pinch = 0; }, wheel = e => { e.preventDefault(); e.stopImmediatePropagation(); this.zoom(Math.max(-0.6, Math.min(0.6, e.deltaY * 0.003))); };
        const all = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]];
        for (const [n, f] of all) el.addEventListener(n, f);
        el.addEventListener('wheel', wheel, { capture: true, passive: false });
        this.off = () => { for (const [n, f] of all) el.removeEventListener(n, f); el.removeEventListener('wheel', wheel, { capture: true }); };
    }

    zoom(by) {
        this.slow = false;
        this.goal = Math.min(Math.log(170000), this.goal + by);
        if (this.goal < Math.log(2)) this.app.leaveMode();
    }

    leave() {
        this.off(); this.el.remove();
        const { app } = this;
        app.engine.show(null);
        app.rig.enabled = true;
        app.look(app.stage.target('sun') ?? app.selected, { distance: 900, pitch: 0.7, overview: true, duration: 1.8 });
        app.rig.height = Math.max(app.rig.height, 9000);
    }

    select(target) { this.app.leaveMode(); return this.app.look(target); }
    tap() {}

    frame(dt) {
        const { engine } = this.app, cam = this.camera, gap = this.goal - this.size;
        // the first flight out takes its time
        this.size += this.slow ? Math.sign(gap) * Math.min(Math.abs(gap), dt * 1.15) * Math.min(1, 0.25 + Math.abs(gap) * 0.5) : gap * (1 - Math.exp(-dt * 4));
        if (this.slow) this.yaw += dt * 0.045;
        const d = Math.exp(this.size), toCenter = Math.min(1, Math.max(0, (this.size - Math.log(14000)) / (Math.log(74000) - Math.log(14000)))), shift = toCenter * toCenter * (3 - 2 * toCenter);
        const focus = new Vector3(SUN_TO_CENTER * shift, 0, 0), c = Math.cos(this.pitch);
        cam.aspect = engine.width / engine.height;
        cam.near = d * 0.002; cam.far = d * 60 + 1e5;
        // tilt up a little on the way, a galaxy looks best from above
        const wide = d * Math.max(1, 1.1 / cam.aspect);
        cam.position.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c).multiplyScalar(wide).add(focus);
        cam.lookAt(focus);
        cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        const px = engine.height / (2 * Math.tan(cam.fov * DEG / 2)), set = (o, fade) => { const u = o.material.uniforms; u.uHeight.value = px; u.uPixel.value = engine.pixelRatio; u.uFade.value = fade; o.visible = fade > 0.005; }, ramp = (a, b) => Math.min(1, Math.max(0, (this.size - Math.log(a)) / (Math.log(b) - Math.log(a))));
        set(this.stars, 0.25 + 0.75 * ramp(600, 20000)); set(this.haze, ramp(3000, 30000)); set(this.nebulae, ramp(6000, 40000)); set(this.near, 1 - ramp(3000, 16000)); set(this.known, 1 - ramp(9000, 50000) * 0.8);
        const v = new Vector3(), boxes = [];
        for (const l of this.labels) {
            v.copy(l.at).project(cam);
            let on = d >= l.min && d <= l.max && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 0.95;
            const x = (v.x + 1) / 2 * engine.width, y = (1 - v.y) / 2 * engine.height;
            if (on && boxes.some(b => Math.abs(b[0] - x) < 130 && Math.abs(b[1] - y) < 20)) on = false;
            if (on) { boxes.push([x, y]); l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
            l.el.classList.toggle('on', on);
        }
        const width = 2 * d * Math.tan(cam.fov * DEG / 2) * cam.aspect, n = Number(width.toPrecision(2));
        this.scale.textContent = `${n.toLocaleString('en-US').replace(/,/g, ' ')} light years across`;
        const s = SCALES.find(x => width < x[0] * 1.6);
        if (s !== this.stage) { this.stage = s; this.title.textContent = s[1]; this.text.textContent = s[2]; this.el.classList.remove('enter'); void this.el.offsetWidth; this.el.classList.add('enter'); emit('sound', 'tick'); }
        document.documentElement.style.setProperty('--accent', '#ffcf7a');
    }
}
