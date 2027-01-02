import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), cache = new Map();

// models are only fetched when something wants to show them. the scene is centred, size is its longest side
export function loadModel(name) {
    if (!cache.has(name)) {
        cache.set(name, loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then(({ scene }) => {
            const box = new Box3().setFromObject(scene), size = box.getSize(new Vector3()), center = box.getCenter(new Vector3());
            return { scene, size: Math.max(size.x, size.y, size.z), box, center };
        }));
        cache.get(name).catch(() => cache.delete(name));
    }
    return cache.get(name);
}
