'use strict';
// elin-sp 0.22.0

const { LatencyEstimator } = require('./latency');
const { ServerTick, PERIOD } = require('./tick');
const { SkillBook } = require('./skills');
const { profile } = require('./profile');
const { Buffs } = require('./buffs');

const NONE = profile({ key: null, name: null, templateId: 0 });
const NO_BOOK = new SkillBook({ templateId: 0, skills: {} });
const EMU_TYPES = new Set(['shootingmovingskill', 'connect', 'normal', 'evade', 'instance', 'combo_instance', 'combo']);
const NEVER = new Set(['stand']);
const PRESS = [
    { name: 'C_START_SKILL', v: 7, emu: true },
    { name: 'C_START_COMBO_INSTANT_SKILL', v: 6, emu: true },
    { name: 'C_START_INSTANCE_SKILL_EX', v: 5, emu: true },
    { name: 'C_START_TARGETED_SKILL', v: 7, emu: false },
    { name: 'C_START_INSTANCE_SKILL', v: 8, emu: false },
    { name: 'C_PRESS_SKILL', v: 5, emu: false },
    { name: 'C_NOTIMELINE_SKILL', v: 3, emu: false },
];
const FIRST = -1000;
const LAST = 1000;
const SEE_ALL = { fake: false, silenced: null };
const PRESS_TTL = 1500;
const IGNORED = new Set(['no-chain', 'self-cancel']);
const PASS_GUARD = 10;
const REFUSED_TTL = 1500;
const QUEUE = 150;
const AIM_RESEND = 10;
const BUFF_GUARD = 5;
const TICK_GUARD = 2;
const LAND_TOL = 3;
const FREE = 150;
const TURN = 300;
const COOL_GUARD = 10;
const CHARGE_BLOCK = 200;
const DASH_REACH = 440;
const DASH_HI = 50;
const DASH_TOL = 30;
const ZERO = { x: 0, y: 0, z: 0 };
const late = plan => plan.endType === 0 && plan.cur !== null;

class Core {
    constructor(mod, opts) {
        this.mod = mod;
        this.clock = opts.clock;
        this.settings = opts.settings;
        this.classFor = opts.classFor;
        this.conflict = () => (opts.conflict ? opts.conflict(this.cls) : null);
        this.onLogin = opts.onLogin || (() => {});
        this.cls = NONE;
        this.book = NO_BOOK;
        this.cset = {};
        this.latency = new LatencyEstimator();
        this.tick = new ServerTick();
        this.gameId = null;
        this.templateId = 0;
        this.baseSpeed = 0;
        this.statSpeed = 0;
        this.statBase = 0;
        this.inStat = new Set();
        this.stamina = -1;
        this.srvSta = -1;
        this.staDrop = null;
        this.gear = {};
        this.spent = new Set();
        this.glyphs = new Map();
        this.abn = new Set();
        this.abnEnd = new Map();
        this.cdUntil = new Map();
        this.npcs = new Map();
        this.fakeId = 0x80000000;
        this.hooks = [];
        this.bf = new Buffs(this);
        this.resetState();
        const me = mod.game && mod.game.me;
        if (me && me.gameId) { this.gameId = me.gameId; this.templateId = me.templateId; }
        this.selectClass();
        this.install();
        try {
            if (mod.game && mod.game.initialize) mod.game.initialize('glyphs');
            const known = mod.game && mod.game.glyphs && mod.game.glyphs.known;
            if (known && Object.keys(known).length) this.setGlyphs(Object.keys(known).map(id => [Number(id), !!known[id]]));
        } catch (e) {}
    }

    selectClass() {
        const k = this.classFor(this.templateId), cls = k ? k.cls : NONE;
        if (cls === this.cls) return;
        this.cls = cls;
        this.gear = {};
        this.book = k ? k.book : NO_BOOK;
        this.cset = k ? k.settings : {};
        this.book.setGlyphs(this.glyphs.size ? this.glyphs : null);
    }

    resetState() {
        if (this.timers) for (const t of this.timers) this.clock.cancel(t);
        if (this.bf) this.bf.reset();
        this.timers = new Set();
        this.act = null;
        this.prev = null;
        this.ghost = null;
        this.queued = null;
        this.presses = [];
        this.bySid = new Map();
        this.pos = null;
        this.posAt = -Infinity;
        this.walking = false;
        this.report = null;
        this.charge = null;
        this.combat = false;
        this.w = 0;
        this.reactUntil = 0;
        this.lastFwd = 0;
        this.margins = {};
        this.refusedAt = {};
        this.refStreak = 0;
        this.lastRefusal = 0;
    }

    get active() { return this.settings.enabled && this.gameId !== null && this.cls !== NONE && !this.conflict(); }
    get live() { return this.active; }

    isMe(id) { return this.gameId !== null && id === this.gameId; }
    at(due, fn) {
        let t = null, done = false;
        t = this.clock.at(due, () => { done = true; if (t) this.timers.delete(t); try { fn(); } catch (e) { this.fail('timer', e); } });
        if (!done) this.timers.add(t);
        return t;
    }
    drop(t) { if (t) { this.clock.cancel(t); this.timers.delete(t); } }
    fail(where, e) {
        const msg = String((e && e.stack) || e);
        try { this.mod.error(where + ': ' + msg); } catch (e2) {}
    }

    install() {
        const mod = this.mod;
        const hook = (name, v, o, fn) => { const h = mod.tryHook ? mod.tryHook(name, v, o, fn) : mod.hook(name, v, o, fn); if (h) this.hooks.push(h); else mod.warn('could not hook ' + name + '.' + v); return h; };
        const guard = fn => (...a) => { try { if (this.clock.kick) this.clock.kick(); return fn(...a); } catch (e) { this.fail('hook', e); } };

        hook('S_LOGIN', 15, { order: FIRST, filter: { fake: null } }, guard(e => { this.resetState(); this.gameId = e.gameId; this.templateId = e.templateId; this.abn.clear(); this.abnEnd.clear(); this.baseSpeed = 0; this.statSpeed = 0; this.statBase = 0; this.inStat.clear(); this.stamina = this.srvSta = -1; this.staDrop = null; this.gear = {}; this.spent.clear(); this.glyphs.clear(); this.cdUntil.clear(); this.npcs.clear(); this.selectClass(); this.book.setGlyphs(null); this.onLogin(); }));
        for (const n of [['S_LOAD_TOPO', 3], ['S_RETURN_TO_LOBBY', 1]]) hook(n[0], n[1], { order: FIRST, filter: { fake: null } }, guard(() => { this.resetState(); this.npcs.clear(); if (n[0] !== 'S_LOAD_TOPO') { this.gameId = null; this.abn.clear(); this.abnEnd.clear(); } }));
        hook('S_SPAWN_ME', 3, { order: FIRST }, guard(e => { if (this.isMe(e.gameId)) { this.pos = e.loc; this.w = e.w; } }));
        hook('S_CREATURE_LIFE', 3, { order: FIRST }, guard(e => { if (this.isMe(e.gameId) && !e.alive) { this.resetState(); } }));
        hook('S_PLAYER_STAT_UPDATE', 17, { order: FIRST, filter: SEE_ALL }, guard(e => { this.setSpeed(e.attackSpeed + e.attackSpeedBonus, e.attackSpeed); this.setStamina(e.stamina); }));
        hook('S_PLAYER_CHANGE_STAMINA', 1, { order: FIRST, filter: SEE_ALL }, guard(e => this.setStamina(e.current)));
        hook('S_CREST_INFO', 2, { order: FIRST, filter: SEE_ALL }, guard(e => { this.glyphs.clear(); this.setGlyphs(e.crests.map(c => [c.id, !!c.enable])); }));
        hook('S_CREST_APPLY', 2, { order: FIRST, filter: SEE_ALL }, guard(e => this.setGlyphs([[e.id, !!e.enable]], true)));

        const abn = (e, on, begin) => { if (!this.isMe(e.target)) return; if (on) this.bf.note(e, begin); else this.bf.noteEnd(e); this.setAbn(e.id, on, on ? Number(e.duration) : undefined); if (this.spent.has(e.id)) this.answered(); else this.respeed(); };
        hook('S_ABNORMALITY_BEGIN', 5, { order: FIRST, filter: SEE_ALL }, guard(e => abn(e, true, true)));
        hook('S_ABNORMALITY_REFRESH', 2, { order: FIRST, filter: SEE_ALL }, guard(e => abn(e, true, false)));
        hook('S_ABNORMALITY_END', 1, { order: FIRST, filter: SEE_ALL }, guard(e => abn(e, false)));
        hook('S_ABNORMALITY_BEGIN', 5, { order: LAST }, guard(e => (this.isMe(e.target) ? this.bf.pass(e) : undefined)));
        hook('S_ABNORMALITY_END', 1, { order: LAST }, guard(e => (this.isMe(e.target) ? this.bf.passEnd(e) : undefined)));

        hook('C_PLAYER_LOCATION', 5, { order: LAST }, guard(e => { this.pos = e.loc; this.posAt = this.clock.now(); this.w = e.w; this.report = { loc: e.loc, w: e.w, moving: e.type === 0, t: this.posAt }; this.setWalking(e.type === 0 || e.type === 1); }));
        hook('C_NOTIFY_LOCATION_IN_ACTION', 4, { order: LAST }, guard(e => { this.pos = e.loc; this.posAt = this.clock.now(); this.w = e.w; const a = this.act; if (a && a.skill === e.skill.id) { a.notifyLoc = e.loc; a.notifyAt = this.clock.now(); return this.holdReport(a, e); } }));
        hook('S_INSTANT_MOVE', 3, { order: FIRST, filter: SEE_ALL }, guard(e => this.onMove(e)));
        hook('S_SPAWN_NPC', 12, { order: LAST }, guard(e => this.npcAt(e.gameId, e.loc, e.w)));
        hook('S_NPC_LOCATION', 3, { order: LAST }, guard(e => this.npcAt(e.gameId, e.loc, e.w, e.dest, e.speed)));
        hook('S_GROUP_NPC_LOCATION', 1, { order: LAST }, guard(e => { for (const n of e.npcs) this.npcAt(n.gameId, n.loc, n.w, n.dest, n.speed); }));
        hook('S_CREATURE_ROTATE', 2, { order: LAST }, guard(e => { const n = this.npcs.get(String(e.gameId)); if (n) n.w = e.w; }));
        hook('S_DESPAWN_NPC', 3, { order: LAST }, guard(e => { this.npcs.delete(String(e.gameId)); }));
        hook('S_INSTANT_DASH', 3, { order: FIRST, filter: SEE_ALL }, guard(e => this.onDash(e)));
        hook('S_USER_STATUS', 4, { order: FIRST, filter: SEE_ALL }, guard(e => { if (this.cls.peace.length && this.isMe(e.gameId)) { this.combat = e.status === 1; } }));
        hook('C_CANCEL_SKILL', 3, { order: LAST }, guard(e => this.onCancel(e)));

        for (const p of PRESS) hook(p.name, p.v, { order: LAST, filter: SEE_ALL }, guard(e => this.onPress(p, e)));

        hook('S_ACTION_STAGE', 9, { order: FIRST, filter: SEE_ALL }, guard(e => this.onStage(e)));
        hook('S_ACTION_END', 5, { order: FIRST, filter: SEE_ALL }, guard(e => this.onEnd(e)));
        hook('S_CANNOT_START_SKILL', 4, { order: FIRST, filter: SEE_ALL }, guard(e => this.onCannot(e)));
        hook('S_EACH_SKILL_RESULT', 15, { order: FIRST, filter: SEE_ALL }, guard(e => this.onResult(e)));
        hook('S_GRANT_SKILL', 3, { order: FIRST, filter: SEE_ALL }, guard(e => this.onGrant(e)));
        hook('S_START_COOLTIME_SKILL', 4, { order: FIRST }, guard(e => this.onCooldown(e)));
        hook('S_DECREASE_COOLTIME_SKILL', 4, { order: FIRST }, guard(e => this.onCooldown(e)));
    }

