import { LIGHTS, NOISE } from './common.js';

export const planetVertex = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vNormalW, vPosW, vLocal;
void main() {
    vUv = uv; vLocal = position;
    vNormalW = normalize(mat3(uNormalToWorld) * normal);
    vec4 w = modelMatrix * vec4(position, 1.); vPosW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
}`.replace('varying vec2 vUv;', 'uniform mat4 uNormalToWorld; varying vec2 vUv;');

export const planetFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap; uniform vec3 uTint; uniform vec3 uPole; uniform float uTime, uRelief, uMapTexel, uNear, uGround; uniform vec3 uSkyLight; uniform float uHaze; uniform vec4 uImpacts[4]; uniform float uImpactAge[4];
varying vec2 vUv; varying vec3 vNormalW, vPosW, vLocal;
${LIGHTS}
${NOISE}
#ifdef USE_NORMAL
uniform sampler2D uNormalMap;
#endif
#ifdef USE_HEAT
uniform float uHeat;
#endif
#ifdef USE_NIGHT
uniform sampler2D uNight;
#endif
#ifdef USE_CLOUDS
uniform sampler2D uClouds; uniform float uCloudShift;
#endif
#ifdef USE_OCEAN
uniform sampler2D uOcean;
#endif
#ifdef USE_RING
uniform sampler2D uRing; uniform vec3 uCenter; uniform vec4 uRingShape; // inner, outer, opacity
float ringShadow(vec3 p, vec3 l) {
    float d = dot(l, uPole); if (abs(d) < 1e-4) return 1.;
    float t = dot(uCenter - p, uPole) / d; if (t <= 0.) return 1.;
    float r = length(p + l * t - uCenter), x = (r - uRingShape.x) / (uRingShape.y - uRingShape.x);
    if (x < 0. || x > 1.) return 1.;
    return 1. - textureLod(uRing, vec2(x, .5), 2.).a * uRingShape.z * .85;
}
#endif
#ifdef USE_BANDS
uniform float uBands;
// two drifting copies of the texture fade into each other, so the bands flow without ever tearing
vec3 flowing(vec2 uv) {
    float lat = (uv.y - .5) * PI;
    vec2 flow = vec2(sin(lat * 14.) * .010 + sin(lat * 31.) * .004, 0.);
    vec3 q = vec3(cos(uv.x * PI2), sin(uv.x * PI2), uv.y * 9.) * 3.;
    flow += (vec2(noise3(q * 2.), noise3(q * 2. + 31.)) - .5) * vec2(.006, .004);
    float a = fract(uTime * .018), b = fract(uTime * .018 + .5);
    vec3 ca = texture2D(uMap, uv + flow * (a - .5) * uBands).rgb, cb = texture2D(uMap, uv + flow * (b - .5) * uBands).rgb;
    return mix(ca, cb, abs(a * 2. - 1.));
}
#endif
float grit(vec3 p) { return noise3(p) * .6 + noise3(p * 2.7) * .35; }
float luma(vec2 uv) { return dot(texture2D(uMap, uv).rgb, vec3(.33)); }

void main() {
    #include <logdepthbuf_fragment>
    vec3 N = normalize(vNormalW), V = normalize(cameraPosition - vPosW);
    vec3 east = normalize(cross(uPole, N) + vec3(1e-5, 2e-5, 1e-5)), north = cross(N, east);

    #ifdef USE_BANDS
    vec3 albedo = flowing(vUv);
    #else
    vec3 albedo = texture2D(uMap, vUv).rgb;
    #endif

    float land = 1.;
    #ifdef USE_OCEAN
    land = 1. - texture2D(uOcean, vUv).r;
    #endif

    vec3 bumped = N;
    #ifdef USE_NORMAL
    vec3 nm = texture2D(uNormalMap, vUv).xyz * 2. - 1.;
    bumped = normalize(N * nm.z + (east * nm.x + north * nm.y) * uRelief * 1.6);
    #else
    if (uRelief > 0.) {
        // bright ridges, dark pits: the surface map doubles as height
        float e = uMapTexel, s = uRelief * 2.2 * land;
        bumped = normalize(N - east * (luma(vUv + vec2(e, 0.)) - luma(vUv - vec2(e, 0.))) * s - north * (luma(vUv + vec2(0., e)) - luma(vUv - vec2(0., e))) * s);
    }
    #endif
    // fine grain when you come close, where the texture runs out of detail
    if (uNear > 0. && uRelief > 0. && uGround <= 0.) {
        vec3 q = normalize(vLocal) * 420.;
        float g = fbm3(q) + .5 * fbm3(q * 5.3);
        albedo *= mix(1., .55 + g * .62, uNear * land * .8);
        vec3 d = vec3(noise3(q * 2.) - noise3(q * 2. + vec3(.35, 0., 0.)), noise3(q * 2.) - noise3(q * 2. + vec3(0., .35, 0.)), 0.);
        bumped = normalize(bumped + (east * d.x + north * d.y) * uNear * land * .7);
    }

    // standing on it: sand, stones and cracks down to the size of a step
    if (uGround > 0. && uRelief > 0.) {
        vec3 q = normalize(vLocal) * 2600.; float far = clamp(1. - length(cameraPosition - vPosW) * uGround, 0., 1.);
        float a = fbm3(q) * 1.1, b = noise3(q * 7.) * .6 + noise3(q * 15.) * .4, s = smoothstep(.62, .7, noise3(q * 3.1)) * smoothstep(.45, .6, noise3(q * .7));
        albedo *= .62 + a * .5 + (b - .45) * .55 * far; albedo = mix(albedo, albedo * .55 + .03, s * far * .7);
        if (far > .02) {
        float e = .22; vec3 d = vec3(grit(q * 4. + vec3(e, 0., 0.)), grit(q * 4. + vec3(0., e, 0.)), grit(q * 4. + vec3(0., 0., e))) - grit(q * 4.);
            bumped = normalize(bumped - (d - N * dot(d, N)) * 2.6 * far * mix(.35, 1., land));
        }
    }

    vec3 cloudLit = vec3(0.); float cloud = 0.;
    #ifdef USE_CLOUDS
    vec2 cuv = vUv + vec2(uCloudShift, 0.);
    cloud = smoothstep(.06, .85, texture2D(uClouds, cuv).r) * (uGround > 0. ? 0. : 1.);
    #endif

    vec3 color = vec3(0.), glow = vec3(0.); float day = 0.;
    for (int i = 0; i < uStarCount; i++) {
        vec3 toStar = uStars[i].xyz - vPosW; vec3 L = normalize(toStar);
        float raw = dot(N, L);
        float visible = shadows(vPosW + N * 1e-5, uStars[i].xyz, uStars[i].w);
        #ifdef USE_RING
        visible *= ringShadow(vPosW, L);
        #endif
        vec3 light = uStarColors[i] * visible;
        #ifdef USE_ATMOSPHERE
        float ndl = mix(max(dot(bumped, L), 0.), max(raw, 0.), .25) * smoothstep(-.06, .12, raw);
        light *= mix(vec3(1., .48, .24), vec3(1.), smoothstep(-.02, .32, raw)); // low sun is red
        #else
        float ndl = max(dot(bumped, L), 0.) * smoothstep(-.02, .06, raw);
        #endif
        day = max(day, smoothstep(-.12, .12, raw) * mix(.0, 1., visible));
        float under = 1.;
        #ifdef USE_CLOUDS
        // the cloud layer throws its shadow a little away from the star
        vec2 off = vec2(dot(L, east), dot(L, north)) * .0022;
        under = 1. - .55 * smoothstep(.1, .9, texture2D(uClouds, cuv + off).r);
        cloudLit += light * (smoothstep(-.08, .5, raw) * .8);
        #endif
        color += albedo * light * ndl * under;
        #ifdef USE_OCEAN
        vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.), water = 1. - land;
        float fres = .02 + .98 * pow(clamp(1. - dot(H, V), 0., 1.), 5.);
        color += light * water * under * smoothstep(0., .1, raw) * (pow(nh, 220.) * .7 + pow(nh, 30.) * .13) * (fres * 6. + .6);
        #endif
    }
    #ifdef USE_CLOUDS
    color = mix(color, cloudLit, cloud * .92);
    #endif
    #ifdef USE_NIGHT
    vec3 city = texture2D(uNight, vUv).rgb; city = pow(max(city, 0.), vec3(1.5)) * vec3(1.35, 1., .62);
    if (uGround <= 0.) glow += city * (1. - day) * (1. - cloud * .8) * 1.7;
    #endif
    #if defined(USE_CLOUDS) || defined(USE_BANDS)
    // thunderstorms on the night side
    if (uGround <= 0. && day < 1.) {
        vec3 q = normalize(vLocal) * 15., cell = floor(q); float beat = floor(uTime * 7.);
        if (hash31(cell + 3.) > .93 && hash31(cell + mod(beat, 311.) * 1.7) > .95) {
            float d = length(fract(q) - .5 + (vec3(noise3(q * 5.), noise3(q * 5. + 9.), noise3(q * 5. + 21.)) - .5) * .7);
            glow += vec3(.62, .74, 1.) * exp(-d * d * 11.) * smoothstep(.2, .8, fbm3(q * 8.)) * (1. - day) * .5;
        }
    }
    #endif
    // craters of fresh impacts: a melted sea that cools down and leaves a dark scar
    for (int i = 0; i < 4; i++) {
        if (uImpacts[i].w <= 0.) continue;
        vec3 q = normalize(vLocal); float d = distance(q, uImpacts[i].xyz) / uImpacts[i].w, rough = fbm3(q * 9.) - .5;
        float pool = smoothstep(1., .55, d + rough * .5), cracks = pow(max(1. - abs(fbm3(q * 13. + 4.) * 2.2 - 1.), 0.), 6.) * smoothstep(2.6, .7, d + rough);
        float age = uImpactAge[i], heat = exp(-age * .055), front = (d - age * 1.1) * 3.5, wave = exp(-front * front) * exp(-age * .8);
        color *= 1. - .82 * max(pool, cracks * .8);
        glow += mix(vec3(.55, .02, .0), vec3(1.25, .36, .04), smoothstep(.25, .8, fbm3(q * 20. + uTime * .05) * (.5 + heat * .7))) * (pool * .95 + cracks * 1.1) * heat + vec3(1., .6, .3) * wave * 1.6;
    }
    #ifdef USE_HEAT
    // a young moon: an ocean of magma, then plates of dark crust with glowing cracks between them
    if (uHeat > .004) {
        vec3 q = normalize(vLocal); float n = fbm3(q * 4. + uTime * .012), open = smoothstep(1.02 - uHeat * .8, 1.2 - uHeat * .8, n * 1.15);
        float seam = max(1. - abs(fbm3(q * 7. + 5.) * 2.3 - 1.), 0.); seam *= seam; seam *= seam; seam *= seam;
        float hot = max(open, seam * smoothstep(0., .25, uHeat));
        color *= 1. - .75 * smoothstep(0., .5, uHeat);
        glow += mix(vec3(.5, .03, .0), vec3(1.5, .5, .07), smoothstep(.2, .7, fbm3(q * 11. - uTime * .02) * (.55 + uHeat * .6))) * hot * smoothstep(0., .3, uHeat) + vec3(.09, .008, .0) * uHeat;
    }
    #endif
    color = color * uTint + (albedo * uTint + cloud * .5) * uAmbient + glow;
    if (uGround > 0.) {
        color += albedo * uTint * uSkyLight * (.6 + .4 * dot(bumped, normalize(vPosW - (vPosW - N)))); // light from the sky or the planet above
        color = mix(color, uSkyLight * 1.15, uHaze * (1. - exp(-length(cameraPosition - vPosW) * uGround * .2)));
    }
    gl_FragColor = vec4(color, 1.);
}`;

