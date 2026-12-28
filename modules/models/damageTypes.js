export const DAMAGE_TYPE_OPTIONS = Object.freeze([
    {value:"bashing", label:"Bashing", track:"integrity"},
    {value:"lethal", label:"Lethal", track:"integrity"},
    {value:"aggravated", label:"Aggravated", track:"integrity"},
    {value:"mental", label:"Mental", track:"determination"},
    {value:"spiritual", label:"Spiritual", track:"spirituality"}
]);

export const DAMAGE_TYPE_LABELS = Object.freeze(Object.fromEntries(
    DAMAGE_TYPE_OPTIONS.map(option => [option.value, option.label])
));

export const INTEGRITY_DAMAGE_TYPES = Object.freeze(
    DAMAGE_TYPE_OPTIONS.filter(option => option.track === "integrity").map(option => option.value)
);

export const NON_INTEGRITY_DAMAGE_TYPES = Object.freeze(
    DAMAGE_TYPE_OPTIONS.filter(option => option.track !== "integrity").map(option => option.value)
);