    setSpeed(total, base) {
        if (!(total > 0)) return;
        base = base > 0 ? base : 0;
        const inStat = new Set();
        for (const b of this.cls.statBuffs) if (this.abn.has(b.buff)) inStat.add(b.buff);
        this.statSpeed = total; this.statBase = base; this.inStat = inStat;
        for (const b of this.cls.statBuffs) this.spent.delete(b.buff);
        this.respeed();
    }
    respeed() {
        let v = this.statSpeed;
        for (const b of this.cls.statBuffs) {
            const bonus = Math.floor(this.statBase * b.share);
            if (!bonus) continue;
            const on = this.abn.has(b.buff) && !this.spent.has(b.buff), counted = this.inStat.has(b.buff);
            if (on && !counted) v += bonus; else if (!on && counted) v -= bonus;
        }
        this.baseSpeed = v / (this.cls.speedOfBase && this.statBase > 0 ? this.statBase : 100);
    }
    staCost(d, noGear) {
        const gl = this.cls.staGlyphs;
        let v = d && d.sta > 0 ? d.sta : 0;
        if (v) for (const id of Object.keys(gl)) {
            const g = gl[id];
            if (this.glyphs.get(Number(id)) && d.cat.indexOf(g[0]) !== -1) v += g[1];
        }
        if (v && !noGear) this.cls.staGear.forEach((g, i) => { if (this.gear[i] && d.cat.indexOf(g[0]) !== -1) v += g[1]; });
        return Math.max(0, v);
    }
    readGear(d, now) {
        const drop = this.staDrop;
        this.staDrop = null;
        if (!d || !(d.sta > 0) || d.stFree || !drop || now - drop.t > 10) return;
        const cost = this.staCost(d, true);
        this.cls.staGear.forEach((g, i) => {
            if (d.cat.indexOf(g[0]) === -1) return;
            const on = drop.by === cost + g[1] ? true : drop.by === cost ? false : undefined;
            if (on !== undefined) this.gear[i] = on;
        });
    }
    setStamina(v) {
        if (typeof v !== 'number' || !(v >= 0)) return;
        if (this.srvSta > v) this.staDrop = { by: this.srvSta - v, t: this.clock.now() };
        this.stamina = this.srvSta = v;
    }
    boost(id, at) {
        const d = this.book.get(id);
        if (!d || !d.cat) return 1;
        let f = 1, abn = null;
        for (const b of this.cls.boosts) {
            if (d.cat.indexOf(b.cat) === -1 || this.spent.has(b.buff)) continue;
            if ((abn || (abn = this.buffs(at, false))).has(b.buff)) f *= b.mul;
        }
        return f;
    }
    spend(id) {
        const d = this.book.get(id);
        if (this.statBase && this.cls.statBuffs.length) {
            for (const b of this.cls.statBuffs) if (this.abn.has(b.buff)) this.spent.add(b.buff);
            this.respeed();
        }
        if (d && d.cat) for (const b of this.cls.boosts) if (b.start && d.cat.indexOf(b.cat) !== -1 && this.abn.has(b.buff)) this.spent.add(b.buff);
    }
    answered() { if (this.spent.size) { this.spent.clear(); this.respeed(); } }
    learnSpeed(id, speed, rec, now) {
        const base = (rec && rec.base) || this.baseSpeed;
        if (!base || (rec && rec.boost !== 1) || this.boost(id, now) !== 1) return;
        this.book.learnSpeed(id, speed, base);
    }
    setGlyphs(list, one) {
        for (const g of list) this.glyphs.set(g[0], g[1]);
        this.book.setGlyphs(this.glyphs, one ? list[0][0] : 0);
    }

    setAbn(id, on, dur) {
        const had = this.abn.has(id), now = this.clock.now();
        if (on) {
            dur = dur > 0 && dur < 0x7fffffff ? dur : 0;
            if (dur) this.abnEnd.set(id, now + dur); else this.abnEnd.delete(id);
            if (had) { return; }
        } else {
            this.abnEnd.delete(id);
            if (!had) return;
        }
        if (on) this.abn.add(id); else this.abn.delete(id);
        if (on) for (const a of [this.act, this.prev]) {
            if (!a || !a.d || a.d.aos !== id || a.aosSeen || a.tConfirm === undefined) continue;
            a.aosSeen = true;
            break;
        }
    }

    saveState() {
        const now = this.clock.now(), abn = [];
        for (const id of this.abn) { const x = this.abnEnd.get(id); abn.push([id, x === undefined ? 0 : Math.max(1, Math.round(x - now))]); }
        const p = v => v && { x: v.x, y: v.y, z: v.z };
        const npcs = Array.from(this.npcs, ([k, n]) => [k, p(n.loc), n.w, Math.max(0, now - n.t), p(n.dest), n.speed]);
        return { gameId: this.gameId === null ? null : String(this.gameId), templateId: this.templateId, total: this.statSpeed, base: this.statBase, inStat: Array.from(this.inStat), stamina: this.stamina, gear: this.gear, abn, npcs: npcs.length ? npcs : undefined };
    }
    loadState(st) {
        if (!st || st.gameId === null || st.gameId === undefined) return;
        if (this.gameId !== null && String(this.gameId) !== st.gameId) return;
        if (this.gameId === null) { this.gameId = BigInt(st.gameId); this.templateId = st.templateId; this.selectClass(); }
        if (this.stamina < 0 && st.stamina >= 0) this.stamina = st.stamina;
        this.gear = Object.assign({}, st.gear, this.gear);
        if (!this.abn.size) for (const b of st.abn || []) this.setAbn(b[0], true, b[1] || undefined);
        if (this.cls.dashes.length) {
            const now = this.clock.now();
            for (const n of st.npcs || []) if (!this.npcs.has(n[0]) && n[1]) this.npcs.set(n[0], { loc: n[1], w: n[2] || 0, t: now - (n[3] || 0), dest: n[4] || null, speed: n[5] || 0 });
        }
        if (!this.statSpeed && st.total > 0) {
            this.setSpeed(st.total, st.base);
            this.inStat = new Set(st.inStat || []);
        }
        this.respeed();
    }

