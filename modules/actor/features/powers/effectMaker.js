import {rollD10Pool} from "../../../rolls/roll.js";
import {
    getAvailableDeterminationMaximum,
    getConditionActionBlockReason,
    getEffectiveDeterminationMax,
    getIntegrityPenalty,
    getSpiritualityInvestmentLimit,
    getStabilityValue,
    getUsableSpirituality
} from "../progression/progressionRules.js";
import {getActorRollModifiers} from "../rolls/rollModifiers.js";
import {requestTargetOwner} from "../combat/targetOwnerRequests.js";
import {applyDamage} from "../integrity/damageApplication.js";
import {applyIntegrityHealing} from "../integrity/integrityRecovery.js";
import {escapeHTML as escape} from "../../../utils.js";
import {postConditionReminder} from "../combat/conditionReminders.js";
import {DAMAGE_TYPE_OPTIONS} from "../../../models/damageTypes.js";

export {applyDamage};

export const EFFECT_MAKER_ACTIVE_FLAG = "effectMakerActiveEffects";
export const EFFECT_MAKER_PRESETS_FLAG = "effectMakerPresets";
export const EFFECT_MAKER_PENDING_BONUS_FLAG = "effectMakerPendingBonus";

export const EFFECT_MAKER_DEFAULT_STATE = {
    attempt:"current",
    spiritualityReduction:0,
    determinationSpend:0,
    mythicalScope:"none",
    name:"",
    allocation:{damage:0, duration:0, targets:0, conditions:0, bonusDice:0, bonusDifficulty:0, bonusAutomatic:0},
    damageType:"bashing",
    conditionKey:"prone",
    burningMystical:false,
    sickMystical:false,
    successes:null,
    difficulty:null,
    rollError:""
};

export const EFFECT_MAKER_ATTEMPTS = {
    passed: {difficulty:4, label:"A Sequence you already passed"},
    current: {difficulty:6, label:"Your current Sequence, used as intended"},
    above: {difficulty:8, label:"One Sequence above, or a twisted use"},
    farAbove: {difficulty:10, label:"Two or more Sequences above"}
};

export const EFFECT_MAKER_CONDITIONS = {
    prone:{label:"Prone", severity:1, kind:"physical"},
    slowed:{label:"Slowed", severity:1, kind:"physical"},
    stunned:{label:"Stunned", severity:1, kind:"physical"},
    deafened:{label:"Deafened", severity:1, kind:"physical"},
    offGuard:{label:"Off-Guard", severity:1, kind:"physical"},
    blinded:{label:"Blinded", severity:2, kind:"physical"},
    silenced:{label:"Silenced", severity:2, kind:"physical"},
    immobilized:{label:"Immobilized", severity:2, kind:"physical"},
    frightened:{label:"Frightened", severity:2, kind:"mental"},
    confused:{label:"Confused", severity:2, kind:"mental"},
    burning:{label:"Burning", severity:2, kind:"physical"},
    poisoned:{label:"Poisoned", severity:2, kind:"physical"},
    bleeding:{label:"Bleeding", severity:2, kind:"physical"},
    asleep:{label:"Asleep", severity:3, kind:"mental"},
    charmed:{label:"Charmed", severity:3, kind:"mental"},
    sick:{label:"Sick", severity:3, kind:"physical"},
    exhausted:{label:"Exhausted", severity:3, kind:"physical"},
    apathetic:{label:"Apathetic", severity:3, kind:"mental"},
    paralyzed:{label:"Paralyzed", severity:4, kind:"physical"},
    dominated:{label:"Dominated", severity:4, kind:"mental"},
    possessed:{label:"Possessed", severity:5, kind:"mental"},
    maddened:{label:"Maddened", severity:5, kind:"mental"},
    petrified:{label:"Petrified", severity:5, kind:"physical"}
};

export const EFFECT_MAKER_DURATIONS = [
    "Instantaneous",
    "1 turn",
    "1 scene, or until the end of combat",
    "1 full day",
    "1 game session",
    "6 months to 1 year",
    "Permanent (considerable Spirituality expenditure)"
];

export function getEffectMakerAttemptDifficulty(key) {
    return EFFECT_MAKER_ATTEMPTS[key]?.difficulty ?? EFFECT_MAKER_ATTEMPTS.current.difficulty;
}

export function getEffectMakerSpiritualityReductionLimit(actor, attempt, activeEffectCount = 0) {
    const activeCount = Math.max(0, Math.trunc(Number(activeEffectCount) || 0));
    const baseDifficulty = getEffectMakerAttemptDifficulty(attempt) + activeCount;
    return Math.min(
        3,
        Math.max(0, baseDifficulty - 3),
        getUsableSpirituality(actor),
        getSpiritualityInvestmentLimit(actor)
    );
}

export function getEffectMakerDeterminationLimit(actor) {
    const temporaryDetermination = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.temp) || 0));
    return Math.min(temporaryDetermination, Math.max(0, Math.trunc(Number(getAvailableDeterminationMaximum(actor)) || 0)));
}

