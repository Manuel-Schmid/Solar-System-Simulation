import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { NOISE } from './shaders/common.js';
import { blackbody, lights } from './lights.js';
import { KM, starScale } from './space.js';

const SPHERE = new SphereGeometry(1, 96, 48), QUAD = new PlaneGeometry(2, 2);

const surfaceShader = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vLocal, vN, vP;
void main() { vLocal = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vP = mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uHot; uniform vec3 uColor; varying vec3 vLocal, vN, vP;
${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    vec3 p = normalize(vLocal); float t = uTime * .035;
    float facing = clamp(dot(normalize(vN), normalize(-vP)), 1e-4, 1.);
    vec3 warp = vec3(fbm3(p * 4. + t), fbm3(p * 4. + 9. - t), fbm3(p * 4. + 21.)) - .5;
    float cells = fbm(p * 38. + warp * 3. + t * 2.2);                     // granulation
    float flow = fbm(p * 5. + warp * 3.5 - t);                             // large scale flows
    float web = pow(max(1. - abs(fbm3(p * 14. + warp * 4. + t) * 2.2 - 1.), 0.), 7.); // bright filaments
    float spots = smoothstep(.7, .78, fbm3(p * 4.2 + warp * 1.2 + 40. + t * .25)) * smoothstep(.75, .35, abs(p.y));
    float heat = .22 + cells * .75 + (flow - .5) * .85 + web * .3;
    heat *= 1. - spots * .78;
    float limb = mix(.42, 1., pow(facing, .55));
    vec3 deep = uColor * vec3(1., .42, .12), hot = mix(uColor, vec3(1., .9, .7), .4);
    vec3 c = mix(deep, hot, smoothstep(.45, 1.35, heat)) * heat * limb;
    c += uColor * vec3(1., .45, .2) * pow(1. - facing, 3.) * .5;
    gl_FragColor = vec4(c * 1.35 * uHot, 1.);
}`,
};

const coronaShader = {
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uSize; varying vec2 vP;
void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uTime, uRatio, uHot; uniform vec3 uColor; varying vec2 vP;
${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    float r = length(vP) / uRatio; // 1 = edge of the star
    float edge = 1. - smoothstep(.6, 1., length(vP)); if (edge <= 0.) discard;
    vec2 dir = vP / max(length(vP), 1e-4);
    float rays = fbm3(vec3(dir * 2.4, uTime * .03 + r * .12)) * .7 + fbm3(vec3(dir * 7., uTime * .05 - r * .2)) * .5;
    float h = max(r - .93, .0);
    float inner = exp(-h * 3.2) * 1.05, outer = (rays * rays) / (1. + h * h * 2.2) * .62;
    float glow = (inner + outer) * smoothstep(.8, 1.04, r);
    float halo = .05 / (.25 + r * r * .05);
    vec3 c = mix(uColor * vec3(1., .5, .22), uColor, exp(-h * 1.1)) * (glow + halo * .5) * edge;
    gl_FragColor = vec4(c * .62 * uHot, 1.);
}`,
};

export class StarView {
    constructor(data) {
        this.data = data;
        this.group = new Group();
        this.color = blackbody(data.temperature ?? 5772, new Color());
        // a little warmer than reality, a white sun looks wrong to most people
        const tint = this.color.clone().lerp(new Color(data.color ?? '#ffb35c'), 0.55);
        const shared = { uTime: lights.uTime, uColor: { value: tint }, uHot: { value: 1 } };
        this.surface = new Mesh(SPHERE, new ShaderMaterial({ ...surfaceShader, uniforms: shared }));
        this.corona = new Mesh(QUAD, new ShaderMaterial({
            ...coronaShader, uniforms: { ...shared, uSize: { value: 1 }, uRatio: { value: 0.2 } },
            transparent: true, depthWrite: false, blending: AdditiveBlending,
        }));
        this.corona.frustumCulled = false;
        this.corona.renderOrder = 1;
        this.group.add(this.surface, this.corona);
        this.pole = new Vector3(0, 1, 0);
        this.born = null;
    }

    update({ position, scale, grown = 1, camera, pixelSize }) {
        const grow = this.born === null ? 1 : Math.min(1, 0.02 + Math.max(0, lights.uTime.value - this.born) / 1.6);
        const r = this.radius = this.data.radius * KM * starScale(scale) * grown * (1 - (1 - grow) ** 3);
        this.group.position.copy(position);
        this.surface.scale.setScalar(Math.max(r, 1e-9));
        // far away the glow keeps a minimum size, like a star in a photo
        const size = Math.max(r * 7, pixelSize * 42);
        this.corona.material.uniforms.uSize.value = size;
        this.corona.material.uniforms.uRatio.value = r / size;
        this.surface.visible = r / pixelSize > 0.4;
        this.corona.material.depthTest = camera.position.distanceTo(position) > r * 1.01;
    }

    glare(x) { this.surface.material.uniforms.uHot.value = x; }
    setCasters() {}
    setDetail() {}
    dispose() { this.group.removeFromParent(); this.surface.material.dispose(); this.corona.material.dispose(); }
}
