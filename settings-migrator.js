'use strict';
// elin-sp 0.22.0

const DEFAULTS = {
    enabled: true,
    margin: 3,
    autoMargin: true,
    maxHold: 40,
    cooldownComp: true,
    correctPosition: true,
    buffs: true,
    classes: {},
};

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

module.exports = function MigrateSettings(fromVer, toVer, settings) {
    const out = Object.assign({}, DEFAULTS, isObject(settings) ? settings : {});
    out.classes = isObject(out.classes) ? Object.assign({}, out.classes) : {};
    return out;
};
module.exports.DEFAULTS = DEFAULTS;

module.exports.fillClasses = function fillClasses(s, classes) {
    if (!isObject(s.classes)) s.classes = {};
    for (const cls of classes) {
        const own = isObject(s.classes[cls.key]) ? s.classes[cls.key] : (s.classes[cls.key] = {});
        for (const k of Object.keys(cls.defaults)) if (own[k] === undefined) own[k] = cls.defaults[k];
    }
};
