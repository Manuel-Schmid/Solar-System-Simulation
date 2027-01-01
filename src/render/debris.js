import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { lights } from './lights.js';

const COUNT = 7000;
const seeds = (() => {
    const g = new BufferGeometry(), s = new Float32Array(COUNT * 4);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('aSeed', new BufferAttribute(s, 4));
    g.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    return g;
})();

// what is thrown up by an impact spreads along its orbit until it is a ring, glowing at first
export class DebrisRing extends Points {
    constructor(direction) {
        const a = direction.clone().normalize(), axis = new Vector3().crossVectors(a, new Vector3(0.25, 1, 0.1)).normalize(), b = new Vector3().crossVectors(axis, a);
        super(seeds, new ShaderMaterial({
            transparent: true, depthWrite: false, blending: AdditiveBlending,
            uniforms: { uA: { value: a }, uB: { value: b }, uN: { value: axis }, uAge: { value: 0 }, uPixel: { value: 1 }, uHeight: { value: 800 }, uSize: { value: 1 }, uStars: lights.uStars },
            vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed; uniform vec3 uA, uB, uN; uniform float uAge, uPixel, uHeight, uSize; uniform vec4 uStars[4]; varying vec3 vC;
void main() {
    float r = 1.45 + pow(aSeed.x, 1.4) * 1.75, out_ = 1. - exp(-uAge * (.35 + aSeed.y * .5));
    float way = mix(1., r, out_), a = (aSeed.z - .5) * .5 * out_ + uAge * .55 / (r * sqrt(r)) * (1. + .1 * (aSeed.w - .5));
    float flat_ = mix(.5, .035, 1. - exp(-uAge * .07));
    vec3 p = (uA * cos(a) + uB * sin(a)) * way + uN * (aSeed.w - .5) * flat_ * (way - .9) * sin(a + aSeed.y * 6.28);
    vec4 w = modelMatrix * vec4(p, 1.), mv = viewMatrix * w; gl_Position = projectionMatrix * mv;
    float hot = exp(-uAge * (.1 + aSeed.y * .22));
    // the planet throws its shadow on the ring
    vec3 c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz, l = normalize(uStars[0].xyz - c), q = w.xyz - c; float along = dot(q, l);
    float lit = along < 0. ? smoothstep(.95, 1.05, length(q - l * along) / uSize) : 1.;
    vC = vec3(.5, .44, .38) * lit * .55 + mix(vec3(1., .12, .01), vec3(1., .75, .35), hot) * hot * 2.6;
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
    }

    update(dt, r, { pixelRatio, height }) {
        const u = this.material.uniforms;
        u.uAge.value += dt; u.uSize.value = r; u.uPixel.value = pixelRatio; u.uHeight.value = height;
        this.scale.setScalar(r);
    }
}
