import {
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion
} from "../models/beyonderPower.js";
import {getActiveNewResourceTiedModifiers} from "./resourceModifiers.js";
import {getApplicableAdvantageRollModifiers} from "../models/advantage.js";

/** Collect the optional Power, Advantage and Disadvantage modifiers for a roll. */
export function getActorRollModifiers(actor, abilityKey = null, attributeKey = null, rollType = null) {
    const sequence = actor?.system?.pathway?.sequence?.number;
    const powers = Array.from(actor?.items ?? [])
        .filter(item => item.type === "BeyonderPower")
        .map(item => {
            const ability = getBeyonderPowerAbilityModifiers(item.system, sequence)
                .find(modifier => modifier.key === abilityKey);
            const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, sequence)
                .filter(modifier => modifier.key === attributeKey);
            const version = getEffectiveBeyonderPowerVersion(item.system, sequence);
            const attackSetting = rollType ? version.attackModifiers?.[rollType] : null;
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
                attackModifier:attackSetting?.modifier ?? 0,
                attackDifficultyReduction:attackSetting?.difficultyReduction ?? 0,
                attackAutomaticSuccesses:attackSetting?.automaticSuccesses ?? 0,
                attackActiveByDefault:attackSetting?.activeByDefault === true,
                attackDescription:attackSetting?.description ?? "",
                integrityRecovery:version.integrityRecovery
            };
        })
        .filter(item => item.abilityModifier || item.abilityDifficultyReduction || item.abilityAutomaticSuccesses ||
            item.attributeModifiers.some(modifier => modifier.modifier || modifier.difficultyReduction || modifier.automaticSuccesses || modifier.doubleDice) ||
            item.attackModifier || item.attackDifficultyReduction || item.attackAutomaticSuccesses);

    powers.push(...getApplicableAdvantageRollModifiers(actor?.items, {abilityKey, attributeKey, rollType}));
    return powers;
}

/** Return resource-gated roll modifiers whose resource is currently above its threshold. */
export function getActorTiedResourceRollModifiers(actor, abilityKey = null, attributeKey = null, rollContext = null) {
    const rollType = rollContext === "meleeAttack" || rollContext === "rangedAttack"
        ? "attack"
        : rollContext === "weaponDamage" ? "damage" : null;
    if (!abilityKey && !attributeKey && !rollType) return [];
    const modifiers = [];

    for (const {item, resource, tied, index} of getActiveNewResourceTiedModifiers(actor)) {
        const id = String(item.id) + ":new-resource-tied:" + index;
        const name = item.name + " · " + resource.name + " · Tied " + (index + 1);
        const appliesWhen = tied.description || (resource.name + " is above " + tied.threshold + ".");
        const modifier = {
            id,
            name,
            sourceCategory:"power",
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
            attackDescription:""
        };

        if (tied.modifierType === "abilities" && abilityKey === tied.abilityKey) {
            modifier.abilityModifier = tied.modifier;
            modifier.abilityDifficultyReduction = tied.difficultyReduction;
            modifier.abilityAutomaticSuccesses = tied.automaticSuccesses;
            modifier.abilityActiveByDefault = true;
            modifier.abilityDescription = appliesWhen;
        } else if (tied.modifierType === "attributes" && (!attributeKey || attributeKey === tied.attributeKey)) {
            const attribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === tied.attributeKey);
            modifier.attributeModifiers.push({
                key:tied.attributeKey,
                category:attribute?.category ?? "",
                label:attribute?.label ?? tied.attributeKey,
                activeByDefault:true,
                modifier:tied.modifier,
                difficultyReduction:tied.difficultyReduction,
                automaticSuccesses:tied.automaticSuccesses,
                doubleDice:tied.doubleDice,
                description:appliesWhen
            });
        } else if (tied.modifierType === "integrityRecovery") {
            modifier.integrityRecovery = tied.integrityRecovery;
            modifier.allowStandaloneIntegrityRecovery = true;
            modifier.modifierActiveByDefault = true;
        } else if (tied.modifierType === "attackModifiers" && rollType) {
            const setting = tied.attackModifiers?.[rollType];
            modifier.attackModifier = Number(setting?.modifier) || 0;
            modifier.attackDifficultyReduction = Number(setting?.difficultyReduction) || 0;
            modifier.attackAutomaticSuccesses = Number(setting?.automaticSuccesses) || 0;
            modifier.attackActiveByDefault = true;
            modifier.attackDescription = String(setting?.description || appliesWhen);
        }

        if (modifier.abilityModifier || modifier.abilityDifficultyReduction || modifier.abilityAutomaticSuccesses ||
            modifier.attributeModifiers.some(entry => entry.modifier || entry.difficultyReduction || entry.automaticSuccesses || entry.doubleDice) ||
            modifier.attackModifier || modifier.attackDifficultyReduction || modifier.attackAutomaticSuccesses ||
            modifier.integrityRecovery?.enabled) {
            modifiers.push(modifier);
        }
    }
    return modifiers;
}
