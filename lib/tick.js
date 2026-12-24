'use strict';
// elin-sp 0.22.0

const PERIOD = 15.625;

function wrap(x) {
    x = ((x % PERIOD) + PERIOD) % PERIOD;
    return x > PERIOD / 2 ? x - PERIOD : x;
}

class ServerTick {
    constructor(opts = {}) {
        this.minSamples = opts.minSamples || 5;
        this.maxAge = opts.maxAge || 20000;
        this.reset();
    }

    reset() { this.phi = null; this.n = 0; this.last = -Infinity; this.off = 0; this.spread = 0; this.bad = 0; }

    add(t) {
        if (this.phi === null || t - this.last > this.maxAge) { this.phi = t; this.n = 1; this.last = t; this.off = 0; this.spread = 0; return null; }
        const r = wrap(t - this.phi);
        this.last = t;
        this.bad += 0.1 * ((Math.abs(r) > 4.5 ? 1 : 0) - this.bad);
        if (Math.abs(r) > 4.5) {
            if (++this.off >= 3) { this.phi = t; this.n = 1; this.off = 0; this.spread = 0; }
            return r;
        }
        this.off = 0;
        this.n++;
        this.phi += (this.n <= 4 ? 0.5 : 0.25) * r;
        this.spread += 0.15 * (Math.abs(r) - this.spread);
        return r;
    }

    ready(now) { return this.phi !== null && this.n >= this.minSamples && this.bad < 0.2 && now - this.last <= this.maxAge; }

    next(x) { return this.phi + Math.ceil((x - this.phi) / PERIOD - 1e-9) * PERIOD; }
}

module.exports = { ServerTick, PERIOD, wrap };
