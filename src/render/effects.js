import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { toScene } from './space.js';

const COUNT = 1800;
const debris = (() => {
    const g = new BufferGeometry(), dir = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
        const z = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - z * z);
        dir.set([Math.cos(a) * s, z, Math.sin(a) * s], i * 3);
        seed[i] = Math.random();
    }
    g.setAttribute('position', new BufferAttribute(dir, 3));
    g.setAttribute('aSeed', new BufferAttribute(seed, 1));
    return g;
})();

const sparks = {
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSeed; uniform float uAge, uSize, uPixel, uHeight; uniform vec3 uColor; varying vec3 vC;
void main() {
    float speed = .25 + pow(aSeed, 3.) * 3.2, d = speed * (1. - exp(-uAge * 1.5)) * uSize;
    vec4 mv = modelViewMatrix * vec4(position * (uSize * .15 + d), 1.); gl_Position = projectionMatrix * mv;
    float cool = clamp(1. - uAge / (1.4 + 3.5 * fract(aSeed * 17.)), 0., 1.);
    vC = mix(vec3(.8, .12, .02), mix(uColor, vec3(1., .9, .7), .5), cool) * cool * 5.;
    gl_PointSize = clamp(uSize * .035 * (.4 + fract(aSeed * 91.)) * uHeight / -mv.z, 1., 14.) * uPixel * step(.001, cool);
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vC; void main() {
#include <logdepthbuf_fragment>
float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(vC * (1. - d), 1.); }`,
};

const flash = {
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize, uAge; varying vec2 vP; void main() { vP = position.xy * (1. + uAge * 4.); vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += vP * uSize; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uAge; uniform vec3 uColor; varying vec2 vP; void main() {
#include <logdepthbuf_fragment>
    float d = length(vP), core = exp(-d * d * 1.4) * exp(-uAge * 2.2) * 9.;
    float wave = uAge * 3.2, k = (d - wave) * 5. / (1. + uAge), ring = exp(-k * k) * exp(-uAge * 1.7) * 2.2;
    float fade = 1. - smoothstep(.8, 1., d / (1. + uAge * 4.));
    gl_FragColor = vec4((mix(uColor, vec3(1., .92, .8), .6) * core + mix(uColor, vec3(.5, .7, 1.), .4) * ring) * fade, 1.); }`,
};

const QUAD = new PlaneGeometry(2, 2), v = new Vector3();

// flash, shock wave and glowing debris where two bodies meet
export class Effects {
    constructor() { this.group = new Group(); this.list = []; }

    // follow: optional body the effect moves along with, offset in AU
    explode({ pos, follow = null, size, color = '#ffb070', life = 5.5 }) {
        const shared = { uAge: { value: 0 }, uSize: { value: size }, uColor: { value: new Color(color) }, uPixel: { value: 1 }, uHeight: { value: 800 } };
        const extra = { transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: shared };
        const points = new Points(debris, new ShaderMaterial({ ...sparks, ...extra })), glow = new Mesh(QUAD, new ShaderMaterial({ ...flash, ...extra }));
        points.frustumCulled = glow.frustumCulled = false;
        const group = new Group().add(points, glow);
        group.traverse(o => { o.renderOrder = 6; });
        this.group.add(group);
        if (this.list.length >= 16) this.list[0].age = Infinity; // a battle must not slow everything down
        this.list.push({ group, shared, follow, offset: follow ? pos.map((x, i) => x - follow.pos[i]) : pos, age: 0, life });
    }

    update(dt, camera, { pixelRatio, height }) {
        for (const e of this.list) {
            e.age += dt;
            const at = e.follow ? e.offset.map((x, i) => x + e.follow.pos[i]) : e.offset;
            e.group.position.copy(toScene(at, v));
            e.shared.uAge.value = e.age; e.shared.uPixel.value = pixelRatio; e.shared.uHeight.value = height;
            if (e.age > e.life) { e.group.removeFromParent(); e.group.children.forEach(o => o.material.dispose()); }
        }
        this.list = this.list.filter(e => e.age <= e.life);
    }
}