export function prepareEffectMakerSheetContext({
    actor,
    state,
    activeEffects = [],
    presets = [],
    sequence = null,
    activeMythicalForm = null,
    editable = true
} = {}) {
    const mergedState = {
        ...EFFECT_MAKER_DEFAULT_STATE,
        ...(state ?? {}),
        allocation:{...EFFECT_MAKER_DEFAULT_STATE.allocation, ...(state?.allocation ?? {})}
    };
    const activeEffectList = Array.from(activeEffects ?? []);
    const attemptDifficulty = getEffectMakerAttemptDifficulty(mergedState.attempt);
    const difficultyBase = attemptDifficulty + activeEffectList.length;
    const preservesSpend = mergedState.rollError === "Rolling..." || Number.isInteger(mergedState.successes);
    const spiritualityReductionMax = Math.max(
        getEffectMakerSpiritualityReductionLimit(actor, mergedState.attempt, activeEffectList.length),
        preservesSpend ? Math.max(0, Math.trunc(Number(mergedState.spiritualityReduction) || 0)) : 0
    );
    const determinationSpendMax = Math.max(
        getEffectMakerDeterminationLimit(actor),
        preservesSpend ? Math.max(0, Math.trunc(Number(mergedState.determinationSpend) || 0)) : 0
    );
    const effectMakerState = {
        ...mergedState,
        spiritualityReduction:Math.min(spiritualityReductionMax, Math.max(0, Math.trunc(Number(mergedState.spiritualityReduction) || 0))),
        determinationSpend:Math.min(determinationSpendMax, Math.max(0, Math.trunc(Number(mergedState.determinationSpend) || 0)))
    };
    const allocation = effectMakerState.allocation;
    const allocationCost =
        Math.max(0, Math.trunc(Number(allocation.damage) || 0)) +
        Math.max(0, Math.trunc(Number(allocation.duration) || 0)) +
        Math.max(0, Math.trunc(Number(allocation.targets) || 0)) +
        Math.max(0, Math.trunc(Number(allocation.conditions) || 0)) +
        Math.max(0, Math.trunc(Number(allocation.bonusDice) || 0)) +
        Math.max(0, Math.min(3, Math.trunc(Number(allocation.bonusDifficulty) || 0))) * 2 +
        Math.max(0, Math.trunc(Number(allocation.bonusAutomatic) || 0));
    const allocated = allocationCost > 0 ? allocationCost + 1 : 0;
    const availableConditions = getEffectMakerConditionOptions(allocation.conditions, Number.isInteger(sequence) ? sequence : 9);
    if (availableConditions.length && !availableConditions.some(condition => condition.value === effectMakerState.conditionKey)) {
        effectMakerState.conditionKey = availableConditions[0].value;
    }
    const selectedCondition = effectMakerState.conditionKey;
    const hasRollResult = Number.isInteger(effectMakerState.successes);

    return {
        state:effectMakerState,
        context:{
            ...effectMakerState,
            attemptOptions:Object.entries(EFFECT_MAKER_ATTEMPTS).map(([value, option]) => ({
                value,
                label:option.label,
                difficulty:option.difficulty,
                selected:value === effectMakerState.attempt
            })),
            damageTypeOptions:[
                ...DAMAGE_TYPE_OPTIONS,
                {value:"healing", label:"Integrity healing"}
            ].map(option => ({...option, selected:option.value === effectMakerState.damageType})),
            conditionOptions:availableConditions.map(option => ({
                value:option.value,
                label:option.label,
                selected:option.value === selectedCondition
            })),
            hasEffectMakerConditionOptions:availableConditions.length > 0,
            showBurningMystical:availableConditions.some(option => option.value === selectedCondition && option.value === "burning"),
            showSickMystical:availableConditions.some(option => option.value === selectedCondition && option.value === "sick"),
            activeEffects:activeEffectList.map(effect => ({...effect, targetsLabel:Array.from(effect.targets ?? []).join(", ")})),
            presets:Array.from(presets ?? []),
            sequence:Number.isInteger(sequence) ? sequence : null,
            showMythicalScope:Boolean(activeMythicalForm && Number(activeMythicalForm.sequence) <= 1),
            activeEffectCount:activeEffectList.length,
            difficultyPreview:Math.max(3, difficultyBase - effectMakerState.spiritualityReduction),
            difficultyBase,
            spiritualityReductionMax,
            determinationSpendMax,
            canDecreaseSpiritualityReduction:editable && effectMakerState.spiritualityReduction > 0,
            canIncreaseSpiritualityReduction:editable && effectMakerState.spiritualityReduction < spiritualityReductionMax,
            canDecreaseDeterminationSpend:editable && effectMakerState.determinationSpend > 0,
            canIncreaseDeterminationSpend:editable && effectMakerState.determinationSpend < determinationSpendMax,
            allocated,
            remaining:effectMakerState.successes === null ? null : Number(effectMakerState.successes) - allocated,
            attemptDifficulty,
            durationDescription:getEffectMakerDurationLabel(allocation.duration),
            damageDescription:getEffectMakerDamageDescription(allocation.damage, effectMakerState.damageType),
            targetDescription:getEffectMakerTargetDescription(allocation.targets),
            conditionDescription:getEffectMakerConditionDescription(allocation.conditions, selectedCondition),
            bonusDiceDescription:getEffectMakerBonusDescription(allocation.bonusDice, "dice"),
            bonusDifficultyDescription:getEffectMakerBonusDescription(allocation.bonusDifficulty, "difficulty"),
            bonusAutomaticDescription:getEffectMakerBonusDescription(allocation.bonusAutomatic, "automatic"),
            canCast:editable && effectMakerState.successes !== null && allocated > 0 && allocated <= Number(effectMakerState.successes) &&
                (allocation.damage + allocation.conditions + allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic > 0),
            hasRollResult,
            castSpiritualityRequired:((allocation.damage > 0 && ["aggravated", "healing"].includes(effectMakerState.damageType)) || allocation.duration >= 6) && Number(effectMakerState.spiritualityReduction) < 1
        }
    };
}

const EFFECT_MAKER_CONDITION_MINIMUM_SEQUENCE = Object.freeze({
    prone:9, slowed:9, stunned:9, deafened:9, offGuard:9,
    blinded:8, silenced:8, immobilized:8, frightened:8, confused:8,
    burning:8, poisoned:8, bleeding:8, asleep:8,
    charmed:7,
    sick:6, exhausted:6, apathetic:6, paralyzed:6,
    dominated:5,
    possessed:4, maddened:4,
    petrified:3
});