// clouds seen from below
export const cloudFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uClouds; uniform float uCloudShift, uTime; varying vec2 vUv; varying vec3 vNormalW, vPosW, vLocal;
${LIGHTS}
${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    vec3 N = normalize(vNormalW), q = normalize(vLocal) * 300. + vec3(uTime * .004, 0., 0.);
    float soft = texture2D(uClouds, vUv + vec2(uCloudShift, 0.)).r, puff = fbm(q + fbm3(q * 2.) * 1.2);
    float a = smoothstep(.42, .78, puff + soft * .42 - .08);
    vec3 c = vec3(.01);
    for (int i = 0; i < uStarCount; i++) { vec3 L = normalize(uStars[i].xyz - vPosW); float h = dot(N, L); float thin = 1. - smoothstep(.5, 1., puff + soft * .2);
        vec3 day = mix(vec3(1., .42, .2), vec3(1.), smoothstep(.0, .3, h)) * smoothstep(-.12, .12, h);
        c += uStarColors[i] * day * (.5 + .5 * thin + .5 * pow(max(dot(normalize(vPosW - cameraPosition), L), 0.), 12.)); }
    float far = 1. - smoothstep(.1, .22, acos(clamp(dot(normalize(cameraPosition - (vPosW - N * length(vPosW))), N), -1., 1.)));
    gl_FragColor = vec4(c * .85, a * .9 * far);
}`;

export const atmosphereVertex = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vLocal;
void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
}`;

