'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const HASTE = 1.25;
const VITAE = 8018, TEARS = 8022, LIFE = 8027;
const BLAZE = [
    [27070, VITAE, 'Arun\'s Vitae'],
    [27080, VITAE, 'Arun\'s Vitae'],
    [27090, LIFE, 'Thrall of Life'],
    [27100, TEARS, 'Arun\'s Tears'],
];
const HASTENED = [[23, 'Metamorphic Smite'], [7, 'Mana Infusion'], [10, 'Resurrect'], [34, 'Thrall of Wrath']];

module.exports = profile({
    key: 'mystic',
    name: 'Elin Mystic',
    templateId: 11008,
    defaults: {},
    speedOfBase: true,
    fixedTypes: ['movingSkill'],
    lockOn: true,
    teleports: { 17: { stage: 218, move: 16, back: 16, up: 15 } },
    shown: [10, 13, 14, 15, 16, 29, 902, 903],
    peace: [901, 902, 903],
    holds: { 2: { end: 11, tap: 70 } },
    glyphSpeeds: [
        { group: 23, glyphs: { 27042: 1.25 } },
        { group: 7, glyphs: { 27044: 1.25 } },
        { group: 10, glyphs: { 27049: 1.4, 27079: 1.4 } },
        { group: 34, glyphs: { 27057: 1.3 } },
    ],
    boosts: BLAZE.map(b => ({ buff: b[0], cat: b[1], mul: HASTE, start: false })),
    status(core) {
        const f = g => core.book.glyphF[g], known = HASTENED.every(h => f(h[0]) !== null);
        const on = HASTENED.filter(h => f(h[0]) > 1).map(h => h[1] + ' x ' + f(h[0]));
        return ['cast speed glyphs: ' + (known ? on.join(', ') || 'none on' : 'not known yet (the glyph list comes at login)')]
            .concat(BLAZE.filter(b => core.abn.has(b[0])).map(b => 'Blazing buff on (' + b[2] + ' x ' + HASTE + ')'));
    },
});