export function getEffectMakerConditionOptions(successes, sequence = 9) {
    const availableSuccesses = Math.max(0, Math.trunc(Number(successes) || 0));
    const currentSequence = Math.max(0, Math.min(9, Math.trunc(Number(sequence) || 0)));
    return Object.entries(EFFECT_MAKER_CONDITIONS)
        .map(([value, option], order) => ({
            value,
            ...option,
            minimumSequence:EFFECT_MAKER_CONDITION_MINIMUM_SEQUENCE[value] ?? 9,
            order
        }))
        .filter(option => option.severity <= availableSuccesses && currentSequence <= option.minimumSequence)
        .sort((a, b) => a.severity - b.severity || a.order - b.order)
        .map(({order, ...option}) => option);
}

export function getEffectMakerDurationLabel(successes) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (count === 0) return EFFECT_MAKER_DURATIONS[0];
    if (count === 1) return EFFECT_MAKER_DURATIONS[1];
    if (count === 2) return EFFECT_MAKER_DURATIONS[2];
    if (count === 3) return EFFECT_MAKER_DURATIONS[3];
    if (count === 4) return EFFECT_MAKER_DURATIONS[4];
    if (count === 5) return EFFECT_MAKER_DURATIONS[5];
    return EFFECT_MAKER_DURATIONS[6];
}

export function getEffectMakerTargetLimit(successes) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (count <= 0) return 1;
    if (count === 1) return 1;
    if (count === 2) return 2;
    if (count === 3) return 5;
    if (count === 4) return 10;
    if (count === 5) return 20;
    return 50;
}

export function getEffectMakerTargetDescription(successes) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (count <= 0) return "Personal range only; no external targets.";
    if (count === 1) return "1 target or small object; touch or personal range.";
    if (count === 2) return "2 targets or a large room.";
    if (count === 3) return "5 targets or a house/small building.";
    if (count === 4) return "10 targets or a city block.";
    if (count === 5) return "20 targets or an entire neighborhood.";
    return "50 targets or a city/region.";
}

export function getEffectMakerDamageDescription(successes, type) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (!count) return "No Damage and Healing successes allocated.";
    if (type === "aggravated") return `${count} level${count === 1 ? "" : "s"} of Aggravated damage.`;
    if (type === "mental" || type === "spiritual") return `${count} level${count === 1 ? "" : "s"} of ${type === "mental" ? "Mental" : "Spiritual"} damage.`;
    if (type === "healing") return `${Math.min(count, 5)} level${count === 1 ? "" : "s"} of Integrity healing.`;
    const levels = count === 1 ? 1 : count * 2;
    return `${levels} level${levels === 1 ? "" : "s"} of ${type === "lethal" ? "Lethal" : "Bashing"} damage.`;
}

export function getEffectMakerConditionDescription(successes, conditionKey) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (!count) return "No condition successes allocated.";
    const condition = EFFECT_MAKER_CONDITIONS[conditionKey];
    if (!condition) return "Choose a condition.";
    const tier = ({1:"Light", 2:"Moderate", 3:"Serious", 4:"Severe", 5:"Extreme"})[condition.severity];
    const availableTier = ({1:"Light", 2:"Moderate", 3:"Serious", 4:"Severe", 5:"Extreme"})[Math.min(5, count)];
    return `${count} invested: up to ${availableTier}. ${tier} ${condition.label} needs ${condition.severity}; the target's resistance successes remove one invested success each.`;
}

export function getEffectMakerBonusDescription(successes, type) {
    const count = Math.max(0, Math.trunc(Number(successes) || 0));
    if (!count) return "";
    if (type === "difficulty") {
        const reduction = Math.min(3, count);
        return `${reduction} difficulty reduction${reduction === 1 ? "" : "s"} on one future roll (${reduction * 2} successes; maximum −3).`;
    }
    if (type === "automatic") return `${count} guaranteed automatic success${count === 1 ? "" : "es"}.`;
    return `${Math.min(5, count)} extra dice on one future pool (maximum +5).`;
}

function safeNumber(value, minimum = 0, maximum = 999) {
    return Math.max(minimum, Math.min(maximum, Math.trunc(Number(value) || 0)));
}

function effectAllocations(state) {
    const allocation = state?.allocation ?? {};
    const hasSplitBonuses = ["bonusDice", "bonusDifficulty", "bonusAutomatic"]
        .some(key => allocation[key] !== undefined);
    let legacyBonusDice = 0;
    let legacyBonusDifficulty = 0;
    let legacyBonusAutomatic = 0;
    if (!hasSplitBonuses && safeNumber(allocation.bonuses) > 0) {
        if (state.bonusType === "difficulty") legacyBonusDifficulty = Math.min(3, Math.floor(safeNumber(allocation.bonuses) / 2));
        else if (state.bonusType === "automatic") legacyBonusAutomatic = safeNumber(allocation.bonuses);
        else legacyBonusDice = Math.min(5, safeNumber(allocation.bonuses));
    }
    return {
        damage:safeNumber(allocation.damage),
        duration:safeNumber(allocation.duration),
        targets:safeNumber(allocation.targets),
        conditions:safeNumber(allocation.conditions),
        bonusDice:safeNumber(allocation.bonusDice ?? legacyBonusDice),
        bonusDifficulty:safeNumber(allocation.bonusDifficulty ?? legacyBonusDifficulty, 0, 3),
        bonusAutomatic:safeNumber(allocation.bonusAutomatic ?? legacyBonusAutomatic)
    };
}

