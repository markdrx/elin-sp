'use strict';
// elin-sp 0.22.0

const GLYPH = [-8, 2];
const AT_ONCE = [3, 62];
const AOS_0 = [10, 85];
const AOS = [-30, 40];
const EARLY = 105;
const SPAN = [-40, 27];
const RACIAL = [-40, 50];
const RACIALS = 9000000;
const OVERDUE = 60;
const MIN_LEARNED = 8;

class Buffs {
    constructor(core) {
        this.core = core;
        this.pred = [];
        this.timers = new Set();
        this.pre = new Map();
        this.seen = new Map();
    }

    get on() { return !!this.core.settings.buffs; }
    get data() { return this.core.book.buffData || null; }
    at(due, fn) { let t = null; t = this.core.clock.at(due, () => { this.timers.delete(t); try { fn(); } catch (e) { this.core.fail('buffs', e); } }); this.timers.add(t); return t; }
    drop(t) { if (t) { this.core.clock.cancel(t); this.timers.delete(t); } }
    guard() { const L = this.core.latency; return 5 + this.core.settings.margin + (L.ready ? Math.min(12, L.jitter) : 4); }
    rtt() { return this.core.latency.ready ? this.core.latency.rtt : 0; }

    sources(a) {
        const D = this.data, core = this.core;
        const out = [], seen = new Set();
        const add = (id, src, t) => {
            if (seen.has(id) || !D.abn[id]) return;
            seen.add(id);
            out.push({ id, src, t });
            for (const b of D.abn[id].adds || []) add(b, src, t);
        };
        for (const x of D.skills[a.skill] || []) add(x[1], x[0], x[2]);
        if (a.d && a.d.cat) for (const g of Object.keys(D.glyphs)) {
            if (!core.glyphs.get(Number(g))) continue;
            for (const x of D.glyphs[g]) if (a.d.cat.indexOf(x[1]) !== -1) add(x[0], 'p', 0);
        }
        return out;
    }

    window(a, e, speed) {
        const book = this.core.book, d = a.d, key = a.skill + ':' + e.id;
        if (e.src === 'p' || e.src === 'w') return { lo: GLYPH[0], hi: GLYPH[1], scaled: false, key };
        const x = e.t / ((d && d.tr) || 1), scaled = e.src === 'g' && x > EARLY, span = a.skill >= RACIALS ? RACIAL : SPAN;
        const w = e.src === 'a' ? (e.t > 0 ? { lo: e.t + AOS[0], hi: e.t + AOS[1] } : { lo: AOS_0[0], hi: AOS_0[1] })
            : !scaled ? { lo: AT_ONCE[0], hi: AT_ONCE[1] } : { lo: (x - EARLY + span[0]) / speed, hi: (x - EARLY + span[1]) / speed };
        const s = (book.learned.bt || {})[key];
        if (s && s.length >= MIN_LEARNED) {
            const k = scaled ? speed : 1;
            w.lo = (Math.min.apply(null, s) - 3) / k;
            w.hi = Math.max(w.hi, (Math.max.apply(null, s) + 5) / k);
        }
        return { lo: Math.min(w.lo, w.hi), hi: w.hi, scaled, key };
    }

    shown(a) {
        if (!this.on || !this.data || !a.d) return;
        const core = this.core, book = core.book, speed = a.speed || 1;
        for (const e of this.sources(a)) {
            const w = this.window(a, e, speed);
            const len = book.len(a.skill) / speed;
            if (e.src !== 'p' && e.src !== 'w' && w.hi > AT_ONCE[1] && len && len < w.hi + this.guard()) { this.skip(a, e, 'short'); continue; }
            const D = this.data.abn[e.id], s = this.seen.get(e.id);
            const why = this.against(a, e.id, D);
            if (why) { this.skip(a, e, why); continue; }
            if (a.tConfirm !== undefined && a.tConfirm + w.lo <= core.clock.now()) continue;
            const p = { id: e.id, a, src: e.src, t: e.t, lo: w.lo, hi: w.hi, scaled: w.scaled, key: w.key, dur: (s && s.dur) || D.dur, state: 'wait', timer: null, mates: [] };
            this.pred.push(p);
            p.timer = this.at(Math.max(a.tFwd + p.hi + 0.5, core.clock.now()), () => this.due(p));
        }
        if (this.pred.length > 64) this.pred = this.pred.filter(p => p.state === 'wait' || p.state === 'shown');
    }
    skip(a, e, why) {}

