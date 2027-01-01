
/* ============================================
   BEYONDERS & MYSTERIES
   GENERAL D10 ROLLING SYSTEM
============================================ */

import {
    getAvailableDeterminationMaximum,
    getConditionActionBlockReason,
    getConditionRollModifiers,
    getEffectiveDeterminationMax,
    getIntegrityPenalty,
    getLossOfControlRollRules,
    getMythicalFormPhysicalPenalty,
    getSequenceDifficultyPenalty,
    getSequenceStabilityPoolPenalty,
    getStabilityPoolPenalty,
    getStabilityValue,
    getSpiritualityInvestmentLimit,
    getUsableSpirituality
} from "../actor/features/progression/progressionRules.js";
import {recordMythicalFormSpiritualitySpend} from "../actor/features/mysticism/mythicalCreatureForm.js";
import {
    getMythicDiceForAttribute,
    getMythicProficiencyDifficultyReduction,
    getMythicSequenceDice,
    getMythicalCreatureForm
} from "../actor/features/mysticism/mythicalCreatureForm.js";
import {applyConfiguredIntegrityRecovery} from "../actor/features/integrity/integrityRecovery.js";
import {isSpiritualDamageBacklashActive} from "../actor/features/integrity/damageApplication.js";
import {grantTiedItem} from "../actor/features/inventory/tiedItems.js";
import {
    getActorRollModifiers,
    getActorTiedResourceRollModifiers,
    getSanityPenaltyModifierSources
} from "../actor/features/rolls/rollModifiers.js";
import {getInventoryRollModifiers} from "../models/inventoryItems.js";
import {
    getCombatPosition,
    getCombatSizeRollModifier,
    getTargetConcealmentFailureThreshold,
    getTargetCoverDifficulty,
    isTargetCompletelyCovered
} from "../actor/features/combat/combatPosition.js";
import {normalizeIntegrityRecovery, normalizeOnTheBrinkModifier, normalizeRollModifierSettings, normalizeUnspecifiedRollModifier} from "../models/beyonderPower.js";
import {evaluateSuccesses, countSuccesses} from "./rollMath.js";
import {escapeHTML as escape} from "../utils.js";
import {getAbilityCategory, getUntrainedAbilityRule} from "../actor/features/abilities/abilityRules.js";
import {DAMAGE_TYPE_LABELS} from "../models/damageTypes.js";
import {ACTOR_FLAG_KEYS} from "../actor/features/actorStateKeys.js";
import {getWorldSetting} from "../settings/worldSettings.js";
export {evaluateSuccesses, countSuccesses};

const MINIMUM_ROLL_DIFFICULTY = 3;
const MAXIMUM_TOTAL_DIFFICULTY_REDUCTION = 3;

async function promptSanityPenaltyReduction(actor, sources, penaltyPoints, reason) {
    if (!sources.length || penaltyPoints <= 0) return null;
    const cards = sources.map(source => {
        const resource = source.resourceName
            ? '<small>Resource: ' + escape(source.resourceName) + ' (above ' +
                Math.max(0, Math.trunc(Number(source.threshold) || 0)) + ')</small>'
            : "";
        const description = source.description
            ? "<p>" + escape(source.description) + "</p>"
            : "";
        const amount = Math.min(penaltyPoints, Math.max(1, Math.trunc(Number(source.amount) || 2)));
        return '<article class="beyond-sanity-penalty-source-card">' +
            '<img src="' + escape(source.image) + '" alt="">' +
            '<div class="beyond-sanity-penalty-source-body">' +
            '<header><span>' + escape(source.sourceType) + '</span><strong>' + escape(source.name) + '</strong></header>' +
            '<small class="beyond-sanity-penalty-source-modifier">Negate up to ' + amount + ' point' + (amount === 1 ? '' : 's') + ' of Sanity Penalty</small>' +
            resource + description +
            '</div></article>';
    }).join("");
    const options = sources.map(source => {
        const amount = Math.min(penaltyPoints, Math.max(1, Math.trunc(Number(source.amount) || 2)));
        return `<option value="${escape(source.id)}">${escape(source.name)} — negate up to ${amount}</option>`;
    }).join("");
    const response = await foundry.applications.api.DialogV2.input({
        classes:["beyond-roll-dialog", "beyond-sanity-penalty-dialog"],
        position:{width:600},
        window:{title:"Reduce Sanity Penalty"},
        rejectClose:false,
        content:
            '<div class="beyond-sanity-penalty-content">' +
            '<p>' + escape(reason) + '</p>' +
            '<p>Sanity Penalty is the amount Stability lowers Effective Determination. Choose a modifier to negate up to its configured amount for this roll.</p>' +
            '<label class="beyond-sanity-penalty-source-select">Modifier<select name="sourceId">' + options + '</select></label>' +
            '<div class="beyond-sanity-penalty-source-list">' + cards + '</div>' +
            '</div>',
        ok:{label:"Use Modifier"},
        reject:{label:"Keep Penalty"}
    });
    if (!response?.sourceId) return null;
    return sources.find(source => String(source.id) === String(response.sourceId)) ?? null;
}

function getLossOfControlRulesWithSanityReduction(actor, reduction = 0, modifierEnabled = () => true) {
    const rules = getLossOfControlRollRules(actor);
    const baseMaximum = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0));
    const stability = getStabilityValue(actor);
    const mentalDamage = Math.max(0, Math.min(6, Math.trunc(Number(actor?.system?.determination?.mentalDamage) || 0)));
    const effectiveDetermination = Math.max(0,
        baseMaximum -
        (modifierEnabled("sanity:stability") ? Math.max(0, stability - reduction) : 0) -
        (modifierEnabled("sanity:mental-damage") ? mentalDamage : 0)
    );
    const determinationShortfall = rules.sequencePoints === null
        ? 0
        : Math.max(0, rules.sequencePoints - effectiveDetermination);
    const determinationPenalty = modifierEnabled("lossControl:determination") && rules.hasSequence && rules.sequenceNumber >= 7
        ? determinationShortfall
        : 0;
    const mandatoryFailure = modifierEnabled("lossControl:parity") && rules.hasSequence && rules.sequenceNumber <= 4 && determinationShortfall > 0;
    const dissociatedPenalty = modifierEnabled("lossControl:dissociated") ? rules.dissociatedPenalty : 0;
    const dissonancePenalty = modifierEnabled("lossControl:dissonance") ? rules.dissonancePenalty : 0;
    const mythicalFormPenalty = modifierEnabled("lossControl:form-strain") ? rules.mythicalFormPenalty : 0;
    return {
        ...rules,
        effectiveDetermination,
        determinationShortfall,
        determinationPenalty,
        mandatoryFailure,
        dissociatedPenalty,
        dissonancePenalty,
        mythicalFormPenalty,
        difficultyPenalty:determinationPenalty + dissociatedPenalty + dissonancePenalty + mythicalFormPenalty
    };
}

function formatIntegrityRecoverySummary(value, compact = false) {
    const recovery = normalizeIntegrityRecovery(value);
    const amount = entry => entry === null ? (compact ? "choose" : "choose when used") : String(entry);
    return compact
        ? `B ${amount(recovery.bashing)} / L ${amount(recovery.lethal)} / A ${amount(recovery.aggravated)}`
        : `Bashing ${amount(recovery.bashing)}, Lethal ${amount(recovery.lethal)}, Aggravated ${amount(recovery.aggravated)}`;
}

export function getAdvantageousSequenceSuccesses(actor, {isStabilityRoll = false, sequenceOpponent = null} = {}) {
    if (!getWorldSetting("advantageousSequences")) return 0;
    if (isStabilityRoll && !sequenceOpponent) return 0;
    const combatRules = actor?.system?.combatRules;
    const opponentRules = sequenceOpponent?.system?.combatRules;
    if (combatRules?.advantageousSequences !== true && opponentRules?.advantageousSequences !== true) return 0;

    const currentSequenceValue = actor?.system?.pathway?.sequence?.number;
    const opponentSequenceValue = sequenceOpponent?.system?.pathway?.sequence?.number;
    const validSequence = value => value !== null && value !== undefined && value !== "" &&
        Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 9;
    if (sequenceOpponent && validSequence(currentSequenceValue) && validSequence(opponentSequenceValue)) {
        // Sequence Points are 10 minus the displayed Sequence number. The more advanced
        // character receives the difference, whether they are attacking or defending.
        return Math.max(0, Number(opponentSequenceValue) - Number(currentSequenceValue));
    }

    if (!getWorldSetting("advantageousSequenceAverageFallback")) return 0;
    const averageEnemySequenceValue = combatRules?.averageEnemySequence;
    if (currentSequenceValue === null || currentSequenceValue === undefined || currentSequenceValue === "" ||
        averageEnemySequenceValue === null || averageEnemySequenceValue === undefined || averageEnemySequenceValue === "") return 0;

    const currentSequence = Number(currentSequenceValue);
    const averageEnemySequence = Number(averageEnemySequenceValue);
    if (!Number.isInteger(currentSequence) || currentSequence < 0 || currentSequence > 9 ||
        !Number.isInteger(averageEnemySequence) || averageEnemySequence < 0 || averageEnemySequence > 9) return 0;

    // Sequence Points are 10 minus the displayed Sequence number.
    return Math.max(0, averageEnemySequence - currentSequence);
}

async function clearUsedEffectMakerBonuses(actor, pendingBonus) {
    const sources = Array.from(pendingBonus?.sources ?? []);
    const removableIds = sources.filter(source => source.persistent !== true).map(source => source.id).filter(Boolean);
    if (removableIds.length) {
        const activeEffects = actor?.getFlag?.("Beyond", "effectMakerActiveEffects") ?? [];
        const remaining = activeEffects.filter(effect => !removableIds.includes(effect.id));
        if (remaining.length) await actor.setFlag("Beyond", "effectMakerActiveEffects", remaining);
        else if (activeEffects.length) await actor.unsetFlag("Beyond", "effectMakerActiveEffects");
    }
    if (actor) await actor.unsetFlag("Beyond", "effectMakerPendingBonus");
}


/* ============================================
   GENERAL D10 ROLLER
============================================ */

