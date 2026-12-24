'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const BLAZING = 22035, BLAZE = 22060;

module.exports = profile({
    key: 'lancer',
    name: 'Elin Lancer',
    templateId: 11002,
    predictors: ['lancer-sp'],
    defaults: {},
    glyphSpeeds: [{ group: 4, glyphs: { 22056: 1.25 } }],
    staGlyphs: { 22567: [2026, -100] },
    boosts: [
        { buff: BLAZE, cat: 2003, mul: 1.25, start: false },
        { buff: 201550, cat: 2018, mul: 1.2, start: true },
    ],
    status(core) {
        const shout = core.book.glyphF[4], lines = [];
        lines.push('Challenging Shout speed glyph ' + (shout === null ? 'not known yet (the glyph list comes at login)' : shout > 1 ? 'on (x ' + shout + ')' : 'off') +
            (core.glyphs.get(BLAZING) || core.abn.has(BLAZE) ? ', Shield Bash speed glyph on, its buff ' + (core.abn.has(BLAZE) ? 'on (Onslaught x 1.25)' : 'off') : ''));
        return lines;
    },
});
