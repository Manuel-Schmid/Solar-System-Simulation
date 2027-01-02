import { AdditiveBlending, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { SUN_MASS } from '../sim/constants.js';
import { toScene } from './space.js';
import { Vector3 } from 'three';

const MAX = 16, v = new Vector3();

// A sheet of space that sags under every mass
export class GravityGrid {
    constructor() {
        const g = new PlaneGeometry(2, 2, 260, 260);
        g.rotateX(-Math.PI / 2);
        this.mesh = new Mesh(g, new ShaderMaterial({
            transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
            uniforms: { uMass: { value: Array.from({ length: MAX }, () => new Vector4()) }, uCount: { value: 0 }, uSize: { value: 100 }, uCell: { value: 10 }, uOpacity: { value: 0 }, uCenter: { value: new Vector3() }, uOffset: { value: new Vector3() } },
            vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec4 uMass[${MAX}]; uniform int uCount; uniform float uSize; uniform vec3 uCenter; varying vec3 vP; varying float vSag, vR;
void main() {
    vec3 p = vec3(position.x * abs(position.x), 0., position.z * abs(position.z)); vR = length(p.xz);
    p = p * uSize + uCenter; float sag = 0.;
    for (int i = 0; i < uCount; i++) { float d = length(p.xz - uMass[i].xz) / uSize; sag += uMass[i].w / (d + .025 + uMass[i].w * .08); }
    sag = .42 * sag / (1. + sag * .55); vSag = sag; p.y -= sag * uSize; vP = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    #include <logdepthbuf_vertex>
}`,
            fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uCell, uOpacity; uniform vec3 uOffset; varying vec3 vP; varying float vSag, vR;
float grid(vec2 p, float w) { vec2 g = abs(fract(p - .5) - .5) / fwidth(p); return 1. - min(min(g.x, g.y) / w, 1.); }
void main() {
    #include <logdepthbuf_fragment>
    vec2 p = (vP.xz + uOffset.xz) / uCell; float l = grid(p, 1.3) * .6 + grid(p * .2, 1.6);
    vec3 c = mix(vec3(.1, .28, .62), vec3(1., .5, .18), smoothstep(.05, .6, vSag));
    gl_FragColor = vec4(c * l * uOpacity * (1. - smoothstep(.55, 1., vR)), 1.);
}`,
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -3;
        this.opacity = 0;
    }

    update(system, visible, camera, dt) {
        this.opacity += ((visible ? 1 : 0) - this.opacity) * Math.min(1, dt * 4);
        this.mesh.visible = this.opacity > 0.01;
        if (!this.mesh.visible) return;
        const u = this.mesh.material.uniforms, heavy = [...system.massive].sort((a, b) => b.mass - a.mass).slice(0, MAX);
        const size = u.uSize.value = Math.max(0.5, camera.position.length() * 2.6);
        u.uCount.value = heavy.length;
        heavy.forEach((b, i) => {
            toScene(b.pos, v);
            // a planet bends space a thousand times less than the sun, compressed so that you can still see it
            u.uMass.value[i].set(v.x, v.y, v.z, 0.16 * (b.mass / SUN_MASS) ** 0.3);
        });
        u.uOpacity.value = this.opacity * 0.5;
        u.uCenter.value.set(0, toScene([0, 0, 0], v).y, 0);
        u.uCell.value = 10 ** Math.floor(Math.log10(size / 4));
        toScene([0, 0, 0], v).negate();
        const wrap = u.uCell.value * 5;
        u.uOffset.value.set(v.x % wrap, 0, v.z % wrap);
    }
}
