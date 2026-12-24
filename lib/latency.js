'use strict';
// elin-sp 0.22.0

class LatencyEstimator {
    constructor(opts = {}) {
        this.window = opts.window || 40;
        this.minSamples = opts.minSamples || 3;
        this.maxSample = opts.maxSample || 1000;
        this.samples = [];
        this._dirty = true;
        this._rtt = 0;
        this._min = 0;
        this._jitter = 0;
        this._p90 = 0;
    }

    add(ms) {
        if (!(ms >= 0) || ms > this.maxSample) return false;
        if (this.samples.length >= this.minSamples) {
            this._compute();
            if (ms > this._p90 * 3 + 50) return false;
        }
        this.samples.push(ms);
        if (this.samples.length > this.window) this.samples.shift();
        this._dirty = true;
        return true;
    }

    _compute() {
        if (!this._dirty) return;
        this._dirty = false;
        const n = this.samples.length;
        if (!n) { this._rtt = this._min = this._jitter = this._p90 = 0; return; }
        const a = this.samples.slice().sort((x, y) => x - y);
        const q = p => a[Math.min(n - 1, Math.floor(p * n))];
        this._min = a[0];
        this._rtt = n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
        this._p90 = q(0.9);
        this._jitter = this._p90 - this._min;
    }

    get ready() { return this.samples.length >= this.minSamples; }
    get rtt() { this._compute(); return this._rtt; }
    get min() { this._compute(); return this._min; }
    get p90() { this._compute(); return this._p90; }
    get jitter() { this._compute(); return this._jitter; }
}

module.exports = { LatencyEstimator };