// single scattering in the space of the unit sphere: radius 1 is the ground, uTop the edge of the air
export const atmosphereFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uColor; uniform float uTop, uDensity, uAmbient;
uniform int uCount; uniform vec3 uSun[4]; uniform vec3 uSunColor[4]; uniform float uSunVisible[4];
varying vec3 vLocal;
vec2 sphere(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
float density(float h) { return exp(-max(h, 0.) / ((uTop - 1.) * .22)); }
float airTo(vec3 p, vec3 l) {
    float end = sphere(p, l, uTop).y, s = end / 4., sum = 0.;
    for (int i = 0; i < 4; i++) sum += density(length(p + l * s * (float(i) + .5)) - 1.);
    return sum * s;
}
void main() {
    #include <logdepthbuf_fragment>
    vec3 d = normalize(vLocal - uCam);
    vec2 air = sphere(uCam, d, uTop), ground = sphere(uCam, d, 1.);
    float from = max(air.x, 0.), to = air.y; bool hit = ground.x > 0. && ground.x < 1e8; if (hit) to = ground.x;
    if (to <= from) discard;
    vec3 beta = uColor * uColor * uDensity * .2 / ((uTop - 1.) * .22);
    vec3 mie = vec3(uDensity * .018 / ((uTop - 1.) * .22));
    const int STEPS = 12; float s = (to - from) / float(STEPS), depth = 0.; vec3 sum = vec3(0.), hazeSum = vec3(0.);
    vec3 total = vec3(0.);
    for (int k = 0; k < uCount; k++) {
        vec3 l = uSun[k]; float mu = dot(d, l); depth = 0.; sum = vec3(0.);
        float ray = .75 * (1. + mu * mu), g = .76, hg = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5) * .25;
        for (int i = 0; i < STEPS; i++) {
            vec3 p = uCam + d * (from + s * (float(i) + .5));
            float rho = density(length(p) - 1.) * s; depth += rho;
            vec2 block = sphere(p, l, .985);
            float soft = length(p - l * dot(p, l));
            float lit = dot(p, l) > 0. ? 1. : smoothstep(.965, 1.02, soft);
            sum += exp(-(beta + mie) * (depth + airTo(p, l))) * rho * lit;
        }
        total += sum * (beta * ray + mie * hg) * uSunColor[k] * uSunVisible[k];
    }
    float through = exp(-dot(beta + mie, vec3(.333)) * depth);
    gl_FragColor = vec4(total * 1.25 + beta * depth * uAmbient * .3, (1. - through) * (hit ? .55 : .35));
}`;

export const ringVertex = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vPosW; varying vec2 vPlane;
void main() {
    vPlane = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vPosW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
}`;

