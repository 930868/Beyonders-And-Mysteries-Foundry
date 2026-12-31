import {MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG, MYTHICAL_FORM_RECOVERY_FLAG, getMythicalCreatureForm} from "../mysticism/mythicalCreatureForm.js";
import {getEffectiveBeyonderPowerVersion, normalizeIgnoreConditions} from "../../../models/beyonderPower.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";
import {getSocialConditionEffects} from "../social/socialCombatRules.js";
import {getSpiritualityMaximum as calculateSpiritualityMaximum} from "./spiritualityRules.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

export {getSpiritualityMaximum} from "./spiritualityRules.js";

export const INTEGRITY_STATE_FLAG = "integrityState";
const conditionIgnoreCache = new WeakMap();

if (globalThis.Hooks?.on) {
    Hooks.on("updateActor", actor => conditionIgnoreCache.delete(actor));
    Hooks.on("updateItem", item => {
        if (item.parent?.documentName === "Actor") conditionIgnoreCache.delete(item.parent);
    });
    for (const hook of ["createItem", "updateItem", "deleteItem"]) {
        Hooks.on(hook, item => {
            if (item?.parent) conditionIgnoreCache.delete(item.parent);
        });
    }
}

export function getStabilityValue(actor) {
    return Math.min(7, Math.max(0, Math.trunc(Number(actor?.system?.determination?.stability?.value) || 0)));
}

function getRemainingIntegrity(actor) {
    const rawMaximum = actor?.system?.health?.integrity?.max;
    if (rawMaximum === null || rawMaximum === undefined || rawMaximum === "") return null;
    const integrity = Math.max(0, Math.trunc(Number(rawMaximum) || 0));
    if (!integrity) return null;
    const damage = actor?.system?.health?.damage ?? {};
    return Math.max(0, integrity -
        Math.max(0, Math.trunc(Number(damage.bashing) || 0)) -
        Math.max(0, Math.trunc(Number(damage.lethal) || 0)) -
        Math.max(0, Math.trunc(Number(damage.aggravated) || 0)));
}

/** Bashing pain reduces the wound penalty only when every marked Integrity point is Bashing. */
export function getBashingPainReduction(actor) {
    const damage = actor?.system?.health?.damage ?? {};
    const bashing = Math.max(0, Math.trunc(Number(damage.bashing) || 0));
    const lethal = Math.max(0, Math.trunc(Number(damage.lethal) || 0));
    const aggravated = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
    const totalFilled = bashing + lethal + aggravated;
    return totalFilled > 0 && bashing === totalFilled ? 1 : 0;
}

