'use strict';
// elin-sp 0.22.0

const fs = require('fs');
const path = require('path');
const { RealClock } = require('./lib/clock');
const { SkillBook } = require('./lib/skills');
const { Core, NONE } = require('./lib/core');
const { DEFAULTS, fillClasses } = require('./settings-migrator');
const CLASSES = require('./classes');

let VERSION = null;
try { VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'module.json'), 'utf8')).version; } catch (e) {}

const TIMINGS = 'timings.json';
const PREDICTORS = ['osto-pr', 'ping-remover', 'pr-classic', 'skill-prediction', 'sp', 'ngsp', 'psp', 'ping-compensation', 'sp-test', 'kuma-prediction'];

class ElinSP {
    constructor(mod, inject) {
        inject = this.inject = inject || {};
        this.mod = mod;
        this.classes = inject.profiles || CLASSES;
        const s = mod.settings;
        for (const k of Object.keys(DEFAULTS)) if (s[k] === undefined) s[k] = k === 'classes' ? {} : DEFAULTS[k];
        fillClasses(s, this.classes);
        this.ownClock = !inject.clock;
        this.clock = inject.clock || new RealClock();
        if (this.ownClock && this.clock.setPrecise) this.clock.setPrecise(true);
        if (this.ownClock) this.clock.onError = e => { try { mod.error('clock: ' + ((e && e.stack) || e)); } catch (e2) {} };

        this.books = {};
        this.blockers = inject.blockers;
        if (!this.blockers) { try { this.blockers = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'blockers.json'), 'utf8')).blockers; } catch (e) { this.blockers = {}; } }

        this.core = null;
        this.core = new Core(mod, {
            clock: this.clock, settings: s,
            classFor: id => this.classFor(id),
            conflict: cls => this.conflict(cls),
        });
        this.saveTimer = this.ownClock ? setInterval(() => { if (this.clock.kick) this.clock.kick(); }, 60000) : null;
        this.commands();
    }

    classFor(templateId) {
        const cls = this.classes.find(c => c.templateId === templateId);
        if (!cls) return null;
        let book = this.books[cls.key];
        if (!book) {
            const inj = (this.inject.classes || {})[cls.key] || {}, dir = path.join(__dirname, 'classes', cls.key, 'data');
            let data = inj.data;
            if (!data) {
                try { data = JSON.parse(fs.readFileSync(path.join(dir, 'skills.json'), 'utf8')); } catch (e) {
                    this.mod.error('no skill table for ' + cls.name + ', so nothing is done on this character: ' + e.message);
                    return null;
                }
            }
            book = this.books[cls.key] = new SkillBook(data, { blockers: this.blockers, glyphSpeeds: cls.glyphSpeeds, charges: cls.charges, speedOfBase: cls.speedOfBase, fixedTypes: cls.fixedTypes, lockOn: cls.lockOn, holds: cls.holds, buffChain: cls.buffChain, rearOnly: cls.rearOnly, file: inj.learnedFile === undefined ? path.join(dir, TIMINGS) : inj.learnedFile });
            book.buffData = inj.buffs !== undefined ? inj.buffs : inj.data ? null : undefined;
            if (book.buffData === undefined) { try { book.buffData = JSON.parse(fs.readFileSync(path.join(dir, 'buffs.json'), 'utf8')); } catch (e) { book.buffData = null; } }
        }
        return { cls, book, settings: this.mod.settings.classes[cls.key] };
    }

    version() { return VERSION || (this.mod.info && this.mod.info.version) || '?'; }

    conflict(cls) {
        const m = this.mod.manager;
        if (!m || typeof m.isLoaded !== 'function') return null;
        for (const list of [PREDICTORS, (cls || NONE).predictors]) for (const n of list) { try { if (m.isLoaded(n)) return n; } catch (e) {} }
        return null;
    }

    commands() {
        const mod = this.mod, s = mod.settings, core = this.core;
        const say = m => mod.command.message(String(m).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        const num = v => Math.round(v * 10) / 10;
        const save = () => mod.saveSettings();
        const covered = () => this.classes.map(c => c.name).join(', ');
        const inGame = () => core.gameId !== null && core.cls !== NONE;
        const status = () => {
            const other = this.conflict(core.cls);
            const who = core.gameId === null ? 'not in game' : core.cls !== NONE ? core.cls.name : 'other character (template ' + core.templateId + '): inactive';
            say('elin-sp ' + this.version() + ' ' + (s.enabled ? 'on' : 'OFF') + (other ? ' (inactive: ' + other + ' is loaded, two skill predictors must not run together)' : '') + ', ' + who);
            if (!inGame()) { say('covers: ' + covered()); return; }
            const l = core.latency;
            say('attack speed ' + (core.baseSpeed || '?') + ', round trip ' + (l.ready ? num(l.rtt) + ' ms' : 'not measured yet'));
            for (const line of core.cls.status(core)) say(line);
            if (core.bf.data) say(core.bf.status());
        };
        const list = {
            $none: status,
            status,
            on() { s.enabled = true; save(); status(); },
            off() { core.destroyActions(); s.enabled = false; save(); status(); },
            buffs(v) {
                const want = v === 'on' ? true : v === 'off' ? false : v === undefined ? !s.buffs : null;
                if (want !== null && want !== !!s.buffs) { core.bf.reset(); s.buffs = want; save(); }
                say(inGame() ? core.bf.status() : 'buffs shown at once: ' + (s.buffs ? 'on' : 'OFF'));
            },
            $default() {
                say('esp [status|on|off|buffs on|buffs off]');
            },
        };
        mod.command.add('esp', list);
    }

    saveState() { try { return this.core.saveState(); } catch (e) { return null; } }
    loadState(st) {
        try { this.core.loadState(st); } catch (e) { this.core.fail('loadState', e); }
    }

    destructor() {
        if (this.saveTimer) clearInterval(this.saveTimer);
        try { this.mod.command.remove('esp'); } catch (e) {}
        this.core.destroy();
        if (this.ownClock && this.clock.destroy) this.clock.destroy();
    }
}

module.exports = ElinSP;
module.exports.NetworkMod = ElinSP;
