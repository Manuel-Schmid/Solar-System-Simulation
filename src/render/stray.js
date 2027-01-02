import { Group, Vector3 } from 'three';
import { CometView } from './comet.js';
import { origin, UNITS } from './space.js';

const RANGE = 1400, NUMBER = 4;
const random = (a, b) => a + Math.random() * (b - a);

// Nameless comets that cross the system. When one leaves, the next one enters.
export class StrayComets {
    constructor() {
        this.group = new Group();
        this.list = Array.from({ length: NUMBER }, () => this.spawn(true));
    }

    spawn(anywhere) {
        const dir = new Vector3().randomDirection(), aim = new Vector3(random(-500, 500), random(-180, 180), random(-500, 500));
        const pos = aim.clone().addScaledVector(dir, anywhere ? random(-RANGE, RANGE) : -RANGE);
        const view = new CometView({ id: 'stray', radius: 8, stray: true, tail: random(18, 46), color: ['#9fe3ff', '#b6ffe9', '#c9d4ff'][Math.floor(Math.random() * 3)] });
        this.group.add(view.group);
        return { view, pos, dir, aim, speed: random(14, 34) };
    }

    update(moving, dt, { camera, pixelAngle, pixelRatio, height, scale }) {
        this.group.visible = moving;
        if (!moving) return;
        this.list = this.list.map(c => {
            c.pos.addScaledVector(c.dir, c.speed * dt);
            if (c.pos.distanceTo(c.aim) > RANGE * 1.05) { c.view.dispose(); return this.spawn(false); }
            const at = new Vector3(c.pos.x - origin[0] * UNITS, c.pos.y - origin[2] * UNITS, c.pos.z + origin[1] * UNITS);
            c.view.update({ position: at, velocity: c.dir, sunDistance: 1, scale, dtReal: dt, camera, pixelSize: camera.position.distanceTo(at) * pixelAngle, pixelRatio, height });
            return c;
        });
    }
}
