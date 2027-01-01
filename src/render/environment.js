import { BackSide, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Color } from 'three';

// soft reflections for metal: dark space, a bright patch for the sun and a bluish glow from below
export function makeEnvironment(renderer) {
    const scene = new Scene();
    scene.add(new Mesh(new SphereGeometry(10, 32, 16), new ShaderMaterial({
        side: BackSide, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec3 vD; void main() { vec3 d = normalize(vD); float up = d.y * .5 + .5; vec3 c = mix(vec3(.05, .07, .12), vec3(.22, .25, .32), smoothstep(.2, .9, up)); c += vec3(.5, .52, .6) * pow(max(dot(d, normalize(vec3(.5, .8, .3))), 0.), 6.); c += vec3(.3, .32, .4) * smoothstep(.1, 0., abs(d.y - .12)) * .5; gl_FragColor = vec4(c, 1.); }',
    })));
    const lamp = new Mesh(new SphereGeometry(1.4, 16, 8), new MeshBasicMaterial({ color: new Color(9, 8.6, 8) }));
    lamp.position.set(5, 6, 3);
    scene.add(lamp);
    const pmrem = new PMREMGenerator(renderer), texture = pmrem.fromScene(scene, 0.03).texture;
    pmrem.dispose();
    return texture;
}
