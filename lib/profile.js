'use strict';
// elin-sp 0.22.0

function profile(p) {
    return Object.freeze(Object.assign({
        predictors: [], speedOfBase: false, fixedTypes: [], lockOn: false, teleports: {}, shown: [], peace: [], holds: {}, buffChain: false, blocks: [], dashes: [], charges: null, glyphSpeeds: [], staGlyphs: {}, staGear: [], boosts: [], statBuffs: [], endBuffs: [],
        status: () => [],
    }, p, { defaults: Object.assign({}, p.defaults) }));
}

module.exports = { profile };