    cut(a, t, maybe) {
        if (!a || !this.pred.length) return;
        if (maybe) { if (a.maybeCut === undefined || t < a.maybeCut) a.maybeCut = t; return; }
        if (a.cutAt === undefined || t < a.cutAt) a.cutAt = t;
    }
    cutAll(t, maybe, except) {
        for (const p of this.pred) if (p.state === 'wait' && p.a !== except) this.cut(p.a, t, maybe);
    }
    reached(p, lo, hi) {
        const a = p.a, g = this.guard();
        for (const c of [a.cutAt, a.maybeCut]) {
            if (c === undefined) continue;
            if (c < a.tFwd + lo - g) return c === a.cutAt ? false : null;
            if (c < a.tFwd + hi + g) return null;
        }
        return true;
    }

    has(id, at, sure) {
        if (!this.on) return false;
        const g = this.guard();
        for (const p of this.pred) {
            if (p.id !== id || p.a.killed || p.state === 'gone' || p.state === 'done' || p.state === 'srv') continue;
            const from = p.a.tFwd + (sure ? p.hi + g : p.lo - g);
            if (at < from) continue;
            const r = this.reached(p, p.lo, p.hi);
            if (r === false || (sure && r === null)) continue;
            if (at > p.a.tFwd + (sure ? p.lo : p.hi) + p.dur + (sure ? -g : g)) continue;
            return true;
        }
        return false;
    }
    blocking(d, now) {
        if (!this.on || !this.pred.length) return 0;
        const bl = this.core.book.blockers;
        for (const p of this.pred) {
            const b = bl[p.id];
            if (b && b.cat.some(c => d.cat.indexOf(c) !== -1) && this.has(p.id, now, false)) return p.id;
        }
        return 0;
    }

    due(p) {
        p.timer = null;
        if (p.state !== 'wait') return;
        const core = this.core, a = p.a, D = this.data, info = D && D.abn[p.id];
        if (!info || a.killed) return this.gone(p, 'killed');
        if (core.clock.now() < a.tFwd + p.hi - 0.5) { p.timer = this.at(a.tFwd + p.hi + 0.5, () => this.due(p)); return; }
        const r = this.reached(p, p.lo, p.hi);
        if (r !== true) return this.gone(p, r === false ? 'cut' : 'unsure');
        const had = core.abn.has(p.id) || this.showing(p.id);
        const why = this.against(a, p.id, info);
        if (why) return this.gone(p, why);
        const kin = info.kind && D.kinds[info.kind];
        if (kin) for (const o of core.abn) if (o !== p.id && kin[o] !== undefined && !this.pre.has(o)) p.mates.push(o);
        p.state = 'shown'; p.had = had; p.shownAt = core.clock.now();
        const live = core.live;
        if (live) {
            for (const o of p.mates) { this.pre.set(o, p); core.mod.send('S_ABNORMALITY_END', 1, { target: core.gameId, id: o }); }
            const s = this.seen.get(p.id);
            p.values = (s && s.values) || [];
            if (had) core.mod.send('S_ABNORMALITY_REFRESH', 2, { target: core.gameId, id: p.id, duration: BigInt(Math.round(p.dur)), stacks: 1 });
            else core.mod.send('S_ABNORMALITY_BEGIN', 5, { target: core.gameId, source: (s && s.source) || core.gameId, id: p.id, duration: BigInt(Math.round(p.dur)), stacks: 1, hitCylinderId: (s && s.hc) || 0, reason: (s && s.reason) || 0, values: p.values });
            p.sent = true;
        }
        const L = core.latency, start = a.tConfirm !== undefined ? a.tConfirm : a.tFwd + this.rtt();
        p.timer = this.at(Math.max(start, core.clock.now()) + p.hi + OVERDUE + (L.ready ? 2 * L.jitter : 20), () => this.overdue(p));
    }
    against(a, id, info) {
        const core = this.core, had = core.abn.has(id) || this.showing(id);
        if (had && info.noRef) return 'no-refresh';
        if (had && a.d && a.d.type === 'switch') return 'switch';
        const kin = info.kind && this.data.kinds[info.kind];
        if (kin) for (const o of core.abn) if (o !== id && kin[o] !== undefined && !this.pre.has(o) && kin[o] !== info.prio) return 'kind';
        return null;
    }
    showing(id) { return this.pred.some(p => p.id === id && p.state === 'shown'); }
    gone(p, why) {
        p.state = 'gone';
        this.drop(p.timer); p.timer = null;
    }
    overdue(p) {
        p.timer = null;
        if (p.state !== 'shown') return;
        if (!p.a.confirmed && !p.a.killed) { p.timer = this.at(this.core.clock.now() + 20, () => this.overdue(p)); return; }
        if (p.a.tConfirm !== undefined && this.core.clock.now() < p.a.tConfirm + p.hi + OVERDUE) { p.timer = this.at(p.a.tConfirm + p.hi + OVERDUE + 0.5, () => this.overdue(p)); return; }
        this.takeBack(p);
    }
    takeBack(p) {
        const core = this.core;
        p.state = 'gone';
        this.drop(p.timer); p.timer = null;
        if (!p.sent) return;
        const now = core.clock.now();
        if (!p.lost && !this.showing(p.id)) {
            const x = core.abnEnd.get(p.id);
            if (p.had && core.abn.has(p.id)) core.mod.send('S_ABNORMALITY_REFRESH', 2, { target: core.gameId, id: p.id, duration: BigInt(Math.max(1, Math.round(x === undefined ? 0x7fffffff : x - now))), stacks: 1 });
            else core.mod.send('S_ABNORMALITY_END', 1, { target: core.gameId, id: p.id });
        }
        for (const o of p.mates) {
            if (this.pre.get(o) !== p) continue;
            this.pre.delete(o);
            if (!core.abn.has(o)) continue;
            const x = core.abnEnd.get(o), s = this.seen.get(o);
            core.mod.send('S_ABNORMALITY_BEGIN', 5, { target: core.gameId, source: (s && s.source) || core.gameId, id: o, duration: BigInt(Math.max(1, Math.round(x === undefined ? 0x7fffffff : x - now))), stacks: 1, hitCylinderId: (s && s.hc) || 0, reason: (s && s.reason) || 0, values: (s && s.values) || [] });
        }
    }
    killed(a) {
        for (const p of this.pred) {
            if (p.a !== a) continue;
            if (p.state === 'wait') this.gone(p, 'killed');
            else if (p.state === 'shown') this.takeBack(p);
        }
    }

