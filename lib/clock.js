'use strict';
// elin-sp 0.22.0

const GUARD_MAX = 20;
const GUARD_MIN = 1;
const GUARD_PAD = 1.5;
const STALL = 25;
const LATE_WINDOW = 48;

class Timer {
    constructor(due, fn, seq) {
        this.due = due;
        this.fn = fn;
        this.seq = seq;
        this.active = true;
    }
}

class BaseClock {
    constructor() {
        this._timers = [];
        this._seq = 0;
    }

    at(due, fn) {
        if (typeof fn !== 'function') throw new TypeError('clock.at: fn must be a function');
        if (!(due === due)) throw new TypeError('clock.at: due is NaN');
        const t = new Timer(due, fn, this._seq++);
        const a = this._timers;
        let i = a.length;
        while (i > 0 && (a[i - 1].due > t.due)) i--;
        a.splice(i, 0, t);
        this._changed();
        return t;
    }

    after(delay, fn) {
        return this.at(this.now() + (delay > 0 ? delay : 0), fn);
    }

    cancel(t) {
        if (!t || !t.active) return false;
        t.active = false;
        const i = this._timers.indexOf(t);
        if (i !== -1) this._timers.splice(i, 1);
        this._changed();
        return true;
    }

    cancelAll() {
        for (const t of this._timers) t.active = false;
        this._timers.length = 0;
        this._changed();
    }

    get pending() { return this._timers.length; }

    _runDue(now) {
        const a = this._timers;
        let ran = 0;
        while (a.length && a[0].due <= now) {
            const t = a.shift();
            if (!t.active) continue;
            t.active = false;
            ran++;
            try { t.fn(); } catch (e) { this._onError(e); }
        }
        return ran;
    }

    _onError(e) {
        if (this.onError) this.onError(e); else throw e;
    }

    _changed() {}
}

class RealClock extends BaseClock {
    constructor(opts = {}) {
        super();
        this.precise = opts.precise !== false;
        this.guard = this.precise ? (opts.guard || 17) : 0;
        this._late = [];
        this._coarse = null;
        this._coarseDue = Infinity;
        this._polling = false;
        this._immediate = null;
        this._origin = process.hrtime.bigint();
        this._lastPoll = 0;
        this._inPoll = false;
        this._poll = this._poll.bind(this);
        this._wake = this._wake.bind(this);
    }

    now() {
        return Number(process.hrtime.bigint() - this._origin) / 1e6;
    }

    setPrecise(on) {
        this.precise = !!on;
        if (!this.precise) this.guard = 0;
        else if (this.guard < GUARD_MIN) this.guard = 17;
        this._changed();
    }

    _changed() {
        const a = this._timers;
        if (!a.length) {
            if (this._coarse !== null) { clearTimeout(this._coarse); this._coarse = null; this._coarseDue = Infinity; }
            return;
        }
        if (this._polling) {
            if (this._inPoll || this.now() - this._lastPoll < STALL) return;
            this._revive();
        }
        const now = this.now();
        const wakeAt = a[0].due - this.guard;
        if (wakeAt <= now) { this._startPoll(true); return; }
        if (this._coarse !== null) {
            if (this._coarseDue <= wakeAt) return;
            clearTimeout(this._coarse);
        }
        this._coarseDue = wakeAt;
        this._coarse = setTimeout(this._wake, wakeAt - now);
    }

    _wake() {
        const now = this.now();
        const late = now - this._coarseDue;
        this._coarse = null;
        this._coarseDue = Infinity;
        if (this.precise && late >= 0) {
            const l = this._late;
            l.push(late);
            if (l.length > LATE_WINDOW) l.shift();
            let worst = 0;
            for (let i = 0; i < l.length; i++) if (l[i] > worst) worst = l[i];
            let g = worst + GUARD_PAD;
            if (l.length < LATE_WINDOW && g < this.guard) g = this.guard;
            this.guard = g < GUARD_MIN ? GUARD_MIN : (g > GUARD_MAX ? GUARD_MAX : g);
        }
        this._startPoll();
    }

    _startPoll(later) {
        if (this._polling) return;
        this._polling = true;
        this._lastPoll = this.now();
        if (later) this._immediate = setImmediate(this._poll); else this._poll();
    }

    _revive() {
        if (this._immediate !== null) { clearImmediate(this._immediate); this._immediate = null; }
        this._polling = false;
    }

    kick() {
        if (this._inPoll || !this._timers.length) return;
        const now = this.now();
        if (this._polling ? now - this._lastPoll >= STALL : this._timers[0].due + STALL <= now) {
            if (this._polling) this._revive();
            if (this._coarse !== null) { clearTimeout(this._coarse); this._coarse = null; this._coarseDue = Infinity; }
            this._startPoll(true);
        }
    }

    _poll() {
        this._immediate = null;
        this._inPoll = true;
        try { this._pollOnce(); }
        catch (e) {
            this._polling = false;
            this._inPoll = false;
            try { if (this.onError) this.onError(e); } catch (e2) {}
            if (this._timers.length) this._immediate = (this._polling = true, setImmediate(this._poll));
            return;
        }
        this._inPoll = false;
    }

    _pollOnce() {
        const a = this._timers;
        const now = this.now();
        this._lastPoll = now;
        if (a.length && a[0].due <= now) {
            this._runDue(now);
        }
        if (!a.length) { this._polling = false; return; }
        if (a[0].due - this.guard <= this.now()) {
            this._immediate = setImmediate(this._poll);
        } else {
            this._polling = false;
            this._inPoll = false;
            this._changed();
        }
    }

    destroy() {
        this.cancelAll();
        if (this._immediate !== null) { clearImmediate(this._immediate); this._immediate = null; }
        if (this._coarse !== null) { clearTimeout(this._coarse); this._coarse = null; }
        this._polling = false;
    }
}

module.exports = { RealClock };
