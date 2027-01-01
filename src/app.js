import { Engine } from './render/engine.js';
import { Stage } from './render/stage.js';
import { CameraRig } from './render/camera.js';
import { System } from './sim/system.js';
import { dateToDays } from './sim/time.js';
import { CATALOGUE } from './data/bodies.js';

export class App {
    constructor(container) {
        this.system = new System(CATALOGUE);
        this.system.reset(dateToDays(new Date()));
        this.engine = new Engine(container);
        this.stage = new Stage(this.engine, this.system);
        this.rig = new CameraRig(this.engine.camera, this.engine.canvas);
        this.rate = 1; // days per second
        this.paused = false;
        this.selected = this.stage.target('sun');
        this.stage.locate(this.system.t, 0, 0.016);
        this.rig.flyTo(this.selected, { distance: 420, yaw: 0.5, pitch: 0.55, instant: true });
    }

    select(id, options) {
        const target = this.stage.target(id);
        if (!target) return;
        this.selected = target;
        return this.rig.flyTo(target, options);
    }

    start() {
        let last = performance.now();
        this.engine.renderer.setAnimationLoop(now => {
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            this.frame(dt);
        });
    }

    frame(dtReal) {
        const dt = this.paused ? 0 : this.system.advance(this.rate * dtReal);
        this.stage.locate(this.system.t, dt, dtReal);
        this.rig.nearest = this.stage.nearest;
        this.rig.update(dtReal);
        this.stage.update(this.system.t, dt, dtReal, this.engine.camera, this.selected);
        this.engine.adapt(dtReal);
        this.engine.render(dtReal);
    }
}