    destroyActions() {
        if (this.act && this.act.emu && !this.act.ended) { try { this.endClient(this.act, 6, this.pos || this.act.loc, this.w); } catch (e) {} }
        for (const t of this.timers) this.clock.cancel(t);
        this.timers = new Set();
        this.presses = [];
        this.bf.reset();
        this.lastFwd = 0;
    }

    destroy() {
        for (const h of this.hooks) { try { this.mod.unhook(h); } catch (e) {} }
        this.hooks = [];
        if (this.act && this.act.emu && !this.act.ended) { try { this.endClient(this.act, 6, this.pos || this.act.loc, this.w); } catch (e) {} }
        this.resetState();
    }

    buffs(at, sure) {
        const rtt = this.latency.ready ? this.latency.rtt : 0;
        const guard = BUFF_GUARD + this.settings.margin + (this.latency.ready ? Math.min(12, this.latency.jitter) : 4);
        const abn = this.abn, end = this.abnEnd;
        const bf = this.bf;
        return {
            has(id) {
                if (!abn.has(id)) return bf.has(id, at, sure);
                const x = end.get(id);
                if (x === undefined) return true;
                const left = x - rtt - at;
                return (sure ? left > guard : left > -guard) || bf.has(id, at, sure);
            },
        };
    }

    plan(p, pressed, now, e) {
        const book = this.book;
        const out = { emulate: false, reason: null, cast: pressed, via: null, endType: 6, holdUntil: now, cur: null, after: 0, tick: false, wait: 0, waitFor: null, open: 0, send: pressed };
        const no = r => { out.reason = r; return out; };

        let cur = this.act && !this.act.ended ? this.act : null;
        if (!cur && this.ghost) {
            const g = this.ghost;
            const hi = book.lenHi(g.skill);
            if (!g.srvEnded && g.d && now < g.tFwd + (hi ? hi / g.speed + 60 : 8000)) cur = g; else this.ghost = null;
        }
        const prev = cur && cur === this.ghost ? null : this.prev;
        const abn = this.buffs(now, false);
        const sw = this.swap(pressed, cur, now);
        const id = sw ? sw.id : pressed, d = book.get(id);
        if (sw) { out.send = id; out.cast = id; }
        let limbo = 0;
        if (!cur && prev && !prev.srvEnded && prev.endType === 0 && prev.d) {
            const w = this.endSend(prev, now);
            limbo = w.hi + this.margin(prev.skill, w.tick);
            if (book.resolve(id, prev, abn).cast !== book.resolve(id, null, abn).cast) limbo += PERIOD;
            out.after = prev.skill; out.tick = w.tick;
            if (limbo <= now) limbo = 0;
            out.wait = limbo; out.waitFor = prev;
        }
        let late = false;
        const released = !!(cur && cur.released !== undefined);
        if (cur && cur.d && d && !released && book.len(cur.skill)) {
            const w = this.endSend(cur, now);
            const redirect = () => book.resolve(id, cur, abn).cast !== book.resolve(id, null, abn).cast;
            if (now >= w.lo - this.margin(cur.skill, w.tick) - (w.tick && redirect() ? PERIOD : 0)) {
                const active = book.resolve(id, cur, abn), idle = book.resolve(id, null, abn);
                if (active.cast !== idle.cast || (active.via !== 'connect' && book.sameSkill(active.cast, cur.skill)) || book.window(d.spt, cur.d) < 0 || (d.type === 'connect' && active.via !== 'connect')) {
                    late = true; out.waitFor = cur;
                    limbo = w.hi + this.margin(cur.skill, w.tick) + (active.cast !== idle.cast ? PERIOD : 0);
                    out.endType = 0; out.tick = w.tick;
                }
            }
        }
        if (cur) out.after = cur.skill;
        out.cur = cur;
        const r = book.resolve(id, late || released ? null : cur, abn);
        out.cast = r.cast; out.via = r.via; out.over = !!r.over;

        if (!d) return no('nodata');
        const open = cur && !late && !released ? this.passOpen(p, d, r, cur, now) : 0;
        if (!p.emu && !(p.name === 'C_PRESS_SKILL' && (book.drain(id) || book.charging(id) || this.blockOf(id))) && !(p.name === 'C_START_TARGETED_SKILL' && (this.dashOf(id) || this.backOf(id)))) { out.open = open; return no('packet'); }
        if (sw && this.blockOf(pressed)) { out.open = open; return no('variant'); }
        const c = book.get(out.cast);
        let emu = !!c && !NEVER.has(c.type) && (EMU_TYPES.has(c.type) || this.extra(out.cast, c));
        if (c && c.type === 'defence' && this.blockOf(out.cast)) emu = true;
        if (!emu) { out.open = open; return no('type'); }
        if (c.type === 'dash') {
            out.dash = this.dashTo(e, now);
            if (!out.dash) { out.open = open; return no('no-target'); }
        }
        if (c.type === 'catchBack') {
            const t = e && e.targets && e.targets[0];
            out.back = t && t.gameId ? this.backstabTo(t.gameId, out.cast, now) : null;
            if (!out.back) { out.open = open; return no('no-target'); }
            out.back.target = t.gameId;
        }
        if (this.combat && this.cls.peace.indexOf(book.group(out.cast)) !== -1) { out.open = open; return no('combat'); }
        if (!this.baseSpeed) return no('nospeed');
        if (now < this.reactUntil) return no('reaction');
        const by = this.blockedBy(c);
        if (by) { out.by = by; return no('blocked'); }
        if (this.refusing(out.cast, now)) return no('refused');
        const sta = this.staCost(c);
        if (sta > 0 && this.stamina >= 0 && this.stamina < sta) { out.sta = this.stamina; return no('stamina'); }
        const counter = !!(c.oads && cur && !released && cur.d && cur.d.type === 'defence');
        if (c.oads && !counter) return no('after-block');
        if (book.shot(out.cast) && !(cur && cur.d && cur.d.next === out.cast)) return no('no-aim');
        if (this.passInFlight(now)) return no('behind-pass');

        if (late) {
            out.holdUntil = limbo;
        } else if (released) {
            out.endType = 10;
            out.holdUntil = Math.max(now, cur.released);
        } else if (counter) {
            out.endType = 3;
        } else if (cur) {
            if (!cur.d) return no('unknown-action');
            if (r.via !== 'connect' && book.sameSkill(out.cast, cur.skill)) {
                return no('self-cancel');
            }
            if (d.type === 'connect' && r.via !== 'connect' && cur.d.type !== 'shootingmovingskill') {
                return no('no-chain');
            }
            if (r.over && this.cooling(id, now)) return no('cooldown');
            const charging = book.charging(cur.skill);
            const chargeBlock = charging && c.type === 'defence' && this.blockOf(out.cast) && !!cur.ch && cur.ch.relAt === undefined;
            if (charging && !chargeBlock) {
                const ch = cur.ch, shot = book.shotOf(cur.skill, out.cast);
                if (!(shot ? !ch || ch.grant === out.cast || ch.srvGrant === out.cast : c.type === 'evade')) return no('in-charge');
                out.quiet = true;
            }
            const need = chargeBlock ? CHARGE_BLOCK : charging || book.aim(cur.d) ? 0 : r.over ? cur.d.pend : d.type === 'shortTel' && !(cur.d.rear > 0) ? Math.min(FREE, cur.d.pend) : book.window(d.spt, cur.d);
            if (need < 0) {
                return no('too-early');
            }
            const ref = this.winRef(cur);
            if (now < this.winShown(cur, ref, need) - 6) {
                return no('too-early');
            }
            out.endType = chargeBlock ? 0 : r.via === 'connect' ? 4 : cur.d.type === 'movingSkill' && cur.d.next === out.cast ? 35 : 6;
            out.holdUntil = this.winOpen(cur, ref, need / (cur.speed * cur.d.tr), d);
            if (cur.dash && !cur.dash.srv) out.holdUntil = Math.max(out.holdUntil, cur.tFwd + DASH_HI);
            const least = ref + need / (cur.speed * cur.d.tr) + (d.type === 'connect' && d.spt === 'rearCancel' ? 3 : PERIOD + 2);
            if (this.tooLong(Math.min(out.holdUntil, least), now)) { out.open = out.holdUntil; return no('too-early'); }
            if (charging && cur.ch && cur.ch.relFwd > out.holdUntil - 0.5) out.holdUntil = cur.ch.relFwd + 0.5;
        } else if (limbo) {
            out.holdUntil = limbo;
        }
        if (sw && sw.at > out.holdUntil) out.holdUntil = sw.at;
        const leave = Math.min(Math.max(out.holdUntil, now), now + this.settings.maxHold);
        for (const sure of [true, false]) if (book.resolve(id, late || released ? null : cur, this.buffs(leave, sure)).cast !== r.cast) return no('buff-edge');
        out.emulate = true;
        return out;
    }