function bonusSuccessCost(allocation) {
    return allocation.bonusDice + (allocation.bonusDifficulty * 2) + allocation.bonusAutomatic;
}

function getEffectMakerDefenseDifficulty(caster) {
    const sequenceValue = caster?.system?.pathway?.sequence?.number;
    if (sequenceValue === null || sequenceValue === undefined || sequenceValue === "") return null;
    const sequence = Number(sequenceValue);
    if (!Number.isInteger(sequence) || sequence < 0 || sequence > 9) return null;
    return Math.max(3, 10 - sequence);
}

function isAdvancedSequenceMentalResistance(caster, target, condition) {
    if (condition.kind !== "mental") return false;
    const casterValue = caster?.system?.pathway?.sequence?.number;
    const targetValue = target?.system?.pathway?.sequence?.number;
    if (casterValue === null || casterValue === undefined || casterValue === "" ||
        targetValue === null || targetValue === undefined || targetValue === "") return false;
    const casterSequence = Number(casterValue);
    const targetSequence = Number(targetValue);
    return Number.isInteger(casterSequence) && casterSequence >= 0 && casterSequence <= 4 &&
        Number.isInteger(targetSequence) && targetSequence >= 5 && targetSequence <= 9;
}

export async function rollConditionResistance(actor, condition, difficulty, caster) {
    let pool;
    let description;
    let rollDifficulty = difficulty;
    let stabilityTrigger = null;
    let stabilityExposure = null;
    let stabilityResiduePenalty = 0;
    let stabilityPenalty = 0;
    let stabilityHabituation = 0;
    let attributeKey = null;
    const stabilityDefense = isAdvancedSequenceMentalResistance(caster, actor, condition);
    if (condition.kind === "mental") {
        pool = getEffectiveDeterminationMax(actor);
        description = stabilityDefense ? "Stability (effective Determination)" : "Maximum effective Determination";
        if (stabilityDefense) {
            stabilityTrigger = `Mental condition: ${condition.label}`;
            const history = Array.from(actor.system?.determination?.stability?.history ?? []);
            const triggerKey = stabilityTrigger.toLocaleLowerCase();
            stabilityExposure = history.filter(entry =>
                String(entry.trigger ?? "").trim().toLocaleLowerCase() === triggerKey
            ).length + 1;
            stabilityHabituation = stabilityExposure >= 3 ? 1 : 0;
            stabilityPenalty = getStabilityValue(actor) === 1 ? 1 : 0;
            stabilityResiduePenalty = actor.system?.determination?.transgressions?.residuePending === true ? 1 : 0;
            const reduction = Math.min(3, stabilityHabituation);
            rollDifficulty = Math.min(10, Math.max(3,
                difficulty + stabilityPenalty + stabilityResiduePenalty - reduction
            ));
        }
    } else {
        const staminaPool = safeNumber(actor.system?.attributes?.physical?.stamina?.value);
        const dexterityPool = safeNumber(actor.system?.attributes?.physical?.dexterity?.value);
        const targetName = escape(actor.name);
        const response = await foundry.applications.api.DialogV2.input({
            classes:["beyond-effect-maker-defense-dialog"],
            window:{title:`${targetName}: ${escape(condition.label)} Defense`},
            position:{width:360},
            rejectClose:false,
            content:`
                <div class="effect-maker-defense-choice">
                    <p>Choose ${targetName}'s Attribute for this Physical defense roll. Sequence-point difficulty: ${difficulty} (minimum 3).</p>
                    <label>Defense Attribute
                        <select name="physicalResistance">
                            <option value="stamina">Stamina (${staminaPool} dice)</option>
                            <option value="dexterity">Dexterity (${dexterityPool} dice)</option>
                        </select>
                    </label>
                </div>
            `
        });
        if (!response) return null;
        const selectedAttribute = response?.physicalResistance === "dexterity" ? "dexterity" : "stamina";
        const category = "physical";
        attributeKey = selectedAttribute;
        const attribute = actor.system?.attributes?.[category]?.[selectedAttribute];
        pool = safeNumber(attribute?.value);
        description = selectedAttribute === "dexterity" ? "Dexterity" : "Stamina";
    }
    const actionBlock = getConditionActionBlockReason(actor, "reaction");
    if (actionBlock) return {
        successes:0,
        rolledSuccesses:0,
        advantageousSuccesses:0,
        description,
        pool:0,
        baseDifficulty:difficulty,
        difficulty:rollDifficulty,
        stabilityDefense,
        stabilityTrigger,
        stabilityExposure,
        stabilityResiduePenalty
    };
    const result = await rollD10Pool({
        basePool:pool,
        sheetBonus:attributeKey
            ? (Number(actor.system?.attributes?.physical?.[attributeKey]?.bonus) || 0) + getIntegrityPenalty(actor)
            : 0,
        difficulty:rollDifficulty,
        minDifficulty:3,
        maxDifficulty:10,
        allowDifficultyEdit:false,
        allowWhenActionBlocked:true,
        label:`${condition.label} Defense`,
        baseLabel:description,
        actor,
        maxPool:100,
        sequenceOpponent:caster,
        attributeKey,
        isStabilityRoll:stabilityDefense,
        rollContext:"conditionDefense",
        relevantPowers:getActorRollModifiers(actor, null, attributeKey)
    });
    if (!result) return null;
    return {
        successes:result.successes,
        rolledSuccesses:result.rolledSuccesses,
        advantageousSuccesses:result.advantageousSuccesses,
        description,
        pool:result.pool,
        baseDifficulty:difficulty,
        difficulty:rollDifficulty,
        stabilityDefense,
        stabilityTrigger,
        stabilityExposure,
        stabilityResiduePenalty
    };
}

