import { TAU } from '../sim/constants.js';

// An angle that follows its real value as long as the eye can keep up. When time runs so fast that it would
// only flicker, it moves on at a calm pace, and glides back to the truth once time slows down again.
export class CalmAngle {
    constructor(limitPerSecond) { this.limit = limitPerSecond; this.value = null; this.last = 0; }

    update(target, change, dtReal) {
        if (this.value === null) { this.last = target; return (this.value = target); }
        const limit = this.limit * Math.min(dtReal, 0.05);
        let moved = target - this.last;
        moved -= Math.round(moved / TAU) * TAU;
        this.last = target;
        if (Math.abs(change) > limit) this.value += Math.sign(change) * limit;
        else {
            this.value += moved;
            let gap = target - this.value;
            gap -= Math.round(gap / TAU) * TAU;
            this.value += Math.abs(gap) < limit ? gap : Math.sign(gap) * limit;
        }
        return this.value;
    }

    // after a jump in time the old value means nothing
    snap() { this.value = null; }
}
