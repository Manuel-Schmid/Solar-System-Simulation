import { J2000 } from './constants.js';

// simulation time t = days since J2000 (1 January 2000, 12:00)
const UNIX_EPOCH_JD = 2440587.5;

export const dateToDays = date => date.getTime() / 86400000 + UNIX_EPOCH_JD - J2000;
export const daysToDate = t => new Date(Math.round((t + J2000 - UNIX_EPOCH_JD) * 86400000));
export const jdToDays = jd => jd - J2000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(t) {
    const d = daysToDate(t);
    if (Number.isNaN(d.getTime())) return 'beyond the calendar';
    const year = d.getUTCFullYear();
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${year < 1 ? `${1 - year} BC` : year}`;
}

export function formatTime(t) {
    const d = daysToDate(t);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