async function recordStabilityResistance(target, resistance, netSuccesses) {
    if (!resistance.stabilityDefense) return {appliedPenalty:0, consequenceLabels:[]};

    const currentStability = getStabilityValue(target);
    const appliedPenalty = Math.min(Math.max(0, 7 - currentStability), safeNumber(netSuccesses));
    const consequences = [];
    const update = {};
    const stabilityAfterNetSuccesses = currentStability + appliedPenalty;
    const determination = target.system?.determination?.determination ?? {};
    const currentMaximum = Math.min(10, Math.max(0, Math.trunc(Number(determination.max) || 0)));
    const currentTemporary = Math.min(currentMaximum, Math.max(0, Math.trunc(Number(determination.temp) || 0)));

    if (resistance.successes < 1) {
        const consequenceOptions = [
            {key:"stability", label:"Lose Stability points", amountLabel:"Stability points", maximum:7 - stabilityAfterNetSuccesses},
            {key:"derangement", label:"Derangement (add its item manually)", amountLabel:"Derangement items", maximum:10},
            {key:"determinationMax", label:"Lose Maximum Determination", amountLabel:"Maximum Determination", maximum:currentMaximum},
            {key:"determinationTemp", label:"Lose Temporary Determination", amountLabel:"Temporary Determination", maximum:currentTemporary}
        ];
        const consequenceRows = consequenceOptions.map(option => {
            const unavailable = option.maximum <= 0 && option.key !== "derangement";
            const hasModifier = option.key !== "derangement";
            return `
                <div class="stability-failure-option ${hasModifier ? "" : "no-modifier"}">
                    <label class="stability-failure-option-label">
                        <input type="checkbox" name="${option.key}" ${unavailable ? "disabled" : ""}>
                        <span>${option.label}${unavailable ? " (unavailable)" : ""}</span>
                    </label>
                    ${hasModifier ? `<input type="number" name="${option.key}Amount" min="1" max="${Math.max(1, option.maximum)}" step="1" value="1" aria-label="${option.amountLabel} modifier" ${unavailable ? "disabled" : ""}>` : ""}
                </div>
            `;
        }).join("");
        const outcomeData = await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog"],
            window:{title:`${target.name}: Stability Failure`},
            rejectClose:false,
            content:`
                <div class="stability-failure-setup">
                    <p>The Stability resistance failed. Select any additional consequences that apply.</p>
                    <div class="stability-failure-options">${consequenceRows}</div>
                    <p>Stability loss increases the Stability track. Determination losses reduce their respective tracks. Add any Derangement items manually.</p>
                </div>
            `
        });

        if (outcomeData) {
            const isChecked = value => value === true || value === "true" || value === "on";
            const amountFor = (key, maximum) => {
                const value = Number(outcomeData[`${key}Amount`]);
                const amount = Number.isFinite(value) && Number.isInteger(value) ? value : 1;
                return Math.min(maximum, Math.max(1, amount));
            };
            const selected = consequenceOptions.filter(option =>
                !(option.maximum <= 0 && option.key !== "derangement") && isChecked(outcomeData[option.key])
            ).map(option => ({
                ...option,
                amount:option.key === "derangement" ? 0 : amountFor(option.key, option.maximum)
            }));

            const additionalStability = selected.find(option => option.key === "stability");
            const maximumPenalty = selected.find(option => option.key === "determinationMax");
            const newMaximum = currentMaximum - (maximumPenalty?.amount ?? 0);
            const temporaryAfterMaximumLoss = Math.min(currentTemporary, newMaximum);
            const temporaryPenalty = selected.find(option => option.key === "determinationTemp");
            const actualTemporaryPenalty = temporaryPenalty
                ? Math.min(temporaryPenalty.amount, temporaryAfterMaximumLoss)
                : 0;

            if (additionalStability) {
                const nextStability = stabilityAfterNetSuccesses + additionalStability.amount;
                update["system.determination.stability.value"] = nextStability;
                if (stabilityAfterNetSuccesses < 7 && nextStability >= 7) {
                    update["system.determination.stability.collapseApplied"] = false;
                }
                consequences.push({type:"stability", amount:additionalStability.amount});
            }
            if (maximumPenalty) {
                update["system.determination.determination.max"] = newMaximum;
                update["system.determination.determination.temp"] = temporaryAfterMaximumLoss;
                consequences.push({type:"determinationMax", amount:maximumPenalty.amount});
            }
            if (actualTemporaryPenalty > 0) {
                update["system.determination.determination.temp"] = temporaryAfterMaximumLoss - actualTemporaryPenalty;
                consequences.push({type:"determinationTemp", amount:actualTemporaryPenalty});
            }
            if (selected.some(option => option.key === "derangement")) {
                consequences.push({type:"derangement", amount:0});
                ui.notifications.info("Add the appropriate Derangement item manually.");
            }
        }
    }

    if (appliedPenalty > 0 || consequences.some(outcome => outcome.type === "stability")) {
        const selectedStability = consequences
            .filter(outcome => outcome.type === "stability")
            .reduce((total, outcome) => total + outcome.amount, 0);
        update["system.determination.stability.value"] = stabilityAfterNetSuccesses + selectedStability;
        if (currentStability < 7 && stabilityAfterNetSuccesses + selectedStability >= 7) {
            update["system.determination.stability.collapseApplied"] = false;
        }
    }

    const history = foundry.utils.deepClone(target.system?.determination?.stability?.history ?? []);
    const recordedOutcomes = [
        ...(appliedPenalty > 0 ? [{type:"stability", amount:appliedPenalty}] : []),
        ...consequences
    ];
    history.push({
        trigger:resistance.stabilityTrigger,
        baseDifficulty:resistance.baseDifficulty,
        difficulty:resistance.difficulty,
        exposure:resistance.stabilityExposure,
        pool:resistance.pool,
        successes:resistance.successes,
        passed:resistance.successes >= 1,
        outcome:recordedOutcomes.length > 1 ? "multiple" : recordedOutcomes[0]?.type ?? (resistance.successes >= 1 ? "none" : "pending"),
        outcomeAmount:recordedOutcomes.length === 1 ? recordedOutcomes[0].amount : 0,
        outcomes:recordedOutcomes,
        timestamp:Date.now()
    });
    update["system.determination.stability.history"] = history;
    if (resistance.stabilityResiduePenalty) {
        update["system.determination.transgressions.residuePending"] = false;
    }
    await target.update(update);
    const consequenceLabels = consequences.map(outcome => {
        if (outcome.type === "stability") return `Stability +${outcome.amount}`;
        if (outcome.type === "determinationMax") return `Maximum Determination -${outcome.amount}`;
        if (outcome.type === "determinationTemp") return `Temporary Determination -${outcome.amount}`;
        return "Derangement item (add manually)";
    });
    return {appliedPenalty, consequenceLabels};
}

