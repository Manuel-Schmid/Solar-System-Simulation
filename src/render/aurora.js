import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from './shaders/common.js';
import { lights } from './lights.js';

// curtains of light around both magnetic poles. x: way around the pole, y: height of the curtain
const curtain = (() => {
    const A = 420, H = 10, LAYERS = 3, pos = [], idx = [];
    for (let l = 0; l < LAYERS; l++) for (const pole of [1, -1]) {
        const start = pos.length / 4;
        for (let i = 0; i <= A; i++) for (let j = 0; j <= H; j++) {
            pos.push(i / A, j / H, l, pole);
            if (i < A && j < H) { const k = start + i * (H + 1) + j; idx.push(k, k + H + 1, k + 1, k + 1, k + H + 1, k + H + 2); }
        }
    }
    const g = new BufferGeometry();
    g.setAttribute('aAt', new BufferAttribute(new Float32Array(pos), 4));
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos.length / 4 * 3), 3));
    g.setIndex(idx);
    return g;
})();

export class Aurora extends Mesh {
    constructor({ low, high, latitude = 67, height = 0.055, tilt = 10, power = 1 }) {
        super(curtain, new ShaderMaterial({
            transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
            uniforms: {
                uTime: lights.uTime, uStars: lights.uStars, uStarCount: lights.uStarCount, uLow: { value: new Vector3(...low) }, uHigh: { value: new Vector3(...high) },
                uShape: { value: new Vector3(latitude * Math.PI / 180, height, tilt * Math.PI / 180) }, uPower: { value: power }, uCenter: { value: new Vector3() },
            },
            vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aAt; uniform float uTime; uniform vec3 uShape, uCenter; uniform vec4 uStars[4]; uniform int uStarCount;
varying float vY, vA, vNight, vLayer; ${NOISE}
void main() {
    float a = aAt.x * PI2; vec3 ring = vec3(cos(a), sin(a), aAt.w * 3. + aAt.z * 5.);
    float wave = fbm3(ring * 1.6 + uTime * .02) - .5, fold = noise3(ring * 9. + uTime * .09) - .5;
    float lat = uShape.x + wave * .2 + fold * .035 + (aAt.z - 1.) * .05;
    vec3 p = vec3(cos(lat) * cos(a), sin(lat) * aAt.w, cos(lat) * sin(a));
    float c = cos(uShape.z), s = sin(uShape.z); p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); // magnetic axis
    p *= 1.008 + aAt.y * uShape.y * (.6 + .8 * noise3(ring * 3. + uTime * .05));
    vec4 w = modelMatrix * vec4(p, 1.); vec3 up = normalize(w.xyz - uCenter);
    float day = 0.; for (int i = 0; i < uStarCount; i++) day = max(day, dot(up, normalize(uStars[i].xyz - w.xyz)));
    vNight = smoothstep(.16, -.16, day); vY = aAt.y; vA = a; vLayer = aAt.z + aAt.w * 7.;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
}`,
            fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uPower; uniform vec3 uLow, uHigh; varying float vY, vA, vNight, vLayer; ${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    vec2 r = vec2(cos(vA), sin(vA));
    float rays = noise3(vec3(r * 75., uTime * .35 + vLayer)) * .6 + noise3(vec3(r * 190., uTime * .7 + vLayer)) * .4;
    rays *= .55 + .9 * noise3(vec3(r * 620., uTime * .9 + vLayer)) * (.6 + .8 * noise3(vec3(r * 1700., uTime * 1.3)));
    float patches = smoothstep(.34, .68, fbm3(vec3(r * 2.6, uTime * .045 + vLayer * 3.)));
    float shape = smoothstep(0., .07, vY) * pow(max(1. - vY, 0.), 1.7);
    vec3 c = mix(uLow, uHigh, smoothstep(.12, .85, vY));
    gl_FragColor = vec4(c * shape * (.25 + rays * rays * 1.9) * patches * vNight * uPower, 1.);
}`,
        }));
        this.frustumCulled = false;
        this.renderOrder = 5;
    }

    update(surface, center, standing) {
        this.base ??= this.material.uniforms.uPower.value;
        this.material.uniforms.uPower.value = this.base * (standing ? 1.7 : 1.25);
        this.quaternion.copy(surface.quaternion); this.scale.copy(surface.scale); this.material.uniforms.uCenter.value.copy(center); }
}
