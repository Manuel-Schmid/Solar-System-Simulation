import { h, iconButton } from '../ui/dom.js';
import { set, settings } from '../core/store.js';
import { emit } from '../core/events.js';

// flies from stop to stop and tells a story
export class Tour {
    constructor(app, tour) {
        this.app = app;
        this.tour = tour;
        this.index = -1;
        this.text = h('p');
        this.bar = h('div.tour-progress', {}, ...tour.steps.map((_, i) => h('button', { type: 'button', 'aria-label': `Stop ${i + 1}`, onclick: () => this.go(i) }, h('i'))));
        this.playButton = iconButton('pause', 'Pause tour', () => { this.hold = !this.hold; this.sync(); });
        this.el = h('div.tour', { role: 'region', 'aria-label': tour.title }, h('header', {}, h('strong', {}, tour.title), iconButton('close', 'End tour (Esc)', () => app.stopTour())), this.text,
            h('div.tour-controls', {}, iconButton('back', 'Previous', () => this.go(this.index - 1)), this.playButton, iconButton('next', 'Next', () => this.go(this.index + 1)), this.bar));
        this.saved = { dwarfs: settings.dwarfs, belts: settings.belts, probes: settings.probes };
    }

    sync() { this.playButton.replaceChildren(iconButton(this.hold ? 'play' : 'pause', '', null).firstChild); }

    start() { this.app.ui.root.append(this.el); document.body.classList.add('touring'); this.go(0); }

    async go(index) {
        if (index < 0) return;
        if (index >= this.tour.steps.length) { emit('tour-done', this.tour); return this.app.stopTour(); }
        this.index = index;
        const s = this.tour.steps[index];
        this.time = 0;
        this.length = s.seconds ?? Math.max(10, 4.5 + s.text.length / 17);
        this.el.classList.remove('enter'); void this.el.offsetWidth; this.el.classList.add('enter');
        this.text.textContent = s.text;
        if (s.belts) set('belts', true);
        this.app.setStep(s.step ?? 5);
        if (!this.app.stage.target(s.target)) return this.go(index + 1);
        this.app.select(s.target, { distance: s.distance, pitch: s.pitch, yaw: s.yaw, overview: !!s.distance && s.target === 'sun', tour: true });
        this.app.rig.autoSpin = settings.reducedMotion ? 0 : 0.035;
    }

    frame(dt) {
        if (!this.hold && !this.app.rig.flight) this.time += dt;
        const p = Math.min(1, this.time / this.length);
        [...this.bar.children].forEach((b, i) => b.firstChild.style.setProperty('--p', i < this.index ? 1 : i === this.index ? p : 0));
        if (p >= 1) this.go(this.index + 1);
    }

    stop() {
        this.el.remove();
        document.body.classList.remove('touring');
        this.app.rig.autoSpin = 0;
        set('dwarfs', this.saved.dwarfs); set('belts', this.saved.belts); set('probes', this.saved.probes);
    }
}