async function applyCondition(target, key, state, conditionSuccesses, durationSuccesses, defenseDifficulty, caster) {
    const template = EFFECT_MAKER_CONDITIONS[key];
    if (!template) return {summary:"No condition selected.", changes:[]};
    const resistance = await requestTargetOwner(target, "inventory-condition-defense-request", {
        conditionKey:key,
        difficulty:defenseDifficulty,
        casterUuid:caster?.uuid
    });
    if (!resistance || resistance.cancelled) {
        return {summary:`${target.name}'s ${template.label} defense could not be completed.`, changes:[]};
    }
    const remaining = Math.max(0, conditionSuccesses - resistance.successes);
    const stabilityResult = await recordStabilityResistance(target, resistance, remaining);
    const stabilitySummary = resistance.stabilityDefense
        ? ` This Stability defense added ${stabilityResult.appliedPenalty} Stability point${stabilityResult.appliedPenalty === 1 ? "" : "s"}.${stabilityResult.consequenceLabels.length ? ` Additional failure consequences: ${stabilityResult.consequenceLabels.join("; ")}.` : ""}`
        : "";
    const advantageSummary = resistance.advantageousSuccesses > 0
        ? ` This reaction gained ${resistance.advantageousSuccesses} Advantageous Sequence automatic successes.`
        : "";
    const resistanceText = `${target.name} rolled ${resistance.pool} ${resistance.description} dice at difficulty ${resistance.difficulty}: ${resistance.successes} success${resistance.successes === 1 ? "" : "es"}. ${remaining} of ${conditionSuccesses} invested successes remain; ${template.label} needs ${template.severity}.${advantageSummary}${stabilitySummary}`;
    if (remaining < template.severity) {
        return {summary:`${resistanceText} The condition was resisted.`, changes:[]};
    }
    if (durationSuccesses <= 0) {
        return {summary:`${resistanceText} The effect was instantaneous, so no lasting condition was recorded.`, changes:[]};
    }

    const update = {};
    const changes = [];
    const setCondition = (path, nextValue) => {
        const previousValue = foundry.utils.getProperty(target, path);
        update[path] = nextValue;
        changes.push({path, previousValue, value:nextValue});
    };
    if (key === "bleeding") {
        const path = "system.conditions.lastingEffects.bleedingLevel";
        setCondition(path, Math.max(safeNumber(foundry.utils.getProperty(target, path)), Math.min(4, remaining)));
    } else if (key === "burning") {
        setCondition("system.conditions.lastingEffects.burning", true);
        setCondition("system.conditions.lastingEffects.burningMystical", state.burningMystical === true);
    } else if (key === "poisoned") {
        setCondition("system.conditions.lastingEffects.poisoned", true);
    } else if (key === "sick") {
        setCondition("system.conditions.lastingEffects.sick", true);
        setCondition("system.conditions.lastingEffects.sickMystical", state.sickMystical === true);
    } else if (key === "exhausted") {
        const path = "system.conditions.physical.exhausted";
        setCondition(path, Math.max(safeNumber(foundry.utils.getProperty(target, path)), Math.min(3, remaining)));
    } else if (template.kind === "mental") {
        setCondition(`system.conditions.mental.${key}`, true);
    } else {
        setCondition(`system.conditions.physical.${key}`, true);
    }
    await target.update(update);
    for (const change of changes) {
        if (change.path.endsWith("burningMystical") || change.path.endsWith("sickMystical")) continue;
        if (change.value === true || (typeof change.value === "number" && change.value > (Number(change.previousValue) || 0))) {
            await postConditionReminder(target, change.path.replace(/^system\.conditions\./, ""), {source:`${caster?.name ?? "Beyonder Effect"}: ${template.label}`});
        }
    }
    return {
        summary:`${resistanceText} Applied ${template.label} for ${getEffectMakerDurationLabel(durationSuccesses)}.`,
        changes:changes.map(change => ({...change, actorUuid:target.uuid}))
    };
}

