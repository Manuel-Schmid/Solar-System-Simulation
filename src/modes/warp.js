import { AdditiveBlending, BackSide, CylinderGeometry, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from '../render/shaders/common.js';
import { lights } from '../render/lights.js';
import { toScene, UNITS } from '../render/space.js';
import { settings } from '../core/store.js';
import { emit } from '../core/events.js';

const CHARGE = 1.3, TUNNEL = 2.5, EXIT = 0.9, Z = new Vector3(0, 0, 1), v = new Vector3();
const smooth = x => x * x * (3 - 2 * x);

// charge, tear a hole into space, fall out of it next to the target
export class Warp {
    constructor(ship) {
        this.ship = ship;
        this.target = ship.target;
        this.t = 0;
        this.fov = 55;
        const g = new CylinderGeometry(1, 1, 1, 64, 1, true);
        g.rotateX(Math.PI / 2);
        this.tunnel = new Mesh(g, new ShaderMaterial({
            side: BackSide, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
            uniforms: { uTime: lights.uTime, uPower: { value: 0 } },
            vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
            fragmentShader: /* glsl */`
uniform float uTime, uPower; varying vec3 vP; ${NOISE}
void main() {
    vec2 r = normalize(vP.xy); float z = vP.z + .5, far = smoothstep(.02, .5, z);
    vec3 q = vec3(r * 26., z * 7. + uTime * 9.), p = vec3(r * 2.2, z * 3.2 + uTime * 2.6);
    float s = max(noise3(q) - .56, 0.) * 2.2, fine = max(noise3(vec3(r * 80., z * 10. + uTime * 17.)) - .66, 0.) * 2.9, cloud = fbm3(p + fbm3(p * 1.7));
    vec3 c = mix(vec3(.06, .16, .75), vec3(.5, .22, 1.), cloud) * cloud * cloud * 1.9 + vec3(.55, .78, 1.) * (s * s * 2.4 + fine * fine * 3.);
    c += vec3(.7, .85, 1.) * pow(max(z, 0.), 9.) * 2.4;                     // light at the end
    gl_FragColor = vec4(c * uPower * mix(.25, 1., far), 1.);
}`,
        }));
        this.flash = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
            transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uPower: { value: 0 } },
            vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
            fragmentShader: 'uniform float uPower; varying vec2 vP; void main() { float d = length(vP); gl_FragColor = vec4(vec3(.72, .86, 1.) * uPower * (.35 + 1.6 * exp(-d * d * 2.5)), 1.); }',
        }));
        for (const m of [this.tunnel, this.flash]) { m.frustumCulled = false; m.renderOrder = 40; ship.group.add(m); }
        this.flash.renderOrder = 60;
        this.turnFrom = ship.quaternion.clone();
        emit('toast', `Jump to ${this.target.name}`);
        emit('sound', 'charge');
    }

    frame(dt) {
        const { ship, target } = this, L = ship.length, calm = settings.reducedMotion;
        if (!ship.app.stage.targets.has(target.id)) { ship.warp = null; return this.stop(); }
        const before = this.t;
        this.t += dt;
        ship.turn.set(0, 0, 0);
        const dir = toScene(target.pos, v).clone(), D = dir.length() || 1;
        dir.divideScalar(D);
        if (this.t < CHARGE) {
            const k = this.t / CHARGE;
            ship.quaternion.copy(this.turnFrom).slerp(new Quaternion().setFromUnitVectors(Z, dir), smooth(Math.min(1, k * 1.15)));
            ship.speed = 0; ship.thrust = 1; ship.boosting = true;
            this.fov = 55 - 14 * smooth(k);
            this.flash.material.uniforms.uPower.value = k > 0.86 ? ((k - 0.86) / 0.14) ** 2 * (calm ? 0.3 : 1.6) : 0;
        } else {
            if (before < CHARGE) {
                // from here on the way is measured from the target
                this.start = ship.ref.pos.map((x, i) => x + ship.rel.getComponent(i) - target.pos[i]);
                const len = Math.hypot(...this.start), r = target.radius(), stop = (r * (target.type === 'star' ? 4 : target.data.ring?.outer > 1.9 ? 4.6 : 3.4) + L * 6) / UNITS;
                // come out on the bright side, a little above the planet
                const sun = target.sunDirection(), from = new Vector3(this.start[0] / len, this.start[2] / len, -this.start[1] / len).addScaledVector(sun.lengthSq() ? sun.normalize() : Z, 0.9).normalize();
                from.y += 0.12; from.normalize().multiplyScalar(stop);
                this.end = [from.x, -from.z, from.y];
                ship.ref = target;
                emit('sound', 'warp');
            }
            const k = Math.min(1, (this.t - CHARGE) / TUNNEL), s = k < 1 ? smooth(k) ** 2 : 1, out = (this.t - CHARGE - TUNNEL) / EXIT;
            ship.rel.set(...this.start.map((x, i) => x + (this.end[i] - x) * s));
            const look = new Vector3(-ship.rel.x, -ship.rel.z, ship.rel.y).normalize();
            ship.quaternion.slerp(new Quaternion().setFromUnitVectors(Z, look), 1 - Math.exp(-dt * 7));
            ship.thrust = k < 1 ? 1 : 0; ship.boosting = k < 1; ship.speed = 0;
            this.fov = k < 1 ? 55 + 42 * Math.min(1, k * 5) : 55 + 42 * Math.max(0, 1 - out * 1.6);
            this.tunnel.material.uniforms.uPower.value = k < 1 ? Math.min(1, k * 9) : 0;
            this.flash.material.uniforms.uPower.value = (k < 1 ? Math.max(0, 1 - k * 7) * 1.6 : Math.max(0, 1 - out) ** 2 * 2) * (calm ? 0.2 : 1);
            if (before < CHARGE + TUNNEL && k === 1) { emit('sound', 'arrive'); emit('toast', `Arrived at ${target.name}`); if (!calm) ship.app.rig.shake = 0.5; }
            if (out >= 1) { ship.warp = null; return this.stop(); }
        }
        const t = this.tunnel;
        t.quaternion.copy(ship.quaternion);
        t.scale.set(L * 3.2, L * 3.2, L * 90);
        t.position.copy(Z).applyQuaternion(ship.quaternion).multiplyScalar(L * 38);
    }

    stop() { for (const m of [this.tunnel, this.flash]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