export async function rollD10Pool({
    basePool = null,
    pool = 1,
    sheetBonus = 0,
    sheetBonusResolver = null,
    situational = 0,
    situationalDifficulty = 0,
    difficulty = 6,
    successDescription = "",
    powerDescription = "",
    powerEnhancements = [],
    integrityRecoverySource = null,
    integrityRecoveryRollIndex = null,
    baseLabel = "Base Pool",
    bonusLabel = "Sheet Bonus",
    attributeSelector = null,
    abilitySelector = null,
    attributeKey = null,
    abilityValue = null,
    untrained = false,
    ignoreUntrainedSkillPenalty = false,
    relevantPowers = [],
    label = "Dice Roll",
    actor = null,
    maxPool = 100,
    minDifficulty = MINIMUM_ROLL_DIFFICULTY,
    maxDifficulty = 10,
    allowDifficultyEdit = true,
    allowWhenActionBlocked = false,
    ignoreIntegrityPenalty = false,
    allowSpiritualitySpending = false,
    spiritualitySpendingPurpose = "difficulty",
    spiritualitySpendingMax = null,
    allowExtendedRoll = false,
    extendedRollRecord = null,
    allowExtendedRollCompletionRemoval = true,
    fixedSpiritualityCost = 0,
    fixedSpiritualityCostLabel = "Power",
    allowFixedSpiritualityCostToggle = false,
    silentRoll = false,
    silentDeterminationSpend = 0,
    silentMythicRollScope = "none",
    isSequenceRoll = false,
    isLossOfControlRoll = false,
    isStabilityRoll = false,
    isDeterminationRoll = false,
    isBeyonderEffectRoll = false,
    rollCategory = null,
    rollSubtype = null,
    abilityKey = null,
    rollContext = null,
    targetActor = null,
    sequenceOpponent = null,
    targetAdjacent = false,
    rangePenalty = 0,
    rangePenaltyDescription = "",
    extraDialogContent = "",
    hideDifficultyControl = false,
    difficultyResolver = null,
    difficultyPenaltyResolver = null,
    difficultyReductionResolver = null,
    onDialogRender = null,
    onRollResolved = null,
    dialogClasses = []
} = {}) {

    if (actor && !allowWhenActionBlocked) {
        const actionBlock = getConditionActionBlockReason(actor, "action");
        if (actionBlock) {
            ui.notifications.warn(`${actor.name} cannot make this roll: ${actionBlock}`);
            return null;
        }
    }

    const dedicatedRollCategory = rollCategory ?? (isLossOfControlRoll
        ? "lossOfControl"
        : isStabilityRoll
        ? "stability"
        : isDeterminationRoll
            ? "determination"
            : isSequenceRoll ? "sequence" : null);

    const providedRelevantPowers = Array.from(relevantPowers ?? []);
    const disabledAutomaticModifierIds = new Set();
    const isAutomaticModifierEnabled = id => !disabledAutomaticModifierIds.has(String(id));

    const availableAdvantageousSequenceSuccesses = getAdvantageousSequenceSuccesses(actor, {
        isStabilityRoll,
        sequenceOpponent
    });
    let advantageousSequenceSuccesses = 0;

    const difficultyFloor = Math.max(
        MINIMUM_ROLL_DIFFICULTY,
        Math.trunc(Number(minDifficulty) || MINIMUM_ROLL_DIFFICULTY)
    );
    const difficultyCeiling = Math.max(
        difficultyFloor,
        Math.trunc(Number(maxDifficulty) || 10)
    );


    /* ============================================
       3. INITIAL DICE POOL VALUES
    ============================================ */

    const isAbilityRoll = abilityValue !== null && abilityValue !== undefined;
    const isEffectiveDeterminationPool = isDeterminationRoll || isStabilityRoll || isLossOfControlRoll ||
        (String(baseLabel).toLowerCase().includes("determination") && String(baseLabel).toLowerCase().includes("effective"));
    const activeMythicForm = getMythicalCreatureForm(actor);
    const activeMythicSequence = activeMythicForm ? Math.trunc(Number(activeMythicForm.sequence)) : null;
    const mythicAuthorityCheckAvailable = activeMythicSequence !== null && activeMythicSequence <= 1;
    const rawAttributeOptions = Array.isArray(attributeSelector?.options)
        ? attributeSelector.options.map(option => ({
            value: String(option.value),
            label: String(option.label),
            attributeValue: Math.max(0, Math.trunc(Number(option.attributeValue) || 0)),
            sheetBonus: Math.trunc(Number(option.sheetBonus) || 0)
        }))
        : [];
    const abilityOptions = Array.isArray(abilitySelector?.options)
        ? abilitySelector.options.map(option => ({
            value:String(option.value),
            label:String(option.label),
            abilityValue:Math.max(0, Math.trunc(Number(option.abilityValue) || 0)),
            untrained:option.untrained === true,
            attributeOptions:Array.isArray(option.attributeOptions) ? option.attributeOptions.map(attribute => ({
                value:String(attribute.value),
                label:String(attribute.label),
                attributeValue:Math.max(0, Math.trunc(Number(attribute.attributeValue) || 0)),
                sheetBonus:Math.trunc(Number(attribute.sheetBonus) || 0)
            })) : []
        }))
        : [];
    const hasAbilitySelector = isAbilityRoll && abilityOptions.length > 1;
    let selectedAbilityOption = isAbilityRoll && abilityOptions.length > 0
        ? abilityOptions.find(option => option.value === String(abilitySelector?.selected ?? abilityKey ?? "")) ?? abilityOptions[0]
        : null;
    let abilityKeyText = selectedAbilityOption?.value ?? String(abilityKey ?? "");
    const getAttributeOptionsForAbility = selectedAbility => {
        const selectedOptions = selectedAbility?.attributeOptions?.length
            ? selectedAbility.attributeOptions
            : rawAttributeOptions;
        return selectedOptions.map(option => ({...option}));
    };
    let attributeOptions = getAttributeOptionsForAbility(selectedAbilityOption);
    const hasAttributeSelector = isAbilityRoll && attributeOptions.length > 0;
    let initialAbilityValue = isAbilityRoll
        ? (selectedAbilityOption?.abilityValue ?? Math.max(0, Math.trunc(Number(abilityValue) || 0)))
        : null;
    let showUntrained = !ignoreUntrainedSkillPenalty && isAbilityRoll &&
        ["skills.", "knowledges."].some(prefix => abilityKeyText.startsWith(prefix)) && initialAbilityValue === 0;
    let mythicProficiencyReduction = isAbilityRoll
        ? getMythicProficiencyDifficultyReduction(actor, abilityKeyText)
        : 0;
    let isSkillOrKnowledgeRoll = abilityKeyText.startsWith("skills.") || abilityKeyText.startsWith("knowledges.");
    const isOutsideCombat = !game.combat?.started;
    const eatingBonusPending = actor?.getFlag?.("Beyond", ACTOR_FLAG_KEYS.reposeSkillBonusPending) === true;
    let reposeSkillBonusActive = Boolean(eatingBonusPending && isSkillOrKnowledgeRoll && isOutsideCombat);
    const determinationDifficultyPending = actor?.getFlag?.("Beyond", ACTOR_FLAG_KEYS.shortRestDeterminationPending) === true;
    const reposeDeterminationBonusActive = Boolean(isDeterminationRoll && determinationDifficultyPending);
    const reposeTraining = actor?.getFlag?.("Beyond", "reposeTraining");
    const trainingExpiresAt = Number(reposeTraining?.expiresAt) || 0;
    let trainingIsActive = Boolean(
        reposeTraining?.abilityKey === abilityKeyText &&
        abilityKeyText &&
        trainingExpiresAt > (Number(game.time?.worldTime) || 0)
    );

    const requestedAttribute = String(attributeSelector?.selected ?? "");
    const attackRollType = rollContext === "meleeAttack" || rollContext === "rangedAttack"
        ? "attack"
        : rollContext === "weaponDamage" ? "damage" : null;
    if (attackRollType === "attack" && targetActor && isTargetCompletelyCovered(targetActor)) {
        ui.notifications.warn(`${targetActor.name} is behind Total Cover and cannot be targeted directly.`);
        return null;
    }
    const targetPosition = attackRollType === "attack" && targetActor ? getCombatPosition(targetActor) : null;
    const coverRank = targetPosition?.cover === "total" ? 3 : targetPosition?.cover === "significant" ? 2 : targetPosition?.cover === "partial" ? 1 : 0;
    const hiddenFromAttacker = attackRollType === "attack" && targetActor?.getFlag?.("Beyond", "combatHidden")?.targetUuid === actor?.uuid;
    const getConcealmentThreshold = () => targetPosition
        ? Math.max(getTargetConcealmentFailureThreshold(targetActor), hiddenFromAttacker && isAutomaticModifierEnabled("target:hidden") ? 2 : 0)
        : 0;
    const getTargetPositionDifficulty = () => {
        const threshold = getConcealmentThreshold();
        const rank = threshold === 5 ? 2 : threshold === 2 ? 1 : 0;
        return coverRank > 0 && coverRank >= rank ? getTargetCoverDifficulty(targetActor) : 0;
    };
    const getConcealmentFailureThreshold = () => {
        const threshold = getConcealmentThreshold();
        const rank = threshold === 5 ? 2 : threshold === 2 ? 1 : 0;
        return rank > coverRank ? threshold : 0;
    };
    const sizeRollContext = rollContext ?? (abilityKeyText === "skills.Stealth" ? "stealth" : null);
    const sizeRollModifier = getCombatSizeRollModifier(actor, sizeRollContext);
    const assistPending = actor?.getFlag?.("Beyond", "combatAssistPending");
    const assistDice = assistPending ? Math.max(0, Math.trunc(Number(assistPending.dice) || 0)) : 0;
    const aimPending = actor?.getFlag?.("Beyond", "combatAimPending");
    const aimDice = rollContext === "rangedAttack" && aimPending?.targetUuid === targetActor?.uuid
        ? Math.max(0, Math.trunc(Number(aimPending.dice) || 0)) : 0;
    const readIntentionsPending = actor?.getFlag?.("Beyond", "combatReadIntentions");
    const readIntentionsDice = (rollContext === "dodge" || rollContext === "shieldBlock") &&
        readIntentionsPending?.targetUuid === sequenceOpponent?.uuid
        ? Math.max(0, Math.trunc(Number(readIntentionsPending.dice) || 0)) : 0;
    const tauntPending = actor?.getFlag?.("Beyond", "combatTauntPenalty");
    const tauntPenalty = attackRollType === "attack" && targetActor?.uuid !== tauntPending?.sourceUuid
        ? Math.max(0, Math.trunc(Number(tauntPending?.dice) || 0)) : 0;

    let selectedAttributeOption = attributeOptions.find(
        option => option.value === requestedAttribute
    ) ?? attributeOptions[0] ?? null;

    if (isAbilityRoll && !selectedAttributeOption) {
        console.error("Beyond | Ability roll requires at least one Attribute option.");
        ui.notifications.error("Could not prepare the Ability roll: no Attributes were provided.");
        return null;
    }

    // A power may apply through the selected Ability, the selected Attribute, or both.
    // When both are configured, their modifiers add together for that single power.
    const getPowerOptionsForAttribute = (selectedKey, selectedAbilityKey = abilityKeyText) => {
        const physicalAttributes = new Set(["strength", "dexterity", "stamina"]);
        const activeAttributeName = String(selectedKey ?? "").split(".").at(-1);
        const isPhysicalAttribute = physicalAttributes.has(activeAttributeName);
        const rollModifierSources = [
            ...providedRelevantPowers,
            ...getActorTiedResourceRollModifiers(actor, isAbilityRoll ? selectedAbilityKey : null, selectedKey, rollContext, dedicatedRollCategory, rollSubtype),
            ...getInventoryRollModifiers(actor, {
                abilityKey:isAbilityRoll ? selectedAbilityKey : null,
                attributeKey:selectedKey
            })
        ];
        const actorModifierSources = getActorRollModifiers(
            actor,
            isAbilityRoll ? selectedAbilityKey : null,
            selectedKey,
            attackRollType,
            dedicatedRollCategory,
            rollSubtype
        );
        const actorModifiersById = new Map(actorModifierSources.map(power => [String(power.id), power]));
        const existingSourceIds = new Set(rollModifierSources.map(power => String(power.id ?? "")));
        for (let index = 0; index < rollModifierSources.length; index++) {
            const source = rollModifierSources[index];
            const matching = actorModifiersById.get(String(source.id ?? ""));
            if (!matching) continue;
            rollModifierSources[index] = {
                ...source,
                unspecifiedRoll:matching.unspecifiedRoll,
                targetedRoll:matching.targetedRoll,
                damagePenaltyReduction:matching.damagePenaltyReduction,
                damagePenaltyReductionActiveByDefault:matching.damagePenaltyReductionActiveByDefault,
                damagePenaltyReductionDescription:matching.damagePenaltyReductionDescription,
                abilityCategoryChange:matching.abilityCategoryChange,
                attackDamageMode:matching.attackDamageMode,
                attackDamageLevels:matching.attackDamageLevels
            };
        }
        for (const source of actorModifierSources) {
            const hasUnspecifiedRoll = source.unspecifiedRoll?.modifier || source.unspecifiedRoll?.difficultyReduction || source.unspecifiedRoll?.automaticSuccesses ||
                source.unspecifiedRoll?.additionalRules?.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses);
            const hasTargetedRoll = source.targetedRoll?.modifier || source.targetedRoll?.difficultyReduction || source.targetedRoll?.automaticSuccesses;
            const hasAttackModifier = source.attackModifier || source.attackDifficultyReduction || source.attackAutomaticSuccesses ||
                (source.attackDamageMode === "level" && Object.values(source.attackDamageLevels ?? {}).some(levels => Number(levels) > 0));
            const hasAbilityCategoryChange = Boolean(source.abilityCategoryChange);
            if ((!source.damagePenaltyReduction && !hasUnspecifiedRoll && !hasTargetedRoll && !hasAttackModifier && !hasAbilityCategoryChange) || existingSourceIds.has(String(source.id ?? ""))) continue;
            rollModifierSources.push({
                id:source.id,
                name:source.name,
                sourceCategory:source.sourceCategory,
                abilityModifier:0,
                abilityDifficultyReduction:0,
                abilityAutomaticSuccesses:0,
                abilityActiveByDefault:false,
                abilityDescription:"",
                abilityCategoryChange:source.abilityCategoryChange,
                attributeModifiers:[],
                attackModifier:source.attackModifier ?? 0,
                attackDifficultyReduction:source.attackDifficultyReduction ?? 0,
                attackAutomaticSuccesses:source.attackAutomaticSuccesses ?? 0,
                attackActiveByDefault:source.attackActiveByDefault === true,
                attackDescription:source.attackDescription ?? "",
                attackDamageMode:source.attackDamageMode === "level" ? "level" : "roll",
                attackDamageLevels:source.attackDamageLevels ?? {},
                unspecifiedRoll:source.unspecifiedRoll,
                targetedRoll:source.targetedRoll,
                damagePenaltyReduction:source.damagePenaltyReduction,
                damagePenaltyReductionActiveByDefault:source.damagePenaltyReductionActiveByDefault,
                damagePenaltyReductionDescription:source.damagePenaltyReductionDescription
            });
        }
        const expandedRollModifierSources = rollModifierSources.flatMap(power => {
            const unspecifiedRoll = normalizeUnspecifiedRollModifier(power.unspecifiedRoll);
            if (!unspecifiedRoll.additionalRules.length) return [power];

            const primary = {...unspecifiedRoll, additionalRules:[]};
            const additional = unspecifiedRoll.additionalRules.map((rule, index) => ({
                ...power,
                id:`${String(power.id ?? power.name ?? "")}:unspecified-roll-${index + 2}`,
                name:`${String(power.name ?? "Beyonder Power")} · Unspecified Roll ${index + 2}`,
                abilityModifier:0,
                abilityDifficultyReduction:0,
                abilityAutomaticSuccesses:0,
                abilityActiveByDefault:false,
                abilityDescription:"",
                attributeModifiers:[],
                attackModifier:0,
                attackDifficultyReduction:0,
                attackAutomaticSuccesses:0,
                attackActiveByDefault:false,
                attackDescription:"",
                attackDamageMode:"roll",
                attackDamageLevels:{},
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                allowStandaloneIntegrityRecovery:false,
                modifierActiveByDefault:false,
                unspecifiedRoll:{...rule, additionalRules:[]}
            }));
            return [{...power, unspecifiedRoll:primary}, ...additional];
        });
        return expandedRollModifierSources.map(power => {
            const hasStructuredModifiers = Array.isArray(power.attributeModifiers) || power.abilityModifier !== undefined;
            const abilityModifier = isAbilityRoll
                ? Math.trunc(Number(power.abilityModifier ?? (!hasStructuredModifiers ? power.modifier : 0)) || 0)
                : 0;
            const abilityDifficultyReduction = isAbilityRoll
                ? Math.max(-9, Math.min(9, Math.trunc(Number(power.abilityDifficultyReduction) || 0)))
                : 0;
            const abilityAutomaticSuccesses = isAbilityRoll
                ? Math.max(-100, Math.min(100, Math.trunc(Number(power.abilityAutomaticSuccesses) || 0)))
                : 0;
            const abilityCategoryChange = isAbilityRoll && power.abilityCategoryChange?.abilityKey === selectedAbilityKey
                ? power.abilityCategoryChange
                : null;
            const attributeSetting = power.attributeModifiers?.find(attribute => attribute.key === selectedKey);
            const selectedAttributeModifier = Math.trunc(Number(attributeSetting?.modifier) || 0);
            const selectedAttributeDifficultyReduction = Math.max(-9, Math.min(9, Math.trunc(Number(attributeSetting?.difficultyReduction) || 0)));
            const selectedAttributeAutomaticSuccesses = Math.max(-100, Math.min(100, Math.trunc(Number(attributeSetting?.automaticSuccesses) || 0)));
            const doubleDice = attributeSetting?.doubleDice === true;
            const attackDamageMode = attackRollType === "damage" && power.attackDamageMode === "level" ? "level" : "roll";
            const attackDamageLevels = attackDamageMode === "level"
                ? Object.fromEntries(Object.entries(power.attackDamageLevels ?? {}).map(([type, levels]) => [type, Math.max(0, Math.trunc(Number(levels) || 0))]))
                : {};
            const hasAttackDamageLevels = Object.values(attackDamageLevels).some(levels => levels > 0);
            const attackModifier = attackRollType && attackDamageMode !== "level" ? Math.trunc(Number(power.attackModifier) || 0) : 0;
            const attackDifficultyReduction = attackRollType
                ? attackDamageMode === "level" ? 0 : Math.max(-9, Math.min(9, Math.trunc(Number(power.attackDifficultyReduction) || 0)))
                : 0;
            const attackAutomaticSuccesses = attackRollType
                ? attackDamageMode === "level" ? 0 : Math.max(-100, Math.min(100, Math.trunc(Number(power.attackAutomaticSuccesses) || 0)))
                : 0;
            const unspecifiedRoll = normalizeUnspecifiedRollModifier(power.unspecifiedRoll);
            const unspecifiedRollRules = [unspecifiedRoll, ...unspecifiedRoll.additionalRules];
            const unspecifiedRollModifier = unspecifiedRollRules.reduce((total, rule) => total + rule.modifier, 0);
            const unspecifiedRollDifficultyReduction = unspecifiedRollRules.reduce((total, rule) => total + rule.difficultyReduction, 0);
            const unspecifiedRollAutomaticSuccesses = unspecifiedRollRules.reduce((total, rule) => total + rule.automaticSuccesses, 0);
            const unspecifiedRollActiveByDefault = unspecifiedRollRules.some(rule => rule.activeByDefault);
            const targetedRoll = dedicatedRollCategory
                ? normalizeRollModifierSettings(power.targetedRoll)
                : normalizeRollModifierSettings(null);
            const targetedRollLabel = dedicatedRollCategory === "lossOfControl" ? "Loss of Control"
                : dedicatedRollCategory === "stability"
                ? "Stability Roll"
                : dedicatedRollCategory === "determination"
                    ? "Determination Roll"
                    : dedicatedRollCategory === "sequence" ? "Sequence Roll"
                        : dedicatedRollCategory === "ritualisticMagic" ? "Ritualistic Magic"
                            : dedicatedRollCategory === "divination" ? "Divination" : "Roll";
            const damagePenaltyReduction = isPhysicalAttribute
                ? Math.max(0, Math.min(5, Math.trunc(Number(power.damagePenaltyReduction) || 0)))
                : 0;
            const onTheBrinkModifier = rollContext === "onTheBrink"
                ? normalizeOnTheBrinkModifier(power.onTheBrinkModifier)
                : {extraDice:0, difficultyReduction:0, automaticSuccesses:0};
            const activeByDefault = power.modifierActiveByDefault === true ||
                abilityCategoryChange !== null ||
                (isAbilityRoll && power.abilityActiveByDefault === true) || attributeSetting?.activeByDefault === true ||
                (attackRollType !== null && power.attackActiveByDefault === true) ||
                unspecifiedRollActiveByDefault ||
                targetedRoll.activeByDefault ||
                (damagePenaltyReduction > 0 && power.damagePenaltyReductionActiveByDefault === true) ||
                (rollContext === "onTheBrink" && (onTheBrinkModifier.extraDice > 0 || onTheBrinkModifier.difficultyReduction !== 0 || onTheBrinkModifier.automaticSuccesses !== 0));
            const selectedAttributeScore = isAbilityRoll
                ? Math.max(0, Math.trunc(Number(attributeOptions.find(option => option.value === selectedKey)?.attributeValue) || 0))
                : Math.max(0, Math.trunc(Number(basePool ?? pool) || 0));
            const doubledDice = doubleDice ? selectedAttributeScore : 0;
            const modifier = abilityModifier + selectedAttributeModifier + doubledDice + attackModifier + onTheBrinkModifier.extraDice + unspecifiedRollModifier + targetedRoll.modifier;
            const difficultyReduction = abilityDifficultyReduction + selectedAttributeDifficultyReduction + attackDifficultyReduction + onTheBrinkModifier.difficultyReduction + unspecifiedRollDifficultyReduction + targetedRoll.difficultyReduction;
            const automaticSuccesses = abilityAutomaticSuccesses + selectedAttributeAutomaticSuccesses + attackAutomaticSuccesses + onTheBrinkModifier.automaticSuccesses + unspecifiedRollAutomaticSuccesses + targetedRoll.automaticSuccesses;
            const hasApplicableModifier = modifier !== 0 || difficultyReduction !== 0 || automaticSuccesses !== 0 || hasAttackDamageLevels;
            const integrityRecovery = power.integrityRecovery?.enabled === true &&
                (hasApplicableModifier || power.allowStandaloneIntegrityRecovery === true)
                ? normalizeIntegrityRecovery(power.integrityRecovery)
                : {enabled:false, bashing:null, lethal:null, aggravated:null, levels:null};
            const sources = [];
            const difficultySources = [];
            const applicabilityDescriptions = [];
            if (rollContext === "onTheBrink" && power.onTheBrinkDescription) {
                sources.push("On the Brink applies when: " + power.onTheBrinkDescription);
                applicabilityDescriptions.push(power.onTheBrinkDescription);
            }
            if (rollContext === "onTheBrink" && onTheBrinkModifier.extraDice > 0) sources.push(`On the Brink adds ${onTheBrinkModifier.extraDice} dice`);
            if (rollContext === "onTheBrink" && onTheBrinkModifier.difficultyReduction !== 0) difficultySources.push(`On the Brink ${onTheBrinkModifier.difficultyReduction > 0 ? `reduces difficulty by ${onTheBrinkModifier.difficultyReduction}` : `increases difficulty by ${Math.abs(onTheBrinkModifier.difficultyReduction)}`}`);
            if (rollContext === "onTheBrink" && onTheBrinkModifier.automaticSuccesses !== 0) sources.push(`On the Brink ${onTheBrinkModifier.automaticSuccesses > 0 ? `grants ${onTheBrinkModifier.automaticSuccesses} automatic success${onTheBrinkModifier.automaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(onTheBrinkModifier.automaticSuccesses)} success${onTheBrinkModifier.automaticSuccesses === -1 ? "" : "es"}`}`);
            if ((abilityModifier !== 0 || abilityDifficultyReduction !== 0 || abilityAutomaticSuccesses !== 0) && power.abilityDescription) {
                sources.push(`Ability applies when: ${power.abilityDescription}`);
                applicabilityDescriptions.push(power.abilityDescription);
            }
            if (abilityCategoryChange) {
                const categoryLabel = {talents:"Talent", skills:"Skill", knowledges:"Knowledge"}[abilityCategoryChange.category] ?? abilityCategoryChange.category;
                sources.push(`Counts as ${categoryLabel}`);
                if (power.abilityCategoryChangeDescription) {
                    sources.push(`Applies when: ${power.abilityCategoryChangeDescription}`);
                    applicabilityDescriptions.push(power.abilityCategoryChangeDescription);
                }
            }
            if ((selectedAttributeModifier !== 0 || selectedAttributeDifficultyReduction !== 0 || selectedAttributeAutomaticSuccesses !== 0 || doubleDice) && attributeSetting?.description) {
                sources.push(`${attributeSetting.label} applies when: ${attributeSetting.description}`);
                applicabilityDescriptions.push(attributeSetting.description);
            }
            if (abilityDifficultyReduction !== 0) difficultySources.push(`Ability ${abilityDifficultyReduction > 0 ? `reduces difficulty by ${abilityDifficultyReduction}` : `increases difficulty by ${Math.abs(abilityDifficultyReduction)}`}`);
            if (selectedAttributeDifficultyReduction !== 0) difficultySources.push(`${attributeSetting.label} ${selectedAttributeDifficultyReduction > 0 ? `reduces difficulty by ${selectedAttributeDifficultyReduction}` : `increases difficulty by ${Math.abs(selectedAttributeDifficultyReduction)}`}`);
            if (abilityAutomaticSuccesses !== 0) sources.push(`Ability ${abilityAutomaticSuccesses > 0 ? `grants ${abilityAutomaticSuccesses} automatic success${abilityAutomaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(abilityAutomaticSuccesses)} success${abilityAutomaticSuccesses === -1 ? "" : "es"}`}`);
            if (selectedAttributeAutomaticSuccesses !== 0) sources.push(`${attributeSetting.label} ${selectedAttributeAutomaticSuccesses > 0 ? `grants ${selectedAttributeAutomaticSuccesses} automatic success${selectedAttributeAutomaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(selectedAttributeAutomaticSuccesses)} success${selectedAttributeAutomaticSuccesses === -1 ? "" : "es"}`}`);
            if (attackModifier !== 0 || attackDifficultyReduction !== 0 || attackAutomaticSuccesses !== 0 || hasAttackDamageLevels) {
                if (power.attackDescription) {
                    sources.push(`${attackRollType === "attack" ? "Attack" : "Damage"} applies when: ${power.attackDescription}`);
                    applicabilityDescriptions.push(power.attackDescription);
                }
                if (attackModifier !== 0) sources.push(`${attackRollType === "attack" ? "Attack" : "Damage"} ${attackModifier < 0 ? "−" : "+"}${Math.abs(attackModifier)} dice`);
                if (attackDifficultyReduction !== 0) difficultySources.push(`${attackRollType === "attack" ? "Attack" : "Damage"} ${attackDifficultyReduction > 0 ? `reduces difficulty by ${attackDifficultyReduction}` : `increases difficulty by ${Math.abs(attackDifficultyReduction)}`}`);
                if (attackAutomaticSuccesses !== 0) sources.push(`${attackRollType === "attack" ? "Attack" : "Damage"} ${attackAutomaticSuccesses > 0 ? `grants ${attackAutomaticSuccesses} automatic success${attackAutomaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(attackAutomaticSuccesses)} success${attackAutomaticSuccesses === -1 ? "" : "es"}`}`);
                if (hasAttackDamageLevels) {
                    for (const [type, levels] of Object.entries(attackDamageLevels)) {
                        if (levels > 0) sources.push(`Adds ${levels} ${DAMAGE_TYPE_LABELS[type] ?? type} damage level${levels === 1 ? "" : "s"}`);
                    }
                }
            }
            if (unspecifiedRoll.modifier !== 0 || unspecifiedRoll.difficultyReduction !== 0 || unspecifiedRoll.automaticSuccesses !== 0) {
                if (unspecifiedRoll.description) {
                    sources.push(`Unspecified Roll applies when: ${unspecifiedRoll.description}`);
                    applicabilityDescriptions.push(unspecifiedRoll.description);
                }
                if (unspecifiedRoll.modifier !== 0) sources.push(`Unspecified Roll ${unspecifiedRoll.modifier < 0 ? "−" : "+"}${Math.abs(unspecifiedRoll.modifier)} dice`);
                if (unspecifiedRoll.difficultyReduction !== 0) difficultySources.push(`Unspecified Roll ${unspecifiedRoll.difficultyReduction > 0 ? `reduces difficulty by ${unspecifiedRoll.difficultyReduction}` : `increases difficulty by ${Math.abs(unspecifiedRoll.difficultyReduction)}`}`);
                if (unspecifiedRoll.automaticSuccesses !== 0) sources.push(`Unspecified Roll ${unspecifiedRoll.automaticSuccesses > 0 ? `grants ${unspecifiedRoll.automaticSuccesses} automatic success${unspecifiedRoll.automaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(unspecifiedRoll.automaticSuccesses)} success${unspecifiedRoll.automaticSuccesses === -1 ? "" : "es"}`}`);
            }
            for (const [index, rule] of unspecifiedRoll.additionalRules.entries()) {
                if (rule.description) {
                    sources.push(`Unspecified Roll ${index + 2} applies when: ${rule.description}`);
                    applicabilityDescriptions.push(rule.description);
                }
                if (rule.modifier !== 0) sources.push(`Unspecified Roll ${index + 2} ${rule.modifier < 0 ? "−" : "+"}${Math.abs(rule.modifier)} dice`);
                if (rule.difficultyReduction !== 0) difficultySources.push(`Unspecified Roll ${index + 2} ${rule.difficultyReduction > 0 ? `reduces difficulty by ${rule.difficultyReduction}` : `increases difficulty by ${Math.abs(rule.difficultyReduction)}`}`);
                if (rule.automaticSuccesses !== 0) sources.push(`Unspecified Roll ${index + 2} ${rule.automaticSuccesses > 0 ? `grants ${rule.automaticSuccesses} automatic success${rule.automaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(rule.automaticSuccesses)} success${rule.automaticSuccesses === -1 ? "" : "es"}`}`);
            }
            if (targetedRoll.modifier || targetedRoll.difficultyReduction !== 0 || targetedRoll.automaticSuccesses !== 0) {
                if (targetedRoll.description) {
                    sources.push(`${targetedRollLabel} applies when: ${targetedRoll.description}`);
                    applicabilityDescriptions.push(targetedRoll.description);
                }
                if (targetedRoll.modifier) sources.push(`${targetedRollLabel} ${targetedRoll.modifier < 0 ? "−" : "+"}${Math.abs(targetedRoll.modifier)} dice`);
                if (targetedRoll.difficultyReduction) difficultySources.push(`${targetedRollLabel} ${targetedRoll.difficultyReduction > 0 ? `reduces difficulty by ${targetedRoll.difficultyReduction}` : `increases difficulty by ${Math.abs(targetedRoll.difficultyReduction)}`}`);
                if (targetedRoll.automaticSuccesses) sources.push(`${targetedRollLabel} ${targetedRoll.automaticSuccesses > 0 ? `grants ${targetedRoll.automaticSuccesses} automatic success${targetedRoll.automaticSuccesses === 1 ? "" : "es"}` : `removes ${Math.abs(targetedRoll.automaticSuccesses)} success${targetedRoll.automaticSuccesses === -1 ? "" : "es"}`}`);
            }
            if (damagePenaltyReduction > 0) {
                sources.push(`Reduces wound penalty by ${damagePenaltyReduction} dice`);
                if (power.damagePenaltyReductionDescription) {
                    sources.push(`Applies when: ${power.damagePenaltyReductionDescription}`);
                    applicabilityDescriptions.push(power.damagePenaltyReductionDescription);
                }
            }
            if (doubledDice > 0) sources.push(`${attributeSetting.label} Double the Dice adds ${doubledDice} dice`);
            if (integrityRecovery.enabled) sources.push(`Integrity recovery: ${formatIntegrityRecoverySummary(integrityRecovery)}`);

            if (abilityModifier !== 0) sources.push(`Ability ${abilityModifier < 0 ? "−" : "+"}${Math.abs(abilityModifier)}`);
            if (selectedAttributeModifier !== 0) {
                sources.push(`${attributeSetting.label} ${selectedAttributeModifier < 0 ? "−" : "+"}${Math.abs(selectedAttributeModifier)}`);
            }

            return {
                id:String(power.id ?? power.name ?? ""),
                name:String(power.name ?? "Beyonder Power"),
                category:["advantage", "disadvantage", "equipment", "transgression", "sealedArtifact"].includes(power.sourceCategory)
                    ? power.sourceCategory
                    : "power",
                versionSequence:power.versionSequence ?? null,
                modifier,
                difficultyReduction,
                automaticSuccesses,
                doubledDice,
                damagePenaltyReduction,
                attackDamageLevels,
                activeByDefault,
                tiedItem:power.tiedItem ?? null,
                integrityRecovery,
                abilityCategoryChange,
                applicabilityDescription:applicabilityDescriptions.join("; "),
                sourceDescription:[...sources, ...difficultySources].join("; ")
            };
        }).filter(power => power.modifier !== 0 || power.difficultyReduction !== 0 || power.automaticSuccesses !== 0 ||
            power.damagePenaltyReduction > 0 || power.integrityRecovery.enabled || power.abilityCategoryChange ||
            Boolean(power.tiedItem?.name) ||
            Object.values(power.attackDamageLevels ?? {}).some(levels => levels > 0));
    };

    let powerOptions = getPowerOptionsForAttribute(
        isAbilityRoll ? selectedAttributeOption?.value : attributeKey
    );
    let selectedPowerIds = new Set(powerOptions.filter(power => power.activeByDefault).map(power => power.id));

    const getEffectiveAbilityCategory = () => {
        const selectedChange = powerOptions
            .filter(power => selectedPowerIds.has(power.id) && power.abilityCategoryChange?.abilityKey === abilityKeyText)
            .at(-1)?.abilityCategoryChange;
        return selectedChange?.category ?? getAbilityCategory(abilityKeyText);
    };
    const getCurrentUntrainedAbilityRule = (formData = {}) => {
        if (!isAutomaticModifierEnabled("ability:untrained")) {
            return {kind:"none", difficultyPenalty:0, automaticFailure:"", label:"", description:""};
        }
        return getUntrainedAbilityRule(
            getEffectiveAbilityCategory(),
            initialAbilityValue,
            {
                ignoreUntrainedSkillPenalty,
                commonKnowledge:formData.commonKnowledge === true || formData.commonKnowledge === "on" || formData.commonKnowledge === "1"
            }
        );
    };
    showUntrained = getCurrentUntrainedAbilityRule().kind !== "none";

    // Attribute rolls use the same optional power selector as Ability rolls.
    const hasPowerCandidates = powerOptions.length > 0;

    let currentAttributeValue = isAbilityRoll
        ? selectedAttributeOption.attributeValue
        : 0;

    // For Ability rolls, the Ability rating is the Base Pool.
    // The Attribute score is added separately.
    let currentBasePool = isAbilityRoll
        ? initialAbilityValue
        : Math.min(
            maxPool,
            Math.max(0, Math.trunc(Number(basePool ?? pool) || 0))
        );

    let currentSheetBonus = isAbilityRoll
        ? selectedAttributeOption.sheetBonus
        : Math.trunc(Number(sheetBonus) || 0);

    let initialSituational = Math.trunc(Number(situational) || 0);
    const initialSituationalDifficulty = Math.max(-10, Math.min(10, Math.trunc(Number(situationalDifficulty) || 0)));


    /* ============================================
       4. AVAILABLE RESOURCES
    ============================================ */

    const currentSpirituality = getUsableSpirituality(actor);
    const spiritualDamageBacklashPresent = isBeyonderEffectRoll && isSpiritualDamageBacklashActive(actor);
    const spiritualDamageBacklashEnabled = () => spiritualDamageBacklashPresent && isAutomaticModifierEnabled("damage:spiritual-backlash");
    const spiritualityInvestmentLimit = getSpiritualityInvestmentLimit(actor);
    const spiritualitySpendingLimit = spiritualitySpendingMax === null || spiritualitySpendingMax === undefined
        ? Number.POSITIVE_INFINITY
        : Math.max(0, Math.trunc(Number(spiritualitySpendingMax) || 0));
    const investmentOnlySpirituality = spiritualitySpendingPurpose === "investment";
    const baseConfiguredSpiritualityCost = Math.trunc(Number(fixedSpiritualityCost) || 0);
    if (!Number.isInteger(baseConfiguredSpiritualityCost) || baseConfiguredSpiritualityCost < 0) {
        ui.notifications.warn("This Power has an invalid Spirituality cost.");
        return null;
    }
    let configuredSpiritualityCost = baseConfiguredSpiritualityCost * (spiritualDamageBacklashEnabled() ? 2 : 1);
    if (configuredSpiritualityCost > currentSpirituality && !allowFixedSpiritualityCostToggle) {
        ui.notifications.warn(`This ${fixedSpiritualityCostLabel} costs ${configuredSpiritualityCost} Spirituality, but this character only has ${currentSpirituality}.`);
        return null;
    }
    let spiritualityCost = configuredSpiritualityCost > currentSpirituality ? 0 : configuredSpiritualityCost;
    let spiritualityAvailable = allowSpiritualitySpending
        ? Math.min(spiritualityInvestmentLimit, spiritualitySpendingLimit, Math.max(0, currentSpirituality - spiritualityCost))
        : 0;

    let sanityPenaltyReductionAmount = 0;
    let sanityPenaltyReductionSource = null;
    const determinationMaximum = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0));
    const getRollEffectiveDetermination = (stabilityReduction = 0) => {
        const stabilityPenalty = isAutomaticModifierEnabled("sanity:stability")
            ? Math.max(0, getStabilityValue(actor) - Math.max(0, Math.trunc(Number(stabilityReduction) || 0)))
            : 0;
        const mentalDamagePenalty = isAutomaticModifierEnabled("sanity:mental-damage")
            ? Math.max(0, Math.min(6, Math.trunc(Number(actor?.system?.determination?.mentalDamage) || 0)))
            : 0;
        return Math.max(0, determinationMaximum - stabilityPenalty - mentalDamagePenalty);
    };
    const getRollDeterminationSpendMaximum = () => {
        if (isAutomaticModifierEnabled("sanity:collapse") &&
            getStabilityValue(actor) >= 7 && actor?.system?.determination?.stability?.collapseApplied === true) return 0;
        if (isAutomaticModifierEnabled("control:mental-pollution") &&
            Math.max(0, Math.trunc(Number(actor?.system?.determination?.control?.value) || 0)) >= 3) return 0;
        return getRollEffectiveDetermination(sanityPenaltyReductionAmount);
    };
    const stabilityPenaltyPoints = Math.min(getStabilityValue(actor), determinationMaximum);
    const temporaryDetermination = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.temp) || 0));
    const effectiveDeterminationMaximum = getRollEffectiveDetermination();
    const lossControlRulesBeforeReduction = isLossOfControlRoll ? getLossOfControlRollRules(actor) : null;
    const lossControlBaseShortfall = lossControlRulesBeforeReduction?.sequencePoints === null || lossControlRulesBeforeReduction?.sequencePoints === undefined
        ? 0
        : Math.max(0, Number(lossControlRulesBeforeReduction.sequencePoints) - determinationMaximum);
    const lossControlStabilityShortfall = lossControlRulesBeforeReduction?.sequenceNumber >= 7
        ? Math.max(0, lossControlRulesBeforeReduction.determinationShortfall - lossControlBaseShortfall)
        : (lossControlRulesBeforeReduction?.mandatoryFailure && lossControlRulesBeforeReduction.determinationShortfall > lossControlBaseShortfall
            ? lossControlRulesBeforeReduction.determinationShortfall - lossControlBaseShortfall
            : 0);
    const sanityPenaltyAffectsThisRoll = stabilityPenaltyPoints > 0 && (
        isEffectiveDeterminationPool ||
        temporaryDetermination > effectiveDeterminationMaximum ||
        (isLossOfControlRoll && lossControlStabilityShortfall > 0)
    );
    const availableSanityPenaltySources = getSanityPenaltyModifierSources(actor);
    if (!silentRoll && sanityPenaltyAffectsThisRoll && availableSanityPenaltySources.length) {
        const reason = isDeterminationRoll
            ? `Stability currently removes ${stabilityPenaltyPoints} point${stabilityPenaltyPoints === 1 ? "" : "s"} from this Effective Determination pool.`
            : isLossOfControlRoll
                ? `Stability currently contributes ${lossControlStabilityShortfall} point${lossControlStabilityShortfall === 1 ? "" : "s"} to the Effective Determination shortfall for this Loss of Control roll.`
                : `Stability currently caps Determination spending at ${effectiveDeterminationMaximum} of ${determinationMaximum}.`;
        sanityPenaltyReductionSource = await promptSanityPenaltyReduction(
            actor,
            availableSanityPenaltySources,
            stabilityPenaltyPoints,
            reason
        );
        if (sanityPenaltyReductionSource) {
            sanityPenaltyReductionAmount = Math.min(
                stabilityPenaltyPoints,
                Math.max(1, Math.trunc(Number(sanityPenaltyReductionSource.amount) || 2))
            );
            if (isEffectiveDeterminationPool) {
                currentBasePool = Math.min(
                    maxPool,
                    currentBasePool + sanityPenaltyReductionAmount,
                    getEffectiveDeterminationMax(actor, null, sanityPenaltyReductionAmount)
                );
            }
        }
    }

    let determinationAvailable = Math.max(
        0,
        Math.min(
            temporaryDetermination,
            getRollDeterminationSpendMaximum()
        )
    );
    const pendingEffectMakerBonus = actor?.getFlag?.("Beyond", "effectMakerPendingBonus") ?? {};
    const effectMakerBonusDice = Math.max(0, Math.trunc(Number(pendingEffectMakerBonus.dice) || 0));
    const effectMakerBonusDifficulty = Math.max(0, Math.trunc(Number(pendingEffectMakerBonus.difficultyReduction) || 0));
    const effectMakerBonusSuccesses = Math.max(0, Math.trunc(Number(pendingEffectMakerBonus.automaticSuccesses) || 0));


    /* ============================================
       5. DICE POOL CALCULATION
    ============================================ */

    const calculateTotal = (
        base,
        attributeScore,
        bonus,
        modifier,
        powerModifier = 0,
        selectedKey = null,
        damagePenaltyReduction = 0,
        formData = {}
    ) => {
        const effectiveSituationalModifier = modifier +
            (reposeSkillBonusActive && isAutomaticModifierEnabled("repose:eating") ? 1 : 0) +
            (isAutomaticModifierEnabled("weapon:range") ? rangePenalty : 0);
        const effectiveBasePool = isEffectiveDeterminationPool
            ? getRollEffectiveDetermination(sanityPenaltyReductionAmount)
            : base;
        const activeAttributeKey = selectedKey ?? (isAbilityRoll ? selectedAttributeOption?.value : attributeKey);
        const activeAttributeName = String(activeAttributeKey ?? "").split(".").at(-1);
        const physicalAttributes = new Set(["strength", "dexterity", "stamina"]);
        const integrityPenalty = !ignoreIntegrityPenalty && physicalAttributes.has(activeAttributeName)
            ? getIntegrityPenalty(actor)
            : 0;
        const appliedDamagePenaltyReduction = isAutomaticModifierEnabled("integrity:wound") && integrityPenalty
            ? Math.min(Math.abs(getIntegrityPenalty(actor)), Math.max(0, Math.trunc(Number(damagePenaltyReduction) || 0)))
            : 0;
        const actorAttributeScore = isAbilityRoll
            ? attributeScore
            : ["physical", "social", "mental"]
                .map(category => actor?.system?.attributes?.[category]?.[activeAttributeName]?.value)
                .find(value => value !== undefined) ?? 0;
        const mythicDiceData = (isAbilityRoll || attributeKey)
            ? getMythicDiceForAttribute(actor, activeAttributeKey, actorAttributeScore)
            : {dice:0, explodingDice:0};
        const mythicDice = isAutomaticModifierEnabled("mythicalForm:dice") ? mythicDiceData.dice : 0;
        const sequenceDice = isSequenceRoll && isAutomaticModifierEnabled("mythicalForm:sequence-dice")
            ? getMythicSequenceDice(actor)
            : 0;
        const conditionModifiers = getConditionRollModifiers(actor, {
            abilityKey:abilityKeyText,
            attributeKey:activeAttributeKey,
            rollContext,
            targetActor,
            targetAdjacent,
            isLossOfControlRoll,
            isDeterminationRoll,
            isStabilityRoll,
            isSequenceRoll,
            disabledModifierIds:disabledAutomaticModifierIds
        });
        if (conditionModifiers.automaticFailure || getCurrentUntrainedAbilityRule(formData).automaticFailure) return 0;
        return Math.min(
            maxPool,
            Math.max(
                0,
                effectiveBasePool + attributeScore + bonus + effectiveSituationalModifier + powerModifier +
                    (integrityPenalty && !isAutomaticModifierEnabled("integrity:wound") ? -integrityPenalty : 0) +
                    appliedDamagePenaltyReduction +
                    (isAutomaticModifierEnabled("combat:size") ? sizeRollModifier : 0) +
                    (isAutomaticModifierEnabled("combat:assist") ? assistDice : 0) +
                    (isAutomaticModifierEnabled("combat:aim") ? aimDice : 0) +
                    (isAutomaticModifierEnabled("combat:read-intentions") ? readIntentionsDice : 0) -
                    (isAutomaticModifierEnabled("combat:taunt") ? tauntPenalty : 0) +
                    mythicDice + sequenceDice +
                    (isAutomaticModifierEnabled("effectMaker:dice") ? effectMakerBonusDice : 0) +
                    (isAutomaticModifierEnabled("stability:pool") ? getStabilityPoolPenalty(actor, activeAttributeKey) : 0) +
                    (isAutomaticModifierEnabled("mythicalForm:recovery") ? getMythicalFormPhysicalPenalty(actor, activeAttributeKey) : 0) +
                    conditionModifiers.dice +
                    (isSequenceRoll && isAutomaticModifierEnabled("stability:sequence") ? getSequenceStabilityPoolPenalty(actor) : 0)
            )
        );
    };

    const initialTotal = calculateTotal(
        currentBasePool,
        currentAttributeValue,
        currentSheetBonus,
        initialSituational
    );

    let activeRollEffectsExpanded = false;
    const getApplicableRollEffects = (selectedKey, spiritualitySpend = 0, determinationSpend = 0, formData = {}) => {
        const effects = [];
        if (spiritualDamageBacklashPresent) effects.push({source:"Spiritual Damage", description:"This Beyonder Effect costs double Spirituality and has +2 difficulty for the rest of the scene."});
        if (spiritualitySpend > 0) {
            effects.push({source:"Spirituality", description:`-${spiritualitySpend} difficulty on this roll, subject to the overall reduction cap and difficulty floor.`});
        }
        if (determinationSpend > 0) {
            effects.push({source:"Determination", description:`+${determinationSpend} automatic success${determinationSpend === 1 ? "" : "es"}.`});
        }
        if (effectMakerBonusDice) effects.push({source:"Effect Maker Bonus", description:`+${effectMakerBonusDice} dice on this pool.`});
        if (effectMakerBonusDifficulty) effects.push({source:"Effect Maker Bonus", description:`-${effectMakerBonusDifficulty} difficulty on this roll, subject to the overall reduction cap and difficulty floor.`});
        if (effectMakerBonusSuccesses) effects.push({source:"Effect Maker Bonus", description:`+${effectMakerBonusSuccesses} automatic successes on this roll.`});
        const stability = getStabilityValue(actor);
        if (sanityPenaltyReductionAmount > 0 && sanityPenaltyReductionSource) {
            effects.push({
                source:"Sanity Penalty",
                description:`${sanityPenaltyReductionSource.name} negates ${sanityPenaltyReductionAmount} point${sanityPenaltyReductionAmount === 1 ? "" : "s"} of Stability's reduction to Effective Determination for this roll.`
            });
        }
        const stabilityPoolPenalty = getStabilityPoolPenalty(actor, selectedKey);
        const selectedAttribute = attributeOptions.find(option => option.value === selectedKey);
        const activeAttributeName = String(selectedKey ?? "").split(".").at(-1);
        const activeAttributeScore = isAbilityRoll
            ? selectedAttribute?.attributeValue ?? 0
            : ["physical", "social", "mental"]
                .map(category => actor?.system?.attributes?.[category]?.[activeAttributeName]?.value)
                .find(value => value !== undefined) ?? 0;
        const integrityPenalty = getIntegrityPenalty(actor);
        const physicalAttributes = new Set(["strength", "dexterity", "stamina"]);
        const selectedDamagePenaltyReduction = !ignoreIntegrityPenalty && physicalAttributes.has(activeAttributeName)
            ? powerOptions.filter(power => selectedPowerIds.has(power.id)).reduce((total, power) => total + power.damagePenaltyReduction, 0)
            : 0;
        const appliedDamagePenaltyReduction = Math.min(Math.abs(integrityPenalty), selectedDamagePenaltyReduction);
        const mythicDice = selectedKey
            ? getMythicDiceForAttribute(actor, selectedKey, activeAttributeScore)
            : {dice:0, explodingDice:0};

        if (!ignoreIntegrityPenalty && physicalAttributes.has(activeAttributeName) && integrityPenalty && Math.abs(integrityPenalty) > appliedDamagePenaltyReduction) {
            const woundPenalty = Math.max(0, Math.abs(integrityPenalty) - appliedDamagePenaltyReduction);
            effects.push({
                source:"Wound Penalty",
                description:"−" + woundPenalty + (woundPenalty === 1 ? " die" : " dice") + " from remaining Integrity."
            });
        }

        const untrainedRule = getCurrentUntrainedAbilityRule(formData);
        if (untrainedRule.kind !== "none") {
            effects.push({source:untrainedRule.label, description:untrainedRule.description});
        }

        if (sizeRollModifier) {
            const rollKind = sizeRollContext === "stealth" ? "Stealth" : "combat maneuver";
            effects.push({source:"Size", description:`${sizeRollModifier > 0 ? "+" : "−"}${Math.abs(sizeRollModifier)} die${Math.abs(sizeRollModifier) === 1 ? "" : "s"} on this ${rollKind} roll.`});
        }
        if (assistDice) effects.push({source:"Assist", description:`+${assistDice} dice on this roll for ${assistPending.task || "the assisted task"}.`});
        if (aimDice) effects.push({source:"Aim", description:`+${aimDice} dice against the chosen target.`});
        if (readIntentionsDice) effects.push({source:"Read Intentions", description:`+${readIntentionsDice} die on defense against the read target.`});
        if (tauntPenalty) effects.push({source:"Taunt", description:`−${tauntPenalty} dice on attacks against someone other than the taunter.`});
        const targetPositionDifficulty = getTargetPositionDifficulty();
        const concealmentFailureThreshold = getConcealmentFailureThreshold();
        if (targetPositionDifficulty) {
            effects.push({source:"Target Cover", description:`+${targetPositionDifficulty} difficulty against ${targetActor?.name ?? "the target"}.`});
        }
        if (concealmentFailureThreshold) effects.push({source:"Target Concealment", description:`A separate d10 check makes attacks automatically fail on 1–${concealmentFailureThreshold}.`});
        if (hiddenFromAttacker) effects.push({source:"Hidden", description:"The target is hidden from the attacker; Light Concealment applies until they act or are found."});
        if (rangePenalty) {
            effects.push({source:"Weapon Range", description:rangePenaltyDescription || `${rangePenalty} dice from weapon range.`});
        }

        if (stabilityPoolPenalty) {
            const attributeLabel = selectedAttribute?.label ?? String(selectedKey ?? "").replaceAll(".", " ");
            effects.push({
                source:"Stability",
                description:`${Math.abs(stabilityPoolPenalty)} fewer dice on ${attributeLabel} rolls.`
            });
        }

        if (isSequenceRoll && getSequenceStabilityPoolPenalty(actor)) {
            effects.push({source:"Stability", description:"1 fewer die on Sequence rolls."});
        }

        if (mythicDice.dice) {
            effects.push({source:"Mythic Dice", description:`+${mythicDice.dice} dice on this ${selectedAttribute?.label ?? activeAttributeName} pool.`});
        }
        if (mythicDice.explodingDice) {
            effects.push({source:"Mythic Overflow", description:`${mythicDice.explodingDice} Mythic Dice explode on 10s for this Attribute at its ceiling.`});
        }
        if (isSequenceRoll && getMythicSequenceDice(actor)) {
            effects.push({source:"Sequence Dice", description:`+${getMythicSequenceDice(actor)} dice on this Sequence roll.`});
        }
        if (activeMythicSequence === 1) {
            effects.push({source:"Mythical Form", description:"+1 automatic success on every roll while in Sequence 1 Form."});
        } else if (activeMythicSequence === 0 && mythicAuthorityCheckAvailable) {
            effects.push({source:"Mythical Form", description:"Within an Authority, each die counts as two successes; within the form's Concept, the roll automatically succeeds."});
        }
        if (mythicProficiencyReduction) {
            effects.push({source:"Mythic Proficiency", description:`-${mythicProficiencyReduction} difficulty for this Signature Ability, subject to the normal reduction cap and difficulty floor.`});
        }

        if (isSequenceRoll && getSequenceDifficultyPenalty(actor)) {
            effects.push({source:"Dissonance", description:"+1 difficulty on this Sequence roll."});
        }

        if (isLossOfControlRoll) {
            const lossControlRules = getLossOfControlRulesWithSanityReduction(actor, sanityPenaltyReductionAmount);
            if (lossControlRules.determinationPenalty) {
                effects.push({
                    source:"Determination Shortfall",
                    description:"+" + lossControlRules.determinationPenalty + " difficulty because Effective Determination is below Sequence Points."
                });
            }
            if (lossControlRules.dissociatedPenalty) {
                effects.push({source:"Dissociated Stability", description:"+2 difficulty against Loss of Control."});
            }
            if (lossControlRules.dissonancePenalty) {
                effects.push({source:"Dissonance", description:"+" + lossControlRules.dissonancePenalty + " difficulty against Loss of Control."});
            }
            if (lossControlRules.mythicalFormPenalty) {
                effects.push({
                    source:"Mythical Form",
                    description:"+" + lossControlRules.mythicalFormPenalty + " cumulative difficulty against Loss of Control until the session ends."
                });
            }
            if (lossControlRules.mandatoryFailure) {
                effects.push({
                    source:"Determination Parity",
                    description:"Effective Determination is below Sequence Points; this roll automatically fails."
                });
            }
        }

        const physicalPenalty = getMythicalFormPhysicalPenalty(actor, selectedKey);
        if (physicalPenalty) {
            effects.push({source:"Mythical Form Recovery", description:`${Math.abs(physicalPenalty)} fewer dice on Physical rolls until the scene ends.`});
        }

        const conditionModifiers = getConditionRollModifiers(actor, {
            abilityKey:abilityKeyText,
            attributeKey:selectedKey,
            rollContext,
            targetActor,
            targetAdjacent,
            isLossOfControlRoll,
            isDeterminationRoll,
            isStabilityRoll,
            isSequenceRoll
        });
        effects.push(...conditionModifiers.effects);

        const sourceLabels = {
            power:"Power",
            advantage:"Advantage",
            disadvantage:"Disadvantage",
            transgression:"Transgression",
            derangement:"Derangement",
            sealedArtifact:"Sealed Artifact",
            equipment:"Equipment"
        };
        for (const power of powerOptions.filter(option => selectedPowerIds.has(option.id))) {
            const details = [];
            if (power.modifier !== 0) {
                details.push((power.modifier < 0 ? "−" : "+") + Math.abs(power.modifier) + " dice");
            }
            if (power.difficultyReduction > 0) details.push("-" + power.difficultyReduction + " difficulty");
            else if (power.difficultyReduction < 0) details.push("+" + Math.abs(power.difficultyReduction) + " difficulty");
            if (power.automaticSuccesses > 0) details.push("+" + power.automaticSuccesses + " automatic success" + (power.automaticSuccesses === 1 ? "" : "es"));
            else if (power.automaticSuccesses < 0) details.push("-" + Math.abs(power.automaticSuccesses) + " success" + (power.automaticSuccesses === -1 ? "" : "es"));
            if (power.damagePenaltyReduction > 0) details.push(`reduces wound penalty by ${power.damagePenaltyReduction} dice`);
            for (const [type, levels] of Object.entries(power.attackDamageLevels ?? {})) {
                if (levels > 0) details.push(`adds ${levels} ${DAMAGE_TYPE_LABELS[type] ?? type} damage level${levels === 1 ? "" : "s"}`);
            }
            if (power.integrityRecovery.enabled) {
                details.push("Integrity recovery: " + formatIntegrityRecoverySummary(power.integrityRecovery));
            }
            if (power.applicabilityDescription) details.push("Applies when: " + power.applicabilityDescription);
            if (!details.length) continue;
            effects.push({
                source:(sourceLabels[power.category] ?? "Modifier") + ": " + power.name,
                description:details.join("; ")
            });
        }

        if (reposeDeterminationBonusActive) {
            effects.push({source:"Short Rest", description:"-1 difficulty on this Determination roll."});
        }
        if (trainingIsActive) {
            effects.push({source:"Repose Training", description:"-1 difficulty on rolls with this Ability for one day."});
        }
        if (reposeSkillBonusActive) {
            effects.push({source:"Repose: Eating", description:"+1 die on this Skill or Knowledge roll."});
        }

        if (isStabilityRoll) {
            if (stability === 1) {
                effects.push({source:"Tense", description:"+1 difficulty on this Stability roll."});
            }
            if (actor?.system?.determination?.transgressions?.residuePending === true) {
                effects.push({source:"Residue", description:"+1 difficulty on this next Stability roll."});
            }

        }

        if (temporaryDetermination > 0 && stability >= 7 && actor?.system?.determination?.stability?.collapseApplied === true) {
            effects.push({source:"Collapse", description:"Temporary Determination is unavailable."});
        }

        if (temporaryDetermination > 0 && Math.max(0, Math.trunc(Number(actor?.system?.determination?.control?.value) || 0)) >= 3) {
            effects.push({source:"Mental Pollution", description:"Temporary Determination cannot be spent at Loss of Control rung 3 or 4."});
        }

        if (actor && isEffectiveDeterminationPool) {
            const baseMaximum = Math.max(0, Math.trunc(Number(actor.system?.determination?.determination?.max) || 0));
            const stabilityPenalty = Math.min(stability, baseMaximum);
            const mentalDamagePenalty = Math.max(0, Math.min(6, Math.trunc(Number(actor.system?.determination?.mentalDamage) || 0)));
            if (stabilityPenalty > 0) {
                effects.push({source:"Sanity Penalty", description:`Stability reduces Effective Determination by ${stabilityPenalty}.`});
            }
            if (mentalDamagePenalty > 0) {
                effects.push({source:"Mental Damage", description:`Mental damage reduces Effective Determination by ${mentalDamagePenalty}.`});
            }
        } else if (actor && temporaryDetermination > Math.max(
            0,
            determinationMaximum -
            Math.max(0, stability - sanityPenaltyReductionAmount) -
            Math.max(0, Math.min(6, Math.trunc(Number(actor.system?.determination?.mentalDamage) || 0)))
        )) {
            const stabilitySpendingPenalty = Math.min(stability, determinationMaximum);
            const mentalDamageSpendingPenalty = Math.max(0, Math.min(6, Math.trunc(Number(actor.system?.determination?.mentalDamage) || 0)));
            if (stabilitySpendingPenalty > 0) {
                effects.push({source:"Sanity Penalty", description:`Stability caps Determination spending at ${getRollEffectiveDetermination(sanityPenaltyReductionAmount)} of ${determinationMaximum}.`});
            }
            if (mentalDamageSpendingPenalty > 0) {
                effects.push({source:"Mental Damage", description:`Mental damage also reduces the amount of Determination available to spend by ${mentalDamageSpendingPenalty}.`});
            }
        }

        const getAutomaticModifierId = effect => {
            const source = String(effect.source ?? "");
            const description = String(effect.description ?? "");
            if (source === "Wound Penalty") return "integrity:wound";
            if (source === "Spiritual Damage") return "damage:spiritual-backlash";
            if (source === "Sanity Penalty" && description.startsWith("Stability reduces")) return "sanity:stability";
            if (source === "Mental Damage" && description.startsWith("Mental damage reduces")) return "sanity:mental-damage";
            if (source.startsWith("Mental Damage") && source !== "Mental Damage") return "condition:mental-damage";
            if (source === "Untrained Skill" || source === "Untrained Knowledge") return "ability:untrained";
            if (source === "Effect Maker Bonus") {
                if (description.includes("difficulty")) return "effectMaker:difficulty";
                if (description.includes("success")) return "effectMaker:successes";
                return "effectMaker:dice";
            }
            if (source === "Size") return "combat:size";
            if (source === "Assist") return "combat:assist";
            if (source === "Aim") return "combat:aim";
            if (source === "Read Intentions") return "combat:read-intentions";
            if (source === "Taunt") return "combat:taunt";
            if (source === "Target Cover") return "target:cover";
            if (source === "Target Concealment") return "target:concealment";
            if (source === "Hidden") return "target:hidden";
            if (source === "Weapon Range") return "weapon:range";
            if (source === "Sanity Penalty" && !description.includes("negates")) return "sanity:stability";
            if (source === "Mental Damage" && !description.includes("Mental damage condition")) return "sanity:mental-damage";
            if (source === "Stability") {
                if (description.includes("fewer dice")) return "stability:pool";
                if (description.includes("Sequence rolls")) return "stability:sequence";
            }
            if (source === "Collapse") return "sanity:collapse";
            if (source === "Mental Pollution") return "control:mental-pollution";
            if (source === "Mythic Dice") return "mythicalForm:dice";
            if (source === "Mythic Overflow") return "mythicalForm:overflow";
            if (source === "Sequence Dice") return "mythicalForm:sequence-dice";
            if (source === "Mythical Proficiency") return "mythicalForm:proficiency";
            if (source === "Mythical Form Recovery") return "mythicalForm:recovery";
            if (source === "Mythical Form") return description.includes("cumulative difficulty")
                ? "lossControl:form-strain"
                : "mythicalForm:auto-success";
            if (source === "Determination Shortfall") return "lossControl:determination";
            if (source === "Determination Parity") return "lossControl:parity";
            if (source === "Dissociated Stability") return "lossControl:dissociated";
            if (source === "Dissonance") return description.includes("Sequence roll")
                ? "transgression:sequence-difficulty"
                : "lossControl:dissonance";
            if (source === "Tense") return "stability:tense";
            if (source === "Residue") return "transgression:residue";
            if (source === "Short Rest") return "repose:short-rest";
            if (source === "Repose Training") return "repose:training";
            if (source === "Repose: Eating") return "repose:eating";
            if (source === "Frightened") return "condition:frightened";
            if (source.startsWith("Loss of Control ")) return "condition:loss-of-control";
            if (source === "Poisoned") return "condition:poisoned";
            if (source === "Sick") return "condition:sick";
            if (source === "Exhaustion") return "condition:exhaustion";
            if (source === "Grappled") return "condition:grappled";
            if (source === "Prone") return description.startsWith("Adjacent") ? "targetCondition:prone" : "condition:prone-self";
            if (source === "Immobilized") return "condition:immobilized";
            if (source === "Blinded") return "condition:blinded";
            if (source === "Paralyzed") return "targetCondition:paralyzed";
            if (source === "Flanked") return "targetCondition:flanked";
            if (source === "Corrupted") return "condition:corrupted";
            if (source === "Instability") return "condition:instability";
            if (source === "Overloaded Load") {
                if (description.includes("automatically fail")) return "load:dexterity";
                if (description.includes("Dodge")) return "load:dodge";
                return "load:physical";
            }
            if (["Captured", "Captivated", "Pinned", "Discredited", "Outraged"].includes(source) || source.startsWith("Composure:")) return "social:conditions";
            if (source === "Exposed") return description.includes("Opponents get") ? "targetCondition:social-exposed" : "social:conditions";
            return null;
        };
        for (const effect of effects) effect.automaticModifierId = getAutomaticModifierId(effect);

        if (!effects.length) return "";
        return `
            <details class="beyond-roll-effects" data-active-roll-effects ${activeRollEffectsExpanded ? "open" : ""}>
                <summary><span>Active Roll Effects</span><small>${effects.length}</small></summary>
                <p class="beyond-roll-effects-help">Checked automatic effects apply to this roll. Uncheck one to ignore it for this roll only.</p>
                <ul>
                    ${effects.map(effect => effect.automaticModifierId
                        ? `<li class="beyond-roll-derived-effect"><label><input type="checkbox" name="automaticModifier_${foundry.utils.escapeHTML(effect.automaticModifierId)}" data-automatic-derived-modifier="${foundry.utils.escapeHTML(effect.automaticModifierId)}" ${isAutomaticModifierEnabled(effect.automaticModifierId) ? "checked" : ""}><span><strong>${foundry.utils.escapeHTML(effect.source)}</strong><small>${foundry.utils.escapeHTML(effect.description)}</small></span></label></li>`
                        : `<li><strong>${foundry.utils.escapeHTML(effect.source)}</strong><span>${foundry.utils.escapeHTML(effect.description)}</span></li>`
                    ).join("")}
                </ul>
            </details>
        `;
    };

    const initialEffectAttribute = isAbilityRoll
        ? selectedAttributeOption?.value
        : attributeKey;


    /* ============================================
       6. DIFFICULTY CONFIGURATION
    ============================================ */

    const selectableDifficulties = Array.from(
        {length:Math.max(0, Math.min(10, difficultyCeiling) - difficultyFloor + 1)},
        (_, index) => difficultyFloor + index
    );

    const getRollDifficultyPenalty = () => {
        if (isSequenceRoll) {
            return isAutomaticModifierEnabled("transgression:sequence-difficulty")
                ? getSequenceDifficultyPenalty(actor)
                : 0;
        }
        if (isLossOfControlRoll) {
            return getLossOfControlRulesWithSanityReduction(actor, sanityPenaltyReductionAmount, isAutomaticModifierEnabled).difficultyPenalty;
        }
        let penalty = 0;
        if (isStabilityRoll) {
            if (getStabilityValue(actor) === 1 && isAutomaticModifierEnabled("stability:tense")) penalty += 1;
            if (actor?.system?.determination?.transgressions?.residuePending === true && isAutomaticModifierEnabled("transgression:residue")) penalty += 1;
        }
        return penalty;
    };
    let rollDifficultyPenalty = getRollDifficultyPenalty();

    const resolveFinalDifficulty = (baseDifficulty, formData = {}, powerReduction = 0) => {
        const selectedConditionAttribute = isAbilityRoll
            ? String(formData.selectedAttribute ?? selectedAttributeOption?.value ?? "")
            : attributeKey;
        const conditionModifiers = getConditionRollModifiers(actor, {
            abilityKey:abilityKeyText,
            attributeKey:selectedConditionAttribute,
            rollContext,
            targetActor,
            targetAdjacent,
            isLossOfControlRoll,
            isDeterminationRoll,
            isStabilityRoll,
            isSequenceRoll,
            disabledModifierIds:disabledAutomaticModifierIds
        });
        let additionalPenalty = 0;
        if (typeof difficultyPenaltyResolver === "function") {
            additionalPenalty = Math.trunc(Number(difficultyPenaltyResolver(formData)) || 0);
        }
        const untrainedRule = getCurrentUntrainedAbilityRule(formData);
        let otherReduction = 0;
        if (typeof difficultyReductionResolver === "function") {
            otherReduction = Math.max(0, Math.trunc(Number(difficultyReductionResolver(formData)) || 0));
        }
        const situationalDifficultyValue = Math.trunc(Number(formData.situationalDifficulty ?? initialSituationalDifficulty) || 0);
        const spiritualitySpent = Math.max(0, Math.trunc(Number(formData.spiritualitySpent) || 0));
        if (isAutomaticModifierEnabled("effectMaker:difficulty")) otherReduction += effectMakerBonusDifficulty;
        if (trainingIsActive && isAutomaticModifierEnabled("repose:training")) otherReduction += 1;
        if (isAutomaticModifierEnabled("mythicalForm:proficiency")) otherReduction += mythicProficiencyReduction;
        const rollPenalty = Math.trunc(Number(getRollDifficultyPenalty()) || 0);
        const signedPowerAdjustment = Math.trunc(Number(powerReduction) || 0);
        const uncappedReduction = Math.max(0, -rollPenalty) +
            Math.max(0, -additionalPenalty) +
            Math.max(0, -situationalDifficultyValue) +
            Math.max(0, signedPowerAdjustment) +
            (investmentOnlySpirituality ? 0 : spiritualitySpent) +
            otherReduction +
            conditionModifiers.difficultyReduction +
            (reposeDeterminationBonusActive && isAutomaticModifierEnabled("repose:short-rest") ? 1 : 0);
        const positivePenalty = Math.max(0, rollPenalty) + Math.max(0, additionalPenalty) + untrainedRule.difficultyPenalty +
            (spiritualDamageBacklashEnabled() ? 2 : 0) +
            Math.max(0, situationalDifficultyValue) + Math.max(0, -signedPowerAdjustment) + conditionModifiers.difficultyPenalty +
            (isAutomaticModifierEnabled("target:cover") ? getTargetPositionDifficulty() : 0);
        const appliedReduction = Math.min(MAXIMUM_TOTAL_DIFFICULTY_REDUCTION, uncappedReduction);
        const finalDifficulty = Math.min(
            difficultyCeiling,
            Math.max(
                difficultyFloor,
                Math.trunc(Number(baseDifficulty)) + positivePenalty - appliedReduction
            )
        );

        return {difficulty:finalDifficulty, appliedReduction, uncappedReduction};
    };

    const hasInitialBaseDifficulty = difficulty !== null && difficulty !== undefined;
    const initialBaseDifficulty = Math.min(
        difficultyCeiling,
        Math.max(difficultyFloor, Math.trunc(Number(difficulty) || 6))
    );
    const initialDifficulty = hasInitialBaseDifficulty
        ? resolveFinalDifficulty(initialBaseDifficulty).difficulty
        : null;

    const initialDifficultyChoice = hasInitialBaseDifficulty
        ? String(Math.min(10, initialBaseDifficulty))
        : "";


    /* ============================================
       7. ATTRIBUTE DROPDOWN HTML
    ============================================ */

    const attributeSelectorHTML = hasAttributeSelector
        ? `
            <div class="beyond-roll-attribute-select">
                <label for="beyond-attribute-select">Attribute</label>

                <select id="beyond-attribute-select" name="selectedAttribute">
                    ${attributeOptions.map(option => `
                        <option
                            value="${foundry.utils.escapeHTML(option.value)}"
                            ${option.value === selectedAttributeOption.value ? "selected" : ""}
                        >
                            ${foundry.utils.escapeHTML(option.label)}
                        </option>
                    `).join("")}
                </select>
            </div>
        `
        : "";
    const abilitySelectorHTML = hasAbilitySelector
        ? `
            <div class="beyond-roll-attribute-select beyond-roll-ability-select">
                <label for="beyond-ability-select">Ability</label>
                <select id="beyond-ability-select" name="selectedAbility">
                    ${abilityOptions.map(option => `
                        <option value="${foundry.utils.escapeHTML(option.value)}" ${option.value === selectedAbilityOption.value ? "selected" : ""}>
                            ${foundry.utils.escapeHTML(option.label)}
                        </option>
                    `).join("")}
                </select>
            </div>
        `
        : "";
    const selectorHTML = attributeSelectorHTML || abilitySelectorHTML
        ? `<div class="beyond-roll-selectors">${attributeSelectorHTML}${abilitySelectorHTML}</div>`
        : "";

    const renderPowerOption = (power, index) => `
            <label class="beyond-roll-power-option" title="${foundry.utils.escapeHTML(power.sourceDescription)}">
                <input type="checkbox" data-power-checkbox="${index}" data-power-modifier="${power.modifier}" data-power-difficulty-reduction="${power.difficultyReduction}" data-power-automatic-successes="${power.automaticSuccesses}" data-power-damage-penalty-reduction="${power.damagePenaltyReduction}" ${power.activeByDefault ? "checked" : ""}>
                <span class="beyond-roll-power-info">
                    <strong class="beyond-roll-power-name">${foundry.utils.escapeHTML(power.name)}</strong>
                    ${power.applicabilityDescription ? `<small>${foundry.utils.escapeHTML(power.applicabilityDescription)}</small>` : ""}
                </span>
                <span class="beyond-roll-power-effects">
                    ${power.difficultyReduction > 0 ? `<em class="beyond-roll-power-difficulty">-${power.difficultyReduction} difficulty</em>` : power.difficultyReduction < 0 ? `<em class="beyond-roll-power-difficulty">+${Math.abs(power.difficultyReduction)} difficulty</em>` : ""}
                    ${power.automaticSuccesses > 0 ? `<em class="beyond-roll-power-successes">+${power.automaticSuccesses} automatic success${power.automaticSuccesses === 1 ? "" : "es"}</em>` : power.automaticSuccesses < 0 ? `<em class="beyond-roll-power-successes">-${Math.abs(power.automaticSuccesses)} success${power.automaticSuccesses === -1 ? "" : "es"}</em>` : ""}
                    ${power.damagePenaltyReduction > 0 ? `<em class="beyond-roll-power-damage-penalty">Reduce wound penalty ${power.damagePenaltyReduction}d</em>` : ""}
                    ${Object.entries(power.attackDamageLevels ?? {}).filter(([, levels]) => levels > 0).map(([type, levels]) => `<em class="beyond-roll-power-damage-level">+${levels} ${foundry.utils.escapeHTML(DAMAGE_TYPE_LABELS[type] ?? type)} damage level${levels === 1 ? "" : "s"}</em>`).join("")}
                    ${power.doubledDice > 0 ? `<em class="beyond-roll-power-double-dice">Double dice +${power.doubledDice}d</em>` : ""}
                    ${power.integrityRecovery.enabled ? `<em class="beyond-roll-power-recovery">Heals ${formatIntegrityRecoverySummary(power.integrityRecovery, true)}</em>` : ""}
                    <strong class="${power.modifier === 0 ? "beyond-roll-power-dice-empty" : ""}" title="Extra dice">${power.modifier < 0 ? "-" : "+"}${Math.abs(power.modifier)}d</strong>
                </span>
            </label>
            <input type="hidden" name="selectedPower_${index}" value="${power.activeByDefault ? "1" : "0"}">
        `;

    const renderPowerOptionRows = options => {
        const categories = [
            {key:"power", label:"Powers"},
            {key:"advantage", label:"Advantages"},
            {key:"disadvantage", label:"Disadvantages"},
            {key:"transgression", label:"Transgression Marks"},
            {key:"derangement", label:"Derangements"},
            {key:"sealedArtifact", label:"Sealed Artifacts"},
            {key:"equipment", label:"Equipment"}
        ];
        const groups = categories.map(category => ({
            ...category,
            options:options
                .map((power, index) => ({power, index}))
                .filter(entry => entry.power.category === category.key)
        })).filter(group => group.options.length > 0);

        return groups.length
            ? groups.map(group => `
                <section class="beyond-roll-power-group" data-power-category="${group.key}">
                    <h3>${group.label}</h3>
                    ${group.options.map(({power, index}) => renderPowerOption(power, index)).join("")}
                </section>
            `).join("")
            : `<p class="beyond-roll-no-powers">No applicable modifiers for this roll.</p>`;
    };

    const powerOptionsHTML = hasPowerCandidates
        ? `
            <details class="beyond-roll-powers">
                <summary>
                    <strong>Applicable Powers, Advantages, Disadvantages, Transgression Marks, Derangements &amp; Sealed Artifacts</strong>
                    <small data-selected-power-count>${powerOptions.filter(power => power.activeByDefault).length} selected</small>
                </summary>
                <div class="beyond-roll-power-options" data-power-options-list>
                    ${renderPowerOptionRows(powerOptions)}
                </div>
            </details>
        `
        : "";

    const powerModifierSummaryHTML = hasPowerCandidates
        ? `
            <div class="beyond-roll-pool-part beyond-roll-power-modifier">
                <label>Extra Dice</label>
                <output class="beyond-roll-number" data-selected-power-modifier>+0</output>
            </div>
            <div class="beyond-roll-pool-part beyond-roll-power-success-modifier">
                <label>Automatic Successes</label>
                <output class="beyond-roll-number" data-selected-power-automatic-successes>+0</output>
            </div>
        `
        : "";

    const storedExtendedRollHistory = allowExtendedRoll && actor
        ? actor.getFlag("Beyond", "extendedRollHistory")
        : [];
    const extendedRollHistory = Array.isArray(storedExtendedRollHistory)
        ? storedExtendedRollHistory
            .filter(entry => entry && typeof entry === "object" && String(entry.id ?? "") &&
                String(entry.name ?? "").trim() && Number.isSafeInteger(Number(entry.target)) && Number(entry.target) > 0)
            .map(entry => ({
                id:String(entry.id),
                name:String(entry.name).trim(),
                target:Number(entry.target),
                successes:Math.trunc(Number(entry.successes) || 0)
            }))
        : [];

    const extendedRollHTML = extendedRollRecord && !silentRoll
        ? `
            <section class="beyond-roll-extended">
                <strong>Extended Roll</strong>
                <span>${foundry.utils.escapeHTML(String(extendedRollRecord.name ?? "Extended Roll"))}: ${Math.trunc(Number(extendedRollRecord.successes) || 0)}/${Math.max(1, Math.trunc(Number(extendedRollRecord.target) || 1))} Target Amount</span>
            </section>
        `
        : allowExtendedRoll && actor && !silentRoll
            ? `
            <section class="beyond-roll-extended">
                <label class="beyond-roll-extended-toggle">
                    <input type="checkbox" name="extendedRoll" data-extended-roll-toggle>
                    <span>Extended Roll</span>
                </label>
                <div class="beyond-roll-extended-fields" data-extended-roll-fields hidden>
                    ${extendedRollHistory.length ? `
                        <div class="beyond-roll-extended-history-row">
                            <label class="beyond-roll-extended-existing-label">Continue an existing roll
                                <select name="extendedRollHistoryId" data-extended-roll-history>
                                    <option value="new">Start a new extended roll</option>
                                    ${extendedRollHistory.map(entry => `
                                        <option value="${foundry.utils.escapeHTML(entry.id)}">${foundry.utils.escapeHTML(entry.name)} · ${entry.successes}/${entry.target}</option>
                                    `).join("")}
                                </select>
                            </label>
                            ${actor.isOwner || game.user.isGM ? `<button type="button" class="beyond-roll-extended-remove" data-extended-roll-remove hidden>Remove</button>` : ""}
                        </div>
                    ` : `<input type="hidden" name="extendedRollHistoryId" value="new">`}
                    <div class="beyond-roll-extended-new-fields" data-extended-roll-new-fields>
                        <label>Name
                            <input type="text" name="extendedRollName" maxlength="120" autocomplete="off" placeholder="Name this extended roll">
                        </label>
                        <label>Target Amount
                            <input type="number" name="extendedRollTarget" min="1" step="1" inputmode="numeric" placeholder="Successes needed">
                        </label>
                    </div>
                    <p class="beyond-roll-extended-progress" data-extended-roll-progress hidden></p>
                </div>
            </section>
        `
            : "";

    const mythicRollScopeHTML = mythicAuthorityCheckAvailable
        ? `
            <label class="mythic-roll-scope">
                Does this roll fall within your Pathway Authority or Concept?
                <select name="mythicRollScope">
                    <option value="none">No</option>
                    <option value="authority">Yes, within an Authority</option>
                    <option value="concept">Yes, within my Concept</option>
                </select>
            </label>
        `
        : "";
    const advantageousSequenceHTML = availableAdvantageousSequenceSuccesses > 0
        ? `<label class="beyond-roll-advantageous-sequence"><input type="checkbox" name="useAdvantageousSequence" value="1"><span>Use Advantageous Sequence</span><small>+${availableAdvantageousSequenceSuccesses} automatic successes</small></label>`
        : "";


    /* ============================================
       8. ROLL CONFIGURATION DIALOG
    ============================================ */

    let formData;

    try {
        if (silentRoll) {
            formData = {
                basePool:String(currentBasePool),
                abilityValue:String(initialAbilityValue ?? ""),
                attributeValue:String(currentAttributeValue ?? ""),
                selectedAttribute:String(selectedAttributeOption?.value ?? ""),
                selectedAbility:String(selectedAbilityOption?.value ?? ""),
                sheetBonus:String(currentSheetBonus),
                situational:String(initialSituational),
                situationalDifficulty:String(initialSituationalDifficulty),
                spiritualitySpent:"0",
                determinationDeclared:String(silentDeterminationSpend),
                difficultyChoice:initialDifficultyChoice,
                mythicRollScope:String(silentMythicRollScope),
                useAdvantageousSequence:"0"
            };
        } else {
        formData = await foundry.applications.api.DialogV2.input({
            classes: ["beyond-roll-dialog", ...dialogClasses],

            window: {
                title: label
            },

            position: {
                width: 700
            },

            rejectClose: false,

            content: `
                <div class="beyond-roll-content">

                    ${extendedRollHTML}
                    ${extraDialogContent}
                    ${advantageousSequenceHTML}
                    ${mythicRollScopeHTML}
                    <div data-roll-effects-container>${getApplicableRollEffects(initialEffectAttribute)}</div>
                    ${selectorHTML}

                    <div class="beyond-roll-pool-equation ${isAbilityRoll ? "ability-roll" : ""}">
                        <section class="beyond-roll-pool-group beyond-roll-base-group">
                            <h3>Base</h3>
                            <div class="beyond-roll-base-components">
                                ${isAbilityRoll ? `
                                    <div class="beyond-roll-pool-part beyond-roll-base beyond-roll-ability">
                                        <label data-selected-ability-label>${foundry.utils.escapeHTML(selectedAbilityOption?.label ?? "Ability")}</label>
                                        <output class="beyond-roll-number">${initialAbilityValue}</output>
                                        <span class="beyond-roll-untrained" data-untrained-label ${showUntrained ? "" : "hidden"}>${getCurrentUntrainedAbilityRule().label || "Untrained"}</span>
                                        <label class="beyond-roll-common-knowledge" data-common-knowledge-row ${getEffectiveAbilityCategory() === "knowledges" && initialAbilityValue === 0 ? "" : "hidden"}>
                                            <input type="checkbox" name="commonKnowledge" data-common-knowledge>
                                            Common knowledge
                                        </label>
                                        <input type="hidden" name="abilityValue" value="${initialAbilityValue}">
                                        <input type="hidden" name="basePool" value="${currentBasePool}">
                                    </div>
                                    <span class="beyond-roll-operator">+</span>
                                    <div class="beyond-roll-pool-part beyond-roll-attribute">
                                        <label>Attribute</label>
                                        <output class="beyond-roll-number">${currentAttributeValue}</output>
                                        <input type="hidden" name="attributeValue" value="${currentAttributeValue}">
                                    </div>
                                ` : `
                                    <div class="beyond-roll-pool-part beyond-roll-base">
                                        <label>${foundry.utils.escapeHTML(baseLabel)}</label>
                                        <output class="beyond-roll-number">${currentBasePool}</output>
                                        <input type="hidden" name="basePool" value="${currentBasePool}">
                                    </div>
                                `}
                            </div>
                        </section>

                        <span class="beyond-roll-operator beyond-roll-group-operator">+</span>

                        <section class="beyond-roll-pool-group beyond-roll-modifiers-group">
                            <h3>Modifiers</h3>
                            <div class="beyond-roll-modifier-components">
                                <div class="beyond-roll-pool-part beyond-roll-bonus">
                                    <label>${foundry.utils.escapeHTML(isAbilityRoll ? "Ability Bonus" : bonusLabel)}</label>
                                    <div class="beyond-roll-modifier-value">
                                        <span data-sheet-bonus-sign>${currentSheetBonus < 0 ? "−" : "+"}</span>
                                        <output class="beyond-roll-number">${Math.abs(currentSheetBonus)}</output>
                                    </div>
                                    <input type="hidden" name="sheetBonus" value="${currentSheetBonus}">
                                </div>

                                ${powerModifierSummaryHTML}

                                <div class="beyond-roll-pool-part beyond-roll-situational">
                                    <label>Situational</label>
                                    <div class="beyond-roll-modifier-value">
                                        <span data-situational-sign>${initialSituational < 0 ? "−" : "+"}</span>
                                        <input type="text" class="beyond-situational-input" value="${Math.abs(initialSituational)}" inputmode="numeric" autocomplete="off" aria-label="Situational modifier">
                                    </div>
                                    <input type="hidden" name="situational" value="${initialSituational}">
                                </div>
                            </div>
                        </section>

                        <span class="beyond-roll-operator beyond-roll-group-operator">=</span>

                        <section class="beyond-roll-pool-group beyond-roll-total-group">
                            <h3>Total</h3>
                            <output class="beyond-roll-number" data-total-pool>${initialTotal}</output>
                        </section>
                    </div>

                    ${powerOptionsHTML}
                    <!-- OPTIONAL RESOURCE SPENDS -->

                    <div class="beyond-roll-resource-spends" style="${allowSpiritualitySpending || allowFixedSpiritualityCostToggle || actor ? "" : "display:none"}">
                        <h3 class="beyond-roll-resource-heading">Resource Spending</h3>

                        ${allowFixedSpiritualityCostToggle && configuredSpiritualityCost > 0 ? `
                            <div class="beyond-roll-resource-spend beyond-roll-optional-power-cost">
                                <label>
                                    <input type="checkbox" name="payFixedSpiritualityCost" data-power-cost-toggle ${spiritualityCost > 0 ? "checked" : ""} ${configuredSpiritualityCost > currentSpirituality ? "disabled" : ""}>
                                    <span data-power-cost-label>Pay ${fixedSpiritualityCostLabel} cost (${configuredSpiritualityCost} Spirituality)</span>
                                </label>
                                <small>Uncheck this to use the Power without paying its Spirituality cost.</small>
                            </div>
                        ` : ""}

                        ${configuredSpiritualityCost > 0 ? `
                            <p class="beyond-roll-fixed-spirituality-cost" data-power-cost-note>${spiritualityCost > 0 ? `${fixedSpiritualityCostLabel} cost: ${spiritualityCost} Spirituality.` : `${fixedSpiritualityCostLabel} cost skipped.`}${allowSpiritualitySpending ? ` Available ${investmentOnlySpirituality ? "to invest" : "for difficulty reduction"}: ${spiritualityAvailable}.` : ""}</p>
                        ` : ""}

                        ${allowSpiritualitySpending ? `
                        <!-- Spirituality Spent -->

                        <div class="beyond-roll-resource-spend">
                            <label>${investmentOnlySpirituality ? "Spirituality Invested" : "Spirituality Spent"}</label>

                            <div class="beyond-roll-resource-stepper">
                                <button
                                    type="button"
                                    data-resource-spend="spiritualitySpent"
                                    data-delta="-1"
                                    disabled
                                >−</button>

                                <output data-resource-value="spiritualitySpent">0</output>

                                <button
                                    type="button"
                                    data-resource-spend="spiritualitySpent"
                                    data-delta="1"
                                    ${spiritualityAvailable === 0 ? "disabled" : ""}
                                >+</button>
                            </div>

                            <input type="hidden" name="spiritualitySpent" value="0">
                            <small data-spirituality-available-note>${investmentOnlySpirituality ? `Counts toward the crafting requirement; ${spiritualityAvailable} available` : `−1 difficulty each; ${spiritualityAvailable} available`}</small>
                        </div>
                        ` : ""}

                        <!-- Determination Declared -->

                        <div class="beyond-roll-resource-spend">
                            <label>Determination Declared</label>

                            <div class="beyond-roll-resource-stepper">
                                <button
                                    type="button"
                                    data-resource-spend="determinationDeclared"
                                    data-delta="-1"
                                    disabled
                                >−</button>

                                <output data-resource-value="determinationDeclared">0</output>

                                <button
                                    type="button"
                                    data-resource-spend="determinationDeclared"
                                    data-delta="1"
                                    ${determinationAvailable === 0 ? "disabled" : ""}
                                >+</button>
                            </div>

                            <input type="hidden" name="determinationDeclared" value="0">
                            <small>Available: ${determinationAvailable}</small>
                        </div>

                    </div>


                    ${hideDifficultyControl ? "" : `
                    <fieldset class="beyond-roll-difficulty">
                        <legend>Difficulty</legend>
                        <section class="beyond-roll-base-difficulty">
                            <h3>Base Difficulty</h3>
                            <div class="beyond-difficulty-options" style="--difficulty-count:${selectableDifficulties.length}">
                                ${selectableDifficulties.map(value => `
                                    <label class="beyond-difficulty-option">
                                        <input type="radio" name="difficultyChoice" value="${value}" ${initialDifficultyChoice === String(value) ? "checked" : ""} ${allowDifficultyEdit ? "" : "disabled"}>
                                        <span>${value}</span>
                                    </label>
                                `).join("")}
                            </div>
                        </section>

                        <div class="beyond-roll-difficulty-result">
                            <section class="beyond-roll-pool-group beyond-roll-modifiers-group">
                                <h3>Modifiers</h3>
                                <div class="beyond-roll-modifier-components">
                                    ${rollDifficultyPenalty ? `
                                    <div class="beyond-roll-pool-part">
                                        <label>Penalty</label>
                                        <output class="beyond-roll-number" data-roll-difficulty-penalty>${rollDifficultyPenalty < 0 ? "-" : "+"}${Math.abs(rollDifficultyPenalty)}</output>
                                    </div>
                                    ` : ""}
                                    <div class="beyond-roll-pool-part beyond-roll-difficulty-situational">
                                        <label>Situational Difficulty</label>
                                        <div class="beyond-roll-modifier-value">
                                            <span data-difficulty-situational-sign>${initialSituationalDifficulty < 0 ? "−" : "+"}</span>
                                            <input type="text" class="beyond-situational-difficulty-input" value="${Math.abs(initialSituationalDifficulty)}" inputmode="numeric" autocomplete="off" aria-label="Situational difficulty adjustment">
                                        </div>
                                        <input type="hidden" name="situationalDifficulty" value="${initialSituationalDifficulty}">
                                    </div>
                                    <div class="beyond-roll-pool-part">
                                        <label>Total Difficulty Reduction</label>
                                        <output class="beyond-roll-number" data-selected-power-difficulty-reduction>-0</output>
                                    </div>
                                </div>
                            </section>

                            <span class="beyond-roll-operator beyond-roll-difficulty-equals">=</span>

                            <section class="beyond-roll-pool-group beyond-roll-total-group">
                                <h3>Final Difficulty</h3>
                                <output class="beyond-roll-number" data-total-difficulty>${initialDifficulty ?? ""}</output>
                            </section>
                        </div>
                        <p class="beyond-roll-difficulty-help">Final difficulty stays between ${difficultyFloor} and ${difficultyCeiling}. Combined difficulty reductions are capped at -${MAXIMUM_TOTAL_DIFFICULTY_REDUCTION}.</p>
                    </fieldset>
                    `}

                </div>
            `,


            /* ============================================
               9. DIALOG INTERACTION
            ============================================ */

            render: (event, dialog) => {
                const root = dialog.element;
                const effectsContainer = root.querySelector("[data-roll-effects-container]");
                const updateSpiritualityCostFromAutomaticModifiers = () => {
                    configuredSpiritualityCost = baseConfiguredSpiritualityCost * (spiritualDamageBacklashEnabled() ? 2 : 1);
                    const powerCostToggle = root.querySelector("[data-power-cost-toggle]");
                    if (powerCostToggle) {
                        powerCostToggle.disabled = configuredSpiritualityCost > currentSpirituality;
                        if (powerCostToggle.disabled) powerCostToggle.checked = false;
                        spiritualityCost = powerCostToggle.checked ? configuredSpiritualityCost : 0;
                    } else {
                        spiritualityCost = configuredSpiritualityCost;
                    }
                    spiritualityAvailable = allowSpiritualitySpending
                        ? Math.min(spiritualityInvestmentLimit, spiritualitySpendingLimit, Math.max(0, currentSpirituality - spiritualityCost))
                        : 0;
                    resourceSpendLimits.spiritualitySpent = spiritualityAvailable;
                    resourceSpendValues.spiritualitySpent = Math.min(resourceSpendValues.spiritualitySpent, spiritualityAvailable);
                    const spendHidden = root.querySelector('input[name="spiritualitySpent"]');
                    const spendOutput = root.querySelector('[data-resource-value="spiritualitySpent"]');
                    if (spendHidden) spendHidden.value = String(resourceSpendValues.spiritualitySpent);
                    if (spendOutput) spendOutput.textContent = String(resourceSpendValues.spiritualitySpent);
                    root.querySelectorAll('[data-resource-spend="spiritualitySpent"]').forEach(control => {
                        const delta = Number(control.dataset.delta);
                        control.disabled = delta < 0
                            ? resourceSpendValues.spiritualitySpent <= 0
                            : resourceSpendValues.spiritualitySpent >= spiritualityAvailable;
                    });
                    const note = root.querySelector("[data-power-cost-note]");
                    if (note) note.textContent = `${spiritualityCost > 0
                        ? `${fixedSpiritualityCostLabel} cost: ${spiritualityCost} Spirituality.`
                        : `${fixedSpiritualityCostLabel} cost skipped.`}${allowSpiritualitySpending ? ` Available ${investmentOnlySpirituality ? "to invest" : "for difficulty reduction"}: ${spiritualityAvailable}.` : ""}`;
                    const availableNote = root.querySelector("[data-spirituality-available-note]");
                    if (availableNote) availableNote.textContent = investmentOnlySpirituality
                        ? `Counts toward the crafting requirement; ${spiritualityAvailable} available`
                        : `−1 difficulty each; ${spiritualityAvailable} available`;
                    const costLabel = root.querySelector("[data-power-cost-label]");
                    if (costLabel) costLabel.textContent = `Pay ${fixedSpiritualityCostLabel} cost (${configuredSpiritualityCost} Spirituality)`;
                };
                const bindRollEffectsDisclosure = () => {
                    root.querySelector("[data-active-roll-effects]")?.addEventListener("toggle", toggleEvent => {
                        activeRollEffectsExpanded = toggleEvent.currentTarget.open;
                    });
                };
                const refreshActiveRollEffects = () => {
                    if (!effectsContainer) return;
                    const currentDetails = effectsContainer.querySelector("[data-active-roll-effects]");
                    if (currentDetails) activeRollEffectsExpanded = currentDetails.open;
                    const spiritualitySpend = Number(root.querySelector('input[name="spiritualitySpent"]')?.value) || 0;
                    const determinationSpend = Number(root.querySelector('input[name="determinationDeclared"]')?.value) || 0;
                    effectsContainer.innerHTML = getApplicableRollEffects(
                        selectedAttributeOption?.value ?? attributeKey,
                        investmentOnlySpirituality ? 0 : spiritualitySpend,
                        determinationSpend,
                        getCurrentFormValues()
                    );
                    bindRollEffectsDisclosure();
                    effectsContainer.querySelectorAll("[data-automatic-derived-modifier]").forEach(input => {
                        input.addEventListener("change", () => {
                            const id = String(input.dataset.automaticDerivedModifier ?? "");
                            if (!id) return;
                            if (input.checked) disabledAutomaticModifierIds.delete(id);
                            else disabledAutomaticModifierIds.add(id);
                            if (id === "damage:spiritual-backlash") updateSpiritualityCostFromAutomaticModifiers();
                            updateTotal();
                            updateDifficultyTotal();
                            updateDeterminationSpendAvailability();
                            refreshActiveRollEffects();
                        });
                    });
                };
                bindRollEffectsDisclosure();

                const extendedRollToggle = root.querySelector("[data-extended-roll-toggle]");
                const extendedRollFields = root.querySelector("[data-extended-roll-fields]");
                const extendedRollHistorySelect = root.querySelector("[data-extended-roll-history]");
                const extendedRollRemoveButton = root.querySelector("[data-extended-roll-remove]");
                const extendedRollNewFields = root.querySelector("[data-extended-roll-new-fields]");
                const extendedRollProgress = root.querySelector("[data-extended-roll-progress]");
                const extendedRollName = root.querySelector('input[name="extendedRollName"]');
                const extendedRollTarget = root.querySelector('input[name="extendedRollTarget"]');
                const updateExtendedRollFields = () => {
                    if (!extendedRollFields || !extendedRollToggle) return;
                    const enabled = extendedRollToggle.checked;
                    const selectedId = extendedRollHistorySelect?.value ?? "new";
                    const existing = extendedRollHistory.find(entry => entry.id === selectedId);
                    const creatingNew = !existing;

                    extendedRollFields.hidden = !enabled;
                    if (extendedRollHistorySelect) extendedRollHistorySelect.disabled = !enabled;
                    if (extendedRollRemoveButton) extendedRollRemoveButton.hidden = !enabled || !existing;
                    if (extendedRollNewFields) extendedRollNewFields.hidden = !enabled || !creatingNew;
                    if (extendedRollName) {
                        extendedRollName.disabled = !enabled || !creatingNew;
                        extendedRollName.required = enabled && creatingNew;
                    }
                    if (extendedRollTarget) {
                        extendedRollTarget.disabled = !enabled || !creatingNew;
                        extendedRollTarget.required = enabled && creatingNew;
                    }
                    if (extendedRollProgress) {
                        extendedRollProgress.hidden = !enabled || !existing;
                        extendedRollProgress.textContent = existing
                            ? `${existing.name}: ${existing.successes}/${existing.target} Target Amount.`
                            : "";
                    }
                };
                extendedRollToggle?.addEventListener("change", updateExtendedRollFields);
                extendedRollHistorySelect?.addEventListener("change", updateExtendedRollFields);
                extendedRollRemoveButton?.addEventListener("click", async clickEvent => {
                    clickEvent.preventDefault();
                    clickEvent.stopPropagation();
                    if (!actor || (!game.user.isGM && !actor.isOwner) || extendedRollRemoveButton.disabled) return;

                    const selectedId = String(extendedRollHistorySelect?.value ?? "");
                    const selectedEntry = extendedRollHistory.find(entry => entry.id === selectedId);
                    if (!selectedEntry) return;
                    const confirmed = await foundry.applications.api.DialogV2.confirm({
                        classes:["beyond-roll-dialog"],
                        window:{title:"Remove Extended Roll?"},
                        content:`<p>Remove <strong>${foundry.utils.escapeHTML(selectedEntry.name)}</strong> (${selectedEntry.successes}/${selectedEntry.target}) from this character's extended roll history?</p>`,
                        rejectClose:false
                    });
                    if (!confirmed) return;

                    extendedRollRemoveButton.disabled = true;
                    try {
                        const storedHistory = actor.getFlag("Beyond", "extendedRollHistory");
                        const currentHistory = Array.isArray(storedHistory) ? storedHistory : [];
                        const nextHistory = currentHistory.filter(entry => String(entry?.id ?? "") !== selectedId);
                        if (nextHistory.length === currentHistory.length) {
                            ui.notifications.warn("That extended roll is no longer in the history.");
                            return;
                        }
                        if (nextHistory.length) await actor.setFlag("Beyond", "extendedRollHistory", nextHistory);
                        else await actor.unsetFlag("Beyond", "extendedRollHistory");

                        const historyIndex = extendedRollHistory.findIndex(entry => entry.id === selectedId);
                        if (historyIndex >= 0) extendedRollHistory.splice(historyIndex, 1);
                        Array.from(extendedRollHistorySelect?.options ?? [])
                            .find(option => option.value === selectedId)
                            ?.remove();
                        if (extendedRollHistorySelect) extendedRollHistorySelect.value = "new";
                        updateExtendedRollFields();
                        ui.notifications.info(`Removed ${selectedEntry.name} from extended roll history.`);
                    } catch (error) {
                        console.error("Beyond | Could not remove extended roll history entry:", error);
                        ui.notifications.error("Could not remove this extended roll from history.");
                    } finally {
                        extendedRollRemoveButton.disabled = false;
                    }
                });
                updateExtendedRollFields();


                // Dice Pool Elements

                const attributeSelect = root.querySelector("#beyond-attribute-select");
                const abilitySelect = root.querySelector("#beyond-ability-select");

                const baseDisplay = root.querySelector(
                    ".beyond-roll-base .beyond-roll-number"
                );

                const bonusDisplay = root.querySelector(
                    ".beyond-roll-bonus .beyond-roll-number"
                );

                const baseHidden = root.querySelector('input[name="basePool"]');

                const attributeDisplay = root.querySelector(
                    ".beyond-roll-attribute .beyond-roll-number"
                );

                const attributeHidden = root.querySelector(
                    'input[name="attributeValue"]'
                );

                const bonusHidden = root.querySelector('input[name="sheetBonus"]');
                const bonusSign = root.querySelector("[data-sheet-bonus-sign]");
                const situationalInput = root.querySelector(".beyond-situational-input");
                const situationalHidden = root.querySelector('input[name="situational"]');
                const situationalSign = root.querySelector("[data-situational-sign]");
                const situationalDifficultyInput = root.querySelector(".beyond-situational-difficulty-input");
                const situationalDifficultyHidden = root.querySelector('input[name="situationalDifficulty"]');
                const situationalDifficultySign = root.querySelector("[data-difficulty-situational-sign]");
                const totalDisplay = root.querySelector("[data-total-pool]");
                const powerModifierOutput = root.querySelector("[data-selected-power-modifier]");
                const powerAutomaticSuccessesOutput = root.querySelector("[data-selected-power-automatic-successes]");
                const powerDifficultyReductionOutput = root.querySelector("[data-selected-power-difficulty-reduction]");
                const difficultyTotalOutput = root.querySelector("[data-total-difficulty]") ??
                    root.querySelector("[data-stability-difficulty]");
                const powerOptionsContainer = root.querySelector("[data-power-options-list]");
                const selectedPowerCountOutput = root.querySelector("[data-selected-power-count]");
                let selectedPowerModifier = 0;
                let selectedPowerDifficultyReduction = 0;
                let selectedPowerAutomaticSuccesses = 0;
                let selectedPowerDamagePenaltyReduction = 0;


                // Current resource spending selections.

                const resourceSpendValues = {
                    spiritualitySpent: 0,
                    determinationDeclared: 0
                };

                const resourceSpendLimits = {
                    spiritualitySpent: spiritualityAvailable,
                    determinationDeclared: determinationAvailable
                };

                const updateDeterminationSpendAvailability = () => {
                    const nextMaximum = Math.max(0, Math.min(
                        temporaryDetermination,
                        getRollDeterminationSpendMaximum()
                    ));
                    determinationAvailable = nextMaximum;
                    resourceSpendLimits.determinationDeclared = nextMaximum;
                    resourceSpendValues.determinationDeclared = Math.min(resourceSpendValues.determinationDeclared, nextMaximum);
                    const hidden = root.querySelector('input[name="determinationDeclared"]');
                    const output = root.querySelector('[data-resource-value="determinationDeclared"]');
                    const note = hidden?.parentElement?.querySelector("small");
                    if (hidden) hidden.value = String(resourceSpendValues.determinationDeclared);
                    if (output) output.textContent = String(resourceSpendValues.determinationDeclared);
                    if (note) note.textContent = `Available: ${nextMaximum}`;
                    root.querySelectorAll('[data-resource-spend="determinationDeclared"]').forEach(control => {
                        const delta = Number(control.dataset.delta);
                        control.disabled = delta < 0
                            ? resourceSpendValues.determinationDeclared <= 0
                            : resourceSpendValues.determinationDeclared >= nextMaximum;
                    });
                };


                // Update the total dice pool.

                const updateTotal = () => {
                    if (!isAbilityRoll && isEffectiveDeterminationPool) {
                        currentBasePool = getRollEffectiveDetermination(sanityPenaltyReductionAmount);
                        if (baseHidden) baseHidden.value = String(currentBasePool);
                        if (baseDisplay) baseDisplay.textContent = String(currentBasePool);
                    }
                    if (situationalHidden.value === "") {
                        totalDisplay.textContent = "—";
                        return;
                    }

                    const modifier = Number(situationalHidden.value) || 0;

                    totalDisplay.textContent = calculateTotal(
                        currentBasePool,
                        currentAttributeValue,
                        currentSheetBonus,
                        modifier,
                        selectedPowerModifier,
                        selectedAttributeOption?.value ?? attributeKey,
                        selectedPowerDamagePenaltyReduction,
                        getCurrentFormValues()
                    );
                };

                const powerCostToggle = root.querySelector("[data-power-cost-toggle]");
                powerCostToggle?.addEventListener("change", () => {
                    spiritualityCost = powerCostToggle.checked ? configuredSpiritualityCost : 0;
                    updateSpiritualityCostFromAutomaticModifiers();
                    updateTotal();
                    updateDifficultyTotal();
                    refreshActiveRollEffects();
                });

                const getCurrentFormValues = () => {
                    const values = {};
                    root.querySelectorAll("input[name], select[name], textarea[name]").forEach(input => {
                        if ((input.type === "radio" || input.type === "checkbox") && !input.checked) return;
                        values[input.name] = input.value;
                    });
                    values.disabledAutomaticModifierIds = [...disabledAutomaticModifierIds];
                    values.effectiveDeterminationForRoll = getRollEffectiveDetermination(sanityPenaltyReductionAmount);
                    values.lossControlDeterminationPenalty = isLossOfControlRoll
                        ? getLossOfControlRulesWithSanityReduction(actor, sanityPenaltyReductionAmount, isAutomaticModifierEnabled).determinationPenalty
                        : 0;
                    return values;
                };

                const updateDifficultyTotal = () => {
                    if (!difficultyTotalOutput) return;

                    rollDifficultyPenalty = getRollDifficultyPenalty();
                    const automaticPenaltyOutput = root.querySelector("[data-roll-difficulty-penalty]");
                    if (automaticPenaltyOutput) {
                        automaticPenaltyOutput.textContent = `${rollDifficultyPenalty < 0 ? "-" : "+"}${Math.abs(rollDifficultyPenalty)}`;
                        automaticPenaltyOutput.closest(".beyond-roll-pool-part")?.toggleAttribute("hidden", rollDifficultyPenalty === 0);
                    }

                    const formValues = getCurrentFormValues();
                    const situationalDifficultyRaw = String(formValues.situationalDifficulty ?? initialSituationalDifficulty);
                    const situationalDifficultyValue = Number(situationalDifficultyRaw);
                    if (situationalDifficultyRaw === "" || !Number.isInteger(situationalDifficultyValue) || Math.abs(situationalDifficultyValue) > 10) {
                        difficultyTotalOutput.textContent = "—";
                        return;
                    }
                    const selectedChoice = root.querySelector('input[name="difficultyChoice"]:checked')?.value;
                    let baseDifficulty;
                    try {
                        baseDifficulty = typeof difficultyResolver === "function"
                            ? Number(difficultyResolver(formValues))
                            : !allowDifficultyEdit
                                ? initialBaseDifficulty
                                : Number(selectedChoice);
                    } catch (error) {
                        console.error("Beyond | Could not preview roll difficulty:", error);
                        baseDifficulty = Number.NaN;
                    }
                    if (!Number.isInteger(baseDifficulty) || baseDifficulty < difficultyFloor || baseDifficulty > difficultyCeiling) {
                        difficultyTotalOutput.textContent = "—";
                        return;
                    }

                    try {
                        const result = resolveFinalDifficulty(baseDifficulty, formValues, selectedPowerDifficultyReduction);
                        difficultyTotalOutput.textContent = String(result.difficulty);
                        if (powerDifficultyReductionOutput) powerDifficultyReductionOutput.textContent = `-${result.appliedReduction}`;
                    } catch (error) {
                        console.error("Beyond | Could not preview roll difficulty reductions:", error);
                        difficultyTotalOutput.textContent = "—";
                    }
                };

                root.querySelectorAll('input[name="difficultyChoice"]').forEach(input => {
                    input.addEventListener("change", updateDifficultyTotal);
                });
                root.querySelector("[data-common-knowledge]")?.addEventListener("change", () => {
                    updateTotal();
                    updateDifficultyTotal();
                    refreshActiveRollEffects();
                });
                const updateSelectedPowerModifier = () => {
                    const selectedCheckboxes = [...root.querySelectorAll("[data-power-checkbox]:checked")];
                    selectedPowerIds = new Set(
                        selectedCheckboxes
                            .map(checkbox => powerOptions[Number(checkbox.dataset.powerCheckbox)]?.id)
                            .filter(Boolean)
                    );
                    selectedPowerModifier = selectedCheckboxes
                        .reduce((total, selected) => total + Number(selected.dataset.powerModifier || 0), 0);
                    selectedPowerDifficultyReduction = selectedCheckboxes
                        .reduce((total, selected) => total + Number(selected.dataset.powerDifficultyReduction || 0), 0);
                    selectedPowerAutomaticSuccesses = selectedCheckboxes
                        .reduce((total, selected) => total + Number(selected.dataset.powerAutomaticSuccesses || 0), 0);
                    selectedPowerDamagePenaltyReduction = selectedCheckboxes
                        .reduce((total, selected) => total + Number(selected.dataset.powerDamagePenaltyReduction || 0), 0);
                    if (selectedPowerCountOutput) {
                        selectedPowerCountOutput.textContent = `${selectedCheckboxes.length} selected`;
                    }
                    if (powerDifficultyReductionOutput) powerDifficultyReductionOutput.textContent = selectedPowerDifficultyReduction > 0
                        ? `-${selectedPowerDifficultyReduction}`
                        : selectedPowerDifficultyReduction < 0 ? `+${Math.abs(selectedPowerDifficultyReduction)}` : "0";
                    if (powerAutomaticSuccessesOutput) powerAutomaticSuccessesOutput.textContent = selectedPowerAutomaticSuccesses > 0
                        ? `+${selectedPowerAutomaticSuccesses}`
                        : selectedPowerAutomaticSuccesses < 0 ? `-${Math.abs(selectedPowerAutomaticSuccesses)}` : "0";
                    const commonKnowledgeInput = root.querySelector("[data-common-knowledge]");
                    const commonKnowledgeRow = root.querySelector("[data-common-knowledge-row]");
                    const commonKnowledgeAvailable = getEffectiveAbilityCategory() === "knowledges" && initialAbilityValue === 0;
                    if (commonKnowledgeRow) commonKnowledgeRow.hidden = !commonKnowledgeAvailable;
                    if (!commonKnowledgeAvailable && commonKnowledgeInput) commonKnowledgeInput.checked = false;
                    const currentUntrainedRule = getCurrentUntrainedAbilityRule(getCurrentFormValues());
                    showUntrained = currentUntrainedRule.kind !== "none";
                    const untrainedLabel = root.querySelector("[data-untrained-label]");
                    if (untrainedLabel) {
                        untrainedLabel.hidden = !showUntrained;
                        untrainedLabel.textContent = currentUntrainedRule.label || "Untrained";
                    }
                    updateDifficultyTotal();

                    if (powerModifierOutput) {
                        powerModifierOutput.textContent = `${selectedPowerModifier < 0 ? "−" : "+"}${Math.abs(selectedPowerModifier)}`;
                    }
                };

                const bindPowerCheckboxes = () => {
                    root.querySelectorAll("[data-power-checkbox]").forEach(checkbox => {
                        checkbox.addEventListener("change", () => {
                            const index = checkbox.dataset.powerCheckbox;
                            const hidden = root.querySelector(`input[name="selectedPower_${index}"]`);
                            if (hidden) hidden.value = checkbox.checked ? "1" : "0";
                            updateSelectedPowerModifier();
                            refreshActiveRollEffects();
                            updateTotal();
                        });
                    });
                };

                const refreshPowerOptions = (selectedKey, selectedAbilityKey = abilityKeyText) => {
                    if (!powerOptionsContainer) return;

                    const previousSelections = new Map(
                        [...root.querySelectorAll("[data-power-checkbox]")]
                            .map(checkbox => [
                                powerOptions[Number(checkbox.dataset.powerCheckbox)]?.id,
                                checkbox.checked
                            ])
                            .filter(([id]) => id)
                    );

                    powerOptions = getPowerOptionsForAttribute(selectedKey, selectedAbilityKey);
                    powerOptionsContainer.innerHTML = renderPowerOptionRows(powerOptions);

                    powerOptions.forEach((power, index) => {
                        if (!previousSelections.has(power.id)) return;
                        const checkbox = powerOptionsContainer.querySelector(`[data-power-checkbox="${index}"]`);
                        const hidden = powerOptionsContainer.querySelector(`input[name="selectedPower_${index}"]`);
                        const checked = previousSelections.get(power.id) === true;
                        if (checkbox) checkbox.checked = checked;
                        if (hidden) hidden.value = checked ? "1" : "0";
                    });

                    bindPowerCheckboxes();
                    updateSelectedPowerModifier();
                    updateTotal();
                };

                bindPowerCheckboxes();
                updateSelectedPowerModifier();
                updateTotal();


                /* ============================================
                   RESOURCE SPENDING CONTROLS
                ============================================ */

                root.querySelectorAll("[data-resource-spend]").forEach(button => {
                    button.addEventListener("click", () => {
                        const resource = button.dataset.resourceSpend;
                        const delta = Number(button.dataset.delta);
                        const limit = resourceSpendLimits[resource];

                        if (!Number.isInteger(delta) || !Number.isFinite(limit)) return;

                        resourceSpendValues[resource] = Math.min(
                            limit,
                            Math.max(0, resourceSpendValues[resource] + delta)
                        );

                        const value = resourceSpendValues[resource];

                        const hidden = root.querySelector(
                            `input[name="${resource}"]`
                        );

                        const output = root.querySelector(
                            `[data-resource-value="${resource}"]`
                        );

                        if (hidden) hidden.value = String(value);
                        if (output) output.textContent = String(value);

                        root.querySelectorAll(
                            `[data-resource-spend="${resource}"]`
                        ).forEach(control => {
                            const controlDelta = Number(control.dataset.delta);

                            control.disabled = controlDelta < 0
                                ? value <= 0
                                : value >= limit;
                        });

                        updateTotal();
                        if (resource === "spiritualitySpent") updateDifficultyTotal();
                        refreshActiveRollEffects();
                    });
                });


                /* ============================================
                   ATTRIBUTE SELECTION
                ============================================ */

                attributeSelect?.addEventListener("change", () => {
                    const selected = attributeOptions.find(
                        option => option.value === attributeSelect.value
                    );

                    if (!selected) return;

                    selectedAttributeOption = selected;
                    refreshPowerOptions(selected.value, abilityKeyText);
                    refreshActiveRollEffects();

                    if (isAbilityRoll) {
                        currentAttributeValue = selected.attributeValue;

                        attributeDisplay.textContent = currentAttributeValue;
                        attributeHidden.value = String(currentAttributeValue);
                    }

                    currentSheetBonus = selected.sheetBonus;

                    if (baseDisplay) {
                        baseDisplay.textContent = currentBasePool;
                    }

                    if (baseHidden) {
                        baseHidden.value = String(currentBasePool);
                    }

                    bonusDisplay.textContent = String(Math.abs(currentSheetBonus));
                    bonusHidden.value = String(currentSheetBonus);
                    bonusSign.textContent = currentSheetBonus < 0 ? "−" : "+";

                    updateTotal();
                });

                abilitySelect?.addEventListener("change", () => {
                    const selected = abilityOptions.find(option => option.value === abilitySelect.value);
                    if (!selected) return;

                    selectedAbilityOption = selected;
                    abilityKeyText = selected.value;
                    initialAbilityValue = selected.abilityValue;
                    const currentUntrainedRule = getCurrentUntrainedAbilityRule(getCurrentFormValues());
                    showUntrained = currentUntrainedRule.kind !== "none";
                    mythicProficiencyReduction = getMythicProficiencyDifficultyReduction(actor, abilityKeyText);
                    isSkillOrKnowledgeRoll = abilityKeyText.startsWith("skills.") || abilityKeyText.startsWith("knowledges.");
                    reposeSkillBonusActive = Boolean(eatingBonusPending && isSkillOrKnowledgeRoll && isOutsideCombat);
                    trainingIsActive = Boolean(
                        reposeTraining?.abilityKey === abilityKeyText &&
                        abilityKeyText &&
                        trainingExpiresAt > (Number(game.time?.worldTime) || 0)
                    );

                    const preferredAttributeValue = attributeSelect?.value;
                    attributeOptions = getAttributeOptionsForAbility(selected);
                    selectedAttributeOption = attributeOptions.find(option => option.value === preferredAttributeValue) ?? attributeOptions[0] ?? null;
                    if (!selectedAttributeOption) return;
                    if (attributeSelect) {
                        attributeSelect.innerHTML = attributeOptions.map(option => `
                            <option value="${foundry.utils.escapeHTML(option.value)}" ${option.value === selectedAttributeOption.value ? "selected" : ""}>
                                ${foundry.utils.escapeHTML(option.label)}
                            </option>
                        `).join("");
                        attributeSelect.value = selectedAttributeOption.value;
                    }

                    currentBasePool = initialAbilityValue;
                    currentAttributeValue = selectedAttributeOption.attributeValue;
                    currentSheetBonus = selectedAttributeOption.sheetBonus;
                    initialSituational = Math.trunc(Number(situational) || 0);

                    const abilityLabel = root.querySelector("[data-selected-ability-label]");
                    const abilityDisplay = root.querySelector(".beyond-roll-ability .beyond-roll-number");
                    const abilityHidden = root.querySelector('input[name="abilityValue"]');
                    const untrainedLabel = root.querySelector("[data-untrained-label]");
                    const commonKnowledgeInput = root.querySelector("[data-common-knowledge]");
                    const commonKnowledgeRow = root.querySelector("[data-common-knowledge-row]");
                    const commonKnowledgeAvailable = getEffectiveAbilityCategory() === "knowledges" && initialAbilityValue === 0;
                    if (commonKnowledgeRow) commonKnowledgeRow.hidden = !commonKnowledgeAvailable;
                    if (!commonKnowledgeAvailable && commonKnowledgeInput) commonKnowledgeInput.checked = false;
                    if (abilityLabel) abilityLabel.textContent = selected.label;
                    if (abilityDisplay) abilityDisplay.textContent = String(initialAbilityValue);
                    if (abilityHidden) abilityHidden.value = String(initialAbilityValue);
                    if (untrainedLabel) {
                        untrainedLabel.hidden = !showUntrained;
                        untrainedLabel.textContent = currentUntrainedRule.label || "Untrained";
                    }
                    if (baseDisplay) baseDisplay.textContent = String(currentBasePool);
                    if (baseHidden) baseHidden.value = String(currentBasePool);
                    if (attributeDisplay) attributeDisplay.textContent = String(currentAttributeValue);
                    if (attributeHidden) attributeHidden.value = String(currentAttributeValue);
                    if (bonusDisplay) bonusDisplay.textContent = String(Math.abs(currentSheetBonus));
                    if (bonusHidden) bonusHidden.value = String(currentSheetBonus);
                    if (bonusSign) bonusSign.textContent = currentSheetBonus < 0 ? "−" : "+";

                    const situationalInput = root.querySelector(".beyond-situational-input");
                    const situationalHidden = root.querySelector('input[name="situational"]');
                    const situationalSign = root.querySelector("[data-situational-sign]");
                    const situationalLabel = situationalInput?.closest(".beyond-roll-situational")?.querySelector("label");
                    modifierSign = initialSituational < 0 ? -1 : 1;
                    if (situationalInput) situationalInput.value = String(Math.abs(initialSituational));
                    if (situationalHidden) situationalHidden.value = String(initialSituational);
                    if (situationalSign) situationalSign.textContent = initialSituational < 0 ? "−" : "+";
                    if (situationalLabel) situationalLabel.textContent = "Situational";

                    refreshPowerOptions(selectedAttributeOption.value, abilityKeyText);
                    refreshActiveRollEffects();
                    updateTotal();
                    updateDifficultyTotal();
                });


                /* ============================================
                   SITUATIONAL MODIFIER
                ============================================ */

                let modifierSign = initialSituational < 0 ? -1 : 1;

                situationalInput?.addEventListener("input", () => {
                    const raw = situationalInput.value.trim();

                    // Empty input means zero.

                    if (raw === "") {
                        modifierSign = 1;
                        situationalHidden.value = "0";
                        situationalSign.textContent = "+";

                        updateTotal();

                        situationalInput.setCustomValidity("");
                        return;
                    }

                    // Allow typing a sign before the number.

                    if (raw === "-" || raw === "+") {
                        modifierSign = raw === "-" ? -1 : 1;

                        situationalHidden.value = "";
                        situationalSign.textContent = raw === "-" ? "−" : "+";
                        totalDisplay.textContent = "—";

                        situationalInput.setCustomValidity("Enter a whole number.");
                        return;
                    }

                    // Only accept signed or unsigned whole numbers.

                    if (!/^[+-]?\d+$/.test(raw)) {
                        situationalHidden.value = "";
                        totalDisplay.textContent = "—";

                        situationalInput.setCustomValidity("Enter a whole number.");
                        return;
                    }

                    if (raw.startsWith("-")) modifierSign = -1;
                    else if (raw.startsWith("+")) modifierSign = 1;

                    const magnitude = Math.abs(Number(raw));
                    const signedValue = magnitude * modifierSign;

                    situationalHidden.value = String(signedValue);
                    situationalSign.textContent = signedValue < 0 ? "−" : "+";

                    // The operator displays the sign, so show only the magnitude.
                    situationalInput.value = String(magnitude);

                    updateTotal();
                    situationalInput.setCustomValidity("");
                });

                let difficultyModifierSign = initialSituationalDifficulty < 0 ? -1 : 1;
                situationalDifficultyInput?.addEventListener("input", () => {
                    const raw = situationalDifficultyInput.value.trim();
                    if (raw === "") {
                        difficultyModifierSign = 1;
                        situationalDifficultyHidden.value = "0";
                        situationalDifficultySign.textContent = "+";
                        situationalDifficultyInput.setCustomValidity("");
                        updateDifficultyTotal();
                        return;
                    }

                    if (raw === "-" || raw === "+") {
                        difficultyModifierSign = raw === "-" ? -1 : 1;
                        situationalDifficultyHidden.value = "";
                        situationalDifficultySign.textContent = raw === "-" ? "−" : "+";
                        situationalDifficultyInput.setCustomValidity("Enter a whole number from -10 to 10.");
                        updateDifficultyTotal();
                        return;
                    }

                    if (!/^[+-]?\d+$/.test(raw)) {
                        situationalDifficultyHidden.value = "";
                        situationalDifficultyInput.setCustomValidity("Enter a whole number from -10 to 10.");
                        updateDifficultyTotal();
                        return;
                    }

                    if (raw.startsWith("-")) difficultyModifierSign = -1;
                    else if (raw.startsWith("+")) difficultyModifierSign = 1;
                    const magnitude = Math.abs(Number(raw));
                    if (magnitude > 10) {
                        situationalDifficultyHidden.value = "";
                        situationalDifficultyInput.setCustomValidity("Enter a whole number from -10 to 10.");
                        updateDifficultyTotal();
                        return;
                    }

                    const signedValue = magnitude * difficultyModifierSign;
                    situationalDifficultyHidden.value = String(signedValue);
                    situationalDifficultySign.textContent = signedValue < 0 ? "−" : "+";
                    situationalDifficultyInput.value = String(magnitude);
                    situationalDifficultyInput.setCustomValidity("");
                    updateDifficultyTotal();
                });

                updateTotal();
                onDialogRender?.(event, dialog);
                root.addEventListener("input", updateDifficultyTotal);
                root.addEventListener("change", updateDifficultyTotal);
                updateDifficultyTotal();
                refreshActiveRollEffects();
            },


            /* ============================================
               10. DIALOG BUTTON
            ============================================ */

            ok: {
                label: "Roll Dice"
            }
        });
        }

    } catch (error) {
        console.error("Beyond | Roll dialog failed:", error);
        ui.notifications.error("Could not open the dice roll dialog.");
        return null;
    }


    // Cancelled dialog.

    if (!formData) return null;
    formData.disabledAutomaticModifierIds = [...disabledAutomaticModifierIds];
    formData.effectiveDeterminationForRoll = getRollEffectiveDetermination(sanityPenaltyReductionAmount);
    formData.lossControlDeterminationPenalty = isLossOfControlRoll
        ? getLossOfControlRulesWithSanityReduction(actor, sanityPenaltyReductionAmount, isAutomaticModifierEnabled).determinationPenalty
        : 0;
    rollDifficultyPenalty = getRollDifficultyPenalty();

    let extendedRollRequest = extendedRollRecord?.id ? {
        id:String(extendedRollRecord.id),
        name:String(extendedRollRecord.name ?? "Extended Roll"),
        target:Math.max(1, Math.trunc(Number(extendedRollRecord.target) || 1)),
        successes:Math.trunc(Number(extendedRollRecord.successes) || 0),
        isNew:false,
        createIfMissing:true
    } : null;
    const extendedRollChecked = formData.extendedRoll === true ||
        ["true", "on", "1"].includes(String(formData.extendedRoll ?? "").toLowerCase());
    if (allowExtendedRoll && extendedRollChecked) {
        const selectedHistoryId = String(formData.extendedRollHistoryId ?? "new");
        if (selectedHistoryId !== "new") {
            const existing = extendedRollHistory.find(entry => entry.id === selectedHistoryId);
            if (!existing) {
                ui.notifications.warn("Choose a valid extended roll from the history.");
                return null;
            }
            extendedRollRequest = {
                id:existing.id,
                isNew:false
            };
        } else {
            const name = String(formData.extendedRollName ?? "").trim();
            const target = Number(formData.extendedRollTarget);
            if (!name || !Number.isSafeInteger(target) || target < 1) {
                ui.notifications.warn("Enter a name and a whole-number target amount of at least 1 for the extended roll.");
                return null;
            }
            extendedRollRequest = {
                id:foundry.utils.randomID(),
                name,
                target,
                isNew:true
            };
        }
    }

    if (allowFixedSpiritualityCostToggle && configuredSpiritualityCost > 0) {
        const toggleValue = formData.payFixedSpiritualityCost;
        const shouldPayPowerCost = toggleValue === true || toggleValue === "true" || toggleValue === "on";
        spiritualityCost = shouldPayPowerCost ? configuredSpiritualityCost : 0;
        spiritualityAvailable = allowSpiritualitySpending
            ? Math.min(spiritualityInvestmentLimit, spiritualitySpendingLimit, Math.max(0, currentSpirituality - spiritualityCost))
            : 0;
    }


    /* ============================================
       11. READ AND VALIDATE FORM DATA
    ============================================ */

    console.log("Beyond | Roll form submitted:", formData);

    const selectedAttributeKey = hasAttributeSelector
        ? String(formData.selectedAttribute ?? selectedAttributeOption.value)
        : null;
    const mythicRollScope = mythicAuthorityCheckAvailable
        ? String(formData.mythicRollScope ?? "none")
        : "none";

    if (!["none", "authority", "concept"].includes(mythicRollScope)) {
        ui.notifications.warn("Select whether this roll falls within an Authority or Concept.");
        return null;
    }

    const submittedAttribute = hasAttributeSelector
        ? attributeOptions.find(option => option.value === selectedAttributeKey)
        : null;

    if (hasAttributeSelector && !submittedAttribute) {
        ui.notifications.warn("Please select a valid Attribute.");
        return null;
    }

    const abilityValueValue = isAbilityRoll ? initialAbilityValue : null;

    const attributeValueValue = isAbilityRoll
        ? submittedAttribute.attributeValue
        : null;

    let basePoolValue = isAbilityRoll
        ? abilityValueValue
        : isEffectiveDeterminationPool
            ? getRollEffectiveDetermination(sanityPenaltyReductionAmount)
            : Number(formData.basePool);

    let sheetBonusValue = isAbilityRoll
        ? submittedAttribute.sheetBonus
        : Number(formData.sheetBonus);
    if (!isAbilityRoll && typeof sheetBonusResolver === "function") {
        try {
            sheetBonusValue = Math.trunc(Number(sheetBonusResolver(formData)) || 0);
        } catch (error) {
            console.error("Beyond | Could not resolve roll bonus:", error);
            ui.notifications.warn("Could not resolve the selected roll bonus.");
            return null;
        }
    }

    const situationalRaw = String(formData.situational ?? "");
    const situationalValue = Number(situationalRaw);
    const appliedSituationalValue = situationalValue +
        (reposeSkillBonusActive && isAutomaticModifierEnabled("repose:eating") ? 1 : 0) +
        (isAutomaticModifierEnabled("weapon:range") ? rangePenalty : 0);
    const situationalDifficultyRaw = String(formData.situationalDifficulty ?? initialSituationalDifficulty);
    const situationalDifficultyValue = Number(situationalDifficultyRaw);

    const spiritualitySpent = Number(formData.spiritualitySpent ?? 0);
    const determinationDeclared = Number(formData.determinationDeclared ?? 0);

    const selectedPowerModifiers = powerOptions.filter((power, index) =>
        String(formData[`selectedPower_${index}`] ?? "0") === "1"
    );
    for (const modifier of selectedPowerModifiers) {
        if (!String(modifier.tiedItem?.name ?? "").trim()) continue;
        try {
            await grantTiedItem(actor, modifier.tiedItem, `direct:${modifier.id}:${modifier.versionSequence ?? ""}`);
        } catch (error) {
            console.error("Beyond | Could not grant a Tied Item", error);
            ui.notifications.error(`The roll completed, but ${modifier.tiedItem.name} could not be added to the inventory.`);
        }
    }
    const selectedPowerModifier = selectedPowerModifiers.reduce(
        (total, power) => total + power.modifier,
        0
    );
    const selectedPowerDifficultyReduction = selectedPowerModifiers.reduce(
        (total, power) => total + power.difficultyReduction,
        0
    );
    const selectedPowerAutomaticSuccesses = selectedPowerModifiers.reduce(
        (total, power) => total + power.automaticSuccesses,
        0
    );
    const selectedPowerDamagePenaltyReduction = selectedPowerModifiers.reduce(
        (total, power) => total + power.damagePenaltyReduction,
        0
    );
    const attackDamageLevelBonuses = selectedPowerModifiers.reduce((totals, power) => {
        for (const [type, levels] of Object.entries(power.attackDamageLevels ?? {})) {
            totals[type] = (totals[type] ?? 0) + Math.max(0, Math.trunc(Number(levels) || 0));
        }
        return totals;
    }, {});
    advantageousSequenceSuccesses = (formData.useAdvantageousSequence === true || formData.useAdvantageousSequence === "true" || formData.useAdvantageousSequence === "1" || formData.useAdvantageousSequence === "on")
        ? availableAdvantageousSequenceSuccesses
        : 0;

    const difficultyChoice = String(formData.difficultyChoice ?? "");


    // Situational modifier validation.

    if (situationalRaw === "" || !Number.isInteger(situationalValue)) {
        ui.notifications.warn("Please enter a valid situational modifier.");
        return null;
    }

    if (situationalDifficultyRaw === "" || !Number.isInteger(situationalDifficultyValue) || Math.abs(situationalDifficultyValue) > 10) {
        ui.notifications.warn("Please enter a situational difficulty adjustment from -10 to 10.");
        return null;
    }

    let baseTargetDifficulty;
    let targetDifficulty;
    let appliedDifficultyReduction = 0;
    let uncappedDifficultyReduction = 0;
    try {
        baseTargetDifficulty = typeof difficultyResolver === "function"
            ? Number(difficultyResolver(formData))
            : !allowDifficultyEdit
                ? initialBaseDifficulty
                : Number(difficultyChoice);
        targetDifficulty = Number.isInteger(baseTargetDifficulty) &&
            baseTargetDifficulty >= difficultyFloor && baseTargetDifficulty <= difficultyCeiling
            ? (() => {
                const resolved = resolveFinalDifficulty(baseTargetDifficulty, formData, selectedPowerDifficultyReduction);
                appliedDifficultyReduction = resolved.appliedReduction;
                uncappedDifficultyReduction = resolved.uncappedReduction;
                return resolved.difficulty;
            })()
            : Number.NaN;
    } catch (error) {
        console.error("Beyond | Could not resolve roll difficulty:", error);
        targetDifficulty = Number.NaN;
    }


    // Validate all roll and resource values.

    if (
        !Number.isInteger(basePoolValue) ||
        basePoolValue < 0 ||
        basePoolValue > maxPool ||

        (isAbilityRoll && (
            !Number.isInteger(attributeValueValue) ||
            attributeValueValue < 0 ||
            attributeValueValue > maxPool
        )) ||

        !Number.isInteger(sheetBonusValue) ||
        !Number.isInteger(situationalDifficultyValue) ||
        !Number.isInteger(selectedPowerModifier) ||
        !Number.isInteger(selectedPowerDifficultyReduction) ||
        !Number.isInteger(selectedPowerAutomaticSuccesses) ||

        !Number.isInteger(spiritualitySpent) ||
        spiritualitySpent < 0 ||
        spiritualitySpent > spiritualityAvailable ||
        spiritualitySpent > spiritualitySpendingLimit ||

        !Number.isInteger(determinationDeclared) ||
        determinationDeclared < 0 ||
        determinationDeclared > determinationAvailable ||

        !Number.isInteger(targetDifficulty) ||
        targetDifficulty < difficultyFloor ||
        targetDifficulty > difficultyCeiling
    ) {
        console.error("Beyond | Invalid roll data:", {
            basePoolValue,
            attributeValueValue,
            sheetBonusValue,
            situationalValue,
            situationalDifficultyValue,
            spiritualitySpent,
            determinationDeclared,
            difficultyChoice,
            targetDifficulty,
            selectedAttributeKey
        });

        ui.notifications.warn("Invalid dice pool, resource spend or difficulty.");
        return null;
    }


    /* ============================================
       12. CALCULATE FINAL DICE POOL
    ============================================ */

    const dicePool = calculateTotal(
        basePoolValue,
        isAbilityRoll ? attributeValueValue : 0,
        sheetBonusValue,
        situationalValue,
        selectedPowerModifier,
        selectedAttributeKey,
        selectedPowerDamagePenaltyReduction
    );
    const finalConditionModifiers = getConditionRollModifiers(actor, {
        abilityKey:abilityKeyText,
        attributeKey:selectedAttributeKey ?? attributeKey,
        rollContext,
        targetActor,
        targetAdjacent,
        isLossOfControlRoll,
        isDeterminationRoll,
        isStabilityRoll,
        isSequenceRoll,
        disabledModifierIds:disabledAutomaticModifierIds
    });
    const automaticFailureReason = String(finalConditionModifiers.automaticFailure || getCurrentUntrainedAbilityRule(formData).automaticFailure || "");
    const mythicAttributeKey = isAbilityRoll ? selectedAttributeKey : attributeKey;
    const mythicAttributeScore = isAbilityRoll
        ? attributeValueValue
        : mythicAttributeKey
            ? ["physical", "social", "mental"]
                .map(category => actor?.system?.attributes?.[category]?.[String(mythicAttributeKey).split(".").at(-1)]?.value)
                .find(value => value !== undefined) ?? 0
            : 0;
    const rawMythicDiceData = mythicAttributeKey
        ? getMythicDiceForAttribute(actor, mythicAttributeKey, mythicAttributeScore)
        : {dice:0, explodingDice:0};
    const mythicDiceData = {
        dice:isAutomaticModifierEnabled("mythicalForm:dice") ? rawMythicDiceData.dice : 0,
        explodingDice:isAutomaticModifierEnabled("mythicalForm:overflow") ? rawMythicDiceData.explodingDice : 0
    };
    const mythicSequenceDice = isSequenceRoll && isAutomaticModifierEnabled("mythicalForm:sequence-dice")
        ? getMythicSequenceDice(actor)
        : 0;

    const finalLossControlRules = isLossOfControlRoll
        ? getLossOfControlRulesWithSanityReduction(actor, sanityPenaltyReductionAmount, isAutomaticModifierEnabled)
        : null;
    if (finalLossControlRules?.mandatoryFailure) {
        return {successes:0, mandatoryFailure:true};
    }


    // Re-check resources in case they changed while the dialog was open.

    const concealmentFailureThreshold = getConcealmentFailureThreshold();
    if (concealmentFailureThreshold > 0 && isAutomaticModifierEnabled("target:concealment")) {
        const visibilityRoll = new Roll("1d10");
        await visibilityRoll.evaluate();
        const visibilityResult = Number(visibilityRoll.dice?.[0]?.results?.[0]?.result) || 0;
        if (visibilityResult <= concealmentFailureThreshold) {
            await ChatMessage.create({
                speaker:ChatMessage.getSpeaker({actor}),
                content:`<div class="beyond-concealment-miss"><h3>Attack Misses Through Concealment</h3><p>${foundry.utils.escapeHTML(targetActor.name)} is concealed. The d10 concealment check rolled ${visibilityResult}, causing an automatic miss (failure range 1–${concealmentFailureThreshold}).</p></div>`
            });
            return {roll:visibilityRoll, successes:0, ones:0, concealmentFailure:true};
        }
    }

    const currentDetermination = Math.max(
        0,
        Math.min(
            Math.trunc(Number(actor?.system?.determination?.determination?.temp) || 0),
            getRollDeterminationSpendMaximum()
        )
    );

    if (
        spiritualityCost + spiritualitySpent > getUsableSpirituality(actor) ||
        spiritualitySpent > getSpiritualityInvestmentLimit(actor) ||
        spiritualitySpent > spiritualitySpendingLimit ||
        determinationDeclared > currentDetermination
    ) {
        ui.notifications.warn(
            "One or more resources changed while the roll dialog was open. Please roll again."
        );
        return null;
    }


    /* ============================================
       13. ROLL AND CREATE CHAT MESSAGE
    ============================================ */

    try {
        const regularDicePool = Math.max(0, dicePool - mythicDiceData.explodingDice);
        const rollFormula = [
            regularDicePool > 0 ? `${regularDicePool}d10` : "",
            mythicDiceData.explodingDice > 0 ? `${mythicDiceData.explodingDice}d10x` : ""
        ].filter(Boolean).join(" + ") || "0";
        const roll = new Roll(rollFormula);

        await roll.evaluate();


        // Calculate rolled successes and add declared Determination successes.

        const mythicExplodingTermIndex = mythicDiceData.explodingDice > 0
            ? (regularDicePool > 0 ? 1 : 0)
            : null;
        const result = evaluateSuccesses(roll, targetDifficulty, {mythicExplodingTermIndex});
        let mythicalAutomaticSuccesses = 0;
        if (isAutomaticModifierEnabled("mythicalForm:auto-success") && activeMythicSequence === 1) {
            mythicalAutomaticSuccesses = 1;
        } else if (isAutomaticModifierEnabled("mythicalForm:auto-success") && mythicRollScope === "authority" && activeMythicSequence === 0) {
            mythicalAutomaticSuccesses = Math.max(0, (dicePool * 2) - result.successes);
        } else if (isAutomaticModifierEnabled("mythicalForm:auto-success") && mythicRollScope === "concept" && activeMythicSequence === 0) {
            mythicalAutomaticSuccesses = Math.max(0, dicePool - result.successes);
        }
        const totalSuccesses = automaticFailureReason
            ? 0
            : Math.max(0, result.successes + determinationDeclared + mythicalAutomaticSuccesses +
                (isAutomaticModifierEnabled("effectMaker:successes") ? effectMakerBonusSuccesses : 0) +
                selectedPowerAutomaticSuccesses + advantageousSequenceSuccesses);

        let extendedRollProgress = null;
        if (extendedRollRequest && actor) {
            try {
                const storedHistory = actor.getFlag("Beyond", "extendedRollHistory");
                const latestHistory = Array.isArray(storedHistory)
                    ? storedHistory.filter(entry => entry && typeof entry === "object")
                    : [];
                let entry;
                if (extendedRollRequest.isNew) {
                    entry = {
                        id:extendedRollRequest.id,
                        name:extendedRollRequest.name,
                        target:extendedRollRequest.target,
                        successes:0,
                        createdAt:Date.now()
                    };
                    latestHistory.push(entry);
                } else {
                    entry = latestHistory.find(candidate => String(candidate?.id ?? "") === extendedRollRequest.id);
                    if (!entry && extendedRollRequest.createIfMissing) {
                        entry = {
                            id:extendedRollRequest.id,
                            name:extendedRollRequest.name,
                            target:extendedRollRequest.target,
                            successes:Math.trunc(Number(extendedRollRequest.successes) || 0),
                            createdAt:Date.now()
                        };
                        latestHistory.push(entry);
                    } else if (!entry) {
                        ui.notifications.warn("This extended roll was removed from history before the roll completed, so its progress was not saved.");
                    }
                }

                if (entry) {
                    entry.successes = Math.trunc(Number(entry.successes) || 0) + totalSuccesses;
                    entry.updatedAt = Date.now();
                    await actor.setFlag("Beyond", "extendedRollHistory", latestHistory);
                    extendedRollProgress = {
                        name:String(entry.name ?? extendedRollRequest.name ?? "Extended Roll"),
                        successes:entry.successes,
                        target:Number(entry.target ?? extendedRollRequest.target)
                    };
                }
            } catch (error) {
                console.error("Beyond | Could not save extended roll progress:", error);
                ui.notifications.error("The roll completed, but its extended roll progress could not be saved.");
            }
        }

        const integrityRecoverySources = new Map();
        for (const power of selectedPowerModifiers) {
            if (power.integrityRecovery?.enabled !== true) continue;
            integrityRecoverySources.set(String(power.id ?? power.name), power);
        }
        if (integrityRecoverySource?.integrityRecovery?.enabled === true) {
            integrityRecoverySources.set(String(integrityRecoverySource.id ?? integrityRecoverySource.name), integrityRecoverySource);
        }
        const integrityRecoveryResult = actor && integrityRecoverySources.size
            ? await applyConfiguredIntegrityRecovery(actor, [...integrityRecoverySources.values()], {
                targetActor,
                rollIndex:integrityRecoveryRollIndex
            })
            : null;

        if (typeof onRollResolved === "function") {
            try {
                onRollResolved({successes:totalSuccesses, difficulty:targetDifficulty});
            } catch (callbackError) {
                console.error("Beyond | Could not update state after resolving a roll:", callbackError);
            }
        }

        const escapedSuccessDescription = foundry.utils.escapeHTML(String(successDescription ?? "").trim());
        const escapedPowerDescription = foundry.utils.escapeHTML(String(powerDescription ?? "").trim());
        const powerEnhancementCards = Array.from(powerEnhancements ?? [])
            .map(enhancement => ({
                sequence:Number(enhancement?.sequence),
                description:String(enhancement?.description ?? "").trim()
            }))
            .filter(enhancement => Number.isInteger(enhancement.sequence) && enhancement.sequence >= 0 && enhancement.description)
            .sort((a, b) => b.sequence - a.sequence)
            .map(enhancement => `
                <details>
                    <summary>S.${foundry.utils.escapeHTML(String(enhancement.sequence))}</summary>
                    <p>${foundry.utils.escapeHTML(enhancement.description)}</p>
                </details>
            `)
            .join("");
        const extendedRollCompleted = Boolean(extendedRollProgress &&
            extendedRollProgress.successes >= extendedRollProgress.target);
        const showExtendedRollRemoval = extendedRollCompleted && allowExtendedRollCompletionRemoval && !extendedRollRecord;

        const formatModifier = value =>
            `${value < 0 ? "−" : "+"}${Math.abs(value)}`;


        const selectedAttributeLabel = submittedAttribute?.label ?? null;
        const stabilityPoolPenalty = getStabilityPoolPenalty(
            actor,
            isAbilityRoll ? selectedAttributeKey : attributeKey
        );
        const sequenceStabilityPoolPenalty = isSequenceRoll
            ? getSequenceStabilityPoolPenalty(actor)
            : 0;

        const displayBonusLabel = foundry.utils.escapeHTML(
            isAbilityRoll ? "Ability Bonus" : bonusLabel
        );

        const displayAttribute = selectedAttributeLabel
            ? foundry.utils.escapeHTML(selectedAttributeLabel)
            : null;


        /* ============================================
           CHAT POOL BREAKDOWN
        ============================================ */

        // Base Pool is displayed on its own row.
        // Ability rolls show the selected Attribute score separately.
        // Spirituality lowers difficulty; Determination adds successes, not dice.

        const poolBreakdown = `
            ${spiritualityCost > 0 ? `
                <div class="beyond-roll-breakdown-cost">
                    <div class="beyond-roll-stat">
                        <span>${foundry.utils.escapeHTML(fixedSpiritualityCostLabel)} Cost</span>
                        <strong>-${spiritualityCost} Spirituality</strong>
                    </div>
                </div>
            ` : ""}

            <div class="beyond-roll-breakdown-base">
                <div class="beyond-roll-stat">
                    <span>${foundry.utils.escapeHTML(baseLabel)}</span>
                    <strong>${basePoolValue}</strong>
                </div>
                ${isAbilityRoll ? `
                    <div class="beyond-roll-stat">
                        <span>${displayAttribute} Score</span>
                        <strong>${attributeValueValue}</strong>
                    </div>
                ` : ""}
            </div>

            <div class="beyond-roll-breakdown-modifiers ${isAbilityRoll ? "ability-roll-modifiers" : ""}">

                ${mythicDiceData.dice > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Mythic Dice</span>
                        <strong>+${mythicDiceData.dice}d</strong>
                    </div>
                ` : ""}

                ${mythicDiceData.explodingDice > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Mythic Overflow</span>
                        <strong>${mythicDiceData.explodingDice}d (explode on 10)</strong>
                    </div>
                ` : ""}

                ${mythicSequenceDice > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Sequence Dice</span>
                        <strong>+${mythicSequenceDice}d</strong>
                    </div>
                ` : ""}

                ${sanityPenaltyReductionAmount > 0 ? `
                    <div class="beyond-roll-stat beyond-roll-sanity-penalty-negated">
                        <span>Sanity Penalty</span>
                        <strong>−${sanityPenaltyReductionAmount} Effective Determination</strong>
                    </div>
                ` : ""}

                ${effectMakerBonusDice > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Effect Bonus Dice</span>
                        <strong>+${effectMakerBonusDice}d</strong>
                    </div>
                ` : ""}

                ${isAbilityRoll ? `
                    ${sheetBonusValue !== 0 ? `
                        <div class="beyond-roll-stat">
                            <span>Ability Bonus</span>
                            <strong>${formatModifier(sheetBonusValue)}</strong>
                        </div>
                    ` : ""}
                ` : `
                    ${sheetBonusValue !== 0 ? `
                        <div class="beyond-roll-stat">
                            <span>${displayBonusLabel}</span>
                            <strong>${formatModifier(sheetBonusValue)}</strong>
                        </div>
                    ` : ""}
                `}

                ${stabilityPoolPenalty ? `
                    <div class="beyond-roll-stat">
                        <span>Stability</span>
                        <strong>${formatModifier(stabilityPoolPenalty)}d</strong>
                    </div>
                ` : ""}

                ${sequenceStabilityPoolPenalty ? `
                    <div class="beyond-roll-stat">
                        <span>Stability (Sequence)</span>
                        <strong>${formatModifier(sequenceStabilityPoolPenalty)}d</strong>
                    </div>
                ` : ""}

                ${rollDifficultyPenalty ? `
                    <div class="beyond-roll-stat">
                        <span>${isSequenceRoll ? "Transgressions" : "Transgressions (Loss of Control)"}</span>
                        <strong>+${rollDifficultyPenalty} difficulty</strong>
                    </div>
                ` : ""}

                ${situationalDifficultyValue !== 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Situational Difficulty</span>
                        <strong>${formatModifier(situationalDifficultyValue)} difficulty</strong>
                    </div>
                ` : ""}

                ${appliedDifficultyReduction ? `
                    <div class="beyond-roll-stat">
                        <span>Total Difficulty Reduction</span>
                        <strong>-${appliedDifficultyReduction} difficulty</strong>
                    </div>
                ` : ""}

                ${effectMakerBonusDifficulty > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Effect Bonus</span>
                        <strong>Up to -${effectMakerBonusDifficulty} difficulty (included above)</strong>
                    </div>
                ` : ""}

                ${uncappedDifficultyReduction > MAXIMUM_TOTAL_DIFFICULTY_REDUCTION ? `
                    <div class="beyond-roll-stat">
                        <span>Reduction Limit</span>
                        <strong>Combined reductions capped at -${MAXIMUM_TOTAL_DIFFICULTY_REDUCTION}</strong>
                    </div>
                ` : ""}

                ${spiritualitySpent > 0 ? `
                    <div class="beyond-roll-stat">
                        <span>${investmentOnlySpirituality ? "Spirituality Invested" : "Spirituality Spent"}</span>
                        <strong>${investmentOnlySpirituality ? `${spiritualitySpent} toward target` : `-${spiritualitySpent} difficulty`}</strong>
                    </div>
                ` : ""}

                ${appliedSituationalValue !== 0 ? `
                    <div class="beyond-roll-stat">
                        <span>Situational</span>
                        <strong>${formatModifier(appliedSituationalValue)}</strong>
                    </div>
                ` : ""}

            </div>

            ${getWorldSetting("activeRollModifierDetails") && selectedPowerModifiers.length ? `
                <div class="beyond-roll-breakdown-powers">
                    ${selectedPowerModifiers.map(power => `
                        <div class="beyond-roll-stat">
                            <div class="beyond-roll-power-heading">
                                <span>${foundry.utils.escapeHTML(power.name)}</span>
                                ${power.applicabilityDescription ? `<small>Applies when: ${foundry.utils.escapeHTML(power.applicabilityDescription)}</small>` : ""}
                            </div>
                            <strong>${[
                                power.modifier !== 0 ? `${formatModifier(power.modifier)}d` : "",
                                power.difficultyReduction > 0 ? `-${power.difficultyReduction} difficulty` : power.difficultyReduction < 0 ? `+${Math.abs(power.difficultyReduction)} difficulty` : "",
                                power.automaticSuccesses > 0 ? `+${power.automaticSuccesses} success${power.automaticSuccesses === 1 ? "" : "es"}` : power.automaticSuccesses < 0 ? `-${Math.abs(power.automaticSuccesses)} success${power.automaticSuccesses === -1 ? "" : "es"}` : "",
                                power.damagePenaltyReduction > 0 ? `reduces wound penalty by ${power.damagePenaltyReduction} dice` : "",
                                ...Object.entries(power.attackDamageLevels ?? {}).filter(([, levels]) => levels > 0).map(([type, levels]) => `+${levels} ${DAMAGE_TYPE_LABELS[type] ?? type} damage level${levels === 1 ? "" : "s"}`)
                            ].filter(Boolean).join(" / ")}</strong>
                        </div>
                    `).join("")}
                </div>
            ` : ""}

            <div class="beyond-roll-breakdown-total">
                <div class="beyond-roll-stat total">
                    <span>Total Pool</span>
                    <strong>${dicePool}d10</strong>
                </div>
            </div>
        `;


        /* ============================================
           CHAT MESSAGE
        ============================================ */

        const messageData = {
            flavor: `
                <div class="beyond-roll-card">

                    <div class="beyond-roll-header">
                        <h2>${foundry.utils.escapeHTML(label)}</h2>

                        <span class="beyond-roll-difficulty-label">
                            DIFFICULTY ${targetDifficulty}
                        </span>
                    </div>

                    <div class="beyond-roll-pool-breakdown">
                        ${poolBreakdown}
                    </div>

                    <div class="beyond-roll-successes">
                        ${automaticFailureReason
                            ? `<span>RESULT</span><strong>Automatic Failure</strong><span>${escape(automaticFailureReason)}</span>`
                            : `<span>NET RESULT</span><strong>${totalSuccesses}</strong><span>${totalSuccesses < 0 ? "Negative successes" : "Successes"}</span>`}
                    </div>

                    ${extendedRollProgress ? `
                        <div class="beyond-roll-extended-result">
                            <strong>${foundry.utils.escapeHTML(extendedRollProgress.name)}</strong>
                            <span>${extendedRollProgress.successes}/${extendedRollProgress.target} Target Amount</span>
                        </div>
                    ` : ""}

                    ${showExtendedRollRemoval ? `
                        <div class="beyond-roll-extended-completion">
                            <span>Target reached</span>
                            <button type="button" data-remove-completed-extended-roll>Remove from History</button>
                        </div>
                    ` : ""}

                    ${escapedPowerDescription ? `
                        <details class="beyond-roll-power-description">
                            <summary>Ability Description</summary>
                            <p>${escapedPowerDescription}</p>
                        </details>
                    ` : ""}

                    ${powerEnhancementCards ? `
                        <details class="beyond-roll-power-enhancements">
                            <summary>Enhancements</summary>
                            <div class="beyond-roll-power-enhancement-list" aria-label="Higher Sequence Enhancements">
                                ${powerEnhancementCards}
                            </div>
                        </details>
                    ` : ""}

                    ${escapedSuccessDescription ? `
                        <div class="beyond-roll-success-description">
                            <strong>Each success:</strong>
                            <p>${escapedSuccessDescription}</p>
                        </div>
                    ` : ""}

                    <div class="beyond-roll-details">

                        <div>
                            <span>Regular Successes</span>
                            <strong>${result.regularSuccesses}</strong>
                        </div>

                        <div>
                            <span>Extra Successes from 10s</span>
                            <strong>+${result.tens}</strong>
                        </div>

                        ${result.mythicTens > 0 ? `
                            <div>
                                <span>Mythic 10s (exploded)</span>
                                <strong>${result.mythicTens}</strong>
                            </div>
                        ` : ""}

                        ${mythicalAutomaticSuccesses > 0 ? `
                            <div>
                                <span>Mythical Form Automatic Successes</span>
                                <strong>+${mythicalAutomaticSuccesses}</strong>
                            </div>
                        ` : ""}

                        ${effectMakerBonusSuccesses > 0 ? `
                            <div>
                                <span>Effect Bonus Successes</span>
                                <strong>+${effectMakerBonusSuccesses}</strong>
                            </div>
                        ` : ""}

                        ${selectedPowerAutomaticSuccesses !== 0 ? `
                            <div>
                                <span>Power / Advantage Success Modifier</span>
                                <strong>${selectedPowerAutomaticSuccesses > 0 ? `+${selectedPowerAutomaticSuccesses} automatic successes` : `-${Math.abs(selectedPowerAutomaticSuccesses)} successes`}</strong>
                            </div>
                        ` : ""}

                        ${advantageousSequenceSuccesses > 0 ? `
                            <div>
                                <span>Advantageous Sequences</span>
                                <strong>+${advantageousSequenceSuccesses} automatic successes</strong>
                            </div>
                        ` : ""}

                        ${integrityRecoveryResult?.message ? `
                            <div>
                                <span>Integrity Recovery</span>
                                <strong>${foundry.utils.escapeHTML(integrityRecoveryResult.message)}</strong>
                            </div>
                        ` : ""}

                        ${mythicRollScope !== "none" ? `
                            <div>
                                <span>Declared Roll Scope</span>
                                <strong>${mythicRollScope === "authority" ? "Pathway Authority" : "Concept"}</strong>
                            </div>
                        ` : ""}

                        <div>
                            <span>Cancelled by 1s</span>
                            <strong>−${result.cancelledSuccesses}</strong>
                        </div>

                        ${determinationDeclared > 0 ? `
                            <div>
                                <span>Determination Declared</span>
                                <strong>+${determinationDeclared} success${determinationDeclared === 1 ? "" : "es"}</strong>
                            </div>
                        ` : ""}

                    </div>

                </div>
            `,
            ...(showExtendedRollRemoval ? {
                flags:{
                    Beyond:{
                        extendedRoll:{
                            actorUuid:actor?.uuid,
                            entryId:extendedRollRequest?.id,
                            completed:true
                        }
                    }
                }
            } : {})
        };

        if (actor) {
            messageData.speaker = ChatMessage.getSpeaker({actor});
        }


        /* ============================================
           POST ROLL TO CHAT
        ============================================ */

        if (!silentRoll) {
            console.log("Beyond | Creating roll chat message");
            await roll.toMessage(messageData);
            console.log("Beyond | Roll message created successfully");
        }

        if (actor && (reposeDeterminationBonusActive || reposeSkillBonusActive)) {
            try {
                if (reposeDeterminationBonusActive) await actor.unsetFlag("Beyond", ACTOR_FLAG_KEYS.shortRestDeterminationPending);
                if (reposeSkillBonusActive) await actor.unsetFlag("Beyond", ACTOR_FLAG_KEYS.reposeSkillBonusPending);
            } catch (flagError) {
                console.warn("Beyond | Could not clear a used rest benefit:", flagError);
            }
        }

        if (actor && (effectMakerBonusDice > 0 || effectMakerBonusDifficulty > 0 || effectMakerBonusSuccesses > 0)) {
            try {
                await clearUsedEffectMakerBonuses(actor, pendingEffectMakerBonus);
            } catch (flagError) {
                console.warn("Beyond | Could not clear a used Effect Maker bonus:", flagError);
            }
        }


        /* ============================================
           14. SPEND RESOURCES AFTER POSTING
        ============================================ */

        const totalSpiritualityCost = spiritualityCost + spiritualitySpent;
        if (actor && (totalSpiritualityCost > 0 || determinationDeclared > 0)) {
            // Read the latest values again to avoid overwriting a change
            // made while the roll was being posted.
            const latestSpirituality = Math.max(
                0,
                Math.trunc(Number(actor.system.pathway?.spirituality?.value) || 0)
            );

            const latestDetermination = Math.max(
                0,
                Math.trunc(Number(actor.system.determination?.determination?.temp) || 0)
            );

            if (
                totalSpiritualityCost > getUsableSpirituality(actor) ||
                spiritualitySpent > getSpiritualityInvestmentLimit(actor) ||
                determinationDeclared > latestDetermination
            ) {
                console.error("Beyond | Roll posted, but resources changed before spending.");
                ui.notifications.warn(
                    "The roll was posted, but the selected resources could not be deducted because their values changed."
                );
            } else {
                const resourceUpdate = {};

                if (totalSpiritualityCost > 0) {
                    resourceUpdate["system.pathway.spirituality.value"] =
                        latestSpirituality - totalSpiritualityCost;
                }

                if (determinationDeclared > 0) {
                    resourceUpdate["system.determination.determination.temp"] =
                        latestDetermination - determinationDeclared;
                }

                try {
                    await actor.update(resourceUpdate);
                    if (totalSpiritualityCost > 0) {
                        try {
                            await recordMythicalFormSpiritualitySpend(actor, totalSpiritualityCost);
                        } catch (flagError) {
                            console.warn("Beyond | The Mythical Form Spirituality lock could not be updated:", flagError);
                            ui.notifications.warn("Spirituality was spent, but the form's Long Rest recovery lock could not be updated.");
                        }
                    }
                } catch (resourceError) {
                    console.error(
                        "Beyond | Roll posted, but resource spending could not be saved:",
                        resourceError
                    );

                    ui.notifications.warn(
                        "The roll was posted, but resource spending could not be saved."
                    );
                }
            }
        }


        /* ============================================
           15. RETURN RESULTS
        ============================================ */

        if (assistDice && actor?.unsetFlag) await actor.unsetFlag("Beyond", "combatAssistPending");
        if (aimDice && actor?.unsetFlag) await actor.unsetFlag("Beyond", "combatAimPending");
        if (readIntentionsDice && actor?.unsetFlag) await actor.unsetFlag("Beyond", "combatReadIntentions");
        if (attackRollType === "attack" && actor?.unsetFlag && actor.getFlag?.("Beyond", "combatHidden")) {
            await actor.unsetFlag("Beyond", "combatHidden");
        }

        return {
            roll,
            basePool: basePoolValue,
            ability: abilityValueValue,
            attribute: attributeValueValue,
            selectedAttribute: selectedAttributeKey,
            sheetBonus: sheetBonusValue,
            situational: appliedSituationalValue,
            situationalDifficulty:situationalDifficultyValue,
            spiritualitySpent,
            spiritualityCost,
            determinationDeclared,
            extendedRollProgress,
            pool: dicePool,
            mythicDice:mythicDiceData.dice,
            mythicExplodingDice:mythicDiceData.explodingDice,
            sequenceDice:mythicSequenceDice,
            effectMakerBonusDice,
            effectMakerBonusDifficulty,
            effectMakerBonusSuccesses,
            selectedPowerAutomaticSuccesses,
            attackDamageLevelBonuses,
            advantageousSequenceSuccesses,
            mythicalAutomaticSuccesses,
            mythicRollScope,
            mythicProficiencyReduction,
            difficulty: targetDifficulty,
            stabilityPoolPenalty,
            sequenceStabilityPoolPenalty,
            rollDifficultyPenalty,
            sanityPenaltyReduction:sanityPenaltyReductionAmount,
            sanityPenaltyReductionSource:sanityPenaltyReductionSource?.name ?? null,
            reposeSkillBonus:reposeSkillBonusActive ? 1 : 0,
            reposeDeterminationBonus:reposeDeterminationBonusActive ? 1 : 0,
            reposeTraining:trainingIsActive,
            untrained: showUntrained,
            ...result,
            successes: totalSuccesses
        };

    } catch (error) {
        console.error("Beyond | Dice rolling failed:", error);

        ui.notifications.error(
            "Dice roll failed. Check the browser console for details."
        );

        return null;
    }
}