    swap(id, cur, now, reach) {
        const book = this.book;
        const own = !cur && this.prev && this.prev.d && book.group(this.prev.skill) === book.group(id) ? book.ownBuff(id) : 0;
        if (own && this.cls.endBuffs.indexOf(own) !== -1 && this.abn.has(own)) {
            const u = book.variant(id, { has: b => b !== own && this.abn.has(b) });
            return u !== id ? { id: u, at: 0 } : null;
        }
        let v = book.swap(id, this.abn);
        if (v) return { id: v, at: 0 };
        const g = cur && cur.d && !cur.aosSeen ? cur.d.aos : 0;
        if (!g || this.abn.has(g)) return null;
        v = book.swap(id, this.abn, g);
        if (!v) return null;
        const rtt = this.latency.ready ? this.latency.rtt : 0;
        const hi = book.aosHi(cur.skill);
        const at = (cur.tConfirm !== undefined ? cur.tConfirm - rtt : cur.tFwd) + hi + this.margin(cur.skill);
        if (now < at - (reach === undefined ? this.settings.maxHold : reach)) return null;
        if (now > (cur.tConfirm !== undefined ? cur.tConfirm : cur.tFwd + rtt) + hi + 80) return null;
        return { id: v, at };
    }

    blockedBy(d) {
        const bl = this.book.blockers;
        for (const id of this.abn) {
            const b = bl[id];
            if (!b) continue;
            for (const c of b.cat) if (d.cat.indexOf(c) !== -1) return id;
        }
        return this.bf.blocking(d, this.clock.now());
    }

    refusing(cast, now) {
        if (this.refStreak >= 2) {
            if (now - this.lastRefusal < REFUSED_TTL) return true;
            this.refStreak = 0;
        }
        const g = this.book.group(cast), t = this.refusedAt[g];
        if (t === undefined) return false;
        if (now - t < REFUSED_TTL) return true;
        delete this.refusedAt[g];
        return false;
    }

    margin(skill, tick) {
        const auto = this.settings.autoMargin && this.latency.ready ? Math.min(12, this.latency.jitter * (tick ? 0.5 : 1)) : 0;
        const grown = this.margins[this.book.group(skill)] || 0;
        return this.settings.margin + auto + (tick ? Math.min(grown, 4) : grown);
    }

    endSend(a, now) {
        const book = this.book;
        if (this.latency.ready && this.tick.ready(now)) {
            const z = book.len0(a.skill);
            if (z && z.agree >= z.n * 0.6) {
                const rtt = this.latency.rtt;
                const confirmed = a.tConfirm !== undefined;
                const x = (confirmed ? a.tConfirm : a.tFwd + rtt) + z.l0 / (a.srvSpeed || a.speed);
                const g = TICK_GUARD + (confirmed ? 0 : Math.min(4, this.latency.jitter * 0.5));
                return { lo: this.tick.next(x - g) - rtt, hi: this.tick.next(x + g) - rtt, tick: true };
            }
        }
        return { lo: a.tFwd + book.lenLo(a.skill) / a.speed, hi: a.tFwd + book.lenHi(a.skill) / a.speed, tick: false };
    }

    armEnd(a) {
        this.drop(a.endTimer); a.endTimer = null;
        if (a.ended) return;
        a.open = !this.book.len(a.skill);
        if (a.open) return;
        const w = this.endSend(a, this.clock.now());
        a.endTimer = this.at(w.tick ? w.hi : a.tFwd + this.book.len(a.skill) / a.speed, () => this.naturalEnd(a));
    }

    onPress(p, e, again) {
        if (!this.active) return;
        const now = this.clock.now();
        if (e.loc) { this.pos = e.loc; }
        const id = e.skill.id;
        if (typeof e.w === 'number' && (!this.keepsWay(this.book.get(id)) || this.cls.shown.indexOf(this.book.group(id)) !== -1)) this.w = e.w;
        let over = null;
        if (p.name === 'C_PRESS_SKILL' && !e.press) {
            for (const r of this.presses) if (r.id === id && r.packetCopy) r.packetCopy = null;
            if (this.book.charging(id) && !(this.act && !this.act.ended && this.act.skill === id) && !(this.live && e.$silenced)) {
                const o = this.plan(p, id, now);
                if (o.emulate && o.over) over = o;
            }
        }
        if (p.name === 'C_PRESS_SKILL' && !e.press && !over) {
            const held = this.act && !this.act.ended && this.act.skill === id && this.act.d && this.act.d.type === 'defence' ? this.act : null;
            if (held) held.released = this.live && this.lastFwd > now ? this.lastFwd + 1 : now;
            if (held && held.emu && this.blockOf(id)) {
                const a = held, at = Math.max(now, held.released);
                const end = () => {
                    if (a.ended || a.killed) return;
                    this.endClient(a, 10, a.notifyLoc || a.loc, a.w);
                };
                if (at > now) this.at(at, end); else end();
            }
            const wait = this.live && this.behind(now) ? this.releaseAt() : 0;
            if (this.act && !this.act.ended && this.act.skill === id) this.bf.cut(this.act, wait || now, true);
            if (this.book.drain(id)) this.letGo(id, e, now, wait || now);
            if (this.book.charging(id)) this.release(id, now, wait || now);
            if (wait) {
                const copy = Object.assign({}, e);
                this.at(wait, () => this.mod.send(p.name, p.v, copy));
                return false;
            }
            return;
        }
        const live = this.live;
        if (live && e.$silenced) return;
        if (live && !again && p.emu) {
            const cur = this.act && !this.act.ended ? this.act : null;
            if (this.queued) {
                if (this.queued.id === id && this.queued.cur === cur) return false;
            } else if (cur && cur.emu && !cur.confirmed && cur.press.id === id && cur.press.plan.send !== id) {
                return false;
            } else if (cur && cur.d && this.book.group(id) === this.book.group(cur.skill)) {
                const sw = this.swap(id, cur, now, this.settings.maxHold + QUEUE);
                if (sw && sw.at - now > this.settings.maxHold) {
                    const q = this.queued = { id, cur }, copy = Object.assign({}, e);
                    this.at(sw.at - this.settings.maxHold + 0.5, () => {
                        if (this.queued !== q) return;
                        this.queued = null;
                        if (!this.live || (this.act && !this.act.ended ? this.act : null) !== cur) return;
                        if (this.onPress(p, copy, true) !== false) this.mod.send(p.name, p.v, copy);
                    });
                    return false;
                }
            }
        }
        const plan = over || this.plan(p, id, now, e);
        const rec = { id, cast: plan.cast, via: plan.via, t: now, tFwd: now, act: null, plan, packet: p.name, base: this.baseSpeed, boost: this.boost(plan.cast, now) };
        const swapped = plan.emulate && plan.send !== id;
        this.presses.push(rec);
        this.expirePresses(now);

        const two = !plan.emulate && plan.cur && plan.cur.emu && !plan.cur.confirmed && plan.cur.skill === id && plan.cur.press.id !== id ? plan.cur : null;
        if (two) plan.reason = 'second';
        if (!plan.emulate) {
            this.bf.cutAll(now, true);
            const starts = p.name !== 'C_NOTIMELINE_SKILL' && (plan.reason === 'packet' || plan.reason === 'type');
            let due = this.lastFwd;
            if (two) { if (due > now + 0.5) due += 0.5; rec.tFwd = Math.max(now, due); this.second(two, rec.tFwd); }
            if (starts && plan.wait) due = Math.max(due, Math.min(plan.wait, now + this.settings.maxHold));
            if (plan.open) due = Math.max(due, plan.open);
            const copy = Object.assign({}, e);
            if (starts && plan.waitFor && !plan.waitFor.srvEnded) { rec.waitFor = plan.waitFor; rec.packetCopy = { name: p.name, v: p.v, data: copy }; }
            if (due > now + 0.5 || this.behind(now)) {
                rec.tFwd = due;
                if ((starts && plan.wait) || plan.open) { this.lastFwd = due; }
                this.at(due, () => this.mod.send(p.name, p.v, copy));
                return false;
            }
            return;
        }

        const cur = plan.cur;
        if (cur) this.endClient(cur, plan.endType, e.loc || this.pos || cur.loc, this.w, plan.quiet);
        let hold = plan.holdUntil - now;
        if (hold > this.settings.maxHold) { hold = this.settings.maxHold; }
        if (hold < 0.5) hold = 0;
        let tFwd = now + hold;
        const speed = this.book.speed(plan.cast, this.baseSpeed) * rec.boost;
        this.spend(plan.cast);
        const a = {
            cid: this.nextFakeId(), sid: null, emu: true, skill: plan.cast, d: this.book.get(plan.cast),
            tStart: now, tFwd, speed, shown: speed, loc: e.loc || this.pos || ZERO, w: this.w,
            ended: false, endType: -1, endSent: false, confirmed: false, srvEnded: false, endTimer: null, confirmTimer: null,
            notifyLoc: null, notifyAt: 0, sentEndLoc: null, press: rec,
            packet: { name: p.name, v: p.v, data: swapped ? Object.assign({}, e, { skill: Object.assign({}, e.skill, { id: plan.send }) }) : Object.assign({}, e) }, retried: false,
        };
        rec.act = a; rec.tFwd = tFwd;
        const wf = plan.waitFor && (late(plan) || !cur) && !plan.waitFor.srvEnded ? plan.waitFor : null;
        if (wf) { rec.waitFor = wf; rec.packetCopy = a.packet; }
        if (this.keepsWay(a.d)) a.moving = this.walking; else this.walking = false;
        if (this.book.charging(a.skill)) this.startCharge(a, now);
        this.act = a; this.ghost = null;
        this.bf.cutAll(tFwd, false, a); this.bf.shown(a);
        if (a.d && a.d.sta > 0 && !a.d.stFree && this.stamina >= 0) this.stamina = Math.max(0, this.stamina - this.staCost(a.d));
        this.lastFwd = tFwd;
        this.sendStage(a);
        if (a.d && a.d.type === 'shortTel') this.startTeleport(a, e.dest);
        if (plan.back) this.startBackstab(a, plan.back);
        if (plan.dash) a.dash = { target: plan.dash.target, to: plan.dash.loc, sent: false, srv: null, at: 0 };
        this.armEnd(a);
        a.confirmTimer = this.at(tFwd + this.confirmTimeout(), () => this.unconfirmed(a));

        if (hold > 0) {
            this.at(tFwd, () => { if (!a.killed) this.mod.send(p.name, p.v, a.packet.data); });
            return false;
        }
        if (swapped) { this.mod.send(p.name, p.v, a.packet.data); return false; }
    }

