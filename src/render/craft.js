import { BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { DEG, TAU } from '../sim/constants.js';
import { lights, nearestStarDirection } from './lights.js';
import { OrbitLine } from './orbit.js';
import { loadModel } from './models.js';
import { dirToScene, KM, moonDistance, UNITS } from './space.js';
import { CalmAngle } from './calm.js';
import { settings } from '../core/store.js';

const CRAFTS = [
    {
        id: 'iss', name: 'ISS', type: 'craft', model: 'iss', length: 0.016, altitude: 420, inclination: 51.64, period: 0.06458, color: '#ff4fc4', radius: 0.055,
        tagline: 'Home for seven, 420 km up', stats: { Speed: '7.66 km/s', Orbit: '93 minutes', Since: 'November 2000', Width: '109 m' },
        facts: ['The crew sees 16 sunrises every day.', 'It has been lived in without a break since November 2000.', 'It is the most expensive object ever built.'],
    },
    {
        id: 'hubble', name: 'Hubble', type: 'craft', model: 'hubble', length: 0.01, altitude: 515, inclination: 28.47, period: 0.0658, color: '#8fd3ff', radius: 0.007,
        tagline: 'The telescope that changed astronomy', stats: { Speed: '7.6 km/s', Orbit: '95 minutes', Launched: '24 April 1990', Length: '13 m' },
        facts: ['Its first pictures were blurry. Astronauts gave it glasses in 1993.', 'It has made more than 1.5 million observations.'],
    },
    {
        id: 'jwst', name: 'James Webb', type: 'craft', model: 'jwst', length: 0.034, color: '#ffd166', radius: 0.01, l2: true,
        tagline: 'Golden eye at the second Lagrange point', stats: { Distance: '1.5 million km', Mirror: '6.5 m', Launched: '25 December 2021', Temperature: '-233 °C' },
        facts: ['It circles L2, a point behind Earth where it can keep the Sun at its back.', 'Its sunshield is as large as a tennis court.', 'It sees galaxies as they were 13.5 billion years ago.'],
    },
];

// a triangular box in gold foil with a large dish and a nuclear battery on its side
async function buildNewHorizons() {
    const gold = new MeshStandardMaterial({ color: '#c08a34', metalness: 0.85, roughness: 0.38 }), white = new MeshStandardMaterial({ color: '#e4e4e0', roughness: 0.55, side: DoubleSide }), dark = new MeshStandardMaterial({ color: '#2b2d31', metalness: 0.4, roughness: 0.6 });
    const scene = new Group(), add = (geometry, material, x, y, z, turn) => { const o = new Mesh(geometry, material); o.position.set(x, y, z); turn?.(o); scene.add(o); return o; };
    add(new CylinderGeometry(1, 1, 0.55, 3), gold, 0, 0, 0);
    add(new SphereGeometry(1.5, 48, 12, 0, Math.PI * 2, 0, 0.78), white, 0, 1.95, 0, o => { o.rotation.x = Math.PI; });
    add(new CylinderGeometry(0.03, 0.03, 0.9, 8), dark, 0, 1.1, 0);
    add(new CylinderGeometry(0.16, 0.1, 0.16, 24), white, 0, 1.55, 0);
    add(new CylinderGeometry(0.17, 0.17, 1.3, 16), dark, 0, -0.05, 1.55, o => { o.rotation.x = Math.PI / 2; });
    for (let i = 0; i < 8; i++) add(new BoxGeometry(0.02, 0.62, 1.2), dark, 0, -0.05, 1.55, o => { o.rotation.z = i * Math.PI / 8; });
    add(new CylinderGeometry(0.15, 0.15, 0.5, 20), dark, -0.62, 0.1, -0.5, o => { o.rotation.z = Math.PI / 2; });
    add(new BoxGeometry(0.35, 0.3, 0.3), white, 0.6, 0.1, -0.55);
    return { scene, size: 3.4 };
}

const Y = new Vector3(0, 1, 0), v = new Vector3(), A = new Vector3(), B = new Vector3();

// ISS, Hubble, James Webb and the probes that leave the Solar System
export class Crafts {
    constructor(stage) {
        this.stage = stage;
        this.group = new Group();
        this.models = new Map();
        this.lines = new Map();
        this.halo = new CalmAngle(0.25);
        this.calm = new Map();
        this.sun = new DirectionalLight(0xffffff, 3);
        this.fill = new HemisphereLight(0xaab8d8, 0x334458, 1.1);
        this.group.add(this.sun, this.sun.target, this.fill);
    }

    targets(Target) {
        this.list ??= CRAFTS.map(d => new Target(this.stage, d, 'craft'));
        return this.list;
    }

    locate(t, dt, dtReal) {
        for (const x of this.stage.targets.values()) if (x.kind === 'probe') x.size = 0.012;
        const earth = this.stage.target('earth'), s = this.stage.scale;
        // without a planet Earth there is nothing to circle around
        if (earth?.type !== 'planet') return;
        const R = 6371, r = R * s * KM / UNITS;
        for (const x of this.list) {
            x.size = x.data.length * r * UNITS * 0.5;
            if (x.data.l2) {
                // a slow loop around L2, always on the night side of Earth
                const sun = this.stage.starBodies[0]?.pos ?? [0, 0, 0], d = earth.pos.map((p, i) => p - sun[i]), len = Math.hypot(...d) || 1;
                const out = d.map(k => k / len), side = [-out[1], out[0], 0], h = Math.hypot(...side) || 1;
                const far = moonDistance(1.5e6, R, s) / UNITS, angle = this.halo.update(t / 178 * TAU % TAU, dt / 178 * TAU, dtReal);
                x.halo = { center: earth.pos.map((p, i) => p + out[i] * far), side: side.map(k => k / h), size: far * 0.2, angle };
                x.pos = x.halo.center.map((p, i) => p + x.halo.side[i] * Math.cos(angle) * x.halo.size + (i === 2 ? Math.sin(angle) * x.halo.size * 0.7 : 0));
            } else {
                if (!this.calm.has(x.id)) this.calm.set(x.id, new CalmAngle(0.9));
                const M = this.calm.get(x.id).update(t / x.data.period * TAU % TAU, dt / x.data.period * TAU, dtReal);
                const { node, east, pole } = this.stage.views.get('earth').frame, i = x.data.inclination * DEG, lag = (-5 * t) % 360 * DEG;
                // the orbital plane slowly turns westward
                const n = node.map((k, j) => k * Math.cos(lag) + east[j] * Math.sin(lag)), e = east.map((k, j) => k * Math.cos(lag) - node[j] * Math.sin(lag));
                const q = e.map((k, j) => k * Math.cos(i) + pole[j] * Math.sin(i)), a = r * (1 + x.data.altitude / R * 1.3);
                x.orbit = { p: n, q, a, b: a, e: 0, anomaly: M };
                x.pos = earth.pos.map((p, j) => p + (n[j] * Math.cos(M) + q[j] * Math.sin(M)) * a);
            }
        }
    }

    model(x, name) {
        if (this.models.has(x.id)) return this.models.get(x.id);
        const entry = { object: null };
        this.models.set(x.id, entry);
        (name === 'newhorizons' ? buildNewHorizons() : loadModel(name)).then(({ scene, size }) => {
            entry.object = new Group().add(scene.clone());
            entry.unit = 1 / size;
            this.group.add(entry.object);
        }).catch(() => {});
        return entry;
    }

    update(camera, dt, { pixelAngle }) {
        const earth = this.stage.target('earth');
        const all = [...this.list.filter(x => this.stage.targets.has(x.id)), ...[...this.stage.targets.values()].filter(x => x.kind === 'probe')];
        nearestStarDirection(v.set(0, 0, 0), A);
        this.sun.position.copy(A);
        const dark = lights.uStarCount.value ? 1 : 0;
        this.sun.intensity = 3.2 * dark;
        for (const x of all) {
            const entry = this.models.get(x.id), near = x.pixels > 1.2;
            if (near) this.model(x, x.data.model ?? 'voyager');
            if (entry?.object) {
                const o = entry.object;
                o.visible = near;
                o.position.copy(x.scene);
                o.scale.setScalar(x.size * 2 * entry.unit);
                if (x.data.l2) o.quaternion.setFromUnitVectors(Y, nearestStarDirection(x.scene, B).negate()); // the shield faces the sun, the mirror the dark
                else if (x.kind === 'craft' && earth) { o.up.copy(B.copy(x.scene).sub(earth.scene).normalize()); o.lookAt(dirToScene(x.orbit.q, B).multiplyScalar(Math.cos(x.orbit.anomaly)).add(dirToScene(x.orbit.p, new Vector3()).multiplyScalar(-Math.sin(x.orbit.anomaly))).add(x.scene)); }
                else o.rotation.y += dt * 0.05;
            }
            if (x.kind !== 'craft') continue;
            if (!this.lines.has(x.id)) { const l = new OrbitLine(new Color(x.color), 1); this.lines.set(x.id, l); this.group.add(l.mesh); }
            const line = this.lines.get(x.id), size = (x.data.l2 ? x.halo.size : x.orbit.a) * UNITS / (x.distance * pixelAngle);
            line.mesh.visible = settings.orbits && settings.moonOrbits && size > 30;
            if (!line.mesh.visible) continue;
            if (x.data.l2) line.set(dirToScene(x.halo.side, A).multiplyScalar(x.halo.size * UNITS), B.set(0, x.halo.size * 0.7 * UNITS, 0), x.halo.angle, x.scene);
            else line.set(dirToScene(x.orbit.p, A).multiplyScalar(x.orbit.a * UNITS), dirToScene(x.orbit.q, B).multiplyScalar(x.orbit.a * UNITS), x.orbit.anomaly, x.scene);
            line.opacity = 0.45 * Math.min(1, (size - 30) / 80);
        }
        for (const [id, l] of this.lines) if (!this.stage.targets.has(id)) l.mesh.visible = false;
        for (const [id, e] of this.models) if (e.object && !this.stage.targets.has(id)) e.object.visible = false;
    }
}
