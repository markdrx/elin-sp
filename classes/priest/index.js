'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const HASTENED = [[17, 'Prayer of Peace'], [8, 'Mana Infusion'], [12, 'Resurrect']];

module.exports = profile({
    key: 'priest',
    name: 'Elin Priest',
    templateId: 11007,
    defaults: {},
    speedOfBase: true,
    fixedTypes: ['movingSkill'],
    lockOn: true,
    shown: [12, 31, 32, 902, 903, 410110],
    peace: [901, 902, 903],
    glyphSpeeds: [
        { group: 17, glyphs: { 28021: 2 } },
        { group: 8, glyphs: { 28044: 1.25, 28077: 1.25 } },
        { group: 12, glyphs: { 28045: 1.3 } },
    ],
    status(core) {
        const f = g => core.book.glyphF[g], known = HASTENED.every(h => f(h[0]) !== null);
        const on = HASTENED.filter(h => f(h[0]) > 1).map(h => h[1] + ' x ' + f(h[0]));
        return ['cast speed glyphs: ' + (known ? on.join(', ') || 'none on' : 'not known yet (the glyph list comes at login)')];
    },
});
