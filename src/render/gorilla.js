import { AmbientLight, Group, PointLight, Quaternion, Vector3 } from 'three';
import { loadModel } from './models.js';
import { emit } from '../core/events.js';

const Y = new Vector3(0, 1, 0), q = new Quaternion();

// You found the secret key.
export class Gorilla {
    constructor() { this.group = new Group(); this.on = false; this.size = 0; this.beat = 0; }

    async toggle() {
        this.on = !this.on;
        emit('toast', this.on ? 'Return to monke' : 'Bye, gorilla');
        if (!this.on || this.body) return;
        let model;
        try { model = await loadModel('gorilla'); } catch { this.on = false; emit('toast', 'The gorilla could not come'); return; }
        if (this.body) return; // two quick presses
        const { scene, box, size } = model;
        this.body = new Group();
        scene.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
        this.body.add(scene);
        this.unit = 1 / size;
        this.light = new PointLight('#39ff14', 1, 0, 0);
        this.group.add(this.body, this.light, this.fill = new AmbientLight('#ffffff', 0));
    }

    update(dt, target, pole) {
        this.size += ((this.on && target ? 1 : 0) - this.size) * Math.min(1, dt * 5);
        this.group.visible = !!this.body && this.size > 0.01;
        if (!this.group.visible) return;
        this.beat += dt * 5.2;
        const r = target.radius(), s = r * 1.5 * this.unit * this.size;
        this.group.position.copy(target.scene);
        this.group.quaternion.copy(q.setFromUnitVectors(Y, pole ?? Y));
        // dances on the north pole of whatever you look at
        this.body.position.set(0, r * (0.955 + Math.abs(Math.sin(this.beat)) * 0.16), 0);
        this.body.rotation.set(0, this.beat * 0.32, Math.sin(this.beat) * 0.13);
        this.body.scale.set(s * (1 - Math.cos(this.beat * 2) * 0.03), s * (1 + Math.cos(this.beat * 2) * 0.05), s);
        this.light.position.set(Math.sin(this.beat * 0.5) * r * 3, r * 3.4, Math.cos(this.beat * 0.5) * r * 3);
        this.light.intensity = 3.5;
    }
}
