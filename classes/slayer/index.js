'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const BLAZE = [
    [23060, 3012, 1.25],
    [23061, 3012, 1.35],
    [23070, 3002, 1.25],
    [23080, 3003, 1.25],
];

module.exports = profile({
    key: 'slayer',
    name: 'Elin Slayer',
    templateId: 11003,
    defaults: {},
    peace: [901],
    speedOfBase: true,
    buffChain: true,
    dashes: [17],
    fixedTypes: ['dash'],
    rearOnly: { 23: 1330 },
    glyphSpeeds: [{ group: 15, glyphs: { 23060: 1.25 } }],
    boosts: [
        { buff: 301150, cat: 3003, mul: 1.2, start: true },
    ].concat(BLAZE.map(b => ({ buff: b[0], cat: b[1], mul: b[2], start: false }))),
});
