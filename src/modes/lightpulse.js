import { AdditiveBlending, DoubleSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { AU_KM, C_KMS, DAY_S } from '../sim/constants.js';
import { toScene, UNITS } from '../render/space.js';
import { emit } from '../core/events.js';

const C = C_KMS / AU_KM * DAY_S; // AU per day

// a flash of light that leaves the sun and crosses the system at its real speed
export class LightPulse {
    constructor(app) {
        this.app = app;
        this.mesh = new Mesh(new SphereGeometry(1, 128, 64), new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uPower: { value: 1 } },
            vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vV, vL; void main() { vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
            fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uPower; varying vec3 vN, vV, vL; void main() {
#include <logdepthbuf_fragment>
    float rim = pow(clamp(1. - abs(dot(normalize(vN), normalize(vV))), 0., 1.), 4.), plane = exp(-pow(vL.y * 60., 2.));
    gl_FragColor = vec4(vec3(1., .86, .6) * (rim * .5 + plane * .8 + .008) * uPower, 1.); }`,
        }));
        this.mesh.visible = false;
        this.mesh.frustumCulled = false;
        this.app.stage.scene.add(this.mesh);
    }

    start() {
        const { app } = this;
        app.stopTour();
        if (app.mode) app.leaveMode();
        if (!app.stage.target('sun')) return;
        app.setStep(3);
        app.select('sun', { distance: 330, pitch: 0.95, yaw: 0.4, overview: true });
        this.t0 = app.t; this.seen = new Set(); this.far = false;
        this.mesh.visible = true;
        emit('toast', 'A flash leaves the Sun');
        emit('sound', 'launch');
    }

    frame() {
        if (!this.mesh.visible) return;
        const { app } = this, sun = app.system.get('sun'), r = (app.t - this.t0) * C;
        if (!sun || r < 0 || r > 34) { this.mesh.visible = false; return; }
        toScene(sun.pos, this.mesh.position);
        this.mesh.scale.setScalar(Math.max(r * UNITS, 1e-3));
        this.mesh.material.uniforms.uPower.value = Math.min(1, 1.4 - r / 34);
        for (const b of app.system.bodies) {
            if (b.type !== 'planet' || this.seen.has(b.id)) continue;
            const d = Math.hypot(...b.pos.map((x, i) => x - sun.pos[i]));
            if (d > r) continue;
            this.seen.add(b.id);
            const min = d / C * 1440;
            emit('toast', `${b.name} after ${min < 60 ? `${Math.floor(min)} min ${Math.round(min % 1 * 60)} s` : `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`}`);
            emit('sound', 'tick');
            // the way to the outer planets is long, so time speeds up and the camera steps back
            if (b.id === 'mars' && !this.far) { this.far = true; app.setStep(4); app.rig.heightGoal = 7200; }
        }
    }
}