    note(e, begin) {
        const core = this.core, id = e.id;
        this.answer = null;
        if (begin) this.seen.set(id, { dur: Number(e.duration) || 0, values: e.values && e.values.length ? e.values : null, reason: e.reason || 0, hc: e.hitCylinderId || 0, source: e.source });
        if (!this.pred.length) return;
        const p = this.pred.find(x => x.id === id && (x.state === 'wait' || x.state === 'shown'));
        if (!p) return;
        this.drop(p.timer); p.timer = null;
        if (p.state === 'wait') {
            p.state = 'srv';
            return;
        }
        p.state = 'done';
        if (p.sent && begin && !p.lost) this.answer = { id, same: !(e.values && e.values.length) || JSON.stringify(e.values) === JSON.stringify(p.values || []) };
    }
    pass(e) {
        const x = this.answer;
        this.answer = null;
        if (!x || x.id !== e.id) return undefined;
        const core = this.core;
        if (!x.same) { core.mod.send('S_ABNORMALITY_END', 1, { target: core.gameId, id: e.id }); return undefined; }
        core.mod.send('S_ABNORMALITY_REFRESH', 2, { target: core.gameId, id: e.id, duration: e.duration, stacks: e.stacks });
        return false;
    }
    passEnd(e) {
        if (this.pre.has(e.id)) { this.pre.delete(e.id); return false; }
        for (const p of this.pred) if (p.id === e.id && p.state === 'shown' && p.sent) p.lost = true;
        return undefined;
    }
    noteEnd(e) { if (e.$silenced) this.pre.delete(e.id); }

    reset() {
        for (const p of this.pred) if (p.state === 'shown') this.takeBack(p); else this.drop(p.timer);
        for (const t of this.timers) this.core.clock.cancel(t);
        this.timers = new Set();
        this.pred = [];
        this.pre.clear();
    }

    status() {
        const D = this.data;
        if (!D) return 'buffs shown at once: no data for this class';
        const n = Object.keys(D.abn).length, g = Object.keys(D.glyphs).filter(k => this.core.glyphs.get(Number(k))).length;
        return 'buffs shown at once: ' + (this.on ? 'on' : 'OFF') + ' (' + n + ' buffs of the class, ' + g + ' of its glyphs that give one are on)';
    }
}

module.exports = { Buffs };
