// shared pieces of GLSL

export const NOISE = /* glsl */`
float hash31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float fbm3(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 3; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

// up to 4 stars light the scene, up to 8 round bodies throw shadows
export const LIGHTS = /* glsl */`
#define MAX_STARS 4
#define MAX_CASTERS 8
uniform int uStarCount;
uniform vec4 uStars[MAX_STARS];      // position, radius
uniform vec3 uStarColors[MAX_STARS];
uniform vec4 uCasters[MAX_CASTERS];  // position, radius (0 = unused)
uniform float uAmbient;

// how much of the star is visible past a round body, with a soft edge that widens with distance
float casterShadow(vec3 p, vec3 star, float starRadius, vec4 caster) {
    if (caster.w <= 0.) return 1.;
    vec3 toStar = star - p; float starDist = length(toStar); vec3 l = toStar / starDist;
    vec3 c = caster.xyz - p; float along = dot(c, l);
    if (along <= 0. || along >= starDist) return 1.;
    float d = length(c - l * along);
    float soft = along * starRadius / starDist;
    float lit = smoothstep(caster.w - soft, caster.w + soft, d);
    return mix(1. - min(1., (caster.w * caster.w) / (soft * soft)), 1., lit);
}
float shadows(vec3 p, vec3 star, float starRadius) {
    float s = 1.;
    for (int i = 0; i < MAX_CASTERS; i++) s *= casterShadow(p, star, starRadius, uCasters[i]);
    return s;
}
`;