/** Wound penalty shared by the sheet, initiative, weapon rolls and other actions. */
export function getIntegrityPenalty(actor, stateOverride = null) {
    const free = getRemainingIntegrity(actor);
    if (free === null) return 0;
    const state = stateOverride ?? actor?.getFlag?.("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    const aggravated = Math.max(0, Math.trunc(Number(actor?.system?.health?.damage?.aggravated) || 0));
    const usesOnTheBrinkRules = actor?.type !== "Antagonist" || actor.system?.antagonist?.namedThreat !== false;
    const consciousAtZero = state.awakeAfterBashing === true || (usesOnTheBrinkRules && state.onTheBrink === true);
    if (free === 0 && (!consciousAtZero || aggravated > 0)) return 0;

    let penalty = free >= 5 ? 0 :
        free === 4 ? -1 :
        free === 3 ? -2 :
        free === 2 ? -3 :
        free <= 1 ? -5 : 0;
    if (penalty === 0) return 0;

    const damage = actor?.system?.health?.damage ?? {};
    const aggravatedDamage = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
    penalty += getBashingPainReduction(actor);

    const magnitude = Math.abs(penalty);
    const suppressed = Math.max(0, Math.trunc(Number(state.suppressedDice) || 0));
    const suppressible = Math.max(0, magnitude - aggravatedDamage);
    return -Math.max(0, magnitude - Math.min(suppressed, suppressible));
}

function attributeCategory(attributeKey) {
    const attribute = String(attributeKey ?? "").split(".").at(-1);
    if (["strength", "dexterity", "stamina"].includes(attribute)) return "physical";
    if (["presence", "manipulation", "appearance"].includes(attribute)) return "social";
    if (["perception", "intelligence", "wisdom"].includes(attribute)) return "mental";
    return "";
}

/** Collect passive condition-ignore levels granted by owned Powers and Advantages. */
function collectConditionIgnoreLevels(actor) {
    const totals = new Map();
    if (!actor) return totals;
    const cached = conditionIgnoreCache.get(actor);
    if (cached) return cached;
    const sequence = actor.system?.pathway?.sequence?.number;
    for (const item of Array.from(actor.items ?? [])) {
        let entries = [];
        if (item.type === "BeyonderPower") {
            const version = getEffectiveBeyonderPowerVersion(item.system, sequence);
            entries = normalizeIgnoreConditions(version.ignoreConditions);
        } else if (item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") {
            entries = normalizeIgnoreConditions(item.system?.ignoreConditions);
        }
        for (const entry of entries) {
            totals.set(entry.condition, (totals.get(entry.condition) ?? 0) + Math.max(1, Math.trunc(Number(entry.levels) || 1)));
        }
    }
    for (const source of getSealedArtifactModifierSources(actor.items)) {
        for (const entry of normalizeIgnoreConditions(source.system?.ignoreConditions)) {
            totals.set(entry.condition, (totals.get(entry.condition) ?? 0) + Math.max(1, Math.trunc(Number(entry.levels) || 1)));
        }
    }
    for (const {tied} of getActiveTiedModifiers(actor)) {
        if (tied.modifierType !== "ignoreConditions") continue;
        for (const entry of normalizeIgnoreConditions(tied.ignoreConditions)) {
            totals.set(entry.condition, (totals.get(entry.condition) ?? 0) + Math.max(1, Math.trunc(Number(entry.levels) || 1)));
        }
    }
    conditionIgnoreCache.set(actor, totals);
    return totals;
}

/** Count passive condition-ignore levels granted by owned Powers and Advantages. */
export function getConditionIgnoreLevels(actor, conditionKey) {
    return collectConditionIgnoreLevels(actor).get(conditionKey) ?? 0;
}

/** A level condition is suppressed by subtracting ignored levels; other conditions are all-or-nothing. */
export function getEffectiveConditionLevel(actor, conditionKey, rawLevel) {
    return Math.max(0, Math.trunc(Number(rawLevel) || 0) - getConditionIgnoreLevels(actor, conditionKey));
}

export function isConditionIgnored(actor, conditionKey) {
    return getConditionIgnoreLevels(actor, conditionKey) > 0;
}

function conditionActive(actor, conditionKey, enabled, ignoredLevels = null) {
    const ignoreCount = ignoredLevels instanceof Map
        ? ignoredLevels.get(conditionKey) ?? 0
        : getConditionIgnoreLevels(actor, conditionKey);
    return enabled === true && ignoreCount < 1;
}

const MENTAL_DAMAGE_CONDITION_STAGES = Object.freeze([
    {minimum:0, name:"Clear", mentalPenalty:0, otherPenalty:0, effect:"No mental damage condition."},
    {minimum:1, name:"Shaken", mentalPenalty:1, otherPenalty:1, effect:"−1 die on all rolls."},
    {minimum:2, name:"Confused", mentalPenalty:1, otherPenalty:1, effect:"−1 die on all rolls."},
    {minimum:3, name:"Fragmented", mentalPenalty:3, otherPenalty:2, effect:"−3 dice on Mental rolls and −2 dice on all other rolls."},
    {minimum:4, name:"Alienated", mentalPenalty:4, otherPenalty:2, effect:"−4 dice on Mental rolls and −2 dice on all other rolls."},
    {minimum:5, name:"Dissociated", mentalPenalty:5, otherPenalty:3, effect:"−5 dice on Mental rolls and −3 dice on all other rolls."},
    {minimum:6, name:"Collapse", mentalPenalty:5, otherPenalty:3, effect:"Leaves the player's control; the Dissociated roll penalties remain."}
]);

export function getMentalDamageCondition(level) {
    const damage = Math.max(0, Math.min(6, Math.trunc(Number(level) || 0)));
    return MENTAL_DAMAGE_CONDITION_STAGES[damage] ?? MENTAL_DAMAGE_CONDITION_STAGES[0];
}

/** Numeric effects from active conditions for the current roll context. */
export function getConditionRollModifiers(actor, {
    abilityKey = null,
    attributeKey = null,
    rollContext = null,
    targetActor = null,
    targetAdjacent = false,
    isLossOfControlRoll = false,
    isDeterminationRoll = false,
    isStabilityRoll = false,
    isSequenceRoll = false,
    disabledModifierIds = []
} = {}) {
    if (!getWorldSetting("conditionRollPenalties")) {
        return {dice:0, difficultyPenalty:0, difficultyReduction:0, automaticFailure:"", effects:[]};
    }
    const own = actor?.system?.conditions ?? {};
    const physical = own.physical ?? {};
    const mental = own.mental ?? {};
    const lastingEffects = own.lastingEffects ?? {};
    const targetPhysical = targetActor?.system?.conditions?.physical ?? {};
    const context = rollContext ?? (
        abilityKey === "talents.Dodge" ? "dodge" :
        abilityKey === "skills.Melee" ? "meleeAttack" :
        abilityKey === "skills.Firearms" ? "rangedAttack" : "general"
    );
    const ignoredLevels = collectConditionIgnoreLevels(actor);
    const targetIgnoredLevels = targetActor === actor ? ignoredLevels : collectConditionIgnoreLevels(targetActor);
    const isAttack = context === "meleeAttack" || context === "rangedAttack";
    const isPhysical = attributeCategory(attributeKey) === "physical";
    const controlRung = Math.max(0, Math.min(4, Math.trunc(Number(actor?.system?.determination?.control?.value) || 0)));
    const mentalDamage = Math.max(0, Math.min(6, Math.trunc(Number(actor?.system?.determination?.mentalDamage) || 0)));
    const loadOverage = getInventoryLoadOverage(actor);
    const loadDifficultyPenalty = loadOverage >= 4 ? 2 : loadOverage > 0 ? 1 : 0;
    const disabled = disabledModifierIds instanceof Set ? disabledModifierIds : new Set(disabledModifierIds ?? []);
    let dice = 0;
    let difficultyPenalty = 0;
    let difficultyReduction = 0;
    let automaticFailure = "";
    const effects = [];

    if (mentalDamage > 0 && !disabled.has("condition:mental-damage")) {
        const condition = getMentalDamageCondition(mentalDamage);
        const category = attributeCategory(attributeKey);
        const isMentalRoll = category === "mental" || isDeterminationRoll || isStabilityRoll ||
            isLossOfControlRoll || context === "mentalDamageResistance" || context === "cogitation" ||
            context === "cogitationRecovery";
        const penalty = isMentalRoll ? condition.mentalPenalty : condition.otherPenalty;
        if (penalty > 0) {
            dice -= penalty;
            effects.push({source:`Mental Damage · ${condition.name}`, description:condition.effect});
        }
    }

    if (!disabled.has("condition:frightened") && conditionActive(actor, "mental.frightened", mental.frightened, ignoredLevels)) {
        dice -= 2;
        effects.push({source:"Frightened", description:"−2 dice while the source is visible."});
    }

    if (!disabled.has("condition:poisoned") && isPhysical && conditionActive(actor, "lastingEffects.poisoned", lastingEffects.poisoned, ignoredLevels)) {
        dice -= 1;
        effects.push({source:"Poisoned", description:"−1 die on Physical rolls while the poison lasts."});
    }
    if (!disabled.has("condition:sick") && isPhysical && conditionActive(actor, "lastingEffects.sick", lastingEffects.sick, ignoredLevels)) {
        dice -= 2;
        effects.push({source:"Sick", description:"−2 dice on Physical rolls."});
    }

    const exhaustion = Math.max(0, Math.min(3, Math.trunc(Number(physical.exhausted) || 0) - (ignoredLevels.get("physical.exhausted") ?? 0)));
    if (!disabled.has("condition:exhaustion") && exhaustion > 0) {
        const penalty = isPhysical
            ? [-2, -3, -4][exhaustion - 1]
            : exhaustion === 1 ? 0 : exhaustion === 2 ? -1 : -2;
        if (penalty) {
            dice += penalty;
            effects.push({source:"Exhaustion", description:`−${Math.abs(penalty)} dice on ${isPhysical ? "Physical" : "other"} rolls (level ${exhaustion}).`});
        }
    }

    if (!disabled.has("condition:grappled") && (isAttack || context === "shieldBlock") && conditionActive(actor, "physical.grappled", physical.grappled, ignoredLevels)) {
        dice -= 2;
        effects.push({source:"Grappled", description:"−2 dice on actions that require the arms."});
    }
    if (!disabled.has("condition:prone-self") && isAttack && conditionActive(actor, "physical.prone", physical.prone, ignoredLevels)) {
        dice -= 2;
        effects.push({source:"Prone", description:"−2 dice on melee and ranged attacks."});
    }
    if (!disabled.has("condition:immobilized") && context === "dodge" && conditionActive(actor, "physical.immobilized", physical.immobilized, ignoredLevels)) {
        dice -= 2;
        effects.push({source:"Immobilized", description:"−2 dice on Dodge."});
    }
    if (!disabled.has("condition:blinded") && (isAttack || context === "dodge") && conditionActive(actor, "physical.blinded", physical.blinded, ignoredLevels)) {
        difficultyPenalty += 3;
        effects.push({source:"Blinded", description:"+3 difficulty on attacks and Dodge."});
    }

    if (!disabled.has("targetCondition:paralyzed") && isAttack && conditionActive(targetActor, "physical.paralyzed", targetPhysical.paralyzed, targetIgnoredLevels)) {
        difficultyReduction += 2;
        effects.push({source:"Paralyzed", description:"Attacks against this target have −2 difficulty."});
    }
    if (!disabled.has("targetCondition:flanked") && context === "meleeAttack" && conditionActive(targetActor, "physical.flanked", targetPhysical.flanked, targetIgnoredLevels)) {
        difficultyReduction += 1;
        effects.push({source:"Flanked", description:"−1 difficulty on melee attacks against this target."});
    }
    if (!disabled.has("targetCondition:prone") && isAttack && targetAdjacent && conditionActive(targetActor, "physical.prone", targetPhysical.prone, targetIgnoredLevels)) {
        difficultyReduction += 1;
        effects.push({source:"Prone", description:"Adjacent attackers have −1 difficulty."});
    }
    if (!disabled.has("condition:corrupted") && isLossOfControlRoll && conditionActive(actor, "lastingEffects.corrupted", lastingEffects.corrupted, ignoredLevels)) {
        difficultyPenalty += 1;
        effects.push({source:"Corrupted", description:"+1 difficulty on rolls against Loss of Control."});
    }

    if (!disabled.has("condition:loss-of-control") && controlRung >= 1 && ["mental", "social"].includes(attributeCategory(attributeKey))) {
        const penalty = controlRung >= 2 ? 2 : 1;
        dice -= penalty;
        effects.push({source:`Loss of Control ${controlRung}`, description:`−${penalty} die${penalty === 1 ? "" : "s"} on mental and social rolls.`});
    }
    if (!disabled.has("condition:instability") && controlRung === 1 && isSequenceRoll) {
        difficultyPenalty += 1;
        effects.push({source:"Instability", description:"+1 difficulty on Sequence rolls."});
    }

    if (!disabled.has("load:physical") && loadOverage > 0 && isPhysical) {
        difficultyPenalty += loadDifficultyPenalty;
        effects.push({source:"Overloaded Load", description:`Over capacity by ${loadOverage} slots: +${loadDifficultyPenalty} difficulty on Physical rolls.`});
    }
    if (!disabled.has("load:dodge") && loadOverage >= 4 && context === "dodge") {
        dice -= 1;
        effects.push({source:"Overloaded Load", description:"−1 die on Dodge while 4–6 slots over capacity."});
    }
    if (!disabled.has("load:dexterity") && loadOverage >= 7 && String(attributeKey ?? "").split(".").at(-1) === "dexterity") {
        automaticFailure = "Over capacity by 7 or more slots: Dexterity rolls automatically fail.";
        effects.push({source:"Overloaded Load", description:automaticFailure});
    }

    if (!disabled.has("social:conditions")) {
        const socialModifiers = getSocialConditionEffects(actor, {
            rollContext:context,
            abilityKey,
            attributeKey,
            targetActor,
            ignoredLevels
        });
        dice += Number(socialModifiers.dice) || 0;
        difficultyPenalty += Number(socialModifiers.difficultyPenalty) || 0;
        difficultyReduction += Number(socialModifiers.difficultyReduction) || 0;
        effects.push(...(socialModifiers.effects ?? []));
    }
    const socialVector = String(context).split(":")[1] ?? actor?.system?.socialCombat?.attackVector;
    if (!disabled.has("targetCondition:social-exposed") && context.startsWith("socialAttack") && socialVector === "exposeContradiction" && conditionActive(targetActor, "social.exposed", targetActor?.system?.conditions?.social?.exposed, targetIgnoredLevels)) {
        dice += 2;
        effects.push({source:"Exposed", description:"+2 dice on Expose Contradiction against an Exposed target."});
    }

    return {dice, difficultyPenalty, difficultyReduction, automaticFailure, effects};
}

/** Conditions that prevent a character from taking an action or reacting. */
export function getConditionActionBlockReason(actor, action = "action") {
    const physical = actor?.system?.conditions?.physical ?? {};
    const mental = actor?.system?.conditions?.mental ?? {};
    const integrityState = actor?.getFlag?.("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    const ignoredLevels = collectConditionIgnoreLevels(actor);
    const hasAggravatedIntegrity = Math.max(0, Math.trunc(Number(actor?.system?.health?.damage?.aggravated) || 0)) > 0;
    const mentalDamage = Math.max(0, Math.trunc(Number(actor?.system?.determination?.mentalDamage) || 0));
    const usesOnTheBrinkRules = actor?.type !== "Antagonist" || actor.system?.antagonist?.namedThreat !== false;
    const consciousAtZero = integrityState.awakeAfterBashing === true || (usesOnTheBrinkRules && integrityState.onTheBrink === true);
    if (integrityState.incapacitated === true || (getRemainingIntegrity(actor) === 0 && (!consciousAtZero || hasAggravatedIntegrity))) {
        return "Incapacitated characters cannot act or react.";
    }
    if (conditionActive(actor, "physical.petrified", physical.petrified, ignoredLevels)) return "Petrified characters cannot act or react.";
    if (conditionActive(actor, "physical.paralyzed", physical.paralyzed, ignoredLevels)) return "Paralyzed characters cannot act or react.";
    if (conditionActive(actor, "physical.stunned", physical.stunned, ignoredLevels)) return "Stunned characters cannot act or react until they act again.";
    if (conditionActive(actor, "mental.asleep", mental.asleep, ignoredLevels)) return "Sleeping characters cannot act or react.";
    if (mentalDamage >= 6) return "Collapse: the player no longer controls this character; the Narrator decides their actions.";
    if (["action", "beyonderEffect"].includes(action) && conditionActive(actor, "mental.apathetic", mental.apathetic, ignoredLevels)) return "Apathetic characters can only react.";
    if (action === "beyonderEffect" && conditionActive(actor, "mental.confused", mental.confused, ignoredLevels)) return "Confused characters cannot cast a Beyonder Effect.";
    return "";
}

/** Spirituality usable after Exhaustion reduces the available pool. */
export function getUsableSpirituality(actor) {
    const current = Math.max(0, Math.trunc(Number(actor?.system?.pathway?.spirituality?.value) || 0));
    const maximum = calculateSpiritualityMaximum(actor);
    const exhaustion = Math.max(0, Math.min(3, getEffectiveConditionLevel(actor, "physical.exhausted", actor?.system?.conditions?.physical?.exhausted)));
    return Math.max(0, Math.min(current, maximum) - exhaustion);
}

/** Maximum Spirituality a character can invest in a single roll, independent of Pathway profile. */
export function getSpiritualityInvestmentLimit(actor) {
    const maximum = calculateSpiritualityMaximum(actor);
    return Math.floor(maximum / 2);
}

export function getConditionMovementMultiplier(actor) {
    const conditions = actor?.system?.conditions?.physical ?? {};
    const ignoredLevels = collectConditionIgnoreLevels(actor);
    if (conditionActive(actor, "physical.grappled", conditions.grappled, ignoredLevels) ||
        conditionActive(actor, "physical.immobilized", conditions.immobilized, ignoredLevels) ||
        conditionActive(actor, "physical.paralyzed", conditions.paralyzed, ignoredLevels) ||
        conditionActive(actor, "physical.petrified", conditions.petrified, ignoredLevels)) return 0;
    return conditionActive(actor, "physical.slowed", conditions.slowed, ignoredLevels) ? 0.5 : 1;
}

/** Load movement is capped at 1.5 metres per round at seven or more slots over capacity. */
export function getInventoryMovementCapMeters(actor) {
    return getInventoryLoadOverage(actor) >= 7 ? 1.5 : null;
}

/** Current Load overage after carried containers add capacity. */
export function getInventoryLoadOverage(actor) {
    if (getMythicalCreatureForm(actor)) return 0;
    const items = Array.from(actor?.items ?? []);
    const strength = Math.max(0, Math.trunc(Number(actor?.system?.attributes?.physical?.strength?.value) || 0));
    const stamina = Math.max(0, Math.trunc(Number(actor?.system?.attributes?.physical?.stamina?.value) || 0));
    const carried = items.filter(item => item.system?.carried !== false);
    const containerCapacity = carried.reduce((total, item) => item.type === "Container"
        ? total + Math.max(0, Math.trunc(Number(item.system?.slots) || 0))
        : total, 0);
    const used = carried.reduce((total, item) => item.type === "Container"
        ? total
        : total + Math.max(0, Math.trunc(Number(item.system?.slots) || 0)), 0);
    return Math.max(0, used - strength - stamina - containerCapacity);
}

export function getEffectiveDeterminationMax(actor, baseMaximum = null, sanityPenaltyReduction = 0) {
    const base = baseMaximum === null
        ? actor?.system?.determination?.determination?.max
        : baseMaximum;
    const maximum = Math.min(10, Math.max(0, Math.trunc(Number(base) || 0)));
    const stability = getStabilityValue(actor);
    const reduction = Math.min(stability, Math.max(0, Math.trunc(Number(sanityPenaltyReduction) || 0)));
    const mentalDamage = Math.max(0, Math.min(6, Math.trunc(Number(actor?.system?.determination?.mentalDamage) || 0)));
    return Math.max(0, maximum - Math.max(0, stability - reduction) - mentalDamage);
}

/** Collapse is reached at seven Sanity Penalty or when it reduces a positive maximum to zero. */
export function isSanityCollapse(actor, baseMaximum = null, sanityPenaltyReduction = 0) {
    const maximum = baseMaximum === null
        ? Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0))
        : Math.max(0, Math.trunc(Number(baseMaximum) || 0));
    return getStabilityValue(actor) >= 7 ||
        (maximum > 0 && getEffectiveDeterminationMax(actor, maximum, sanityPenaltyReduction) <= 0);
}

