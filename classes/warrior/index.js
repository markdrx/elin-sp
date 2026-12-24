'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

module.exports = profile({
    key: 'warrior',
    name: 'Elin Warrior',
    templateId: 11001,
    defaults: {},
    peace: [901],
    dashes: [16],
    fixedTypes: ['dash'],
    teleports: { 22: { behind: 80, move: 180 } },
    speedOfBase: true,
    rearOnly: {
        10: -1,
        19: 350,
        30: 650,
        31: 650,
    },
    boosts: [
        { buff: 101750, cat: 1001, mul: 1.2, start: false },
    ],
});
