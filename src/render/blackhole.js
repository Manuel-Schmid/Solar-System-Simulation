import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { OBLIQUITY } from '../sim/constants.js';
import { NOISE } from './shaders/common.js';
import { lights } from './lights.js';
import { KM, starScale } from './space.js';
import { blank, loadTexture } from './textures.js';

// Follows every light ray around the hole. In units of the event horizon radius.
const fragmentShader = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uRight, uUp, uForward; uniform float uSize, uTime, uOn; uniform sampler2D uSky; uniform vec2 uTilt; varying vec2 vP;
${NOISE}
vec3 sky(vec3 d) {
    vec3 e = vec3(d.x, -d.z, d.y), q = vec3(e.x, uTilt.x * e.y - uTilt.y * e.z, uTilt.y * e.y + uTilt.x * e.z);
    vec3 c = textureLod(uSky, vec2(.5 - atan(q.y, q.x) / PI2, .5 + asin(clamp(q.z, -1., 1.)) / PI), 0.).rgb;
    vec3 cell = floor(d * 190.); float h = hash31(cell);
    vec3 s = h > .9975 ? vec3(1., .95, .9) * exp(-dot(fract(d * 190.) - .5, fract(d * 190.) - .5) * 30.) * 1.6 : vec3(0.);
    return max(c - .012, 0.) * .34 * uOn + s;
}
vec4 disk(vec3 p, vec3 dir) {
    float r = length(p.xz); if (r < 2.4 || r > 9.) return vec4(0.);
    float speed = .9 / (r * sqrt(r)), a = atan(p.z, p.x);
    float t = uTime * 2.2;
    float n = 0., m = 0.;
    for (int i = 0; i < 2; i++) { // two phases, so that the swirl never winds up
        float ph = fract(t * .05 + float(i) * .5), w = 1. - abs(ph * 2. - 1.), ang = a - speed * ph * 90.;
        n += w * fbm3(vec3(cos(ang) * r * .9, sin(ang) * r * .9, r * 2.6 + float(i) * 7.)); m += w;
    }
    n = n / m;
    float heat = pow(2.6 / r, 1.5), edge = smoothstep(2.4, 2.9, r) * smoothstep(9., 5., r);
    vec3 v = normalize(vec3(-p.z, 0., p.x)); float doppler = pow(1. / max(1. + dot(v, dir) * .62 / sqrt(r * .5), .1), 3.);
    vec3 c = mix(vec3(1., .28, .06), vec3(1., .86, .66), clamp(heat * 1.1 * doppler * .6, 0., 1.));
    float d = smoothstep(.22, .75, n) * edge;
    return vec4(c * heat * doppler * 3.4 * d, clamp(d * 1.1, 0., .95));
}
void main() {
    #include <logdepthbuf_fragment>
    float edge = 1. - smoothstep(.72, 1., length(vP)); if (edge <= 0.) discard;
    vec3 on = (uRight * vP.x + uUp * vP.y) * uSize, p = uCam, d = normalize(on - uCam);
    // jump to the sphere around the hole where bending starts to matter
    float b = dot(p, d), c = dot(p, p) - uSize * uSize, h = b * b - c; if (c > 0.) { if (h < 0.) discard; p += d * (-b - sqrt(h)); }
    vec3 L = cross(p, d); float h2 = dot(L, L), alpha = 0.; vec3 col = vec3(0.); bool fell = false;
    for (int i = 0; i < 150; i++) {
        float r2 = dot(p, p), r = sqrt(r2); if (r < 1.) { fell = true; break; } if (r > uSize * 1.02 && dot(p, d) > 0.) break;
        float s = clamp(r * .11, .03, uSize * .08);
        d += -1.5 * h2 * p / (r2 * r2 * r) * s; vec3 q = p + d * s;
        if (p.y * q.y < 0. && alpha < .99) { vec3 x = mix(p, q, p.y / (p.y - q.y)); vec4 k = disk(x, normalize(d)); col += k.rgb * (1. - alpha); alpha += k.a * (1. - alpha); }
        p = q;
    }
    if (!fell) col += sky(normalize(d)) * (1. - alpha);
    gl_FragColor = vec4(col, edge);
}`;

const QUAD = new PlaneGeometry(2, 2); // shared by all black holes

export class BlackHoleView {
    constructor(data) {
        this.data = data;
        this.group = new Group();
        this.color = new Color(1, 0.7, 0.4);
        this.pole = new Vector3(0.12, 1, 0.08).normalize();
        this.mesh = new Mesh(QUAD, new ShaderMaterial({
            transparent: true, depthWrite: false, fragmentShader,
            vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uWorld; varying vec2 vP; void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uWorld; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
            uniforms: {
                uCam: { value: new Vector3() }, uRight: { value: new Vector3() }, uUp: { value: new Vector3() }, uForward: { value: new Vector3() },
                uSize: { value: 22 }, uWorld: { value: 1 }, uTime: lights.uTime, uSky: { value: blank() }, uTilt: { value: [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)] }, uOn: { value: 1 },
            },
        }));
        loadTexture('sky/milkyway.webp').then(t => { this.mesh.material.uniforms.uSky.value = t; }).catch(() => {});
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -1;
        this.group.add(this.mesh);
    }

    update({ position, scale, grown = 1, camera, pixelSize }) {
        const r = this.radius = this.data.radius * KM * starScale(scale) * grown;
        this.group.position.copy(position);
        const u = this.mesh.material.uniforms;
        u.uWorld.value = Math.max(r * 22, pixelSize * 12);
        u.uCam.value.copy(camera.position).sub(position).divideScalar(r);
        u.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
        u.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
        this.radius = r;
    }

    setCasters() {}
    setDetail() {}
    dispose() { this.group.removeFromParent(); this.mesh.material.dispose(); }
}