export function getAvailableDeterminationMaximum(actor, baseMaximum = null, sanityPenaltyReduction = 0) {
    if (isSanityCollapse(actor, baseMaximum, sanityPenaltyReduction) && actor?.system?.determination?.stability?.collapseApplied === true) return 0;
    if (Math.max(0, Math.trunc(Number(actor?.system?.determination?.control?.value) || 0)) >= 3) return 0;
    return getEffectiveDeterminationMax(actor, baseMaximum, sanityPenaltyReduction);
}

export function getTransgressionValue(actor) {
    const raw = actor?.system?.determination?.transgressions?.value;
    if (raw === null || raw === undefined || raw === "") return null;
    return Math.min(10, Math.max(0, Math.trunc(Number(raw) || 0)));
}

export function getSequenceDifficultyPenalty(actor) {
    const transgressions = getTransgressionValue(actor);
    return transgressions !== null && transgressions >= 3 && transgressions <= 4 ? 1 : 0;
}

export function getActorSequencePoints(actor) {
    const raw = actor?.system?.pathway?.sequence?.number;
    if (raw === null || raw === undefined || raw === "") return 0;
    const sequence = Number(raw);
    return Number.isInteger(sequence) && sequence >= 0 && sequence <= 9 ? 10 - sequence : 0;
}

