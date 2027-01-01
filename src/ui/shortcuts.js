import { emit } from '../core/events.js';
import { set, settings, toggle } from '../core/store.js';

export const SHORTCUTS = [
    ['Look', [['0 - 9', 'Sun, planets, Pluto'], ['Alt 1 - 9', 'planet from above'], ['C', 'Sun'], ['J', 'James Webb telescope'], ['Y', 'land on the body'], ['X', 'whole system'], ['E', 'follow or release'], ['Shift', 'keep the Sun in the back'], ['/', 'search'], ['H', 'hide the interface']]],
    ['Time', [['Space', 'pause'], ['← →', 'slower, faster'], ['Backspace', 'turn time around']]],
    ['Show', [['O', 'orbits'], ['I', 'names'], ['V', 'forces'], ['T', 'trails'], ['G', 'gravity grid'], ['K', 'constellations, grid'], ['L', 'real light'], ['Q', 'quality'], ['U', 'unit of distance']]],
    ['Change the selected body', [['S F', 'slower, faster'], ['N M', 'half, double mass'], ['.', 'turn into a star'], ['Ctrl Z', 'undo'], ['P', 'repair everything']]],
    ['Spaceship', [['Enter', 'get in or out'], ['W S', 'thrust'], ['A D', 'roll'], ['Mouse', 'steer'], ['Shift', 'boost'], ['Q', 'fire'], ['Space', 'brake'], ['R', 'autopilot'], ['J', 'jump to the target'], ['B', 'cockpit'], ['F', 'scan'], ['Tab', 'next target']]],
];

const ORDER = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

// the keys of the first version still do what they did
export function listen(app) {
    const { ui } = app;
    // Shift alone locks the camera to the Sun. as part of another key (? and / need it on many keyboards)
    // or while dragging it means something else
    let shift = false;
    addEventListener('keyup', e => {
        if (e.key !== 'Shift' || !shift) return;
        shift = false;
        if (app.mode || app.tour || app.selected.type === 'star') return;
        app.setSunLock(!app.rig.sunLock);
        emit('toast', app.rig.sunLock ? 'Camera keeps its angle to the Sun' : 'Camera is free');
    });
    addEventListener('pointerdown', () => { shift = false; });
    addEventListener('blur', () => { shift = false; });
    addEventListener('keydown', e => {
        shift = e.key === 'Shift' && !e.repeat;
        if (e.target.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select')) return;
        const key = e.key.toLowerCase();
        if (key === 'escape') return app.escape();
        if (app.mode?.key?.(e)) { e.preventDefault(); return; }
        if (e.ctrlKey || e.metaKey) {
            if (key === 'z' && !app.mode) { e.preventDefault(); app.undo(); }
            if (key === 'k') { e.preventDefault(); ui.search.open(); }
            return;
        }
        const body = app.selected?.body, say = text => emit('toast', text);
        const flip = (name, label) => { toggle(name); say(`${label} ${settings[name] ? 'on' : 'off'}`); };
        const onControl = e.target.closest?.('button, a, input');
        if (/^[0-9]$/.test(key) || (e.altKey && /^Digit[0-9]$/.test(e.code))) {
            const id = ORDER[+(e.code.startsWith('Digit') ? e.code.slice(5) : key)];
            e.preventDefault();
            return void app.select(id, e.altKey ? { pitch: 1.5, distance: (app.stage.target(id)?.radius() ?? 1) * 16 } : {});
        }
        // nothing may change while another picture covers it
        if (app.mode && ['s', 'f', 'n', 'm', '.', 'p', 'e'].includes(key)) return;
        switch (key) {
            case ' ': if (onControl && e.target.tagName !== 'INPUT') e.target.blur(); e.preventDefault(); app.setPaused(!app.paused); break;
            case 'arrowleft': if (e.target.type === 'range') return; app.changeStep(-1); break;
            case 'arrowright': if (e.target.type === 'range') return; app.changeStep(1); break;
            case 'backspace': app.setStep(-app.step); break;
            case 'enter': if (onControl) return; app.toggleShip(); break;
            case '/': e.preventDefault(); ui.search.open(); break;
            case '?': ui.toggleDrawer('help'); break;
            case 'y': app.land(); break;
            case 'h': document.body.classList.toggle('bare'); break;
            case 'c': app.select('sun'); break;
            case 'j': app.select('jwst'); break;
            case 'x': app.showTop(); break;
            case 'e': app.rig.cancel(); app.setFollow(!app.follow); break;
            case 'o': flip('orbits', 'Orbits'); break;
            case 'i': flip('labels', 'Names'); break;
            case 'v': flip('vectors', 'Forces'); break;
            case 't': flip('trails', 'Trails'); break;
            case 'g': flip('grid', 'Gravity grid'); break;
            case 'l': flip('realisticLight', 'Real light'); break;
            case 'k': { const next = !settings.constellations && !settings.skyGrid ? [1, 0] : settings.constellations && !settings.skyGrid ? [1, 1] : [0, 0]; set('constellations', !!next[0]); set('skyGrid', !!next[1]); break; }
            case 'q': { const q = ['auto', 'low', 'medium', 'high', 'ultra'], n = q[(q.indexOf(settings.quality) + 1) % q.length]; set('quality', n); say(`Quality: ${n}`); break; }
            case 'u': { const u = ['km', 'au', 'light']; set('unit', u[(u.indexOf(settings.unit) + 1) % 3]); break; }
            case 's': case 'f': if (body) { app.remember(); app.scaleVelocity(body.id, key === 's' ? 0.8 : 1.2); say(`${body.name} ${key === 's' ? 'slower' : 'faster'}`); } break;
            case 'n': case 'm': if (body) { app.remember(); app.setMass(body.id, body.mass * (key === 'm' ? 2 : 0.5)); say(`${body.name}: ${key === 'm' ? 'double' : 'half'} the mass`); } break;
            case '.': if (body && body.type !== 'star') app.ignite(body.id); break;
            case 'p': app.goTo(app.t); break;
            case '§': case '°': app.toggleGorilla(); break;
            default: return;
        }
    });
}
