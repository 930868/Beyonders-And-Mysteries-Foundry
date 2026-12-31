import {rollD10Pool} from "../../../rolls/roll.js";
import {
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion
} from "../../../models/beyonderPower.js";
import {getApplicableAdvantageRollModifiers} from "../../../models/advantage.js";
import {getConditionActionBlockReason, getIntegrityPenalty, isConditionIgnored} from "../progression/progressionRules.js";
import {resetCombatTurnStatusForCombat} from "./combatTurnStatus.js";
import {ACTOR_FLAG_KEYS} from "../actorStateKeys.js";

const SUPPORTED_ACTOR_TYPES = new Set(["Beyonder", "Antagonist"]);
const INITIATIVE_ABILITY_KEY = "talents.Initiative";
const INITIATIVE_ATTRIBUTE_KEY = "dexterity";

function getInitiativeModifiers(actor) {
    const currentSequence = actor.system.pathway?.sequence?.number;
    const abilityKey = INITIATIVE_ABILITY_KEY;
    const attributeKey = INITIATIVE_ATTRIBUTE_KEY;

    const powerModifiers = Array.from(actor.items ?? [])
        .filter(item => item.type === "BeyonderPower")
        .map(power => {
            const effectiveVersion = getEffectiveBeyonderPowerVersion(power.system, currentSequence);
            const abilitySetting = getBeyonderPowerAbilityModifiers(power.system, currentSequence)
                .find(ability => ability.key === abilityKey);
            const attributeModifiers = getBeyonderPowerAttributeModifiers(power.system, currentSequence);

            return {
                id:power.id,
                name:power.name,
                sourceCategory:"power",
                abilityModifier:abilitySetting?.modifier ?? 0,
                abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                abilityDescription:abilitySetting?.description ?? "",
                abilityCategoryChange:effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === abilityKey) ?? null,
                attributeModifiers,
                integrityRecovery:effectiveVersion.integrityRecovery,
                versionSequence:effectiveVersion.sequence
            };
        })
        .filter(power =>
            power.abilityModifier !== 0 ||
            power.abilityDifficultyReduction !== 0 ||
            power.abilityAutomaticSuccesses !== 0 ||
            power.abilityCategoryChange ||
            power.attributeModifiers.some(attribute =>
                attribute.key === attributeKey && (attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice)
            )
        );

    powerModifiers.push(...getApplicableAdvantageRollModifiers(actor.items, {
        abilityKey,
        attributeKey
    }));

    return powerModifiers;
}

async function rollBeyonderInitiative(combat, combatant) {
    const actor = combatant.actor;
    const actionBlock = getConditionActionBlockReason(actor, "initiative");
    if (actionBlock) {
        ui.notifications.info(`${actor.name} cannot roll Initiative: ${actionBlock}`);
        return;
    }
    if (actor.system?.conditions?.mental?.apathetic === true && !isConditionIgnored(actor, "mental.apathetic")) {
        ui.notifications.info(`${actor.name} is Apathetic and takes no initiative.`);
        return;
    }
    const dexterity = actor.system.attributes?.physical?.dexterity;
    const initiative = actor.system.abilities?.talents?.Initiative;

    if (!dexterity || !initiative) {
        ui.notifications.warn(`${actor.name} is missing Dexterity or Initiative data.`);
        return;
    }

    const conditionPenalty = getIntegrityPenalty(actor);
    const abilityBonus = Math.trunc(Number(initiative.bonus) || 0);
    const sheetBonus = abilityBonus + conditionPenalty;
    const result = await rollD10Pool({
        basePool:Math.max(0, Math.trunc(Number(initiative.value) || 0)),
        abilityValue:Math.max(0, Math.trunc(Number(initiative.value) || 0)),
        sheetBonus,
        difficulty:6,
        baseLabel:"Initiative",
        bonusLabel:"Initiative Modifier",
        label:"Initiative",
        actor,
        maxPool:100,
        minDifficulty:3,
        maxDifficulty:10,
        allowDifficultyEdit:false,
        abilityKey:INITIATIVE_ABILITY_KEY,
        attributeSelector:{
            selected:INITIATIVE_ATTRIBUTE_KEY,
            options:[{
                value:INITIATIVE_ATTRIBUTE_KEY,
                label:"Dexterity",
                attributeValue:Math.max(0, Math.trunc(Number(dexterity.value) || 0)),
                sheetBonus
            }]
        },
        relevantPowers:getInitiativeModifiers(actor)
    });

    if (!result) return;

    const successes = Math.trunc(Number(result.successes) || 0);
    try {
        await combat.setInitiative(combatant.id, successes);
        ui.notifications.info(`${actor.name} rolled ${successes} initiative success${successes === 1 ? "" : "es"}.`);
    } catch (error) {
        console.error("Beyond | Could not set combatant initiative", error);
        ui.notifications.error(`The Initiative roll for ${actor.name} completed, but Foundry could not update the combat tracker.`);
    }
}

export class BeyondCombat extends foundry.documents.Combat {
    _sortCombatants(a, b) {
        const aInitiative = Number(a.initiative);
        const bInitiative = Number(b.initiative);
        const aHasInitiative = a.initiative !== null && a.initiative !== undefined && Number.isFinite(aInitiative);
        const bHasInitiative = b.initiative !== null && b.initiative !== undefined && Number.isFinite(bInitiative);
        if (aHasInitiative !== bHasInitiative) return aHasInitiative ? -1 : 1;
        if (!aHasInitiative) return super._sortCombatants(a, b);
        if (aHasInitiative && aInitiative !== bInitiative) return bInitiative - aInitiative;

        const aDexterity = Number(a.actor?.system?.attributes?.physical?.dexterity?.value) || 0;
        const bDexterity = Number(b.actor?.system?.attributes?.physical?.dexterity?.value) || 0;
        if (aDexterity !== bDexterity) return bDexterity - aDexterity;

        const aCoinFlip = Number(a.getFlag("Beyond", ACTOR_FLAG_KEYS.initiativeTieBreak));
        const bCoinFlip = Number(b.getFlag("Beyond", ACTOR_FLAG_KEYS.initiativeTieBreak));
        if (Number.isFinite(aCoinFlip) && Number.isFinite(bCoinFlip) && aCoinFlip !== bCoinFlip) {
            return bCoinFlip - aCoinFlip;
        }
        return super._sortCombatants(a, b);
    }

    async _onStartRound(context) {
        await super._onStartRound(context);
        await resetCombatTurnStatusForCombat(this);
    }

    async rollInitiative(ids, options = {}) {
        const combatantIds = Array.isArray(ids) ? ids : [ids];
        const beyonderIds = [];
        const otherIds = [];

        for (const id of combatantIds) {
            const combatant = this.combatants.get(id);
            if (SUPPORTED_ACTOR_TYPES.has(combatant?.actor?.type)) beyonderIds.push(id);
            else otherIds.push(id);
        }

        if (otherIds.length) await super.rollInitiative(otherIds, options);

        for (const id of beyonderIds) {
            const combatant = this.combatants.get(id);
            if (combatant) await rollBeyonderInitiative(this, combatant);
        }

        return this;
    }
}
