import { AdditiveBlending, BufferAttribute, BufferGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, Points, ShaderMaterial, Vector3 } from 'three';
import { BORN, clumpAt, CLUMPS, CLUMPS_AT, DISTANCE, FADED } from '../sim/birth.js';
import { NOISE } from './shaders/common.js';
import { lights } from './lights.js';

const COUNT = 7000, N = CLUMPS.length + 1; // the last one is the moon itself
const seeds = (() => {
    const g = new BufferGeometry(), s = new Float32Array(COUNT * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('aSeed', new BufferAttribute(s, 4));
    g.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    return g;
})();
const rock = new IcosahedronGeometry(1, 5), matrix = new Matrix4();

const clumpShader = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vRock, vNormalW, vPosW; varying float vId;
${NOISE}
void main() {
    vId = float(gl_InstanceID); vRock = position * 1.7 + vId * 7.3;
    vec4 w = modelMatrix * instanceMatrix * vec4(position * (.72 + .5 * fbm3(vRock)), 1.); vPosW = w.xyz; vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * position);
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uStars[4]; uniform float uTime; varying vec3 vRock, vNormalW, vPosW; varying float vId;
${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    float crust = smoothstep(.36, .56, fbm3(vRock * 2.6 + uTime * .03)), lit = max(dot(normalize(vNormalW), normalize(uStars[0].xyz - vPosW)), 0.);
    gl_FragColor = vec4(mix(vec3(1.5, .5, .07), vec3(.26, .035, .01) + vec3(.3, .26, .22) * lit, crust), 1.);
}`,
};

// what is thrown up by an impact spreads along its orbit until it is a ring, glowing at first.
// later it clumps together and a moon grows from it, see sim/birth.js
export class DebrisRing extends Points {
    constructor(direction) {
        const a = direction.clone().normalize(), axis = new Vector3().crossVectors(a, new Vector3(0.25, 1, 0.1)).normalize(), b = new Vector3().crossVectors(axis, a);
        super(seeds, new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending,
            uniforms: {
                uA: { value: a }, uB: { value: b }, uN: { value: axis }, uAge: { value: 0 }, uPixel: { value: 1 }, uHeight: { value: 800 }, uSize: { value: 1 }, uStars: lights.uStars,
                uBirth: { value: 0 }, uMoon: { value: 0 }, uClumps: { value: Array.from({ length: N }, () => new Vector3()) },
            },
            vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; uniform vec3 uA, uB, uN; uniform float uAge, uPixel, uHeight, uSize, uBirth, uMoon; uniform vec4 uStars[4]; uniform vec3 uClumps[${N}]; varying vec3 vC;
void main() {
    float r = 1.45 + pow(aSeed.x, 1.4) * 1.75, out_ = 1. - exp(-uAge * (.35 + aSeed.y * .5));
    float way = mix(1., r, out_), a = (aSeed.z - .5) * .5 * out_ + uAge * .55 / (r * sqrt(r)) * (1. + .1 * (aSeed.w - .5));
    float flat_ = mix(.5, .035, 1. - exp(-uAge * .07)), gone = 0.;
    if (uBirth > 0.) {
        // the outer part is swept up by the clumps, the inner part falls back
        float start = 2. + aSeed.w * ${(BORN + 6).toFixed(1)}, pull = smoothstep(start, start + 8., uBirth); gone = smoothstep(.75, 1., pull);
        if (uMoon > .5 && r > 2.1) {
            float turn = 9., to = 0.;
            for (int i = 0; i < ${N}; i++) { float d = mod(uClumps[i].x - a + PI, PI2) - PI; if (uClumps[i].z > 0. && abs(d) < abs(turn)) { turn = d; to = uClumps[i].y; } }
            if (turn < 9.) { a += turn * pull * pull; way = mix(way, to, pull); flat_ *= 1. - pull; }
        } else way = mix(way, 1., pull * pull);
        gone = max(gone, smoothstep(${(FADED - 14).toFixed(1)}, ${FADED.toFixed(1)}, uBirth));
    }
    vec3 p = (uA * cos(a) + uB * sin(a)) * way + uN * (aSeed.w - .5) * flat_ * (way - .9) * sin(a + aSeed.y * 6.28);
    vec4 w = modelMatrix * vec4(p, 1.), mv = viewMatrix * w; gl_Position = projectionMatrix * mv;
    float hot = exp(-uAge * (.1 + aSeed.y * .22));
    // the planet throws its shadow on the ring
    vec3 c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, l = normalize(uStars[0].xyz - c), q = w.xyz - c; float along = dot(q, l);
    float lit = along < 0. ? smoothstep(.95, 1.05, length(q - l * along) / uSize) : 1.;
    vC = (vec3(.5, .44, .38) * lit * .55 + mix(vec3(1., .12, .01), vec3(1., .75, .35), hot) * hot * 2.6) * (1. - gone);
    gl_PointSize = clamp(uSize * .012 * (.4 + aSeed.y * 1.6) * uHeight / -mv.z, 1., 7.) * uPixel;
    #include <logdepthbuf_vertex>
}`,
            fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vC; void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(vC * (1. - d * d), 1.); }`,
        }));
        this.frustumCulled = false;
        this.renderOrder = 5;
        this.age = 0;
        this.moon = null; // data of the moon that grows from this disk
    }

    get plane() { const u = this.material.uniforms; return [u.uA.value, u.uB.value]; }

    // seconds since the first clumps appeared, negative before
    get birth() { return this.moon ? this.moon.born.age : this.age - CLUMPS_AT; }

    // flow: real seconds, 0 while time stands still
    update(flow, r, { pixelRatio, height, planetRadius }) {
        const u = this.material.uniforms, { birth, moon } = this;
        this.age += flow;
        u.uAge.value = this.age; u.uSize.value = r; u.uPixel.value = pixelRatio; u.uHeight.value = height;
        u.uBirth.value = Math.max(0, birth); u.uMoon.value = moon ? 1 : 0;
        this.scale.setScalar(r);
        if (birth > FADED) this.visible = false;
        if (moon) this.placeClumps(birth, moon.born.angle, moon.radius / planetRadius);
    }

    placeClumps(birth, angle, size) {
        if (birth >= BORN) { this.clumps?.removeFromParent(); this.clumps?.material.dispose(); this.clumps?.dispose(); this.clumps = null; } else if (!this.clumps) {
            this.clumps = new InstancedMesh(rock, new ShaderMaterial({ ...clumpShader, uniforms: { uStars: lights.uStars, uTime: lights.uTime } }), CLUMPS.length);
            this.clumps.frustumCulled = false;
            this.add(this.clumps);
        }
        const { uClumps, uA, uB } = this.material.uniforms, slots = uClumps.value;
        slots[N - 1].set(angle, DISTANCE, 1);
        CLUMPS.forEach((c, i) => {
            const at = clumpAt(c, birth), a = angle + at.ahead;
            slots[i].set(a, at.distance, at.size);
            if (!this.clumps) return;
            const s = Math.max(at.size * size, 1e-6), x = Math.cos(a) * at.distance, y = Math.sin(a) * at.distance;
            matrix.makeRotationY(birth * (0.3 + i * 0.07)).scale({ x: s, y: s * 0.85, z: s * 1.1 }).setPosition(uA.value.x * x + uB.value.x * y, uA.value.y * x + uB.value.y * y, uA.value.z * x + uB.value.z * y);
            this.clumps.setMatrixAt(i, matrix);
        });
        if (this.clumps) this.clumps.instanceMatrix.needsUpdate = true;
    }

    dispose() {
        this.removeFromParent();
        this.material.dispose();
        this.clumps?.material.dispose(); this.clumps?.dispose();
    }
}
