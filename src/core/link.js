import { daysToDate, dateToDays } from '../sim/time.js';

// #date=2024-04-08T18:00Z&body=earth&d=0.5&yaw=1.2&pitch=0.2&speed=3
export function makeLink(app) {
    const { rig, selected, t, step } = app, p = new URLSearchParams();
    p.set('date', daysToDate(t).toISOString().slice(0, 16) + 'Z');
    p.set('body', selected.id);
    p.set('d', Number((rig.height + rig.radius()).toPrecision(4)));
    p.set('yaw', ((rig.yaw + (rig.sunLock ? rig.lockAngle() : 0)) % (Math.PI * 2)).toFixed(3));
    p.set('pitch', rig.pitch.toFixed(3));
    p.set('speed', step);
    return `${location.origin}${location.pathname}#${p}`;
}

export function readLink(hash = location.hash) {
    if (hash.length < 2) return null;
    const p = new URLSearchParams(hash.slice(1)), number = k => { const n = parseFloat(p.get(k)); return Number.isFinite(n) ? n : undefined; };
    const date = new Date(p.get('date') ?? NaN), speed = Math.round(number('speed') ?? 0), d = number('d');
    return {
        t: Number.isNaN(date.getTime()) ? undefined : dateToDays(date), id: p.get('body') ?? undefined, distance: d > 0 ? d : undefined,
        yaw: number('yaw'), pitch: number('pitch'), step: speed && Math.abs(speed) <= 12 ? speed : undefined,
    };
}
