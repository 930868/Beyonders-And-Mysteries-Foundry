import {
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion
} from "../models/beyonderPower.js";
import {getApplicableAdvantageRollModifiers} from "../models/advantage.js";

/** Collect the optional Power, Advantage and Disadvantage modifiers for a roll. */
export function getActorRollModifiers(actor, abilityKey = null, attributeKey = null) {
    const sequence = actor?.system?.pathway?.sequence?.number;
    const powers = Array.from(actor?.items ?? [])
        .filter(item => item.type === "BeyonderPower")
        .map(item => {
            const ability = getBeyonderPowerAbilityModifiers(item.system, sequence)
                .find(modifier => modifier.key === abilityKey);
            const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, sequence)
                .filter(modifier => modifier.key === attributeKey);
            const version = getEffectiveBeyonderPowerVersion(item.system, sequence);
            return {
                id:item.id,
                name:item.name,
                sourceCategory:"power",
                abilityModifier:ability?.modifier ?? 0,
                abilityDifficultyReduction:ability?.difficultyReduction ?? 0,
                abilityAutomaticSuccesses:ability?.automaticSuccesses ?? 0,
                abilityActiveByDefault:ability?.activeByDefault === true,
                abilityDescription:ability?.description ?? "",
                attributeModifiers,
                integrityRecovery:version.integrityRecovery
            };
        })
        .filter(item => item.abilityModifier || item.abilityDifficultyReduction || item.abilityAutomaticSuccesses ||
            item.attributeModifiers.some(modifier => modifier.modifier || modifier.difficultyReduction || modifier.automaticSuccesses || modifier.doubleDice));

    powers.push(...getApplicableAdvantageRollModifiers(actor?.items, {abilityKey, attributeKey}));
    return powers;
}