    sendStage(a) {
        this.mod.send('S_ACTION_STAGE', 9, {
            gameId: this.gameId, loc: a.loc, w: a.w, templateId: this.templateId,
            skill: { reserved: 0, npc: false, type: 1, huntingZoneId: 0, id: a.skill },
            stage: 0, speed: a.speed, projectileSpeed: a.speed, id: a.cid, effectScale: this.book.scale(a.skill),
            moving: !!a.moving, dest: ZERO, target: 0n, animSeq: [],
        });
    }

    letGo(id, e, now, tFwd) {
        const cur = this.act, rule = this.cls.holds[this.book.group(id)];
        if (!cur || cur.ended || cur.skill !== id) return;
        const skill = cur.d.next, d = this.book.get(skill);
        if (!d || !this.baseSpeed || now < this.reactUntil || this.blockedBy(d) || tFwd - cur.tFwd < rule.tap || this.passInFlight(now)) return;
        const boost = this.boost(skill, now), speed = this.book.speed(skill, this.baseSpeed) * boost;
        const plan = { emulate: true, cast: skill, send: skill, via: null, cur, after: id, endType: rule.end };
        const rec = { id: skill, cast: skill, via: null, t: now, tFwd, act: null, plan, packet: 'C_PRESS_SKILL', base: this.baseSpeed, boost };
        this.presses.push(rec);
        this.endClient(cur, rule.end, e.loc || this.pos || cur.loc, this.w);
        this.spend(skill);
        const a = {
            cid: this.nextFakeId(), sid: null, emu: true, skill, d,
            tStart: now, tFwd, speed, shown: speed, loc: e.loc || this.pos || ZERO, w: this.w,
            ended: false, endType: -1, endSent: false, confirmed: false, srvEnded: false, endTimer: null, confirmTimer: null,
            notifyLoc: null, notifyAt: 0, sentEndLoc: null, press: rec, packet: null, retried: false,
        };
        rec.act = a; cur.tail = a;
        this.act = a; this.ghost = null; this.walking = false;
        this.bf.cutAll(tFwd, false, a); this.bf.shown(a);
        this.sendStage(a);
        this.armEnd(a);
        a.confirmTimer = this.at(tFwd + this.confirmTimeout(), () => this.unconfirmed(a));
    }
    dropTail(a) {
        const t = a.tail;
        if (!t) return;
        if (!a.confirmed) a.srvEnded = true;
        if (!t.confirmed && !t.killed) this.unconfirmed(t);
    }

    startCharge(a, now) {
        const r = this.report;
        if (r && r.moving && now - r.t < TURN) a.w = r.w;
        const rate = this.book.chargeRate(a.skill, this.baseSpeed, this.abn);
        a.ch = { rate, starts: this.book.stageStarts(a.skill, rate), arr: [], shown: 0, timer: null, relAt: undefined, relFwd: 0, pred: undefined, grant: 0, srvGrant: 0 };
        this.charge = a;
        this.armCharge(a);
    }
    stageDue(a, k) {
        const ch = a.ch;
        let j = -1;
        for (let i = Math.min(k, ch.starts.length) - 1; i >= 0; i--) if (ch.arr[i] !== undefined) { j = i; break; }
        if (j < 0 || !this.latency.ready) return a.tFwd + ch.starts[k];
        return ch.arr[j] - this.latency.rtt + ch.starts[k] - ch.starts[j];
    }
    armCharge(a) {
        const ch = a.ch;
        this.drop(ch.timer); ch.timer = null;
        if (a.ended || a.killed || ch.relAt !== undefined) return;
        const k = ch.shown + 1;
        if (k >= ch.starts.length || ch.arr[k - 1] === undefined) return;
        ch.timer = this.at(Math.max(this.stageDue(a, k), this.clock.now()), () => {
            ch.timer = null;
            if (a.ended || ch.relAt !== undefined || ch.shown >= k || !this.live) return;
            this.chargeStage(a, k);
            this.armCharge(a);
        });
    }
    stopCharge(a) { if (a && a.ch) { this.drop(a.ch.timer); a.ch.timer = null; } }
    chargeStage(a, k) {
        a.ch.shown = k;
        const r = this.report && this.report.t > a.tStart ? this.report : null;
        this.mod.send('S_ACTION_STAGE', 9, {
            gameId: this.gameId, loc: r ? r.loc : a.loc, w: r ? r.w : a.w, templateId: this.templateId,
            skill: { reserved: 0, npc: false, type: 1, huntingZoneId: 0, id: a.skill },
            stage: k, speed: a.speed, projectileSpeed: a.speed, id: a.cid, effectScale: this.book.scale(a.skill),
            moving: !!(r && r.moving), dest: ZERO, target: 0n, animSeq: [],
        });
    }
    stageAt(a, t, now) {
        const ch = a.ch;
        if (!a.confirmed || !this.latency.ready) return -1;
        const sure = 3 + Math.min(12, this.latency.jitter), rtt = this.latency.rtt;
        let k = 0;
        for (let i = 1; i < ch.starts.length; i++) {
            const seen = ch.arr[i] !== undefined, at = seen ? ch.arr[i] - rtt : this.stageDue(a, i);
            if (!seen && now > at + rtt + sure + PERIOD) return -1;
            if (Math.abs(t - at) < sure + (seen ? 0 : PERIOD)) return -1;
            if (at < t) k = i;
        }
        return k;
    }
    release(id, now, tRel) {
        const a = this.act;
        if (!a || a.ended || a.skill !== id || !a.ch || a.ch.relAt !== undefined) return;
        const ch = a.ch;
        ch.relAt = tRel;
        this.stopCharge(a);
        const k = this.stageAt(a, tRel, now), shot = k < 0 ? 0 : this.book.chargeShot(id, k);
        ch.pred = shot;
        if (!shot) return;
        ch.grant = shot; ch.relFwd = tRel;
        this.mod.send('S_GRANT_SKILL', 3, { skill: { reserved: 0, npc: false, type: 1, huntingZoneId: 0, id: shot } });
    }
    onGrant(e) {
        if (!this.active) return;
        const id = e.skill.id;
        const a = this.charge;
        if (!a || !a.ch || a.ch.srvGrant || !this.book.shotOf(a.skill, id)) return;
        return this.granted(a, id);
    }
    granted(a, id, byPress) {
        const ch = a.ch;
        ch.srvGrant = id;
        a.srvEnded = true;
        if (a.sid !== null) this.bySid.delete(a.sid);
        this.stopCharge(a);
        if (!ch.grant) return undefined;
        return ch.grant === id ? false : undefined;
    }