export function getLossOfControlRollRules(actor) {
    const rawSequence = actor?.system?.pathway?.sequence?.number;
    const sequenceNumber = rawSequence === null || rawSequence === undefined || rawSequence === ""
        ? null
        : Number(rawSequence);
    const hasSequence = Number.isInteger(sequenceNumber) && sequenceNumber >= 0 && sequenceNumber <= 9;
    const sequencePoints = hasSequence ? getActorSequencePoints(actor) : null;
    const effectiveDetermination = getEffectiveDeterminationMax(actor);
    const determinationShortfall = sequencePoints === null
        ? 0
        : Math.max(0, sequencePoints - effectiveDetermination);
    const determinationPenalty = hasSequence && sequenceNumber >= 7 ? determinationShortfall : 0;
    const stability = getStabilityValue(actor);
    const dissociatedPenalty = stability === 5 || stability === 6 ? 2 : 0;
    const dissonancePenalty = getSequenceDifficultyPenalty(actor);
    const strain = Math.max(0, Math.trunc(Number(actor?.getFlag?.("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG)) || 0));
    return {
        hasSequence,
        sequenceNumber:hasSequence ? sequenceNumber : null,
        sequencePoints,
        effectiveDetermination,
        determinationShortfall,
        determinationPenalty,
        mandatoryFailure:hasSequence && sequenceNumber <= 4 && determinationShortfall > 0,
        dissociatedPenalty,
        dissonancePenalty,
        mythicalFormPenalty:strain,
        difficultyPenalty:determinationPenalty + dissociatedPenalty + dissonancePenalty + strain
    };
}

export function getLossOfControlDifficultyPenalty(actor) {
    return getLossOfControlRollRules(actor).difficultyPenalty;
}

export function getMythicalFormPhysicalPenalty(actor, attributeKey) {
    const recovery = actor?.getFlag?.("Beyond", MYTHICAL_FORM_RECOVERY_FLAG);
    const penalty = Math.max(0, Math.trunc(Number(recovery?.physicalPenalty) || 0));
    const attribute = String(attributeKey ?? "").split(".").at(-1);
    return penalty > 0 && ["strength", "dexterity", "stamina"].includes(attribute)
        ? -penalty
        : 0;
}

export function getStabilityPoolPenalty(actor, attributeKey) {
    const stability = getStabilityValue(actor);
    const keyParts = String(attributeKey ?? "").split(".");
    const attribute = keyParts.at(-1);
    const category = keyParts.length > 1
        ? keyParts[0]
        : ["presence", "manipulation", "appearance"].includes(attribute)
            ? "social"
            : ["perception", "intelligence", "wisdom"].includes(attribute)
                ? "mental"
                : ["strength", "dexterity", "stamina"].includes(attribute)
                    ? "physical"
                    : "";

    if (stability >= 5 && ["mental", "social"].includes(category)) return -3;
    if (stability >= 3 && ["mental", "social"].includes(category)) return -2;
    if (stability >= 2 && category === "mental" && ["perception", "wisdom"].includes(attribute)) return -1;
    return 0;
}

export function getSequenceStabilityPoolPenalty(actor) {
    return getStabilityValue(actor) >= 5 ? -1 : 0;
}