async function applyBonus(target, state, allocation) {
    const current = target.getFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG) ?? {};
    const bonuses = {
        dice:safeNumber(current.dice),
        difficultyReduction:safeNumber(current.difficultyReduction),
        automaticSuccesses:safeNumber(current.automaticSuccesses),
        sources:Array.from(current.sources ?? [])
    };
    const source = {id:state.castId, dice:0, difficultyReduction:0, automaticSuccesses:0};
    if (allocation.bonusDifficulty > 0) {
        const next = Math.min(3, bonuses.difficultyReduction + allocation.bonusDifficulty);
        source.difficultyReduction = next - bonuses.difficultyReduction;
        bonuses.difficultyReduction = next;
    }
    if (allocation.bonusAutomatic > 0) {
        bonuses.automaticSuccesses += allocation.bonusAutomatic;
        source.automaticSuccesses = allocation.bonusAutomatic;
    }
    if (allocation.bonusDice > 0) {
        const next = Math.min(5, bonuses.dice + allocation.bonusDice);
        source.dice = next - bonuses.dice;
        bonuses.dice = next;
    }
    if (source.dice || source.difficultyReduction || source.automaticSuccesses) bonuses.sources.push(source);
    await target.setFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG, bonuses);
    const descriptions = [
        allocation.bonusDice ? getEffectMakerBonusDescription(allocation.bonusDice, "dice") : "",
        allocation.bonusDifficulty ? getEffectMakerBonusDescription(allocation.bonusDifficulty, "difficulty") : "",
        allocation.bonusAutomatic ? getEffectMakerBonusDescription(allocation.bonusAutomatic, "automatic") : ""
    ].filter(Boolean);
    return `Prepared future-roll bonuses: ${descriptions.join(" ")} Existing and new bonuses are combined.`;
}

/** Apply an allocated Effect Maker result. A zero-duration condition resolves without persisting. */
export async function castEffectMaker({caster, state, successes, targetedActors = []}) {
    const allocation = effectAllocations(state);
    const allocationCost = allocation.damage + allocation.duration + allocation.targets + allocation.conditions + bonusSuccessCost(allocation);
    const allocated = allocationCost + 1;
    if (!Number.isInteger(Number(successes))) throw new Error("Roll the Sequence before casting this Effect.");
    if (allocated > safeNumber(successes)) {
        throw new Error(`This Effect needs 1 success to exist plus ${allocationCost} allocated success${allocationCost === 1 ? "" : "es"}, but only ${safeNumber(successes)} were rolled.`);
    }
    if (allocation.damage + allocation.conditions + allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic <= 0) {
        throw new Error("Allocate successes to Damage and Healing, Imposing Conditions, or Bonuses before casting.");
    }
    const defenseDifficulty = getEffectMakerDefenseDifficulty(caster);
    if (defenseDifficulty === null) throw new Error("Condition defense rolls need a caster with a valid Sequence.");
    if (allocation.conditions > 0) {
        const sequence = Number(caster.system?.pathway?.sequence?.number);
        const conditionKey = String(state.conditionKey ?? "");
        if (!getEffectMakerConditionOptions(100, sequence).some(option => option.value === conditionKey)) {
            throw new Error("This Condition is not available at the caster's current Sequence.");
        }
    }

    const name = String(state.name ?? "").trim();
    const damageType = ["bashing", "lethal", "aggravated", "mental", "spiritual", "healing"].includes(state.damageType)
        ? state.damageType
        : "bashing";
    const spiritualitySpentOnDifficulty = safeNumber(state.spiritualityReduction);
    const needsSpirituality = allocation.damage > 0 && ["aggravated", "healing"].includes(damageType);
    if (needsSpirituality && spiritualitySpentOnDifficulty < 1) {
        throw new Error("Aggravated damage and Integrity healing require at least 1 Spirituality spent on the Sequence roll.");
    }
    if (allocation.duration >= 6 && spiritualitySpentOnDifficulty < 1) {
        throw new Error("A Permanent effect requires at least 1 Spirituality spent on the Sequence roll.");
    }

    let targets = [...new Map(targetedActors.filter(Boolean).map(actor => [actor.id, actor])).values()];
    if (!targets.length) {
        if (allocation.damage > 0 || allocation.conditions > 0) {
            throw new Error("Select a target with Foundry's targeting tool before applying damage or a condition.");
        }
        targets = [caster];
    }
    const targetLimit = getEffectMakerTargetLimit(allocation.targets);
    if (targets.length > targetLimit) {
        throw new Error(`This effect can affect at most ${targetLimit} target${targetLimit === 1 ? "" : "s"} with the allocated Targets and Area successes.`);
    }
    if (targets.some(actor => actor.id !== caster.id) && allocation.targets <= 0) {
        throw new Error("Allocate at least 1 Target and Area success to affect another character.");
    }

    const castId = foundry.utils.randomID();
    const castState = {...state, castId};
    const summary = [];
    const conditionChanges = [];
    for (const target of targets) {
        if (allocation.damage > 0) {
            let levels;
            if (["aggravated", "mental", "spiritual"].includes(damageType)) levels = allocation.damage;
            else if (damageType === "healing") levels = Math.min(5, allocation.damage);
            else levels = allocation.damage === 1 ? 1 : allocation.damage * 2;
            if (damageType === "healing") {
                const damageState = target.system?.health?.damage ?? {};
                let remaining = levels;
                const amounts = {aggravated:0, lethal:0, bashing:0};
                for (const type of ["aggravated", "lethal", "bashing"]) {
                    amounts[type] = Math.min(remaining, safeNumber(damageState[type]));
                    remaining -= amounts[type];
                }
                const recovery = await applyIntegrityHealing(target, amounts);
                summary.push(`${target.name}: healed ${recovery.healed} Integrity level${recovery.healed === 1 ? "" : "s"} (${recovery.healedByType.aggravated} Aggravated, ${recovery.healedByType.lethal} Lethal, ${recovery.healedByType.bashing} Bashing).`);
            } else {
                const formDefense = await requestTargetOwner(target, "mythical-form-damage-check-request", {
                    sourceActorUuid:caster.uuid,
                    sourceName:name || caster.name,
                    sourceSequence:Number(caster.system?.pathway?.sequence?.number),
                    damageType,
                    levels
                });
                if (!formDefense || formDefense.cancelled) {
                    summary.push(`${target.name}: damage was not resolved because the Mythical Form check was cancelled.`);
                    continue;
                }
                if (formDefense.affected === false) {
                    summary.push(`${target.name}: their Mythical Creature Form is unaffected by this source.`);
                    continue;
                }
                const damageSummary = await applyDamage(target, levels, damageType, name || caster.name);
                if (damageSummary === null) {
                    summary.push(`${target.name}: Damage was not applied because the immunity confirmation was cancelled.`);
                    continue;
                }
                summary.push(`${target.name}: ${damageSummary}`);
            }
        }
        if (allocation.conditions > 0) {
            const conditionResult = await applyCondition(target, state.conditionKey, state, allocation.conditions, allocation.duration, defenseDifficulty, caster);
            summary.push(conditionResult.summary);
            conditionChanges.push(...conditionResult.changes);
        }
        if (allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic > 0) {
            summary.push(`${target.name}: ${await applyBonus(target, castState, allocation)}`);
        }
    }

    if (allocation.duration > 0 || allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic > 0) {
        const persistent = allocation.duration > 0;
        const affectedActors = [...new Map((persistent ? [caster, ...targets] : targets).map(target => [target.id, target])).values()];
        const affectedUuids = affectedActors.map(target => target.uuid).filter(Boolean);
        const activeEffect = {
            id:castId,
            name:name || "Unnamed Beyonder Effect",
            duration:allocation.duration,
            durationLabel:allocation.duration > 0 ? getEffectMakerDurationLabel(allocation.duration) : "Until used",
            persistent,
            targets:targets.map(target => target.name),
            conditionChanges,
            createdAt:Date.now()
        };
        for (const actor of affectedActors) {
            const current = actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? [];
            await actor.setFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG, [...current, {
                ...activeEffect,
                affectedActorUuids:persistent ? affectedUuids : [actor.uuid].filter(Boolean)
            }]);
        }
        if (allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic > 0) {
            for (const target of targets) {
                const pending = target.getFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG);
                if (!pending) continue;
                await target.setFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG, {
                    ...pending,
                    sources:Array.from(pending.sources ?? []).map(source => source.id === castId
                        ? {...source, persistent:allocation.duration > 0}
                        : source)
                });
            }
        }
        summary.push(`${activeEffect.name} is active for ${activeEffect.durationLabel}. Remove it from Active Effects when it ends.`);
    }

    if (name) {
        const presets = caster.getFlag("Beyond", EFFECT_MAKER_PRESETS_FLAG) ?? [];
        const preset = {
            id:foundry.utils.randomID(),
            name,
            attempt:state.attempt,
            spiritualityReduction:safeNumber(state.spiritualityReduction),
            determinationSpend:safeNumber(state.determinationSpend),
            mythicalScope:state.mythicalScope ?? "none",
            allocation,
            damageType,
            conditionKey:state.conditionKey,
            burningMystical:state.burningMystical === true,
            sickMystical:state.sickMystical === true,
        };
        const nextPresets = [...presets.filter(existing => String(existing.name).toLocaleLowerCase() !== name.toLocaleLowerCase()), preset];
        await caster.setFlag("Beyond", EFFECT_MAKER_PRESETS_FLAG, nextPresets);
    }

    const castName = name || "Beyonder Effect";
    const content = `
        <div class="beyond-effect-maker-chat">
            <h2>${escape(castName)}</h2>
            <p>${safeNumber(successes)} successes allocated ${allocated} success${allocated === 1 ? "" : "es"}.</p>
            <ul>${summary.map(line => `<li>${escape(line).replace(/\r?\n/g, "<br>")}</li>`).join("")}</ul>
        </div>
    `;
    await ChatMessage.create({content, speaker:ChatMessage.getSpeaker({actor:caster})});
    return {summary, allocated, targets:targets.length};
}

