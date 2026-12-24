'use strict';
// elin-sp 0.22.0

const { profile } = require('../../lib/profile');

const BLAST = 30020, BARRAGE = 30050;
const BURST_FIRE = 91005;
const CHEAP_GLYPH = 30046;

module.exports = profile({
    key: 'gunner',
    name: 'Elin Gunner',
    templateId: 11010,
    defaults: {},
    endBuffs: [10152000],
    staGlyphs: { [CHEAP_GLYPH]: [BURST_FIRE, -10] },
    staGear: [[BURST_FIRE, -5]],
    status: core => [[BLAST, 'Swift Blast'], [BARRAGE, 'Swift Arcane Barrage']].filter(b => core.abn.has(b[0])).map(b => b[1] + ' buff on').concat(
        'Burst Fire cost: glyph ' + (core.glyphs.get(CHEAP_GLYPH) ? '-10' : 'off') + ', chest roll ' + (core.gear[0] === undefined ? 'not known until the first shot' : core.gear[0] ? '-5' : 'off')),
});
