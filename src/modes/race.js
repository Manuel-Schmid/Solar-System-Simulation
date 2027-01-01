import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3 } from 'three';
import { toScene, UNITS } from '../render/space.js';
import { emit } from '../core/events.js';
import { discover } from '../core/discoveries.js';

const GATES = 12, KEY = 'solar-system-race', Z = new Vector3(0, 0, 1);
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
const best = () => { try { return parseFloat(localStorage.getItem(KEY)) || null; } catch { return null; } };

// twelve gates that weave around Saturn and through the gap between planet and rings
export class Race {
    constructor(ship) {
        this.ship = ship;
        const { stage } = ship.app, saturn = stage.target('saturn'), R = saturn.radius(), pole = stage.views.get('saturn').pole;
        const light = saturn.sunDirection(), sun = light.lengthSq() > 0 ? light : new Vector3(1, 0.2, 0.3); // the sun may be gone
        const a = sun.clone().addScaledVector(pole, -sun.dot(pole)).normalize(), b = new Vector3().crossVectors(pole, a);
        this.saturn = saturn; this.size = R;
        this.group = new Group();
        ship.group.add(this.group);
        const path = t => { const x = t * Math.PI * 2.2 - 0.5, r = R * (2.35 + 0.85 * Math.cos(t * Math.PI * 4)), y = R * 0.62 * Math.sin(t * Math.PI * 6 + 0.4); return a.clone().multiplyScalar(Math.cos(x) * r).addScaledVector(b, Math.sin(x) * r).addScaledVector(pole, y); };
        this.gates = Array.from({ length: GATES }, (_, i) => {
            const t = (i + 1) / GATES, at = path(t), dir = path(t + 0.01).sub(path(t - 0.01)).normalize();
            const mesh = new Mesh(new TorusGeometry(R * 0.13, R * 0.006, 12, 64), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false }));
            mesh.quaternion.copy(new Quaternion().setFromUnitVectors(Z, dir));
            this.group.add(mesh);
            return { at, dir, mesh, size: R * 0.13 };
        });
        // the start: a little before the first gate, looking at it
        const start = path(0.01), rel = start.clone().divideScalar(UNITS);
        ship.physics = false; ship.auto = null; ship.speed = 0;
        ship.ref = saturn;
        ship.rel.set(rel.x, -rel.z, rel.y);
        ship.quaternion.setFromUnitVectors(Z, this.gates[0].at.clone().sub(start).normalize());
        ship.cameraOffset.set(0, 0.4, -1.5).multiplyScalar(ship.length).applyQuaternion(ship.quaternion);
        ship.cameraUp.set(0, 1, 0).applyQuaternion(ship.quaternion);
        ship.cruiseLimit = R * 0.55;
        this.next = 0; this.time = 0; this.count = 3.2;
        this.target = { name: 'Gate 1', color: '#7dffb2', scene: new Vector3(), pixels: 12, radius: () => 0 };
        this.info = ship.hud.raceInfo;
        this.info.hidden = false;
        this.last = start;
    }

    frame(dt) {
        // the course only fits the size it was built for
        if (Math.abs(this.saturn.radius() / this.size - 1) > 0.02) { emit('toast', 'The planets changed their size, the race is over'); this.stop(); this.ship.race = null; return; }
        const { ship } = this, center = toScene(this.saturn.pos, new Vector3());
        const at = center.clone().negate(); // the ship as seen from Saturn
        if (this.count > 0) {
            const before = Math.ceil(this.count);
            this.count -= dt; ship.speed = 0;
            if (Math.ceil(this.count) !== before) emit('sound', this.count > 0 ? 'tick' : 'arrive');
        } else if (!this.done) this.time += dt;
        const g = this.gates[this.next];
        if (g && this.count <= 0) {
            const a = this.last.clone().sub(g.at).dot(g.dir), b = at.clone().sub(g.at).dot(g.dir);
            if (a < 0 && b >= 0) {
                const cross = this.last.clone().lerp(at, a / (a - b));
                if (cross.distanceTo(g.at) < g.size * 1.05) this.pass();
                else if (cross.distanceTo(g.at) < g.size * 3) emit('toast', 'Missed. Turn around and try again');
            } else if (a > 0 && b <= 0 && this.last.clone().lerp(at, a / (a - b)).distanceTo(g.at) < g.size) this.pass(); // backwards counts too
        }
        this.last = at;
        this.gates.forEach((x, i) => {
            x.mesh.position.copy(center).add(x.at);
            x.mesh.visible = i >= this.next;
            x.mesh.material.color = i === this.next ? new Color(0.9, 3.2, 1.7) : new Color(0.25, 0.4, 0.75);
            x.mesh.scale.setScalar(i === this.next ? 1 + Math.sin(performance.now() * 0.005) * 0.04 : 1);
        });
        const t = this.gates[this.next] ?? this.gates.at(-1);
        this.target.scene.copy(center).add(t.at);
        this.target.name = `Gate ${Math.min(this.next + 1, GATES)}`;
        const [big, small] = this.info.children, record = best();
        big.textContent = this.count > 0 ? String(Math.ceil(Math.min(3, this.count))) : clock(this.time);
        small.textContent = this.done ? this.done : `${this.next} of ${GATES}${record ? `, best ${clock(record)}` : ''}`;
    }

    pass() {
        this.next++;
        emit('sound', 'discover');
        if (this.next < GATES) return;
        const record = best();
        this.done = !record || this.time < record ? 'New best time' : `Best is ${clock(record)}`;
        if (!record || this.time < record) try { localStorage.setItem(KEY, this.time); } catch { /* not saved then */ }
        emit('toast', `Finished in ${clock(this.time)}`);
        discover('race', 'Ring racer', `You finished the ring race in ${clock(this.time)}`);
        setTimeout(() => { if (this.ship.race === this) { this.stop(); this.ship.race = null; } }, 7000);
    }

    stop() {
        this.ship.cruiseLimit = null;
        this.group.removeFromParent();
        this.group.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
        this.info.hidden = true;
    }
}