export async function removeEffectMakerActiveEffect(actor, effectId) {
    const effects = actor?.getFlag?.("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? [];
    const effect = effects.find(entry => entry.id === effectId);
    const affectedUuids = new Set([actor.uuid, ...(effect?.affectedActorUuids ?? [])].filter(Boolean));
    for (const change of effect?.conditionChanges ?? []) {
        let target = null;
        try {
            target = change.actorUuid === actor.uuid ? actor : await fromUuid(change.actorUuid);
        } catch (_error) {
            target = null;
        }
        if (!target) continue;
        const currentValue = foundry.utils.getProperty(target, change.path);
        if (!Object.is(currentValue, change.value)) continue;
        await target.update({[change.path]:change.previousValue});
    }
    for (const uuid of affectedUuids) {
        let target = uuid === actor.uuid ? actor : null;
        try {
            if (!target) target = await fromUuid(uuid);
        } catch (_error) {
            target = null;
        }
        if (!target) continue;
        const targetEffects = target.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? [];
        const remainingEffects = targetEffects.filter(entry => entry.id !== effectId);
        if (remainingEffects.length) await target.setFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG, remainingEffects);
        else await target.unsetFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG);

        const pending = target.getFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG);
        if (!pending) continue;
        const sources = Array.from(pending.sources ?? []).filter(source => source.id !== effectId);
        if (!Array.isArray(pending.sources)) continue;
        if (!sources.length) {
            await target.unsetFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG);
        } else {
            await target.setFlag("Beyond", EFFECT_MAKER_PENDING_BONUS_FLAG, {
                ...pending,
                sources,
                dice:sources.reduce((sum, source) => sum + safeNumber(source.dice), 0),
                difficultyReduction:sources.reduce((sum, source) => sum + safeNumber(source.difficultyReduction), 0),
                automaticSuccesses:sources.reduce((sum, source) => sum + safeNumber(source.automaticSuccesses), 0)
            });
        }
    }
}