    winShown(cur, ref, need) {
        if (!cur.emu) return ref + need / (cur.speed * cur.d.tr);
        return Math.min(cur.tStart, ref) + need / (Math.max(cur.shown, cur.speed) * cur.d.tr);
    }
    behind(now) { return this.lastFwd > now; }
    releaseAt() { return this.lastFwd += 1; }
    tooLong(until, now) { return until > now + this.settings.maxHold; }
    passOpen(p, d, r, cur, now) {
        if (!cur.d || p.name === 'C_NOTIMELINE_SKILL') return 0;
        if (r.via !== 'connect' && (d.type === 'connect' || this.book.sameSkill(r.cast, cur.skill))) return 0;
        const need = d.spt === 'rearCancelOnly' ? cur.d.rear : this.book.window(d.spt, cur.d);
        if (!(need > 0)) return 0;
        const ref = this.winRef(cur);
        if (now < this.winShown(cur, ref, need) - 6) return 0;
        const at = ref + need / (cur.speed * cur.d.tr) + PASS_GUARD;
        return at > now + 0.5 ? at : 0;
    }
    winOpen(cur, ref, w, d) {
        const plain = ref + w + this.margin(cur.skill);
        if (d.type === 'connect' && d.spt === 'rearCancel') return plain;
        if (cur.tWin !== undefined || !this.latency.ready) return plain + PERIOD;
        if (!this.tick.ready(this.clock.now())) return plain + PERIOD;
        const rtt = this.latency.rtt, confirmed = cur.tConfirm !== undefined;
        const start = confirmed ? cur.tConfirm : cur.tFwd + rtt;
        const g = TICK_GUARD + (confirmed ? 0 : Math.min(4, this.latency.jitter * 0.5));
        return Math.max(plain, this.tick.next(start + w + g) - rtt + this.margin(cur.skill, true));
    }

    winRef(cur) {
        if (cur.tWin !== undefined) return cur.tWin;
        const seen = cur.tConfirm;
        if (seen === undefined || !this.latency.ready) return cur.tFwd;
        return Math.max(cur.tFwd, seen - this.latency.rtt);
    }

    second(a, at, resent) {
        if (resent) a.tWin = undefined;
        else if (a.tWin === undefined) a.tWin = this.latency.ready ? Math.max(a.tFwd, at - this.latency.rtt) : at;
        a.tFwd = at; a.two = true;
        this.armTeleport(a);
        this.armEnd(a);
        this.drop(a.confirmTimer);
        a.confirmTimer = this.at(at + this.confirmTimeout(), () => this.unconfirmed(a));
    }

    nextFakeId() { this.fakeId = this.fakeId >= 0xfffffff0 ? 0x80000000 : this.fakeId + 1; return this.fakeId; }
    confirmTimeout() { return this.latency.ready ? Math.max(180, this.latency.p90 * 2 + 120) : 400; }

    expirePresses(now) {
        while (this.presses.length && now - this.presses[0].t > PRESS_TTL) this.presses.shift();
    }

    takePress(id, exactOnly) {
        const ps = this.presses, g = this.book.group(id);
        let i = exactOnly ? -1 : ps.findIndex(r => r.cast === id && r.act && !r.act.killed && !r.act.confirmed);
        if (i < 0) i = ps.findIndex(r => r.cast === id);
        if (i < 0) i = ps.findIndex(r => r.id === id);
        if (i < 0 && !exactOnly) i = ps.findIndex(r => this.book.group(r.id) === g);
        if (i < 0) return null;
        const r = ps[i];
        this.presses = ps.filter((x, j) => j > i || (j < i && this.book.group(x.id) !== g));
        return r;
    }

    blockOf(id) {
        const d = this.book.get(id);
        return !!(d && d.type === 'defence' && this.cls.blocks.indexOf(this.book.group(id)) !== -1);
    }

    extra(id, d) {
        if (d.type === 'shortTel') return !!this.cls.teleports[this.book.group(id)];
        if (d.type === 'dash') return this.dashOf(id);
        if (d.type === 'catchBack') return this.backOf(id);
        if (d.type === 'movingCharge') return this.book.charging(id);
        if (this.cls.shown.indexOf(this.book.group(id)) !== -1 || this.cls.shown.indexOf(Number(id)) !== -1) return true;
        if (d.type === 'drain' || d.type === 'drain_back') return !!this.cls.holds[this.book.group(id)];
        return this.book.aim(d) || (d.type === 'movingSkill' && this.book.shot(id));
    }
    walks(d) { return !!d && (d.type === 'shootingmovingskill' || this.keepsWay(d)); }
    keepsWay(d) { return this.cls.lockOn && !!d && d.type === 'movingSkill'; }
    setWalking(on) {
        if (!this.cls.lockOn || on === this.walking) return;
        this.walking = on;
    }
    onCancel(e) {
        if (!this.active || !(this.cls.lockOn || this.cls.blocks.length)) return;
        if (!this.live || !this.behind(this.clock.now())) return;
        const copy = Object.assign({}, e);
        this.at(this.releaseAt(), () => this.mod.send('C_CANCEL_SKILL', 3, copy));
        return false;
    }

    startTeleport(a, dest) {
        const t = this.cls.teleports[this.book.group(a.skill)], T = a.tele = { to: null, loc: null, staged: false, srvMoved: false, due: false, endDue: false, landAt: 0, report: null, timers: [] };
        if (!t || !dest || !(dest.x || dest.y)) return;
        const dx = dest.x - a.loc.x, dy = dest.y - a.loc.y, d = Math.sqrt(dx * dx + dy * dy), b = Math.min(t.back, d);
        if (!(d > 0)) return;
        T.to = { x: dest.x - dx / d * b, y: dest.y - dy / d * b, z: Math.ceil(dest.z - t.up) };
        this.armTeleport(a);
    }
    armTeleport(a) {
        const T = a.tele;
        if (!T || !T.to || a.ended) return;
        this.stopTeleport(a);
        const t = this.cls.teleports[this.book.group(a.skill)];
        if (t.behind) { if (!T.loc) T.timers.push(this.at(a.tFwd + t.move / a.speed, () => this.land(a))); return; }
        const at = a.tFwd + t.stage / a.speed;
        if (!T.staged) T.timers.push(this.at(at, () => {
            if (a.ended || T.staged || !this.live) return;
            T.staged = true;
            this.mod.send('S_ACTION_STAGE', 9, {
                gameId: this.gameId, loc: a.loc, w: a.w, templateId: this.templateId,
                skill: { reserved: 0, npc: false, type: 1, huntingZoneId: 0, id: a.skill },
                stage: 1, speed: a.speed, projectileSpeed: a.speed, id: a.cid, effectScale: this.book.scale(a.skill),
                moving: false, dest: ZERO, target: 0n, animSeq: [],
            });
        }));
        if (!T.loc) T.timers.push(this.at(at + t.move, () => this.land(a)));
    }
    stopTeleport(a) {
        if (!a.tele) return;
        for (const t of a.tele.timers) this.drop(t);
        a.tele.timers = [];
    }
    land(a) {
        const T = a.tele;
        if (a.ended || T.loc) return;
        if (!a.confirmed) { T.due = true; return; }
        T.landAt = this.clock.now();
        const b = T.target ? this.backstabTo(T.target, a.skill, T.landAt) : null;
        if (b) { T.to = b.to; T.w = b.w; }
        if (!this.live) return;
        T.loc = T.to; this.pos = T.to; this.posAt = T.landAt;
        if (T.w !== undefined) a.w = T.w;
        this.mod.send('S_INSTANT_MOVE', 3, { gameId: this.gameId, loc: T.to, w: a.w });
        if (T.endDue) this.naturalEnd(a);
    }
    backOf(id) {
        const d = this.book.get(id), t = this.cls.teleports[this.book.group(id)];
        return !!(d && d.type === 'catchBack' && t && t.behind);
    }
    backstabTo(target, skill, now) {
        const t = this.cls.teleports[this.book.group(skill)], n = this.npcs.get(String(target)), loc = n && this.npcLoc(target, now);
        if (!t || !t.behind || !loc) return null;
        return { to: { x: loc.x - Math.cos(n.w) * t.behind, y: loc.y - Math.sin(n.w) * t.behind, z: loc.z }, w: n.w };
    }
    startBackstab(a, b) {
        a.tele = { to: b.to, w: b.w, target: b.target, loc: null, staged: true, srvMoved: false, due: false, endDue: false, landAt: 0, report: null, timers: [] };
        this.armTeleport(a);
    }
    holdReport(a, e) {
        if (!a.tele || !a.emu || !this.live || a.tele.srvMoved || !a.tele.loc) return;
        a.tele.report = Object.assign({}, e);
        return false;
    }
    onMove(e) {
        if (!this.isMe(e.gameId)) { if (!e.$silenced) this.npcAt(e.gameId, e.loc, e.w); return; }
        if (!this.active || !Object.keys(this.cls.teleports).length) return;
        const now = this.clock.now();
        const a = [this.act, this.prev].find(x => x && x.tele && x.confirmed && !x.srvEnded && !x.tele.srvMoved);
        if (!a) return;
        const T = a.tele, report = T.report;
        T.srvMoved = true; T.report = null;
        const off = T.to ? Math.sqrt((e.loc.x - T.to.x) ** 2 + (e.loc.y - T.to.y) ** 2) : Infinity, up = T.to ? e.loc.z - T.to.z : Infinity;
        if (T.loc && off <= LAND_TOL && Math.abs(up) <= LAND_TOL) {
            if (report) this.mod.send('C_NOTIFY_LOCATION_IN_ACTION', 4, Object.assign(report, { loc: e.loc }));
            return false;
        }
        T.loc = e.loc; this.pos = e.loc; this.posAt = now;
        if (!a.ended) { this.stopTeleport(a); if (T.endDue) a.endTimer = this.at(now, () => this.naturalEnd(a)); }
    }
    missedMove(a, e) {
        const T = a.tele;
        T.report = null;
        if (T.loc && !T.srvMoved && this.live) this.mod.send('S_INSTANT_MOVE', 3, { gameId: this.gameId, loc: e.loc, w: e.w });
    }

