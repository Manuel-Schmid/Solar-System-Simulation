import { h, icon, iconButton } from './dom.js';
import { on } from '../core/events.js';
import { dateToDays, daysToDate, formatDate, formatTime } from '../sim/time.js';
import { RATES, rateLabel } from '../core/rates.js';

// planets to click on, the date and the speed of time
export class Dock {
    constructor(app) {
        this.app = app;
        this.strip = h('nav.strip', { 'aria-label': 'Bodies' });
        this.date = h('button.date', { type: 'button', title: 'Choose a date', onclick: () => this.openPicker() });
        this.clock = h('span.clock');
        this.picker = h('input.picker', { type: 'date', tabIndex: -1, 'aria-label': 'Date', onchange: e => {
            // while a year is typed the field already reports 0002, 0020 and 0202
            clearTimeout(this.typing);
            const go = () => { const d = new Date(`${e.target.value}T12:00:00Z`); if (!Number.isNaN(d.getTime())) app.goTo(dateToDays(d)); };
            if (e.target.value.startsWith('0')) this.typing = setTimeout(go, 1200); else go();
        } });
        this.now = h('button.now', { type: 'button', onclick: () => app.now() }, 'Now');
        this.playButton = iconButton('pause', 'Pause (Space)', () => app.setPaused(!app.paused), { className: 'icon-button play' });
        this.label = h('output.rate');
        const n = RATES.length;
        this.slider = h('input', { type: 'range', min: -n, max: n, step: 1, 'aria-label': 'Speed of time', oninput: () => { let v = +this.slider.value; if (v === 0) { app.setPaused(true); return; } app.setStep(v); } });
        this.el = h('footer.dock', {}, this.strip,
            h('div.timebar', {},
                h('div.when', {}, this.date, this.picker, this.clock, this.now),
                h('div.transport', {}, iconButton('slower', 'Slower (←)', () => app.changeStep(-1)), this.playButton, iconButton('faster', 'Faster (→)', () => app.changeStep(1))),
                h('div.speed', {}, this.label, h('div.track', {}, this.slider))));
        on('time', () => this.sync());
        on('select', () => this.mark());
        on('bodies', () => this.fill());
        let last = 0;
        on('frame', () => { const now = performance.now(); if (now - last > 90) { last = now; this.tick(); } });
        this.fill(); this.sync(); this.tick();
    }

    openPicker() {
        const d = daysToDate(this.app.t);
        if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() > 0) this.picker.value = d.toISOString().slice(0, 10);
        try { this.picker.showPicker(); } catch { this.picker.focus(); }
    }

    fill() {
        const { system } = this.app, order = system.bodies.filter(b => b.type !== 'comet' && b.type !== 'dwarf' || b.id.startsWith('new-'));
        const size = b => Math.round(6 + 12 * Math.min(1, Math.max(0, (Math.log10(b.radius) - 3.2) / 2.6)));
        this.strip.replaceChildren(h('button.stop.home', { type: 'button', title: 'Whole system (X)', onclick: () => this.app.showAll() }, icon('home'), h('span', {}, 'Overview')),
            ...order.map(b => { const el = h('button.stop', { type: 'button', style: { '--c': b.data.color, '--s': `${size(b)}px` }, onclick: () => this.app.select(b.id) }, h('i', { className: b.type === 'blackhole' ? 'hole' : b.type }), h('span', {}, b.name)); el.dataset.id = b.id; return el; }));
        this.mark();
    }

    mark() {
        const { selected, overview } = this.app, id = selected?.data.parent ?? (selected?.kind === 'craft' ? 'earth' : selected?.id);
        for (const el of this.strip.children) { const on = overview ? el.classList.contains('home') : el.dataset.id === id; el.classList.toggle('on', on); if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); }
        const on = this.strip.querySelector('.on');
        if (on && this.strip.scrollWidth > this.strip.clientWidth) this.strip.scrollTo({ left: on.offsetLeft - this.strip.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
    }

    sync() {
        const { paused, step } = this.app, n = RATES.length;
        this.playButton.replaceChildren(icon(paused ? 'play' : 'pause'));
        this.playButton.title = paused ? 'Play (Space)' : 'Pause (Space)';
        this.playButton.setAttribute('aria-label', this.playButton.title);
        this.slider.value = step;
        this.label.textContent = paused ? 'Paused' : rateLabel(step);
        const a = Math.min(0, step), b = Math.max(0, step);
        this.slider.style.setProperty('--a', `${(a + n) / (2 * n) * 100}%`);
        this.slider.style.setProperty('--b', `${(b + n) / (2 * n) * 100}%`);
        this.el.classList.toggle('paused', paused);
    }

    tick() {
        const { t, step } = this.app, date = formatDate(t);
        if (this.date.textContent !== date) this.date.textContent = date;
        const clock = Math.abs(step) > 5 ? '' : `${formatTime(t)} UTC`;
        if (this.clock.textContent !== clock) this.clock.textContent = clock;
        this.now.hidden = Math.abs(t - dateToDays(new Date())) < 1.5 && !this.app.system.modified;
    }
}
