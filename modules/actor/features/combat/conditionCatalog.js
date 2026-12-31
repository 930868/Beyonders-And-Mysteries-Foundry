export const PHYSICAL_CONDITIONS = Object.freeze([
    {key:"prone", name:"Prone", description:"−2d on melee and ranged attacks; adjacent attackers receive −1 difficulty against them."},
    {key:"grappled", name:"Grappled", description:"Zero movement and −2d on everything that requires the arms. Whoever grapples is also occupied."},
    {key:"immobilized", name:"Immobilized", description:"Zero movement, −2d on Dodge, but the arms respond if they are free."},
    {key:"stunned", name:"Stunned", description:"Loses the main action of the next turn and cannot react until acting again."},
    {key:"slowed", name:"Slowed", description:"Half movement and no running or jumping action."},
    {key:"blinded", name:"Blinded", description:"Automatic failure on everything that depends on seeing. +3 to attack and Dodge difficulty; cannot choose a target beyond touch range."},
    {key:"deafened", name:"Deafened", description:"Automatic failure on everything that depends on hearing. Immune to effects that require listening, including beneficial ones."},
    {key:"silenced", name:"Silenced", description:"Does not speak, chant, or cast anything that requires voice, incantation, or declared concentration. An effect already in progress continues."},
    {key:"paralyzed", name:"Paralyzed", description:"Conscious and with no action at all, not even reactive. Attacks against them receive −2 difficulty."},
    {key:"petrified", name:"Petrified", description:"Turned to stone. Does not act, does not perceive, and does not age; counts as an object with hardness equivalent to Stamina 8. Aggravated damage suffered in this state is permanent."},
    {key:"offGuard", name:"Off-Guard", description:"Loses the benefit of Dodge and cover against one specific attack."},
    {key:"flanked", name:"Flanked", description:"Attacked by two or more enemies from opposite directions. −1 to the difficulty of melee attacks against them."}
]);

export const MENTAL_CONDITIONS = Object.freeze([
    {key:"frightened", name:"Frightened", description:"Cannot voluntarily approach the source and suffers −2d on every roll while able to see it."},
    {key:"confused", name:"Confused", description:"Loses fine control of their action: the Narrator chooses a plausible target or direction among those available, and the character cannot cast a Beyonder Effect."},
    {key:"apathetic", name:"Apathetic", description:"Takes no initiative. Only reacts, and only to what affects them directly."},
    {key:"asleep", name:"Asleep", description:"Unconscious and Off-Guard. Dreams, and is therefore accessible to dream effects."},
    {key:"charmed", name:"Charmed", description:"Does not attack the source nor act against its declared interest, and treats it as a trusted person. Does not obey absurd orders nor kill themself."},
    {key:"dominated", name:"Dominated", description:"Obeys direct orders from the source, including in combat. An order that demands their own death or betrays a mental anchor grants a new immediate roll."},
    {key:"possessed", name:"Possessed", description:"Another consciousness operates the body. The player loses control of the character and the Narrator runs them."},
    {key:"maddened", name:"Maddened", description:"Loses their reason for a scene: acts on the compulsion the effect planted, does not recognize allies, and does not cast with precision. Imposes 1 Stability roll at the end."}
]);

export const CONDITION_CATALOG = Object.freeze(Object.fromEntries([
    ...PHYSICAL_CONDITIONS.map(condition => [condition.key, {...condition, category:"physical"}]),
    ...MENTAL_CONDITIONS.map(condition => [condition.key, {...condition, category:"mental"}]),
    ["exhausted", {key:"exhausted", name:"Exhausted", category:"physical"}],
    ["bleeding", {key:"bleeding", name:"Bleeding", category:"lasting"}],
    ["burning", {key:"burning", name:"Burning", category:"lasting"}],
    ["poisoned", {key:"poisoned", name:"Poisoned", category:"lasting"}],
    ["sick", {key:"sick", name:"Sick", category:"lasting"}],
    ["corrupted", {key:"corrupted", name:"Corrupted", category:"lasting"}],
    ["pinned", {key:"pinned", name:"Pinned", category:"social"}],
    ["exposed", {key:"exposed", name:"Exposed", category:"social"}],
    ["discredited", {key:"discredited", name:"Discredited", category:"social"}],
    ["captivated", {key:"captivated", name:"Captivated", category:"social"}],
    ["subjugated", {key:"subjugated", name:"Subjugated", category:"social"}],
    ["outraged", {key:"outraged", name:"Outraged", category:"social"}]
]));

const EFFECT_MAKER_SEVERITY = Object.freeze({
    prone:1, slowed:1, stunned:1, deafened:1, offGuard:1,
    blinded:2, silenced:2, immobilized:2, frightened:2, confused:2,
    burning:2, poisoned:2, bleeding:2,
    asleep:3, charmed:3, sick:3, exhausted:3, apathetic:3,
    paralyzed:4, dominated:4,
    possessed:5, maddened:5, petrified:5
});

export const EFFECT_MAKER_CONDITIONS = Object.freeze(Object.fromEntries(
    Object.entries(EFFECT_MAKER_SEVERITY).map(([key, severity]) => {
        const condition = CONDITION_CATALOG[key];
        return [key, {label:condition?.name ?? key, severity, kind:condition?.category === "mental" ? "mental" : "physical"}];
    })
));

export function getConditionDefinition(key) {
    const raw = String(key ?? "").split(".").at(-1);
    const aliases = {grapple:"grappled", bleedingLevel:"bleeding", burningMystical:"burning", sickMystical:"sick"};
    return CONDITION_CATALOG[aliases[raw] ?? raw] ?? null;
}

export function getConditionLabel(key) {
    const definition = getConditionDefinition(key);
    return definition?.name ?? String(key ?? "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, char => char.toUpperCase());
}