    dashOf(id) {
        const d = this.book.get(id);
        return !!(d && d.type === 'dash' && this.cls.dashes.indexOf(this.book.group(id)) !== -1);
    }
    npcAt(id, loc, w, dest, speed) {
        if (!this.cls.dashes.length || !loc) return;
        const k = String(id), n = this.npcs.get(k);
        const walks = dest && speed > 0 && (dest.x !== loc.x || dest.y !== loc.y);
        this.npcs.set(k, { loc, w: typeof w === 'number' ? w : n ? n.w : 0, t: this.clock.now(), dest: walks ? dest : null, speed: walks ? speed : 0 });
        if (this.npcs.size > 512) this.npcs.delete(this.npcs.keys().next().value);
    }
    npcLoc(id, now) {
        const n = this.npcs.get(String(id));
        if (!n) return null;
        if (!n.dest) return n.loc;
        const dx = n.dest.x - n.loc.x, dy = n.dest.y - n.loc.y, len = Math.sqrt(dx * dx + dy * dy);
        const k = Math.min(1, n.speed * (now - n.t) / 1000 / len);
        return { x: n.loc.x + dx * k, y: n.loc.y + dy * k, z: n.loc.z + (n.dest.z - n.loc.z) * k };
    }
    dashTo(e, now) {
        const t = e && e.targets && e.targets[0];
        if (!t || !t.gameId || !e.loc) return null;
        const loc = this.npcLoc(t.gameId, now);
        if (!loc) return null;
        const dist = Math.sqrt((loc.x - e.loc.x) ** 2 + (loc.y - e.loc.y) ** 2);
        return dist <= DASH_REACH ? { target: t.gameId, loc, dist } : null;
    }
    sendDash(a, now) {
        const D = a.dash;
        if (a.ended || a.killed || D.at) return;
        D.to = this.npcLoc(D.target, now) || D.to; D.at = now;
        if (!this.live) return;
        D.sent = true;
        this.mod.send('S_INSTANT_DASH', 3, { gameId: this.gameId, target: D.target, unk: 0, loc: D.to, w: a.w });
    }
    onDash(e) {
        if (!this.isMe(e.gameId)) { if (!e.$silenced) this.npcAt(e.gameId, e.loc, e.w); return; }
        if (!this.active) return;
        const a = [this.act, this.prev].find(x => x && x.dash && x.confirmed && !x.killed && !x.dash.srv);
        if (!a) return;
        const D = a.dash, off = Math.sqrt((e.loc.x - D.to.x) ** 2 + (e.loc.y - D.to.y) ** 2);
        D.srv = e.loc;
        if (D.sent) return off <= DASH_TOL || a.ended ? false : undefined;
        return a.emu && a.ended && this.live ? false : undefined;
    }

    endClient(a, type, loc, w, quiet) {
        if (a.ended) return;
        a.ended = true; a.endType = type; a.clientEnded = true;
        this.drop(a.endTimer); a.endTimer = null;
        this.stopTeleport(a);
        this.stopCharge(a);
        a.sentEndLoc = loc;
        if (this.act === a) { this.act = null; this.prev = a; }
        if (quiet) return;
        if (!this.live && !a.emu) return;
        a.endSent = true;
        this.mod.send('S_ACTION_END', 5, {
            gameId: this.gameId, loc, w, templateId: this.templateId,
            skill: { reserved: 0, npc: false, type: 1, huntingZoneId: 0, id: a.skill }, type, id: a.cid,
        });
    }

    naturalEnd(a) {
        a.endTimer = null;
        if (a.ended) return;
        const now = this.clock.now(), T = a.tele;
        if (T && !T.loc) { T.endDue = true; return; }
        let loc = a.loc, w = a.w, src = 'start';
        const walks = this.walks(a.d);
        const dist = walks ? 0 : this.book.dist(a.skill);
        const walked = this.pos && this.posAt > a.tStart;
        if (T) { if (T.loc) { loc = T.loc; src = 'land'; } }
        else if (a.notifyLoc && (!walks || now - a.notifyAt <= 150)) { loc = a.notifyLoc; src = 'notify'; }
        else if (dist) { loc = { x: a.loc.x + Math.cos(a.w) * dist, y: a.loc.y + Math.sin(a.w) * dist, z: a.notifyLoc ? a.notifyLoc.z : a.loc.z }; src = 'dist'; }
        else if (walked) { loc = this.pos; w = this.w; src = 'pos'; }
        else if (a.notifyLoc) { loc = a.notifyLoc; src = 'notify-old'; }
        this.endClient(a, 0, loc, w);
    }

    unconfirmed(a) {
        a.confirmTimer = null;
        if (a.confirmed) return;
        this.answered();
        this.kill(a);
        this.dropTail(a);
    }

    kill(a) {
        a.killed = true;
        this.bf.killed(a);
        this.drop(a.confirmTimer); a.confirmTimer = null;
        const i = this.presses.indexOf(a.press);
        if (i >= 0) this.presses.splice(i, 1);
        if (!a.ended) this.endClient(a, 6, this.pos && this.posAt > a.tStart ? this.pos : a.notifyLoc || a.loc, a.w);
        const c = a.press && a.press.plan.cur;
        if (c && !c.srvEnded && !this.act) this.ghost = c;
    }

