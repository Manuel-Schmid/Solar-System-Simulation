import { h } from './dom.js';

// layers from the surface to the centre: name, outer edge (share of the radius), colour, what it is
export const INSIDE = {
    sun: [['Convection zone', 1, '#ff9d3b', 'Hot gas rises, cools and sinks again'], ['Radiation zone', 0.7, '#ffc25c', 'Light needs over 100 000 years to get through'], ['Core', 0.25, '#fff3cf', '15 million °C, hydrogen becomes helium']],
    mercury: [['Crust and mantle', 1, '#8f8479', 'Only 400 km of rock'], ['Core', 0.83, '#d98e4a', 'A giant ball of iron, partly liquid']],
    venus: [['Crust', 1, '#a9743f', 'Young, covered by lava'], ['Mantle', 0.99, '#c9562e', 'Hot rock that flows slowly'], ['Core', 0.53, '#f0b04f', 'Iron, probably liquid']],
    earth: [['Crust', 1, '#5a7f4e', '5 to 70 km thin'], ['Mantle', 0.994, '#c2492b', 'Solid rock that moves a few cm per year'], ['Outer core', 0.546, '#ef8b32', 'Liquid iron that makes the magnetic field'], ['Inner core', 0.192, '#ffe9a3', 'Solid iron, as hot as the surface of the Sun']],
    moon: [['Crust', 1, '#a8a8a8', 'About 40 km'], ['Mantle', 0.97, '#7d6a5d', 'Cold and stiff'], ['Core', 0.2, '#e0a050', 'Small, iron']],
    mars: [['Crust', 1, '#b7552f', 'Thick, with the largest volcanoes'], ['Mantle', 0.985, '#8c3a22', 'Once active, now almost still'], ['Core', 0.49, '#eda24d', 'Liquid iron and sulfur']],
    jupiter: [['Hydrogen gas', 1, '#d8b48a', 'There is no ground, it only gets denser'], ['Metallic hydrogen', 0.85, '#8a93b8', 'Squeezed until it conducts like metal'], ['Fuzzy core', 0.45, '#6b5a6e', 'Rock and ice, dissolved in hydrogen']],
    saturn: [['Hydrogen gas', 1, '#e3cd9f', 'Helium rains down through it'], ['Metallic hydrogen', 0.6, '#9aa0b8', 'Source of the magnetic field'], ['Fuzzy core', 0.4, '#75655f', 'Rock, ice and hydrogen without a clear edge']],
    uranus: [['Atmosphere', 1, '#9fe3e6', 'Hydrogen, helium, methane'], ['Icy mantle', 0.8, '#4f93b8', 'Hot, dense water and ammonia. Maybe it rains diamonds'], ['Core', 0.2, '#8a7468', 'Rock']],
    neptune: [['Atmosphere', 1, '#6e8dff', 'Hydrogen, helium, methane'], ['Icy mantle', 0.82, '#3457b0', 'Hot, dense water and ammonia'], ['Core', 0.25, '#8a7468', 'Rock, about as heavy as Earth']],
    europa: [['Ice shell', 1, '#e8dcc8', '15 to 25 km'], ['Ocean', 0.985, '#2f79c4', 'About 100 km deep, twice the water of Earth'], ['Rock', 0.93, '#8b6f5a', 'Kept warm by the tides'], ['Core', 0.4, '#d9964f', 'Iron']],
    enceladus: [['Ice shell', 1, '#eef5fb', 'Cracked at the south pole'], ['Ocean', 0.9, '#2f79c4', 'Salt water, feeds the geysers'], ['Porous rock', 0.74, '#8b7562', 'Soaked with hot water']],
    titan: [['Ice crust', 1, '#d9a45b', 'With lakes of methane on top'], ['Ocean', 0.97, '#2f79c4', 'Water and ammonia'], ['Ice under pressure', 0.83, '#a8c4d8', 'Ice that is heavier than water'], ['Rock', 0.8, '#80695a', 'Wet rock']],
    ganymede: [['Ice shell', 1, '#c6bcae', 'About 150 km'], ['Ocean', 0.94, '#2f79c4', 'Salt water between two layers of ice'], ['Ice and rock', 0.85, '#8e7c6c', ''], ['Core', 0.26, '#e09a50', 'Liquid iron, makes a magnetic field']],
    io: [['Crust', 1, '#e2cf5f', 'Sulfur and lava'], ['Magma ocean', 0.98, '#e8541f', 'Molten by the tides of Jupiter'], ['Mantle', 0.95, '#a33c1e', ''], ['Core', 0.5, '#e0a050', 'Iron']],
    pluto: [['Nitrogen ice', 1, '#e6d3bd', 'Moves like a glacier'], ['Water ice', 0.99, '#a9bccb', ''], ['Ocean', 0.8, '#2f79c4', 'Perhaps still liquid'], ['Rock', 0.72, '#7c675a', '']],
};

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

// a planet cut in half, with a list that lights up the layers
export function crossSection(layers) {
    const R = 100, picture = svg('svg', { viewBox: '-4 -104 208 108', role: 'img', 'aria-label': 'Cut through the inside' });
    const rings = layers.map(([, edge, color]) => { const r = Math.max(edge * R, 2), p = svg('path', { d: `M ${100 - r} 0 A ${r} ${r} 0 0 1 ${100 + r} 0 Z`, fill: color }); picture.append(p); return p; });
    const light = on => rings.forEach((r, i) => { r.style.opacity = on === null || i === on ? 1 : 0.28; });
    const list = layers.map(([name, , color, text], i) => h('li', { onpointerenter: () => light(i), onpointerleave: () => light(null) }, h('i', { style: { '--c': color } }), h('div', {}, h('strong', {}, name), text && h('span', {}, text))));
    rings.forEach((r, i) => { r.addEventListener('pointerenter', () => { light(i); list[i].classList.add('on'); }); r.addEventListener('pointerleave', () => { light(null); list[i].classList.remove('on'); }); });
    return h('div.inside', {}, picture, h('ul', {}, ...list));
}