export const ringFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap; uniform vec3 uCenter, uPole, uTint; uniform vec4 uShape; uniform float uPlanetRadius, uNear;
varying vec3 vPosW; varying vec2 vPlane;
${LIGHTS}
${NOISE}
void main() {
    #include <logdepthbuf_fragment>
    float r = length(vPlane), x = (r - uShape.x) / (uShape.y - uShape.x);
    if (x < 0. || x > 1.) discard;
    vec4 tex = texture2D(uMap, vec2(x, .5));
    float fine = .82 + .36 * hash31(vec3(floor(x * 1400.), 3., 7.));
    float grain = mix(1., .35 + 1.3 * noise3(vec3(vPlane * 900., 0.)), uNear);
    vec3 V = normalize(cameraPosition - vPosW); float side = dot(V, uPole);
    vec3 light = vec3(0.);
    for (int i = 0; i < uStarCount; i++) {
        vec3 L = normalize(uStars[i].xyz - vPosW); float up = dot(L, uPole);
        float shade = casterShadow(vPosW, uStars[i].xyz, uStars[i].w * 1.5, vec4(uCenter, uPlanetRadius)) * shadows(vPosW, uStars[i].xyz, uStars[i].w);
        float same = smoothstep(-.02, .02, up * side);
        float through = (1. - tex.a * .75) * (.5 + 2.2 * pow(max(dot(-V, L), 0.), 6.)); // light that shines through from behind
        light += uStarColors[i] * shade * mix(through, 1., same) * (.55 + .45 * smoothstep(0., .25, abs(up)));
    }
    gl_FragColor = vec4(tex.rgb * uTint * fine * grain * (light * .95 + uAmbient), tex.a * uShape.z * mix(1., smoothstep(.1, .6, grain), uNear));
}`;
