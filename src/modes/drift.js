import { set, settings } from '../core/store.js';
import { on } from '../core/events.js';

const random = (a, b) => a + Math.random() * (b - a), pick = list => list[Math.floor(Math.random() * list.length)];
const PLACES = ['sun', 'mercury', 'venus', 'earth', 'earth', 'moon', 'mars', 'jupiter', 'jupiter', 'io', 'europa', 'ganymede', 'saturn', 'saturn', 'saturn', 'titan', 'enceladus', 'uranus', 'neptune', 'triton', 'pluto', 'iss', 'jwst'];

// a screen saver: slow flights past random views, without any interface
export class Drift {
    constructor(app) { this.app = app; }

    start() {
        this.saved = { orbits: settings.orbits, labels: settings.labels, step: this.app.step, fov: this.app.rig.fov };
        set('orbits', false); set('labels', false);
        document.body.classList.add('drifting');
        const stop = () => this.app.stopTour(), t = performance.now();
        const wake = () => { if (performance.now() - t > 800) stop(); };
        addEventListener('pointerdown', wake); addEventListener('keydown', wake); addEventListener('wheel', wake);
        this.off = [on('mode', stop), () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); removeEventListener('wheel', wake); }];
        this.next();
    }

    next() {
        const { app } = this, list = PLACES.filter(p => p !== this.last && app.stage.target(p)), id = pick(list), t = app.stage.target(id), r = t.radius();
        this.last = id;
        this.time = random(17, 26);
        app.setStep(t.kind === 'craft' ? 2 : pick([2, 3, 3, 4]));
        app.rig.fov = random(26, 46);
        // now and then from behind, with the sun along the edge
        const phase = Math.random() < 0.25 ? random(2.3, 2.75) : random(0.3, 1.5), side = Math.random() < 0.5 ? -1 : 1;
        app.look(t, { distance: r * (t.view ?? 4) * random(0.62, 1.25), yaw: app.rig.lightYaw(t, phase * side), pitch: random(-0.25, 0.45), duration: 5 });
        app.rig.autoSpin = (settings.reducedMotion ? 0 : random(0.012, 0.03)) * -side;
    }

    frame(dt) { if (this.app.rig.flight) return; this.time -= dt; if (this.time < 0) this.next(); }

    stop() {
        this.off.forEach(f => f());
        document.body.classList.remove('drifting');
        set('orbits', this.saved.orbits); set('labels', this.saved.labels);
        this.app.rig.autoSpin = 0; this.app.rig.fov = this.saved.fov;
        this.app.setStep(this.saved.step);
    }
}
