'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

module.exports = profile({
    key: 'berserker',
    name: 'Elin Berserker',
    templateId: 11004,
    defaults: {},
    peace: [901],
    speedOfBase: true,
    glyphSpeeds: [{ group: 4, glyphs: { 24050: 1.25 } }],
    blocks: [2],
    dashes: [31],
    fixedTypes: ['dash'],
    rearOnly: { 1: 180 },
    charges: {
        glyphs: [{ group: 3, glyphs: { 24067: 1.25 } }, { group: 10, glyphs: { 24052: 1.25 } }],
        buffs: { 400500: 1.2, 400501: 1.4 },
    },
});
