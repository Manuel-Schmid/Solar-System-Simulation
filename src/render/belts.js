import { BufferAttribute, BufferGeometry, Color, Group, Points, ShaderMaterial, Vector3 } from 'three';
import { orbitAxes } from '../sim/kepler.js';
import { DEG, K, TAU } from '../sim/constants.js';
import { dirToScene, UNITS } from './space.js';

// Tens of thousands of small bodies. Each one solves its own Kepler equation in the vertex shader.
const vertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aP, aQ; attribute vec3 aOrbit; attribute float aSize; // aOrbit: e, mean anomaly at the anchor, motion per day
uniform float uDays, uPixel, uHeight; varying float vShade;
void main() {
    float e = aOrbit.x, M = mod(aOrbit.y + aOrbit.z * uDays, PI2), E = M + e * sin(M);
    for (int i = 0; i < 3; i++) E -= (E - e * sin(E) - M) / (1. - e * cos(E));
    vec4 mv = modelViewMatrix * vec4(aP * (cos(E) - e) + aQ * sin(E), 1.);
    gl_Position = projectionMatrix * mv;
    float s = aSize * uHeight / -mv.z;
    vShade = clamp(s * 1.6, .3, 1.);
    gl_PointSize = clamp(s, 1., 5.) * uPixel;
    #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uOpacity; varying float vShade;
void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
    gl_FragColor = vec4(uColor * (1. - d * .5), vShade * uOpacity);
}`;

// fixed random numbers, so the belts look the same on every visit
function random(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function belt(count, seed, color, size, make) {
    const rnd = random(seed), gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const P = new Float32Array(count * 3), Q = new Float32Array(count * 3), O = new Float32Array(count * 3), S = new Float32Array(count);
    const v = new Vector3();
    for (let i = 0; i < count; i++) {
        const { a, e, inc, node, peri, M } = make(rnd, gauss);
        const { p, q } = orbitAxes(inc, node, peri);
        dirToScene(p, v).multiplyScalar(a * UNITS).toArray(P, i * 3);
        dirToScene(q, v).multiplyScalar(a * Math.sqrt(1 - e * e) * UNITS).toArray(Q, i * 3);
        O.set([e, M, K / Math.sqrt(a ** 3)], i * 3);
        S[i] = size * (0.45 + rnd() ** 6 * 2.5);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(P, 3));
    g.setAttribute('aP', new BufferAttribute(P, 3));
    g.setAttribute('aQ', new BufferAttribute(Q, 3));
    g.setAttribute('aOrbit', new BufferAttribute(O, 3));
    g.setAttribute('aSize', new BufferAttribute(S, 1));
    const points = new Points(g, new ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false,
        uniforms: { uDays: { value: 0 }, uPixel: { value: 1 }, uHeight: { value: 800 }, uColor: { value: new Color(color) }, uOpacity: { value: 0 } },
    }));
    points.frustumCulled = false;
    return points;
}

// orbits Jupiter has swept clean
const GAPS = [[2.5, 0.035], [2.82, 0.025], [2.958, 0.025], [3.279, 0.05]];

export class Belts {
    constructor(density = 1) {
        this.group = new Group();
        this.main = belt(16000 * density | 0, 7, '#b8a58c', 0.09, (r, g) => {
            let a;
            do a = 2.12 + r() * 1.24; while (GAPS.some(([c, w]) => Math.abs(a - c) < w) || r() > 1.15 - Math.abs(a - 2.7) * 0.9);
            return { a, e: Math.abs(0.13 + g() * 0.1), inc: Math.abs(g()) * 15 * DEG, node: r() * TAU, peri: r() * TAU, M: r() * TAU };
        });
        // the trojans share Jupiter's orbit, 60 degrees ahead of it and 60 degrees behind
        this.trojans = belt(3000 * density | 0, 21, '#a08a78', 0.11, (r, g) => {
            const e = r() * 0.09, node = r() * TAU, peri = r() * TAU, lon = 34.4 * DEG + (r() < 0.58 ? 1 : -1) * 60 * DEG + g() * 0.42;
            return { a: 5.2028 , e, inc: Math.abs(g()) * 22 * DEG, node, peri, M: lon - node - peri };
        });
        this.kuiper = belt(9000 * density | 0, 99, '#8fa3bd', 0.55, (r, g) => {
            const plutino = r() < 0.2;
            return { a: plutino ? 39.4 + g() * 0.3 : 41.5 + r() * 6.5 + (r() < 0.12 ? r() * 15 : 0), e: plutino ? 0.1 + r() * 0.2 : r() * 0.12, inc: Math.abs(g()) * (r() < 0.5 ? 5 : 26) * DEG, node: r() * TAU, peri: r() * TAU, M: r() * TAU };
        });
        this.group.add(this.main, this.trojans, this.kuiper);
        this.opacity = 0;
        this.anchor = 0;
    }

    update({ t, sunPosition, visible, dt, pixelRatio, height }) {
        this.opacity += ((visible ? 1 : 0) - this.opacity) * Math.min(1, dt * 2.5);
        this.group.visible = this.opacity > 0.01;
        if (!this.group.visible) return;
        this.group.position.copy(sunPosition);
        // 32 bit floats lose precision over centuries, so the start angles move along now and then
        if (Math.abs(t - this.anchor) > 20000) {
            const shift = t - this.anchor;
            for (const b of this.group.children) {
                const o = b.geometry.attributes.aOrbit;
                for (let i = 0; i < o.count; i++) o.setY(i, (o.getY(i) + o.getZ(i) * shift) % TAU);
                o.needsUpdate = true;
            }
            this.anchor = t;
        }
        for (const b of this.group.children) {
            const u = b.material.uniforms;
            u.uDays.value = t - this.anchor; u.uPixel.value = pixelRatio; u.uHeight.value = height; u.uOpacity.value = this.opacity * 0.85;
        }
    }
}
