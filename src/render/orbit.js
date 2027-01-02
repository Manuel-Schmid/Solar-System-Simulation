import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { UNITS } from './space.js';

export const screen = { value: new Vector2(1, 1) };

// one strip shared by all orbits: aParam runs from -1 to 1 around the body, aSide is the edge of the ribbon
const SEG = 720;
const strip = (() => {
    const param = [], side = [], index = [];
    for (let i = 0; i <= SEG; i++) {
        const s = i / SEG * 2 - 1;
        param.push(s, s); side.push(-1, 1);
        if (i < SEG) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(param.length * 3), 3));
    g.setAttribute('aParam', new BufferAttribute(new Float32Array(param), 1));
    g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1));
    g.setIndex(index);
    return g;
})();

const vertexShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aParam, aSide;
uniform vec3 uA, uB; uniform float uAnomaly, uHyper, uWidth; uniform vec2 uScreen;
varying float vTrail, vEdge;
// position relative to the body itself. the trigonometric difference stays exact right next to it
vec3 along(float s) {
    float d = sign(s) * pow(abs(s), 2.4) * (uHyper > .5 ? 2.5 : PI), h = d * .5;
    if (uHyper > .5) return uA * 2. * sinh(uAnomaly + h) * sinh(h) + uB * 2. * cosh(uAnomaly + h) * sinh(h);
    return uA * -2. * sin(uAnomaly + h) * sin(h) + uB * 2. * cos(uAnomaly + h) * sin(h);
}
void main() {
    vec4 a = projectionMatrix * modelViewMatrix * vec4(along(aParam), 1.);
    float e = aParam > .995 ? -.004 : .004;
    vec4 b = projectionMatrix * modelViewMatrix * vec4(along(aParam + e), 1.);
    vec2 dir = (b.xy / max(b.w, 1e-9) - a.xy / max(a.w, 1e-9)) * uScreen * sign(e);
    dir = length(dir) > 1e-7 ? normalize(dir) : vec2(1., 0.);
    a.xy += vec2(-dir.y, dir.x) * aSide * (uWidth + 1.) / uScreen * a.w;
    vEdge = aSide;
    float d = sign(aParam) * pow(abs(aParam), 2.4) * .5;
    vTrail = d < 0. ? -d : 1. - d; // 0 right behind the body, 1 just ahead of it
    if (uHyper > .5) vTrail = aParam < 0. ? -d : .6 + d * .8;
    gl_Position = a;
    #include <logdepthbuf_vertex>
}`;

const fragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uOpacity, uWidth; varying float vTrail, vEdge;
void main() {
    #include <logdepthbuf_fragment>
    float half_ = (uWidth + 1.) * .5, px = abs(vEdge) * half_;
    float line = 1. - smoothstep(half_ - 1., half_, px);
    float fade = mix(1., .16, smoothstep(0., .85, vTrail));
    gl_FragColor = vec4(uColor * fade * uOpacity * line, 1.);
}`;

// The ellipse (or hyperbola) a body is on at this moment, drawn entirely on the graphics card
export class OrbitLine {
    constructor(color, width = 1.4) {
        this.mesh = new Mesh(strip, new ShaderMaterial({
            vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2,
            uniforms: {
                uA: { value: new Vector3() }, uB: { value: new Vector3() }, uAnomaly: { value: 0 }, uHyper: { value: 0 },
                uColor: { value: new Color(color) }, uOpacity: { value: 0.7 }, uWidth: { value: width }, uScreen: screen,
            },
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -2;
    }

    // a and b: half axes as scene vectors
    set(a, b, anomaly, position, hyperbolic = false) {
        const u = this.mesh.material.uniforms;
        u.uA.value.copy(a); u.uB.value.copy(b);
        u.uAnomaly.value = anomaly; u.uHyper.value = hyperbolic ? 1 : 0;
        this.mesh.position.copy(position);
    }

    setFromOrbit(orbit, position) {
        const { p, q, a, b, bound, anomaly } = orbit, A = (bound ? a : -Math.abs(a)) * UNITS, B = b * UNITS;
        const u = this.mesh.material.uniforms;
        u.uA.value.set(p[0] * A, p[2] * A, -p[1] * A);
        u.uB.value.set(q[0] * B, q[2] * B, -q[1] * B);
        u.uAnomaly.value = anomaly; u.uHyper.value = bound ? 0 : 1;
        this.mesh.position.copy(position);
    }

    set color(c) { this.mesh.material.uniforms.uColor.value.set(c); }
    set opacity(o) { this.mesh.material.uniforms.uOpacity.value = o; }
    dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); }
}
