import {MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG, MYTHICAL_FORM_RECOVERY_FLAG} from "./mythicalCreatureForm.js";

export const INTEGRITY_STATE_FLAG = "integrityState";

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

/** Wound penalty shared by the sheet, initiative, weapon rolls and other actions. */
export function getIntegrityPenalty(actor, stateOverride = null) {
    const free = getRemainingIntegrity(actor);
    if (free === null) return 0;
    const state = stateOverride ?? actor?.getFlag?.("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    const aggravated = Math.max(0, Math.trunc(Number(actor?.system?.health?.damage?.aggravated) || 0));
    if (free === 0 && (state.onTheBrink !== true || aggravated > 0)) return 0;

    let penalty = free >= 5 ? 0 :
        free === 4 ? -1 :
        free === 3 ? -2 :
        free === 2 ? -3 :
        free <= 1 ? -5 : 0;
    if (penalty === 0) return 0;

    const damage = actor?.system?.health?.damage ?? {};
    const bashing = Math.max(0, Math.trunc(Number(damage.bashing) || 0));
    const lethal = Math.max(0, Math.trunc(Number(damage.lethal) || 0));
    const aggravatedDamage = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
    if (bashing > 0 && lethal === 0 && aggravated === 0) penalty += 1;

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

/** Numeric effects from active conditions for the current roll context. */
export function getConditionRollModifiers(actor, {
    abilityKey = null,
    attributeKey = null,
    rollContext = null,
    targetActor = null,
    targetAdjacent = false,
    isLossOfControlRoll = false
} = {}) {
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
    const isAttack = context === "meleeAttack" || context === "rangedAttack";
    const isPhysical = attributeCategory(attributeKey) === "physical";
    let dice = 0;
    let difficultyPenalty = 0;
    let difficultyReduction = 0;
    const effects = [];

    if (mental.frightened === true) {
        dice -= 2;
        effects.push({source:"Frightened", description:"−2 dice while the source is visible."});
    }

    if (isPhysical && lastingEffects.poisoned === true) {
        dice -= 1;
        effects.push({source:"Poisoned", description:"−1 die on Physical rolls while the poison lasts."});
    }
    if (isPhysical && lastingEffects.sick === true) {
        dice -= 2;
        effects.push({source:"Sick", description:"−2 dice on Physical rolls."});
    }

    const exhaustion = Math.max(0, Math.min(3, Math.trunc(Number(physical.exhausted) || 0)));
    if (exhaustion > 0) {
        const penalty = isPhysical
            ? [-2, -3, -4][exhaustion - 1]
            : exhaustion === 1 ? 0 : exhaustion === 2 ? -1 : -2;
        if (penalty) {
            dice += penalty;
            effects.push({source:"Exhaustion", description:`−${Math.abs(penalty)} dice on ${isPhysical ? "Physical" : "other"} rolls (level ${exhaustion}).`});
        }
    }

    if ((isAttack || context === "shieldBlock") && physical.grappled === true) {
        dice -= 2;
        effects.push({source:"Grappled", description:"−2 dice on actions that require the arms."});
    }
    if (isAttack && physical.prone === true) {
        dice -= 2;
        effects.push({source:"Prone", description:"−2 dice on melee and ranged attacks."});
    }
    if (context === "dodge" && physical.immobilized === true) {
        dice -= 2;
        effects.push({source:"Immobilized", description:"−2 dice on Dodge."});
    }
    if ((isAttack || context === "dodge") && physical.blinded === true) {
        difficultyPenalty += 3;
        effects.push({source:"Blinded", description:"+3 difficulty on attacks and Dodge."});
    }

    if (isAttack && targetPhysical.paralyzed === true) {
        difficultyReduction += 2;
        effects.push({source:"Paralyzed", description:"Attacks against this target have −2 difficulty."});
    }
    if (context === "meleeAttack" && targetPhysical.flanked === true) {
        difficultyReduction += 1;
        effects.push({source:"Flanked", description:"−1 difficulty on melee attacks against this target."});
    }
    if (isAttack && targetAdjacent && targetPhysical.prone === true) {
        difficultyReduction += 1;
        effects.push({source:"Prone", description:"Adjacent attackers have −1 difficulty."});
    }
    if (isLossOfControlRoll && lastingEffects.corrupted === true) {
        difficultyPenalty += 1;
        effects.push({source:"Corrupted", description:"+1 difficulty on rolls against Loss of Control."});
    }

    return {dice, difficultyPenalty, difficultyReduction, effects};
}

/** Conditions that prevent a character from taking an action or reacting. */
export function getConditionActionBlockReason(actor, action = "action") {
    const physical = actor?.system?.conditions?.physical ?? {};
    const mental = actor?.system?.conditions?.mental ?? {};
    const integrityState = actor?.getFlag?.("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    const hasAggravatedIntegrity = Math.max(0, Math.trunc(Number(actor?.system?.health?.damage?.aggravated) || 0)) > 0;
    if (integrityState.incapacitated === true || (getRemainingIntegrity(actor) === 0 && (integrityState.onTheBrink !== true || hasAggravatedIntegrity))) {
        return "Incapacitated characters cannot act or react.";
    }
    if (physical.petrified === true) return "Petrified characters cannot act or react.";
    if (physical.paralyzed === true) return "Paralyzed characters cannot act or react.";
    if (physical.stunned === true) return "Stunned characters cannot act or react until they act again.";
    if (mental.asleep === true) return "Sleeping characters cannot act or react.";
    if (["action", "beyonderEffect"].includes(action) && mental.apathetic === true) return "Apathetic characters can only react.";
    if (action === "beyonderEffect" && mental.confused === true) return "Confused characters cannot cast a Beyonder Effect.";
    return "";
}

/** Spirituality usable after Exhaustion reduces the available pool. */
export function getUsableSpirituality(actor) {
    const current = Math.max(0, Math.trunc(Number(actor?.system?.pathway?.spirituality?.value) || 0));
    const exhaustion = Math.max(0, Math.min(3, Math.trunc(Number(actor?.system?.conditions?.physical?.exhausted) || 0)));
    return Math.max(0, current - exhaustion);
}

/** Maximum Spirituality a character can invest in a single roll, independent of Pathway profile. */
export function getSpiritualityInvestmentLimit(actor) {
    const maximum = Math.max(0, Math.trunc(Number(actor?.system?.pathway?.spirituality?.max) || 0));
    return Math.floor(maximum / 2);
}

export function getConditionMovementMultiplier(actor) {
    const conditions = actor?.system?.conditions?.physical ?? {};
    if (conditions.grappled === true || conditions.immobilized === true || conditions.paralyzed === true || conditions.petrified === true) return 0;
    return conditions.slowed === true ? 0.5 : 1;
}

export function getEffectiveDeterminationMax(actor, baseMaximum = null) {
    const base = baseMaximum === null
        ? actor?.system?.determination?.determination?.max
        : baseMaximum;
    const maximum = Math.min(10, Math.max(0, Math.trunc(Number(base) || 0)));
    const stability = getStabilityValue(actor);
    return Math.max(0, maximum - stability);
}

export function getAvailableDeterminationMaximum(actor, baseMaximum = null) {
    if (getStabilityValue(actor) >= 7 && actor?.system?.determination?.stability?.collapseApplied === true) return 0;
    return getEffectiveDeterminationMax(actor, baseMaximum);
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

export function getLossOfControlRollRules(actor) {
    const rawSequence = actor?.system?.pathway?.sequence?.number;
    const sequenceNumber = rawSequence === null || rawSequence === undefined || rawSequence === ""
        ? null
        : Number(rawSequence);
    const hasSequence = Number.isInteger(sequenceNumber) && sequenceNumber >= 0 && sequenceNumber <= 9;
    const sequencePoints = hasSequence ? 10 - sequenceNumber : null;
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