    onStage(e) {
        if (!this.isMe(e.gameId)) { if (!e.$silenced) this.npcAt(e.gameId, e.loc, e.w); return; }
        if (!this.active) return;
        const now = this.clock.now(), id = e.skill.id;
        if (!e.stage && this.cls.staGear.length) this.readGear(this.book.get(id), now);

        const known = this.bySid.get(e.id);
        if (known) {
            if (known.ch && e.stage > 0 && known.ch.arr[e.stage] === undefined) known.ch.arr[e.stage] = now;
            if (!known.emu) return known.endSent ? false : undefined;
            if (known.ended) return false;
            if (known.ch) {
                const ours = known.ch.shown >= e.stage;
                if (!ours) known.ch.shown = e.stage;
                this.armCharge(known);
                if (ours) return false;
            }
            if (known.tele) {
                if (known.tele.staged) return false;
                known.tele.staged = true;
            }
            e.id = known.cid;
            return true;
        }

        if (e.stage > 0) return;

        this.answered();
        this.refStreak = 0; delete this.refusedAt[this.book.group(id)];
        const rec = this.takePress(id, false);
        let sent = rec;
        if (rec && rec.id !== id) {
            const i = this.presses.findIndex(r => r.id === id && r.t >= rec.t);
            if (i >= 0) { sent = this.presses[i]; this.presses.splice(i, 1); }
        }
        if (sent && sent.tFwd <= now && !this.crossed(sent, now)) this.latency.add(now - sent.tFwd);
        const a = rec && rec.act;

        if (a && !a.killed && a.displaced && a.skill === id) {
            this.drop(a.confirmTimer); a.confirmTimer = null;
            a.killed = true;
        }

        if (a && !a.killed && a.skill === id) {
            a.sid = e.id; a.confirmed = true; a.tConfirm = now; a.srvLoc = e.loc; a.srvW = e.w; a.srvSpeed = e.speed;
            this.drop(a.confirmTimer); a.confirmTimer = null;
            this.bySid.set(e.id, a);
            this.book.learnScale(id, e.effectScale);
            this.learnSpeed(id, e.speed, rec, now);
            this.decayMargin(rec);
            const off = Math.abs(e.speed - a.speed) > 0.004;
            if (off) a.speed = e.speed;
            if (a.tele) { if (a.tele.due) this.land(a); else if (off) this.armTeleport(a); }
            if (a.dash) this.sendDash(a, now);
            if (a.ch) { a.ch.arr[0] = now; this.armCharge(a); }
            if (!a.ended && (off || this.tick.ready(now))) this.armEnd(a);
            return false;
        }

        if (a && !a.killed) {
            this.kill(a);
            this.dropTail(a);
        } else if (rec && !rec.plan.emulate) {
            if (rec.plan.open) this.decayMargin(rec);
        }

        const cur = this.act;
        if (cur && cur.emu && !cur.ended) { this.endClient(cur, 6, e.loc, e.w, !!cur.ch && cur.confirmed); if (!cur.confirmed) cur.displaced = true; }
        const rtt = this.latency.ready ? this.latency.rtt : 0;
        const real = {
            cid: e.id, sid: e.id, emu: false, skill: id, d: this.book.get(id),
            tStart: now, tFwd: rec ? (rtt ? Math.max(rec.tFwd, now - rtt) : rec.tFwd) : now - rtt, speed: e.speed > 0 ? e.speed : 1,
            loc: e.loc, w: e.w, ended: false, endType: -1, endSent: false, confirmed: true, tConfirm: now, srvLoc: e.loc, srvW: e.w, srvSpeed: e.speed,
            srvEnded: false, endTimer: null, confirmTimer: null, notifyLoc: null, notifyAt: 0, sentEndLoc: null, press: rec,
        };
        this.bf.cutAll(real.tFwd);
        if (this.act && !this.act.ended) { this.act.ended = true; this.prev = this.act; }
        if (!this.keepsWay(real.d)) this.walking = false;
        this.act = real; this.ghost = null;
        this.bf.shown(real);
        this.reactUntil = 0;
        this.bySid.set(e.id, real);
        if (this.bySid.size > 64) this.bySid.delete(this.bySid.keys().next().value);
        this.book.learnScale(id, e.effectScale);
        this.learnSpeed(id, e.speed, rec, now);
    }

    onEnd(e) {
        if (!this.isMe(e.gameId)) { if (!e.$silenced) this.npcAt(e.gameId, e.loc, e.w); return; }
        const a = this.bySid.get(e.id);
        if (!this.active && !(a && a.emu)) return;
        const now = this.clock.now();
        if (!a) return;
        this.bySid.delete(e.id);
        a.srvEnded = true;
        this.bf.cut(a, now - (this.latency.ready ? this.latency.rtt : 0));

        if (e.type === 0 && a.tConfirm !== undefined) {
            this.tick.add(now);
        }
        this.resendAfter(a, now);
        if (a.tele) this.missedMove(a, e);
        if (a.tail && e.type !== a.tail.press.plan.endType) this.dropTail(a);

        if (!a.emu) {
            if (a.endSent) return false;
            if (!a.ended) { a.ended = true; a.endType = e.type; }
            if (this.act === a) { this.act = null; this.prev = a; }
            return;
        }
        if (a.ended) {
            if (e.type === 0 && a.endType === 0 && this.settings.correctPosition && !this.act && this.prev === a && a.sentEndLoc && a.d && !this.walks(a.d)) {
                const dx = e.loc.x - a.sentEndLoc.x, dy = e.loc.y - a.sentEndLoc.y;
                const moved = this.pos && (Math.abs(this.pos.x - a.sentEndLoc.x) > 1 || Math.abs(this.pos.y - a.sentEndLoc.y) > 1);
                if (!moved && dx * dx + dy * dy > 30 * 30) {
                    this.mod.send('S_INSTANT_MOVE', 3, { gameId: this.gameId, loc: e.loc, w: e.w });
                }
            }
            return false;
        }
        this.drop(a.endTimer); a.endTimer = null;
        this.stopTeleport(a);
        this.stopCharge(a);
        a.ended = true; a.endType = e.type; a.clientEnded = true;
        if (this.act === a) { this.act = null; this.prev = a; }
        e.id = a.cid;
        return true;
    }

    onCannot(e) {
        if (!this.active) return;
        this.answered();
        const rec = this.takePress(e.skill.id, true);
        if (!rec) return;
        const a = rec.act;
        if (a && !a.confirmed && !a.killed) {
            const g = this.book.group(rec.plan.after || 0);
            this.margins[g] = Math.min(30, (this.margins[g] || 0) + (rec.plan.tick ? 1 : 4));
            if (this.live && a.packet && !a.retried && !a.ended && this.act === a) {
                const now = this.clock.now();
                a.retried = true;
                a.tFwd = rec.tFwd = now; this.lastFwd = Math.max(this.lastFwd, now);
                this.presses.push(rec);
                this.drop(a.confirmTimer);
                a.confirmTimer = this.at(now + this.confirmTimeout(), () => this.unconfirmed(a));
                this.armTeleport(a);
                this.armEnd(a);
                this.mod.send(a.packet.name, a.packet.v, a.packet.data);
                return;
            }
            const now = this.clock.now();
            this.refusedAt[this.book.group(a.skill)] = now;
            this.refStreak++; this.lastRefusal = now;
            this.kill(a);
            this.dropTail(a);
        } else {
            const now = this.clock.now(), g = this.book.group(rec.cast);
            if (this.refusedAt[g] !== undefined) this.refusedAt[g] = now;
            if (this.refStreak >= 2) this.lastRefusal = now;
        }
    }

    resendAfter(a, now) {
        if (!this.latency.ready) return;
        const rtt = this.latency.rtt;
        const tol = 1 + Math.min(3, this.latency.jitter * 0.25);
        for (const rec of this.presses) {
            if (rec.waitFor !== a || rec.resent || !rec.packetCopy) continue;
            rec.resent = true;
            if (rec.tFwd > now - rtt + tol) continue;
            const wait = this.book.aim(this.book.get(rec.id)) ? AIM_RESEND : 1;
            this.at(Math.max(now, rec.tFwd) + wait, () => {
                if (!this.live || this.presses.indexOf(rec) === -1) return;
                if (!rec.packetCopy || !rec.packetCopy.name) return;
                const f = rec.act;
                if (f && (f.killed || f.confirmed || f.ended || f.retried)) return;
                rec.tFwd = this.clock.now();
                if (f) { f.retried = true; this.second(f, rec.tFwd, true); this.lastFwd = Math.max(this.lastFwd, rec.tFwd); }
                this.mod.send(rec.packetCopy.name, rec.packetCopy.v, rec.packetCopy.data);
            });
        }
    }

    crossed(rec, now) { return !!rec.resent && this.latency.ready && now - rec.tFwd < this.latency.min / 2; }

    passInFlight(now) {
        if (!this.latency.ready) return null;
        const since = now - (this.latency.rtt + 2 * this.latency.jitter + 10);
        for (const rec of this.presses) if (!rec.plan.emulate && !IGNORED.has(rec.plan.reason) && rec.tFwd > since) return rec;
        return null;
    }

    decayMargin(rec) {
        if (!rec.plan.after) return;
        const g = this.book.group(rec.plan.after);
        if (this.margins[g] > 0) this.margins[g] = Math.max(0, this.margins[g] - 0.25);
    }

    onResult(e) {
        if (!this.active || !e.reaction || !e.reaction.enable || !this.isMe(e.target)) return;
        let dur = 0;
        for (const s of e.reaction.animSeq || []) dur += s.duration;
        this.reaction(dur);
    }

    reaction(dur) {
        this.reactUntil = this.clock.now() + Math.max(dur, 300);
        this.bf.cutAll(this.clock.now() - (this.latency.ready ? this.latency.rtt : 0));
        const a = this.act;
        if (a && a.emu && !a.ended) {
            this.drop(a.endTimer); a.endTimer = null;
            this.stopTeleport(a);
            this.stopCharge(a);
            a.ended = true; a.endType = 9; a.clientEnded = true;
            this.act = null; this.prev = a;
        }
    }

    cooling(id, now) {
        const u = this.cdUntil.get(id);
        return u !== undefined && now < u - (this.latency.ready ? this.latency.rtt : 0) + COOL_GUARD;
    }
    onCooldown(e) {
        if (this.active && this.book.charging(e.skill.id)) {
            this.cdUntil.set(e.skill.id, this.clock.now() + e.cooldown);
        }
        if (!this.live || !this.settings.cooldownComp || !this.latency.ready || !(e.cooldown > 0)) return;
        const comp = Math.floor(this.latency.min - this.settings.margin - 2);
        if (comp <= 0) return;
        e.cooldown = Math.max(0, e.cooldown - comp);
        return true;
    }
}

module.exports = { Core, NONE, EMU_TYPES };
