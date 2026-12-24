'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const SWIFT_CABLE = 29036, SWIFT = 29090;
const BLAZING = 29010, BLAZE = 29030;

module.exports = profile({
    key: 'reaper',
    name: 'Elin Reaper',
    templateId: 11009,
    predictors: ['reaper-sp'],
    defaults: {},
    glyphSpeeds: [{ group: 12, glyphs: { 29026: 1.17, 29526: 1.25 } }],
    boosts: [{ buff: BLAZE, cat: 90003, mul: 1.25, start: false }],
    statBuffs: [{ buff: SWIFT, share: 0.5 }],
    status(core) {
        const burst = core.book.glyphF[12], on = id => core.glyphs.get(id), lines = [];
        lines.push('Shadow Burst speed glyph ' + (burst === null ? 'not known yet (the glyph list comes at login)' : burst > 1 ? 'on (x ' + burst + ')' : 'off') +
            (on(SWIFT_CABLE) || core.abn.has(SWIFT) ? ', Cable Step speed glyph on, its buff ' + (core.abn.has(SWIFT) ? 'on' : 'off') : '') +
            (on(BLAZING) || core.abn.has(BLAZE) ? ', Grim Strike speed glyph on, its buff ' + (core.abn.has(BLAZE) ? 'on (Double Shear x 1.25)' : 'off') : ''));
        return lines;
    },
});
