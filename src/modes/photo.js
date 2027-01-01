import { h, icon, iconButton, sliderRow, toggleRow } from '../ui/dom.js';
import { emit } from '../core/events.js';
import { override } from '../core/store.js';
import { formatDate } from '../sim/time.js';

// hides everything and gives you a lens
export class Photo {
    constructor(app) {
        this.app = app;
        this.hideLabels = true;
        this.fov = app.rig.fov;
        this.paused = app.paused;
        this.el = h('div.photo', {},
            sliderRow('Lens', { min: 12, max: 100, value: this.fov, format: v => `${Math.round(18 / Math.tan(v * Math.PI / 360))} mm`, oninput: v => { app.rig.fov = v; } }),
            sliderRow('Tilt', { min: -45, max: 45, value: 0, format: v => `${v}°`, oninput: v => { app.rig.roll = v * Math.PI / 180; } }),
            toggleRow('Orbits', false, v => { this.returnSettings(); this.returnSettings = override({ orbits: v }); }),
            h('button.shutter', { type: 'button', 'aria-label': 'Take picture', onclick: () => this.take() }, icon('camera')),
            iconButton('close', 'Leave photo mode (Esc)', () => app.togglePhoto()));
    }

    enter() { this.app.ui.root.append(this.el); this.returnSettings = override({ orbits: false }); this.app.setPaused(true); }
    leave() { this.el.remove(); this.returnSettings(); this.app.rig.fov = this.fov; this.app.rig.roll = 0; this.app.setPaused(this.paused); }
    frame(dt) { this.app.rig.update(dt); }
    select(target) { return this.app.look(target); }
    tap() {}

    async take() {
        const blob = await this.app.engine.screenshot();
        if (!blob) return emit('toast', 'The picture could not be made');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${this.app.selected.name} ${formatDate(this.app.t)}.png`.toLowerCase().replace(/ /g, '-');
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        this.el.classList.add('flash'); setTimeout(() => this.el.classList.remove('flash'), 350);
        emit('sound', 'shutter');
        emit('toast', 'Picture saved');
    }
}
