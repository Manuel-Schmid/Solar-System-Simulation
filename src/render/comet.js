import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { lights, nearestStarDirection } from './lights.js';
import { NOISE } from './shaders/common.js';
import { KM } from './space.js';

const COUNT = 5200;
const tailGeometry = (() => {
    const g = new BufferGeometry(), seed = new Float32Array(COUNT * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 4));
    return g;
})();

// Two tails like a real comet: blue gas straight away from the sun, yellow dust that curves behind
const tail = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; uniform vec3 uAway, uBack; uniform float uLength, uTime, uPixel, uPower, uHeight; uniform vec3 uGas; varying vec3 vC;
void main() {
    bool gas = aSeed.w < .42; float age = fract(aSeed.x + uTime * (gas ? .09 : .035));
    vec3 side = normalize(cross(uAway, vec3(.31, .9, .2))), up = cross(side, uAway);
    float a = aSeed.y * PI2, spread = sqrt(aSeed.z);
    float along = (gas ? age * 1.25 : pow(age, 1.3) * .8) * uLength;
    float wide = (gas ? .012 + age * .035 : .02 + age * .15) * uLength * spread;
    vec3 p = uAway * along + (side * cos(a) + up * sin(a)) * wide;
    if (gas) p += side * sin(age * 22. - uTime * 2.) * .012 * uLength * age;
    else p += uBack * age * age * uLength * .42;
    vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
    float s = uLength * (gas ? .05 : .085) * (.35 + age) * uHeight / -mv.z;
    gl_PointSize = clamp(s, 1., 120.) * uPixel;
    vC = (gas ? uGas : vec3(1., .86, .62)) * pow(1. - age, 1.6) * uPower * (gas ? .026 : .017) * smoothstep(0., .02, age);
    #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vC; void main() {
    #include <logdepthbuf_fragment>
    float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * pow(max(1. - d, 0.), 2.), 1.); }`,
};

const coma = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize; varying vec2 vP; void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uGas; uniform float uPower; varying vec2 vP; void main() {
    #include <logdepthbuf_fragment>
    float d = length(vP), g = pow(max(1. - d, 0.), 3.2); gl_FragColor = vec4((uGas * g * .9 + vec3(1.) * exp(-d * 26.) * 1.6) * uPower, 1.); }`,
};

const rock = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN, vL; ${NOISE}
void main() { vec3 p = position * (.75 + fbm(position * 1.7 + 5.) * .55); vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
#include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; varying vec3 vN, vL; ${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    float n = fbm(vL * 6.); vec3 N = normalize(vN + (vec3(noise3(vL * 9.), noise3(vL * 9. + 7.), noise3(vL * 9. + 13.)) - .5) * .9);
    gl_FragColor = vec4(vec3(.34, .31, .28) * (.5 + n) * (max(dot(N, uSun), 0.) * 1.3 + .03), 1.); }`,
};

// every comet uses the same shapes
const ROCK = new IcosahedronGeometry(1, 12), QUAD = new PlaneGeometry(2, 2);
const away = new Vector3();

export class CometView {
    constructor(data) {
        this.data = data;
        this.group = new Group();
        this.pole = new Vector3(0, 1, 0);
        const gas = { value: new Color(data.color ?? '#9fe3ff') }, power = { value: 0 };
        this.nucleus = new Mesh(ROCK, new ShaderMaterial({ ...rock, uniforms: { uSun: { value: new Vector3() } } }));
        const extra = { transparent: true, depthWrite: false, blending: AdditiveBlending };
        this.coma = new Mesh(QUAD, new ShaderMaterial({ ...coma, ...extra, uniforms: { uSize: { value: 1 }, uGas: gas, uPower: power } }));
        this.tail = new Points(tailGeometry, new ShaderMaterial({
            ...tail, ...extra,
            uniforms: { uAway: { value: new Vector3() }, uBack: { value: new Vector3() }, uLength: { value: 1 }, uTime: lights.uTime, uPixel: { value: 1 }, uHeight: { value: 800 }, uPower: power, uGas: gas },
        }));
        this.coma.frustumCulled = this.tail.frustumCulled = false;
        this.coma.renderOrder = this.tail.renderOrder = 4;
        this.group.add(this.nucleus, this.coma, this.tail);
        this.spinAxis = new Vector3(0.3, 1, 0.1).normalize();
    }

    // velocity: direction of flight, sunDistance in AU
    update({ position, velocity, sunDistance, scale, dtReal, pixelSize, pixelRatio, height, camera }) {
        this.group.position.copy(position);
        const r = this.radius = Math.max(this.data.radius, 3) * KM * scale;
        // ice only boils off near the sun
        const activity = this.activity = this.data.stray ? 1 : Math.min(1, Math.max(0, (4.2 - sunDistance) / 3.2)) ** 1.5;
        nearestStarDirection(position, away);
        this.nucleus.material.uniforms.uSun.value.copy(away);
        this.nucleus.scale.setScalar(r);
        this.nucleus.rotateOnAxis(this.spinAxis, dtReal * 0.08);
        this.nucleus.visible = r / pixelSize > 0.4;

        const u = this.tail.material.uniforms;
        u.uAway.value.copy(away).negate();
        u.uBack.value.copy(velocity).normalize().negate();
        u.uLength.value = (this.data.tail ?? 26) * Math.max(activity, 0.02);
        u.uPixel.value = pixelRatio; u.uHeight.value = height;
        u.uPower.value = activity;
        this.tail.visible = activity > 0.01;
        // close up the glow thins out so that you can see the nucleus
        const d = camera.position.distanceTo(position);
        this.coma.material.uniforms.uSize.value = Math.max(Math.min(1.1 * activity + 0.05, d * 0.35), pixelSize * 7);
        this.coma.visible = activity > 0.01;
    }

    setCasters() {}
    setDetail() {}
    dispose() { this.group.removeFromParent(); for (const m of this.group.children) m.material.dispose(); }
}
