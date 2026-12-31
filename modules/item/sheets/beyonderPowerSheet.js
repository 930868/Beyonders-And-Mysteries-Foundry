import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS,
    ATTRIBUTE_CAP_TARGET_OPTIONS,
    changeAttributeCapIncreases,
    isValidAttributeModifierTarget,
    BEYONDER_POWER_BASE_POOL_TYPES,
    BEYONDER_MODIFIER_TYPES,
    NEW_RESOURCE_TIED_MODIFIER_TYPES,
    DAMAGE_TYPE_OPTIONS,
    DAMAGE_IMMUNITY_EFFECTS,
    getEffectiveBeyonderPowerVersion,
    normalizeBeyonderPowerTags,
    createDefaultAttackModifiers,
    createDefaultAttackModifierVariation,
    normalizeAttackModifiers,
    createDefaultRollModifierSettings,
    createDefaultTargetedRollModifierSettings,
    normalizeRollModifierSettings,
    normalizeTargetedRollModifierSettings,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    createDefaultUnspecifiedRollModifier,
    normalizeUnspecifiedRollModifier,
    createDefaultSanityPenaltyReduction,
    normalizeSanityPenaltyReduction,
    createDefaultOnTheBrinkModifier,
    normalizeOnTheBrinkModifier,
    createDefaultDamagePenaltyReduction,
    normalizeDamagePenaltyReduction,
    createDefaultMovementSpeedIncrease,
    createDefaultTiedItem,
    normalizeMovementSpeedIncrease,
    normalizeTiedItem,
    normalizeIntegrityRecovery,
    createDefaultIntegrityRecoveryEntry,
    createDefaultAbilityModifiers,
    createDefaultAttributeModifiers,
    createDefaultDamageImmunities,
    createDefaultDamageLevelConversions,
    createDefaultNewResourceTiedModifier,
    createDefaultPowerToggle,
    normalizePowerToggles,
    normalizeDamageImmunities,
    normalizeDamageLevelConversions,
    normalizeAbilityCategoryChanges,
    normalizeIgnoreConditions,
    normalizeAttributeCapIncreases,
    createDefaultNewResource,
    createDefaultAdditionalResource,
    normalizeNewResource,
    getNewResourceForUpgrade,
    getPowerTogglesForUpgrade
} from "../../models/beyonderPower.js";
import {captureSheetViewState, preserveSheetViewState} from "../../sheets/sheetViewState.js";
import {
    ABILITY_GROUPS,
    ATTRIBUTE_GROUPS,
    buildModifierGroups,
    makeModifierSectionContext,
    makeAvailableModifierOptions,
    buildDamageImmunityOptions,
    changeDamageImmunityRules,
    buildDamageLevelConversionOptions,
    changeDamageLevelConversionEntries,
    buildAbilityCategoryChangeOptions,
    changeAbilityCategoryEntries,
    changeIgnoreConditionEntries,
    setIgnoreConditionLevel,
    buildIgnoreConditionOptions as buildIgnoreConditionContext,
    makeNewResourceContext,
    makeAttackModifierTrackContext,
    makePowerToggleContext,
    makeIntegrityRecoveryContext,
    makeAttributeCapIncreaseContext,
    makeTiedItemContext,
    bindModifierTypeSearch,
    cloneSheetData as cloneData
} from "../modifierSheetHelpers.js";
import {promptTiedItemConfiguration} from "../tiedItemDialog.js";
import {refreshExistingTiedItem, syncConditionalTiedItems} from "../../actor/features/inventory/tiedItems.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ItemSheetV2} = foundry.applications.sheets;

function normalizeSpecialRollSettings(modifierKey, source) {
    if (modifierKey === "ritualisticMagicRollModifier") return normalizeTargetedRollModifierSettings(source, RITUALISTIC_MAGIC_ROLL_TARGETS);
    if (modifierKey === "divinationRollModifier") return normalizeTargetedRollModifierSettings(source, DIVINATION_ROLL_TARGETS);
    return normalizeRollModifierSettings(source);
}

function createDefaultSpecialRollSettings(modifierKey) {
    return ["ritualisticMagicRollModifier", "divinationRollModifier"].includes(modifierKey)
        ? createDefaultTargetedRollModifierSettings()
        : createDefaultRollModifierSettings();
}

function isSpecialRollModifierKey(modifierKey) {
    return Object.hasOwn({
        lossOfControlRollModifier:1,
        stabilityRollModifier:1,
        determinationRollModifier:1,
        sequenceRollModifier:1,
        ritualisticMagicRollModifier:1,
        divinationRollModifier:1
    }, modifierKey);
}

function getSpecialRollTargetChoices(modifierKey) {
    return modifierKey === "ritualisticMagicRollModifier"
        ? RITUALISTIC_MAGIC_ROLL_TARGETS
        : modifierKey === "divinationRollModifier" ? DIVINATION_ROLL_TARGETS : null;
}

function migrateBaseSettings(system) {
    const settings = createDefaultAbilityModifiers();
    const all = system.abilityModifiers?.all;
    if (all) settings.all = {
        enabled:all.enabled === true,
        activeByDefault:all.activeByDefault === true,
        modifier:Number(all.modifier) || 0,
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(all.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(all.automaticSuccesses) || 0))),
        doubleDice:all.doubleDice === true,
        description:String(all.description ?? ""),
        variations:Array.from(all.variations ?? [])
    };

    for (const option of BEYONDER_POWER_ABILITY_OPTIONS) {
        const existing = system.abilityModifiers?.[option.fieldKey];
        settings[option.fieldKey] = {
            enabled:existing?.enabled === true,
            activeByDefault:existing?.activeByDefault === true,
            modifier:Number(existing?.modifier) || 0,
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(existing?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(existing?.automaticSuccesses) || 0))),
            doubleDice:existing?.doubleDice === true,
            description:String(existing?.description ?? ""),
            variations:Array.from(existing?.variations ?? [])
        };
    }

    if (system.abilityModifiersConfigured !== true) {
        const legacyAbilities = new Set(system.relevantAbilities ?? []);
        for (const option of BEYONDER_POWER_ABILITY_OPTIONS) {
            if (!legacyAbilities.has(option.value)) continue;
            settings[option.fieldKey] = {
                enabled:true,
                activeByDefault:false,
                modifier:Number(system.rollModifier) || 0,
                difficultyReduction:0,
                automaticSuccesses:0,
                doubleDice:false,
                description:""
            };
        }
    }

    return settings;
}

function migrateBaseAttributeSettings(system) {
    const settings = createDefaultAttributeModifiers();
    const all = system.attributeModifiers?.all;
    if (all) settings.all = {
        enabled:all.enabled === true,
        activeByDefault:all.activeByDefault === true,
        modifier:Number(all.modifier) || 0,
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(all.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(all.automaticSuccesses) || 0))),
        doubleDice:all.doubleDice === true,
        description:String(all.description ?? ""),
        variations:Array.from(all.variations ?? [])
    };

    for (const option of ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS) {
        const existing = system.attributeModifiers?.[option.value];
        settings[option.value] = {
            enabled:existing?.enabled === true,
            activeByDefault:existing?.activeByDefault === true,
            modifier:Number(existing?.modifier) || 0,
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(existing?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(existing?.automaticSuccesses) || 0))),
            doubleDice:existing?.doubleDice === true,
            description:String(existing?.description ?? ""),
            variations:Array.from(existing?.variations ?? [])
        };
    }

    for (const option of BEYONDER_POWER_ATTRIBUTE_OPTIONS) {
        const existing = system.attributeModifiers?.[option.fieldKey];
        settings[option.fieldKey] = {
            enabled:existing?.enabled === true,
            activeByDefault:existing?.activeByDefault === true,
            modifier:Number(existing?.modifier) || 0,
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(existing?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(existing?.automaticSuccesses) || 0))),
            doubleDice:existing?.doubleDice === true,
            description:String(existing?.description ?? ""),
            variations:Array.from(existing?.variations ?? [])
        };
    }

    return settings;
}

function getPowerModifierTypes(system, upgrade = null, resolvedVersion = null) {
    const source = upgrade ?? system;
    const configured = source?.modifierTypesConfigured === true;
    const effectiveVersion = resolvedVersion ?? getEffectiveBeyonderPowerVersion(system, Number(upgrade?.sequence ?? system?.sequence));
    const types = new Set(Array.from(source?.modifierTypes ?? []));
    for (const [type, property] of [
        ["lossOfControlRoll", "lossOfControlRollModifier"],
        ["stabilityRoll", "stabilityRollModifier"],
        ["determinationRoll", "determinationRollModifier"],
        ["sequenceRoll", "sequenceRollModifier"],
        ["ritualisticMagicRoll", "ritualisticMagicRollModifier"],
        ["divinationRoll", "divinationRollModifier"]
    ]) {
        const setting = normalizeSpecialRollSettings(property, source?.[property]);
        if (setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.activeByDefault || setting.description ||
            setting.variations.some(variation => variation.modifier || variation.difficultyReduction || variation.automaticSuccesses || variation.activeByDefault || variation.description)) types.add(type);
    }
    const reduceSanityPenalty = effectiveVersion.reduceSanityPenalty;
    if (reduceSanityPenalty) types.add("reduceSanityPenalty");
    else if (configured) types.delete("reduceSanityPenalty");
    const digestionTargetReduction = effectiveVersion.digestionTargetReduction;
    if (digestionTargetReduction > 0) {
        types.add("reduceDigestionTarget");
    }
    if (Number(effectiveVersion.mentalDamageBuffer) > 0) types.add("mentalDamageBuffer");
    const movementSpeedIncrease = normalizeMovementSpeedIncrease(effectiveVersion.movementSpeedIncrease);
    if (movementSpeedIncrease.flat > 0 || movementSpeedIncrease.percent > 0) {
        types.add("movementSpeedIncrease");
    }
    if (effectiveVersion.tiedItemConfigured === true || String(effectiveVersion.tiedItem?.name ?? "").trim()) types.add("tiedItem");
    if (configured) {
        const unspecifiedRoll = normalizeUnspecifiedRollModifier(source?.unspecifiedRoll);
        if (unspecifiedRoll.modifier || unspecifiedRoll.difficultyReduction || unspecifiedRoll.automaticSuccesses || unspecifiedRoll.description ||
            unspecifiedRoll.additionalRules.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses || rule.description)) types.add("unspecifiedRoll");
        if (normalizeIgnoreConditions(source?.ignoreConditions).length) types.add("ignoreConditions");
        if (normalizeAttributeCapIncreases(effectiveVersion.attributeCapIncreases).length) types.add("increaseAttributeCap");
        const brinkModifier = normalizeOnTheBrinkModifier(source?.onTheBrinkModifier);
        if (brinkModifier.extraDice || brinkModifier.difficultyReduction || brinkModifier.automaticSuccesses) types.add("onTheBrink");
        if (normalizePowerToggles(effectiveVersion.toggles).length) types.add("toggle");
        return types;
    }

    const abilitySettings = source?.abilityModifiers ?? (upgrade ? {} : system?.abilityModifiers);
    const attributeSettings = source?.attributeModifiers ?? (upgrade ? {} : system?.attributeModifiers);
    const hasAbilities = Object.values(abilitySettings ?? {}).some(setting => setting?.enabled === true) ||
        (!upgrade && (system?.relevantAbilities ?? []).length > 0 && Number(system?.rollModifier) !== 0);
    if (hasAbilities) types.add("abilities");
    if (Object.values(attributeSettings ?? {}).some(setting => setting?.enabled === true)) types.add("attributes");
    const attackModifiers = normalizeAttackModifiers(source?.attackModifiers ?? system?.attackModifiers);
    if (source?.attackModifiersConfigured === true || Object.values(attackModifiers).some(setting =>
        setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.description ||
        setting.variations.some(variation => variation.modifier || variation.difficultyReduction || variation.automaticSuccesses || variation.description)
    )) types.add("attackModifiers");
    const unspecifiedRoll = normalizeUnspecifiedRollModifier(source?.unspecifiedRoll);
    if (source?.unspecifiedRollConfigured === true || unspecifiedRoll.modifier || unspecifiedRoll.difficultyReduction || unspecifiedRoll.automaticSuccesses || unspecifiedRoll.description ||
        unspecifiedRoll.additionalRules.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses || rule.description)) types.add("unspecifiedRoll");
    const damagePenaltyReduction = normalizeDamagePenaltyReduction(upgrade
        ? effectiveVersion.damagePenaltyReduction
        : source?.damagePenaltyReduction ?? system?.damagePenaltyReduction);
    if (source?.damagePenaltyReductionConfigured === true || damagePenaltyReduction.amount > 0 || damagePenaltyReduction.description) types.add("reduceDamagePenalty");
    const integrityRecovery = source?.integrityRecovery ?? (upgrade ? {} : system?.integrityRecovery);
    if (integrityRecovery?.enabled === true) types.add("integrityRecovery");
    const damageImmunities = normalizeDamageImmunities(source?.damageImmunities ?? system?.damageImmunities);
    if (Object.values(damageImmunities).some(entry => entry.rules.length > 0)) types.add("damageImmunities");
    if (Object.values(normalizeDamageLevelConversions(source?.damageLevelConversions ?? system?.damageLevelConversions)).some(rules => rules.length)) types.add("damageLevelConversion");
    if (normalizeAbilityCategoryChanges(source?.abilityCategoryChanges ?? system?.abilityCategoryChanges).length) types.add("changeAbilityCategory");
    if (normalizeIgnoreConditions(source?.ignoreConditions).length) types.add("ignoreConditions");
    if (normalizeAttributeCapIncreases(upgrade ? effectiveVersion.attributeCapIncreases : source?.attributeCapIncreases).length) types.add("increaseAttributeCap");
    const brinkModifier = normalizeOnTheBrinkModifier(source?.onTheBrinkModifier);
    if (brinkModifier.extraDice || brinkModifier.difficultyReduction || brinkModifier.automaticSuccesses) types.add("onTheBrink");
    if (String(source?.endOfRoundCard ?? "").trim()) types.add("endOfRoundCard");
    if (String(source?.newResource?.name ?? "").trim() || (source?.newResource?.additionalResources ?? []).some(resource => String(resource?.name ?? "").trim())) types.add("newResource");
    if (normalizePowerToggles(upgrade ? effectiveVersion.toggles : source?.toggles).length) types.add("toggle");
    return types;
}

function getIgnoreConditionsForUpgrade(upgrade, allUpgrades = [], baseIgnoreConditions = []) {
    if (upgrade?.ignoreConditionsConfigured === true) return normalizeIgnoreConditions(upgrade.ignoreConditions);
    const inheritedUpgrade = allUpgrades
        .filter(entry => Number(entry.sequence) > Number(upgrade?.sequence) && entry.ignoreConditionsConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeIgnoreConditions(inheritedUpgrade?.ignoreConditions ?? baseIgnoreConditions);
}

function getOnTheBrinkModifierForUpgrade(upgrade, allUpgrades = [], baseModifier = null) {
    if (upgrade?.onTheBrinkModifierConfigured === true) return normalizeOnTheBrinkModifier(upgrade.onTheBrinkModifier);
    const inheritedUpgrade = allUpgrades
        .filter(entry => Number(entry.sequence) > Number(upgrade?.sequence) && entry.onTheBrinkModifierConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeOnTheBrinkModifier(inheritedUpgrade?.onTheBrinkModifier ?? baseModifier);
}

function makeModifierSnapshot(system, upgrade = null) {
    const source = upgrade ?? system;
    const effectiveVersion = upgrade
        ? getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence))
        : null;
    const abilities = upgrade
        ? cloneData(upgrade.abilityModifiers ?? createDefaultAbilityModifiers())
        : migrateBaseSettings(system);
    const attributes = upgrade
        ? cloneData(upgrade.attributeModifiers ?? createDefaultAttributeModifiers())
        : migrateBaseAttributeSettings(system);
    return {
        abilityModifiers:abilities,
        attributeModifiers:attributes,
        modifierTypes:[...getPowerModifierTypes(system, upgrade, effectiveVersion)],
        attackModifiers:normalizeAttackModifiers(upgrade
            ? effectiveVersion.attackModifiers
            : system.attackModifiers),
        lossOfControlRollModifier:normalizeRollModifierSettings(upgrade
            ? effectiveVersion.lossOfControlRollModifier
            : system.lossOfControlRollModifier),
        stabilityRollModifier:normalizeRollModifierSettings(upgrade
            ? effectiveVersion.stabilityRollModifier
            : system.stabilityRollModifier),
        determinationRollModifier:normalizeRollModifierSettings(upgrade
            ? effectiveVersion.determinationRollModifier
            : system.determinationRollModifier),
        sequenceRollModifier:normalizeRollModifierSettings(upgrade
            ? effectiveVersion.sequenceRollModifier
            : system.sequenceRollModifier),
        ritualisticMagicRollModifier:normalizeTargetedRollModifierSettings(upgrade
            ? effectiveVersion.ritualisticMagicRollModifier
            : system.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:normalizeTargetedRollModifierSettings(upgrade
            ? effectiveVersion.divinationRollModifier
            : system.divinationRollModifier, DIVINATION_ROLL_TARGETS),
        unspecifiedRoll:normalizeUnspecifiedRollModifier(upgrade
            ? effectiveVersion.unspecifiedRoll
            : system.unspecifiedRoll),
        sanityPenaltyReduction:normalizeSanityPenaltyReduction(upgrade
            ? effectiveVersion.sanityPenaltyReduction
            : system.sanityPenaltyReduction),
        damagePenaltyReduction:normalizeDamagePenaltyReduction(upgrade
            ? effectiveVersion.damagePenaltyReduction
            : system.damagePenaltyReduction),
        movementSpeedIncrease:normalizeMovementSpeedIncrease(upgrade
            ? effectiveVersion.movementSpeedIncrease
            : system.movementSpeedIncrease),
        tiedItem:normalizeTiedItem(upgrade ? effectiveVersion.tiedItem : system.tiedItem),
        tiedItemConfigured:upgrade
            ? effectiveVersion.tiedItemConfigured === true
            : system.tiedItemConfigured === true,
        mentalDamageBuffer:Math.max(0, Math.min(100, Math.trunc(Number(upgrade
            ? effectiveVersion.mentalDamageBuffer
            : system.mentalDamageBuffer) || 0))),
        digestionTargetReduction:upgrade
            ? effectiveVersion.digestionTargetReduction
            : Math.max(0, Math.trunc(Number(system.digestionTargetReduction) || 0)),
        onTheBrinkModifier:normalizeOnTheBrinkModifier(upgrade
            ? effectiveVersion.onTheBrinkModifier
            : system.onTheBrinkModifier),
        integrityRecovery:cloneData(upgrade
            ? getIntegrityRecoveryForUpgrade(upgrade, system.upgrades ?? [], system.integrityRecovery)
            : normalizeIntegrityRecovery(system.integrityRecovery)),
        damageImmunities:normalizeDamageImmunities(upgrade
            ? getDamageImmunitiesForUpgrade(upgrade, system.upgrades ?? [], system.damageImmunities)
            : system.damageImmunities),
        damageLevelConversions:normalizeDamageLevelConversions(upgrade
            ? effectiveVersion.damageLevelConversions
            : system.damageLevelConversions),
        abilityCategoryChanges:normalizeAbilityCategoryChanges(upgrade
            ? effectiveVersion.abilityCategoryChanges
            : system.abilityCategoryChanges),
        ignoreConditions:normalizeIgnoreConditions(upgrade
            ? getIgnoreConditionsForUpgrade(upgrade, system.upgrades ?? [], system.ignoreConditions)
            : system.ignoreConditions),
        attributeCapIncreases:normalizeAttributeCapIncreases(upgrade
            ? effectiveVersion.attributeCapIncreases
            : system.attributeCapIncreases),
        endOfRoundCard:String(upgrade
            ? effectiveVersion.endOfRoundCard
            : source?.endOfRoundCard ?? ""),
        newResource:normalizeNewResource(upgrade
            ? getNewResourceForUpgrade(upgrade, system.upgrades ?? [], system.newResource)
            : source?.newResource),
        toggles:normalizePowerToggles(upgrade
            ? getPowerTogglesForUpgrade(upgrade, system.upgrades ?? [], system.toggles)
            : source?.toggles)
    };
}

function sameModifierValue(left, right) {
    if (Object.is(left, right)) return true;
    if (left === null || right === null || typeof left !== "object" || typeof right !== "object") return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    if (leftKeys.length !== rightKeys.length || leftKeys.some((key, index) => key !== rightKeys[index])) return false;
    return leftKeys.every(key => sameModifierValue(left[key], right[key]));
}

/** Carry inherited modifier changes into later Sequence versions when they have no local change. */
function propagateModifierChangesToLowerVersions(systemBefore, systemAfter, sourceSequence) {
    const sequence = Number(sourceSequence);
    if (!Number.isInteger(sequence)) return cloneData(systemAfter.upgrades ?? []);

    const beforeUpgrades = systemBefore.upgrades ?? [];
    const afterUpgrades = cloneData(systemAfter.upgrades ?? []);
    const sourceBeforeUpgrade = beforeUpgrades.find(upgrade => Number(upgrade.sequence) === sequence);
    const sourceAfterUpgrade = afterUpgrades.find(upgrade => Number(upgrade.sequence) === sequence);
    const sourceIsBase = sequence === Number(systemBefore.sequence);
    if (!sourceIsBase && (!sourceBeforeUpgrade || !sourceAfterUpgrade)) return afterUpgrades;

    const beforeSource = makeModifierSnapshot(systemBefore, sourceIsBase ? null : sourceBeforeUpgrade);
    const afterSource = makeModifierSnapshot(systemAfter, sourceIsBase ? null : sourceAfterUpgrade);

    for (const targetAfter of afterUpgrades) {
        if (Number(targetAfter.sequence) >= sequence) continue;
        const targetBefore = beforeUpgrades.find(upgrade => Number(upgrade.sequence) === Number(targetAfter.sequence));
        if (!targetBefore) continue;
        const beforeTarget = makeModifierSnapshot(systemBefore, targetBefore);

        for (const [key, settingsKey, configuredKey, createDefaults] of [
            ["abilityModifiers", "abilityModifiers", "abilityModifiersConfigured", createDefaultAbilityModifiers],
            ["attributeModifiers", "attributeModifiers", "attributeModifiersConfigured", createDefaultAttributeModifiers],
            ["attackModifiers", "attackModifiers", "attackModifiersConfigured", createDefaultAttackModifiers],
            ["lossOfControlRollModifier", "lossOfControlRollModifier", "lossOfControlRollModifierConfigured", createDefaultRollModifierSettings],
            ["stabilityRollModifier", "stabilityRollModifier", "stabilityRollModifierConfigured", createDefaultRollModifierSettings],
            ["determinationRollModifier", "determinationRollModifier", "determinationRollModifierConfigured", createDefaultRollModifierSettings],
            ["sequenceRollModifier", "sequenceRollModifier", "sequenceRollModifierConfigured", createDefaultRollModifierSettings],
            ["ritualisticMagicRollModifier", "ritualisticMagicRollModifier", "ritualisticMagicRollModifierConfigured", createDefaultTargetedRollModifierSettings],
            ["divinationRollModifier", "divinationRollModifier", "divinationRollModifierConfigured", createDefaultTargetedRollModifierSettings]
        ]) {
            const targetSettings = cloneData(targetAfter[settingsKey] ?? createDefaults());
            let settingsChanged = false;
            for (const settingKey of Object.keys(beforeSource[key] ?? {})) {
                const oldSetting = beforeSource[key][settingKey];
                const newSetting = afterSource[key]?.[settingKey];
                if (sameModifierValue(oldSetting, newSetting) || !sameModifierValue(oldSetting, beforeTarget[key]?.[settingKey])) continue;
                targetSettings[settingKey] = cloneData(newSetting);
                settingsChanged = true;
            }
            if (settingsChanged) {
                targetAfter[settingsKey] = targetSettings;
                targetAfter[configuredKey] = true;
            }
        }

        const oldUnspecifiedRoll = beforeSource.unspecifiedRoll;
        const newUnspecifiedRoll = afterSource.unspecifiedRoll;
        const targetUnspecifiedRoll = beforeTarget.unspecifiedRoll;
        if (oldUnspecifiedRoll && newUnspecifiedRoll && targetUnspecifiedRoll) {
            const inherited = cloneData(targetUnspecifiedRoll);
            let unspecifiedRollChanged = false;
            for (const property of Object.keys(oldUnspecifiedRoll)) {
                if (sameModifierValue(oldUnspecifiedRoll[property], newUnspecifiedRoll[property]) ||
                    !sameModifierValue(oldUnspecifiedRoll[property], targetUnspecifiedRoll[property])) continue;
                inherited[property] = cloneData(newUnspecifiedRoll[property]);
                unspecifiedRollChanged = true;
            }
            if (unspecifiedRollChanged) {
                targetAfter.unspecifiedRoll = inherited;
                targetAfter.unspecifiedRollConfigured = true;
            }
        }

        const oldTypes = new Set(beforeSource.modifierTypes);
        const newTypes = new Set(afterSource.modifierTypes);
        const targetTypes = new Set(beforeTarget.modifierTypes);
        for (const type of newTypes) if (!oldTypes.has(type)) targetTypes.add(type);
        for (const type of oldTypes) if (!newTypes.has(type)) targetTypes.delete(type);
        if (!sameModifierValue([...targetTypes].sort(), beforeTarget.modifierTypes.slice().sort())) {
            targetAfter.modifierTypes = [...targetTypes];
            targetAfter.modifierTypesConfigured = true;
        }

        if (!sameModifierValue(beforeSource.mentalDamageBuffer, afterSource.mentalDamageBuffer) &&
            sameModifierValue(beforeSource.mentalDamageBuffer, beforeTarget.mentalDamageBuffer)) {
            targetAfter.mentalDamageBuffer = afterSource.mentalDamageBuffer;
            targetAfter.mentalDamageBufferConfigured = true;
        }

        for (const [key, configuredKey] of [
            ["integrityRecovery", "integrityRecoveryConfigured"],
            ["attributeCapIncreases", "attributeCapIncreasesConfigured"],
            ["attackModifiers", "attackModifiersConfigured"],
            ["damagePenaltyReduction", "damagePenaltyReductionConfigured"],
            ["movementSpeedIncrease", "movementSpeedIncreaseConfigured"],
            ["digestionTargetReduction", "digestionTargetReductionConfigured"],
            ["onTheBrinkModifier", "onTheBrinkModifierConfigured"],
            ["sanityPenaltyReduction", "sanityPenaltyReductionConfigured"],
            ["damageImmunities", "damageImmunitiesConfigured"],
            ["damageLevelConversions", "damageLevelConversionsConfigured"],
            ["abilityCategoryChanges", "abilityCategoryChangesConfigured"],
            ["ignoreConditions", "ignoreConditionsConfigured"],
            ["endOfRoundCard", "endOfRoundCardConfigured"],
            ["newResource", "newResourceConfigured"]
        ]) {
            if (sameModifierValue(beforeSource[key], afterSource[key]) || !sameModifierValue(beforeSource[key], beforeTarget[key])) continue;
            targetAfter[key] = cloneData(afterSource[key]);
            targetAfter[configuredKey] = true;
        }

        if (!sameModifierValue(beforeSource.toggles, afterSource.toggles) &&
            sameModifierValue(beforeSource.toggles, beforeTarget.toggles)) {
            targetAfter.toggles = cloneData(afterSource.toggles);
            targetAfter.togglesConfigured = true;
        }
    }

    return afterUpgrades;
}

function makePremadeRollContext(rolls, versionKey = "base") {
    return Array.from(rolls ?? []).map((roll, index) => {
        const attribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === roll.attribute);
        const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === roll.ability);
        const poolType = BEYONDER_POWER_BASE_POOL_TYPES[roll.poolType] ? roll.poolType : "ability";
        const poolSummary = poolType === "ability" && roll.ability !== "none"
            ? `${ability?.label ?? roll.ability} + ${attribute?.label ?? roll.attribute}`
            : poolType === "attribute" || (poolType === "ability" && roll.ability === "none")
                ? attribute?.label ?? roll.attribute
                : poolType === "determination"
                    ? "Effective Determination"
                    : "Sequence Points";

        return {
            ...roll,
            index,
            versionKey,
            poolType,
            poolTypeLabel:poolType === "ability" ? "Ability + Attribute" : BEYONDER_POWER_BASE_POOL_TYPES[poolType],
            poolTypeOptions:Object.entries(BEYONDER_POWER_BASE_POOL_TYPES).map(([value, label]) => ({
                value,
                label:value === "ability" ? "Ability + Attribute" : label,
                selected:value === poolType
            })),
            poolSummary,
            isAbilityPool:poolType === "ability",
            hasAttributePool:poolType === "ability" || poolType === "attribute",
            attributeLabel:attribute?.label ?? roll.attribute,
            abilityLabel:ability?.label ?? roll.ability,
            displayName:roll.name || poolSummary,
            attributeOptions:BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({
                ...option,
                selected:option.value === roll.attribute
            })),
            abilityOptions:[
                {value:"none", label:"None", selected:roll.ability === "none"},
                ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({
                    ...option,
                    selected:option.value === roll.ability
                }))
            ]
        };
    });
}

function getPremadeRollsForUpgrade(system, upgrade, allUpgrades = system?.upgrades ?? []) {
    if (upgrade?.preMadeRollsConfigured === true) return cloneData(upgrade.preMadeRolls);

    const inheritedUpgrade = allUpgrades
        .filter(entry =>
            Number(entry.sequence) > Number(upgrade?.sequence) &&
            entry.preMadeRollsConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return cloneData(inheritedUpgrade?.preMadeRolls ?? system?.preMadeRolls ?? []);
}

function getPowerTogglePremadeRollOptions(system) {
    const versions = [
        {sequence:Number(system?.sequence), rolls:Array.from(system?.preMadeRolls ?? [])},
        ...Array.from(system?.upgrades ?? [])
            .sort((left, right) => Number(right.sequence) - Number(left.sequence))
            .map(upgrade => ({
                sequence:Number(upgrade.sequence),
                rolls:getPremadeRollsForUpgrade(system, upgrade, system?.upgrades ?? [])
            }))
    ];
    const byIndex = [];
    for (const version of versions) {
        version.rolls.forEach((roll, index) => {
            if (byIndex[index]) return;
            byIndex[index] = {
                ...roll,
                versionSequence:version.sequence
            };
        });
    }
    return byIndex.filter(Boolean);
}

function getIntegrityRecoveryForUpgrade(upgrade, allUpgrades = [], baseIntegrityRecovery = null) {
    if (upgrade?.integrityRecoveryConfigured === true) {
        return normalizeIntegrityRecovery(upgrade.integrityRecovery);
    }

    const inheritedUpgrade = allUpgrades
        .filter(entry =>
            Number(entry.sequence) > Number(upgrade?.sequence) &&
            entry.integrityRecoveryConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return normalizeIntegrityRecovery(inheritedUpgrade?.integrityRecovery ?? baseIntegrityRecovery);
}

function getDamageImmunitiesForUpgrade(upgrade, allUpgrades = [], baseDamageImmunities = null) {
    if (upgrade?.damageImmunitiesConfigured === true) {
        return normalizeDamageImmunities(upgrade.damageImmunities ?? createDefaultDamageImmunities());
    }

    const inheritedUpgrade = allUpgrades
        .filter(entry =>
            Number(entry.sequence) > Number(upgrade?.sequence) &&
            entry.damageImmunitiesConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return normalizeDamageImmunities(inheritedUpgrade?.damageImmunities ?? baseDamageImmunities ?? createDefaultDamageImmunities());
}

function makeVersionContext(system, upgrade, index, originSequence, allUpgrades, baseRolls, baseIntegrityRecovery, baseDamageImmunities) {
    const effectiveVersion = getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence));
    const usedSequences = new Set([
        Number(originSequence),
        ...allUpgrades.filter((entry, entryIndex) => entryIndex !== index).map(entry => Number(entry.sequence))
    ]);

    const sequenceOptions = Array.from({length:Number(originSequence)}, (_, offset) => Number(originSequence) - 1 - offset)
        .filter(sequence => sequence >= 0 && (!usedSequences.has(sequence) || sequence === Number(upgrade.sequence)))
        .map(value => ({value, selected:Number(upgrade.sequence) === value}));
    const inheritedIntegrityRecovery = getIntegrityRecoveryForUpgrade(upgrade, allUpgrades, baseIntegrityRecovery);
    const damageImmunities = getDamageImmunitiesForUpgrade(upgrade, allUpgrades, baseDamageImmunities);
    const damageLevelConversions = effectiveVersion.damageLevelConversions;
    const abilityCategoryChanges = effectiveVersion.abilityCategoryChanges;
    const ignoreConditions = getIgnoreConditionsForUpgrade(upgrade, allUpgrades, system.ignoreConditions);
    const onTheBrinkModifier = getOnTheBrinkModifierForUpgrade(upgrade, allUpgrades, system.onTheBrinkModifier);
    const endOfRoundCard = effectiveVersion.endOfRoundCard;
    const attackModifiers = effectiveVersion.attackModifiers;
    const lossOfControlRollModifier = effectiveVersion.lossOfControlRollModifier;
    const stabilityRollModifier = effectiveVersion.stabilityRollModifier;
    const determinationRollModifier = effectiveVersion.determinationRollModifier;
    const sequenceRollModifier = effectiveVersion.sequenceRollModifier;
    const ritualisticMagicRollModifier = effectiveVersion.ritualisticMagicRollModifier;
    const divinationRollModifier = effectiveVersion.divinationRollModifier;
    const unspecifiedRoll = effectiveVersion.unspecifiedRoll;
    const sanityPenaltyReduction = effectiveVersion.sanityPenaltyReduction;
    const damagePenaltyReduction = effectiveVersion.damagePenaltyReduction;
    const newResource = getNewResourceForUpgrade(upgrade, allUpgrades, system.newResource);
    const preMadeRolls = makePremadeRollContext(
        upgrade.preMadeRollsConfigured === true
            ? upgrade.preMadeRolls
            : getPremadeRollsForUpgrade({sequence:originSequence, preMadeRolls:baseRolls, upgrades:allUpgrades}, upgrade, allUpgrades),
        String(index)
    );
    const modifierTypes = [...getPowerModifierTypes(system, upgrade, effectiveVersion)];
    for (const [type, setting] of [
        ["lossOfControlRoll", lossOfControlRollModifier],
        ["stabilityRoll", stabilityRollModifier],
        ["determinationRoll", determinationRollModifier],
        ["sequenceRoll", sequenceRollModifier],
        ["ritualisticMagicRoll", ritualisticMagicRollModifier],
        ["divinationRoll", divinationRollModifier]
    ]) {
        if ((setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.activeByDefault || setting.description ||
            setting.variations?.some(variation => variation.modifier || variation.difficultyReduction || variation.automaticSuccesses || variation.activeByDefault || variation.description)) && !modifierTypes.includes(type)) {
            modifierTypes.push(type);
        }
    }
    if (ignoreConditions.length && !modifierTypes.includes("ignoreConditions")) modifierTypes.push("ignoreConditions");
    if ((onTheBrinkModifier.extraDice || onTheBrinkModifier.difficultyReduction || onTheBrinkModifier.automaticSuccesses) && !modifierTypes.includes("onTheBrink")) modifierTypes.push("onTheBrink");
    if (upgrade.endOfRoundCardConfigured !== true && String(endOfRoundCard ?? "").trim() && !modifierTypes.includes("endOfRoundCard")) {
        modifierTypes.push("endOfRoundCard");
    }
    const modifierSections = makeModifierSectionContext(modifierTypes);
    const ignoreConditionContext = buildIgnoreConditionContext(ignoreConditions);
    const abilitySettings = upgrade.abilityModifiers ?? {};
    const attributeSettings = upgrade.attributeModifiers ?? {};

    return {
        index,
        sequence:Number(upgrade.sequence),
        description:String(upgrade.description ?? ""),
        modifierSections,
        availableModifierTypes:Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !modifierSections[type])
            .map(([value, label]) => ({value, label})),
        availableAbilities:makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, abilitySettings, "All Abilities"),
        availableAttributes:makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, attributeSettings, "All Attributes", ATTRIBUTE_GROUPS),
        attackModifiers:makeAttackModifierTrackContext(normalizeAttackModifiers(attackModifiers)),
        lossOfControlRollModifier:normalizeRollModifierSettings(lossOfControlRollModifier),
        stabilityRollModifier:normalizeRollModifierSettings(stabilityRollModifier),
        determinationRollModifier:normalizeRollModifierSettings(determinationRollModifier),
        sequenceRollModifier:normalizeRollModifierSettings(sequenceRollModifier),
        ritualisticMagicRollModifier:normalizeTargetedRollModifierSettings(ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:normalizeTargetedRollModifierSettings(divinationRollModifier, DIVINATION_ROLL_TARGETS),
        ritualisticMagicTargetOptions:Object.entries(RITUALISTIC_MAGIC_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:ritualisticMagicRollModifier.target === value})),
        divinationTargetOptions:Object.entries(DIVINATION_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:divinationRollModifier.target === value})),
        unspecifiedRoll:normalizeUnspecifiedRollModifier(unspecifiedRoll),
        sanityPenaltyReduction:normalizeSanityPenaltyReduction(sanityPenaltyReduction),
        damagePenaltyReduction:normalizeDamagePenaltyReduction(damagePenaltyReduction),
        movementSpeedIncrease:normalizeMovementSpeedIncrease(effectiveVersion.movementSpeedIncrease),
        tiedItem:makeTiedItemContext(effectiveVersion.tiedItem),
        mentalDamageBuffer:Math.max(0, Math.min(100, Math.trunc(Number(effectiveVersion.mentalDamageBuffer) || 0))),
        digestionTargetReduction:effectiveVersion.digestionTargetReduction,
        onTheBrinkModifier,
        integrityRecovery:makeIntegrityRecoveryContext(inheritedIntegrityRecovery, preMadeRolls),
        damageImmunities:buildDamageImmunityOptions(damageImmunities),
        damageLevelConversions:buildDamageLevelConversionOptions(damageLevelConversions),
        abilityCategoryChanges:buildAbilityCategoryChangeOptions(abilityCategoryChanges).selected,
        availableAbilityCategoryChanges:buildAbilityCategoryChangeOptions(abilityCategoryChanges).available,
        attributeCapIncreases:makeAttributeCapIncreaseContext(effectiveVersion.attributeCapIncreases),
        attributeCapTargetOptions:ATTRIBUTE_CAP_TARGET_OPTIONS,
        ignoreConditions:ignoreConditionContext.selected,
        availableIgnoreConditions:ignoreConditionContext.available,
        newResource:makeNewResourceContext(newResource, preMadeRolls),
        toggles:makePowerToggleContext(effectiveVersion.toggles, effectiveVersion.preMadeRolls),
        endOfRoundCard:String(endOfRoundCard ?? ""),
        spiritualityCostModifier:Math.trunc(Number(upgrade.spiritualityCostModifier) || 0),
        preMadeRolls,
        sequenceOptions,
        abilityGroups:buildModifierGroups(ABILITY_GROUPS, BEYONDER_POWER_ABILITY_OPTIONS, upgrade.abilityModifiers, {
            configured:upgrade.abilityModifiersConfigured === true,
            allLabel:"All Abilities"
        })
            .map(group => ({
                ...group,
                options:group.options.map(option => ({...option, versionKey:String(index)}))
            })),
        attributeGroups:buildModifierGroups(ATTRIBUTE_GROUPS, BEYONDER_POWER_ATTRIBUTE_OPTIONS, upgrade.attributeModifiers, {
            configured:upgrade.attributeModifiersConfigured === true,
            allLabel:"All Attributes"
        })
            .map(group => ({
                ...group,
                options:group.options.map(option => ({...option, versionKey:String(index)}))
            }))
    };
}

export class BeyonderPowerSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes:["beyond", "beyonder-power-sheet"],
        position:{width:820, height:900},
        editPermission:CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
        window:{
            ...super.DEFAULT_OPTIONS.window,
            title:"",
            resizable:true,
            minimizable:true
        },
        form:{
            ...super.DEFAULT_OPTIONS.form,
            submitOnChange:false,
            closeOnSubmit:false
        }
    };

    static PARTS = {
        form:{template:"systems/Beyond/templates/item/beyonder-power/sheet.hbs"}
    };

    get title() {
        return this.item.name;
    }

    _saveScrollPosition() {
        captureSheetViewState(this);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const system = this.item.system;
        const rawUpgrades = (system.upgrades ?? []).map((upgrade, index) => ({
            upgrade:cloneData(upgrade),
            originalIndex:index
        }));
        const upgrades = [...rawUpgrades].sort(
            (a, b) => Number(b.upgrade.sequence) - Number(a.upgrade.sequence)
        );

        context.item = this.item;
        context.system = system;
        context.powerTagsText = normalizeBeyonderPowerTags(system.tags).join(", ");
        context.editable = this.isEditable;
        context.baseIntegrityRecovery = normalizeIntegrityRecovery(system.integrityRecovery);
        context.baseAttackModifiers = makeAttackModifierTrackContext(normalizeAttackModifiers(system.attackModifiers));
        context.baseLossOfControlRollModifier = normalizeRollModifierSettings(system.lossOfControlRollModifier);
        context.baseStabilityRollModifier = normalizeRollModifierSettings(system.stabilityRollModifier);
        context.baseDeterminationRollModifier = normalizeRollModifierSettings(system.determinationRollModifier);
        context.baseSequenceRollModifier = normalizeRollModifierSettings(system.sequenceRollModifier);
        context.baseRitualisticMagicRollModifier = normalizeTargetedRollModifierSettings(system.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS);
        context.baseDivinationRollModifier = normalizeTargetedRollModifierSettings(system.divinationRollModifier, DIVINATION_ROLL_TARGETS);
        context.baseRitualisticMagicTargetOptions = Object.entries(RITUALISTIC_MAGIC_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:context.baseRitualisticMagicRollModifier.target === value}));
        context.baseDivinationTargetOptions = Object.entries(DIVINATION_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:context.baseDivinationRollModifier.target === value}));
        context.baseUnspecifiedRoll = normalizeUnspecifiedRollModifier(system.unspecifiedRoll);
        context.baseSanityPenaltyReduction = normalizeSanityPenaltyReduction(system.sanityPenaltyReduction);
        context.baseDamagePenaltyReduction = normalizeDamagePenaltyReduction(system.damagePenaltyReduction);
        context.baseMovementSpeedIncrease = normalizeMovementSpeedIncrease(system.movementSpeedIncrease);
        context.baseTiedItem = makeTiedItemContext(system.tiedItem);
        context.baseMentalDamageBuffer = Math.max(0, Math.min(100, Math.trunc(Number(system.mentalDamageBuffer) || 0)));
        context.baseDigestionTargetReduction = Math.max(0, Math.trunc(Number(system.digestionTargetReduction) || 0));
        context.baseOnTheBrinkModifier = normalizeOnTheBrinkModifier(system.onTheBrinkModifier);
        context.baseAttributeCapIncreases = makeAttributeCapIncreaseContext(system.attributeCapIncreases);
        context.baseAttributeCapTargetOptions = ATTRIBUTE_CAP_TARGET_OPTIONS;
        context.baseNewResource = makeNewResourceContext(system.newResource, system.preMadeRolls ?? []);
        context.baseToggles = makePowerToggleContext(system.toggles, getPowerTogglePremadeRollOptions(system));
        context.baseModifierSections = makeModifierSectionContext(getPowerModifierTypes(system));
        context.baseAvailableModifierTypes = Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !context.baseModifierSections[type])
            .map(([value, label]) => ({value, label}));
        const baseAbilitySettings = migrateBaseSettings(system);
        const baseAttributeSettings = migrateBaseAttributeSettings(system);
        context.baseAvailableAbilities = makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, baseAbilitySettings, "All Abilities");
        context.baseAvailableAttributes = makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, baseAttributeSettings, "All Attributes", ATTRIBUTE_GROUPS);
        context.sequenceOptions = Array.from({length:10}, (_, index) => ({
            value:9 - index,
            selected:Number(system.sequence) === 9 - index
        }));
        context.baseAbilityGroups = buildModifierGroups(
            ABILITY_GROUPS,
            BEYONDER_POWER_ABILITY_OPTIONS,
            system.abilityModifiers,
            {
                configured:system.abilityModifiersConfigured === true,
                legacyValues:system.relevantAbilities,
                legacyModifier:system.rollModifier,
                allLabel:"All Abilities"
            }
        ).map(group => ({
            ...group,
            options:group.options.map(option => ({...option, versionKey:"base"}))
        }));
        context.baseAttributeGroups = buildModifierGroups(
            ATTRIBUTE_GROUPS,
            BEYONDER_POWER_ATTRIBUTE_OPTIONS,
            system.attributeModifiers,
            {configured:system.attributeModifiersConfigured === true, allLabel:"All Attributes"}
        ).map(group => ({
            ...group,
            options:group.options.map(option => ({...option, versionKey:"base"}))
        }));
        context.baseDamageImmunities = buildDamageImmunityOptions(system.damageImmunities ?? createDefaultDamageImmunities());
        context.baseDamageLevelConversions = buildDamageLevelConversionOptions(system.damageLevelConversions);
        const baseAbilityCategoryContext = buildAbilityCategoryChangeOptions(system.abilityCategoryChanges);
        context.baseAbilityCategoryChanges = baseAbilityCategoryContext.selected;
        context.baseAvailableAbilityCategoryChanges = baseAbilityCategoryContext.available;
        const baseIgnoreConditionContext = buildIgnoreConditionContext(system.ignoreConditions);
        context.baseIgnoreConditions = baseIgnoreConditionContext.selected;
        context.baseAvailableIgnoreConditions = baseIgnoreConditionContext.available;
        context.upgrades = upgrades.map(entry =>
            makeVersionContext(system, entry.upgrade, entry.originalIndex, system.sequence, system.upgrades ?? [], system.preMadeRolls, system.integrityRecovery, system.damageImmunities)
        );
        context.preMadeRolls = Array.from(system.preMadeRolls ?? []).map((roll, index) => {
            const attribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === roll.attribute);
            const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === roll.ability);
            const poolType = BEYONDER_POWER_BASE_POOL_TYPES[roll.poolType] ? roll.poolType : "ability";
            const poolSummary = poolType === "ability" && roll.ability !== "none"
                ? `${ability?.label ?? roll.ability} + ${attribute?.label ?? roll.attribute}`
                : poolType === "attribute" || (poolType === "ability" && roll.ability === "none")
                    ? attribute?.label ?? roll.attribute
                    : poolType === "determination"
                        ? "Effective Determination"
                        : "Sequence Points";
            return {
                ...roll,
                index,
                poolType,
                poolTypeLabel:poolType === "ability" ? "Ability + Attribute" : BEYONDER_POWER_BASE_POOL_TYPES[poolType],
                poolTypeOptions:Object.entries(BEYONDER_POWER_BASE_POOL_TYPES).map(([value, label]) => ({
                    value,
                    label:value === "ability" ? "Ability + Attribute" : label,
                    selected:value === poolType
                })),
                poolSummary,
                isAbilityPool:poolType === "ability",
                hasAttributePool:poolType === "ability" || poolType === "attribute",
                attributeLabel:attribute?.label ?? roll.attribute,
                abilityLabel:ability?.label ?? roll.ability,
                displayName:roll.name || poolSummary,
                attributeOptions:BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({
                    ...option,
                    selected:option.value === roll.attribute
                })),
                abilityOptions:[
                    {value:"none", label:"None", selected:roll.ability === "none"},
                    ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({
                        ...option,
                        selected:option.value === roll.ability
                    }))
                ]
            };
        });
        context.baseIntegrityRecovery = makeIntegrityRecoveryContext(system.integrityRecovery, context.preMadeRolls);

        return context;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);
        bindModifierTypeSearch(this.element);

        this.element.querySelectorAll("[data-power-field]").forEach(field => {
            field.addEventListener("change", event => this._onFieldChange(event));
        });
        this.element.querySelectorAll("[data-power-tied-item-field]").forEach(field => {
            field.addEventListener("change", event => void this._onTiedItemFieldChange(event));
        });
        this.element.querySelectorAll("[data-power-tied-item-configure]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onTiedItemConfigure(event);
            });
        });
        this.element.querySelectorAll("[data-power-integrity-recovery-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onIntegrityRecoveryAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-integrity-recovery-entry-field]").forEach(field => {
            field.addEventListener("change", event => void this._onIntegrityRecoveryEntryChange(event));
        });
        this.element.querySelectorAll("[data-power-attack-variation-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAttackVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-modifier-variation-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onModifierVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-add-modifier-target]").forEach(field => {
            field.addEventListener("change", event => void this._onModifierTargetChange(event));
        });
        this.element.querySelectorAll("[data-power-modifier-section-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onModifierSectionAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-unspecified-roll-rule]").forEach(field => {
            field.addEventListener("change", event => void this._onUnspecifiedRollRuleFieldChange(event));
        });
        this.element.querySelectorAll("[data-power-unspecified-roll-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onUnspecifiedRollRuleAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-special-roll]").forEach(field => {
            field.addEventListener("change", event => void this._onSpecialRollModifierChange(event));
        });
        this.element.querySelectorAll("[data-power-special-roll-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onSpecialRollVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-new-resource-tied-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onNewResourceTiedAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-additional-resource-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAdditionalResourceAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-additional-resource-field]").forEach(field => {
            field.addEventListener("change", event => void this._onAdditionalResourceFieldChange(event));
        });
        this.element.querySelectorAll("[data-power-toggle-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onToggleAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-toggle-field], [data-power-toggle-tied-field]").forEach(field => {
            field.addEventListener("change", event => void this._onToggleFieldChange(event));
        });
        this.element.querySelectorAll("[data-power-damage-immunity-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onDamageImmunityAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-ability-category-action]").forEach(button => button.addEventListener("click", event => {
            event.preventDefault(); event.stopPropagation(); void this._onAbilityCategoryChangeAction(event);
        }));
        this.element.querySelectorAll("[data-power-ability-category-field]").forEach(field => field.addEventListener("change", event => void this._onAbilityCategoryChangeField(event)));
        this.element.querySelectorAll("[data-power-damage-conversion-action]").forEach(button => button.addEventListener("click", event => {
            event.preventDefault(); event.stopPropagation(); void this._onDamageLevelConversionAction(event);
        }));
        this.element.querySelectorAll("[data-power-damage-conversion-field]").forEach(field => field.addEventListener("change", event => void this._onDamageLevelConversionField(event)));
        this.element.querySelectorAll("[data-power-ignore-condition-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onIgnoreConditionAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-attribute-cap-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAttributeCapIncreaseAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-attribute-cap-field]").forEach(field => {
            field.addEventListener("change", event => void this._onAttributeCapIncreaseFieldChange(event));
        });

        this.element.querySelector("[data-add-power-upgrade]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._onAddUpgrade();
        });

        this.element.querySelectorAll("[data-remove-power-upgrade]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onRemoveUpgrade(Number(event.currentTarget.dataset.removePowerUpgrade));
            });
        });

        this.element.querySelectorAll("[data-add-premade-roll]").forEach(button => button.addEventListener("click", event => {
            event.preventDefault();
            void this._onAddPremadeRoll(event.currentTarget.dataset.premadeRollVersion ?? "base");
        }));

        this.element.querySelectorAll("[data-remove-premade-roll]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onRemovePremadeRoll(
                    Number(event.currentTarget.dataset.removePremadeRoll),
                    event.currentTarget.dataset.premadeRollVersion ?? "base"
                );
            });
        });

        this.element.querySelectorAll("[data-premade-roll-field]").forEach(field => {
            field.addEventListener("change", event => this._onPremadeRollFieldChange(event));
        });

        this.form?.addEventListener("submit", event => event.preventDefault());
    }

    async _onModifierTargetChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const targetType = field.dataset.powerAddModifierTarget;
        const settingKey = String(field.value ?? "");
        const version = field.dataset.powerVersion ?? "base";
        if (!settingKey) return;

        this._saveScrollPosition();
        field.value = "";
        await this._updatePowerSetting({
            version,
            settingKey,
            property:targetType === "attribute" ? "attributeEnabled" : "abilityEnabled",
            value:true
        });
    }

    async _onAdditionalResourceAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const resource = this._getNewResourceForVersion(version);
        const resources = Array.from(resource.additionalResources ?? []);
        if (button.dataset.powerAdditionalResourceAction === "add") resources.push(createDefaultAdditionalResource());
        else if (button.dataset.powerAdditionalResourceAction === "remove") {
            const index = Number(button.dataset.powerAdditionalResourceIndex);
            if (!Number.isInteger(index) || !resources[index]) return;
            resources.splice(index, 1);
        } else return;
        this._saveScrollPosition();
        await this._updateNewResource(version, {additionalResources:resources});
    }

    async _onAdditionalResourceFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const version = field.dataset.powerVersion ?? "base";
        const index = Number(field.dataset.powerAdditionalResourceIndex);
        const property = field.dataset.powerAdditionalResourceField;
        if (!Number.isInteger(index) || index < 0 || !Object.hasOwn({name:1, minimum:1, maximum:1}, property)) return;
        const resource = this._getNewResourceForVersion(version);
        const resources = Array.from(resource.additionalResources ?? []);
        const entry = resources[index];
        if (!entry) return;
        let value;
        if (property === "name") value = String(field.value ?? "").trim().slice(0, 80);
        else {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 0 || value > 100) {
                field.value = String(entry[property]);
                ui.notifications.warn("Resource amounts must be whole numbers from 0 to 100.");
                return;
            }
            const other = property === "minimum" ? entry.maximum : entry.minimum;
            if ((property === "minimum" && value > other) || (property === "maximum" && value < other)) {
                field.value = String(entry[property]);
                ui.notifications.warn("The resource maximum cannot be lower than its minimum.");
                return;
            }
        }
        entry[property] = value;
        this._saveScrollPosition();
        await this._updateNewResource(version, {additionalResources:resources});
    }

    async _onNewResourceTiedAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.newResourceTiedAction;
        const version = button.dataset.powerVersion ?? "base";
        const resource = this._getNewResourceForVersion(version);
        const tiedModifiers = Array.from(resource.tiedModifiers ?? []);

        if (action === "add") {
            const tied = createDefaultNewResourceTiedModifier();
            const selectedType = button.dataset.powerTiedModifierType;
            if (selectedType && Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, selectedType)) tied.modifierType = selectedType;
            tiedModifiers.push(tied);
        } else if (action === "remove") {
            const index = Number(button.dataset.powerTiedIndex);
            if (!Number.isInteger(index) || index < 0 || index >= tiedModifiers.length) return;
            tiedModifiers.splice(index, 1);
        } else return;

        this._saveScrollPosition();
        await this._updateNewResource(version, {tiedModifiers});
    }

    _getTogglesForVersion(version = "base") {
        if (version === "base") return normalizePowerToggles(this.item.system.toggles);
        const upgrade = this.item.system.upgrades?.[Number(version)];
        return getPowerTogglesForUpgrade(upgrade, this.item.system.upgrades ?? [], this.item.system.toggles);
    }

    async _saveTogglesForVersion(version, toggles) {
        const originalSystem = this.item.system;
        const normalized = normalizePowerToggles(toggles);
        const currentTypes = version === "base"
            ? [...getPowerModifierTypes(originalSystem)]
            : [...getPowerModifierTypes(originalSystem, originalSystem.upgrades?.[Number(version)])];
        const modifierTypes = [...new Set([...currentTypes, "toggle"] )];
        const upgrades = cloneData(originalSystem.upgrades);

        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.toggles = normalized;
            systemAfter.togglesConfigured = true;
            systemAfter.modifierTypes = modifierTypes;
            systemAfter.modifierTypesConfigured = true;
            systemAfter.upgrades = upgrades;
            await this.item.update({
                "system.toggles":normalized,
                "system.togglesConfigured":true,
                "system.modifierTypes":modifierTypes,
                "system.modifierTypesConfigured":true,
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence))
            });
            return;
        }

        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        upgrade.toggles = normalized;
        upgrade.togglesConfigured = true;
        upgrade.modifierTypes = modifierTypes;
        upgrade.modifierTypesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onToggleAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.powerToggleAction;
        const version = button.dataset.powerVersion ?? "base";
        const toggles = this._getTogglesForVersion(version);
        const toggleIndex = Number(button.dataset.powerToggleIndex);

        if (action === "add-toggle") toggles.push(createDefaultPowerToggle());
        else if (action === "remove-toggle") {
            if (!Number.isInteger(toggleIndex) || !toggles[toggleIndex]) return;
            toggles.splice(toggleIndex, 1);
        } else {
            const toggle = Number.isInteger(toggleIndex) ? toggles[toggleIndex] : null;
            const tiedIndex = Number(button.dataset.powerToggleTiedIndex);
            if (!toggle) return;
            if (action === "add-modifier") {
                const tied = createDefaultNewResourceTiedModifier();
                const selectedType = button.dataset.powerToggleModifierType;
                if (selectedType && Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, selectedType)) tied.modifierType = selectedType;
                toggle.tiedModifiers.push(tied);
            }
            else if (action === "remove-modifier") {
                if (!Number.isInteger(tiedIndex) || !toggle.tiedModifiers[tiedIndex]) return;
                toggle.tiedModifiers.splice(tiedIndex, 1);
            } else if (action === "add-tied-variation" || action === "remove-tied-variation") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                if (!modifier || !["abilities", "attributes"].includes(modifier.modifierType)) return;
                modifier.variations ??= [];
                const variationIndex = Number(button.dataset.powerToggleVariationIndex);
                if (action === "add-tied-variation") {
                    modifier.variations.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, activeByDefault:false, description:""});
                } else if (Number.isInteger(variationIndex) && modifier.variations[variationIndex]) modifier.variations.splice(variationIndex, 1);
                else return;
            } else if (action === "add-attack-variation" || action === "remove-attack-variation") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                const track = button.dataset.powerToggleAttackTrack;
                if (!modifier || !["attack", "damage"].includes(track)) return;
                modifier.attackModifiers = normalizeAttackModifiers(modifier.attackModifiers);
                const variations = modifier.attackModifiers[track].variations;
                const variationIndex = Number(button.dataset.powerToggleVariationIndex);
                if (action === "add-attack-variation") variations.push(createDefaultAttackModifierVariation(track));
                else if (Number.isInteger(variationIndex) && variations[variationIndex]) variations.splice(variationIndex, 1);
                else return;
            } else if (action === "add-special-roll-variation" || action === "remove-special-roll-variation") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                const modifierKey = button.dataset.powerToggleSpecialRoll;
                if (!modifier || !isSpecialRollModifierKey(modifierKey)) return;
                const settings = normalizeSpecialRollSettings(modifierKey, modifier[modifierKey]);
                const variationIndex = Number(button.dataset.powerToggleVariationIndex);
                if (action === "add-special-roll-variation") settings.variations.push(createDefaultRollModifierSettings());
                else if (Number.isInteger(variationIndex) && settings.variations[variationIndex]) settings.variations.splice(variationIndex, 1);
                else return;
                modifier[modifierKey] = settings;
            } else if (action === "add-immunity-rule" || action === "remove-immunity-rule") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                if (!modifier) return;
                const damageType = button.dataset.powerToggleDamageType;
                modifier.damageImmunities = changeDamageImmunityRules(modifier.damageImmunities, {
                    damageType,
                    action:action === "add-immunity-rule" ? "add" : "remove",
                    ruleIndex:Number(button.dataset.powerToggleRuleIndex)
                });
                if (!modifier.damageImmunities) return;
            } else if (action === "add-ignore-condition" || action === "remove-ignore-condition") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                if (!modifier) return;
                modifier.ignoreConditions = changeIgnoreConditionEntries(modifier.ignoreConditions, {
                    action:action === "add-ignore-condition" ? "add" : "remove",
                    condition:button.dataset.powerToggleCondition,
                    index:Number(button.dataset.powerToggleConditionIndex)
                });
                if (!modifier.ignoreConditions) return;
            } else return;
        }
        this._saveScrollPosition();
        try {
            await this._saveTogglesForVersion(version, toggles);
        } catch (error) {
            console.error("Beyond | Could not update Power Toggle", error);
            ui.notifications.error("Could not save this Toggle.");
        }
    }

    async _onToggleFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const version = field.dataset.powerVersion ?? "base";
        const toggles = this._getTogglesForVersion(version);
        const toggleIndex = Number(field.dataset.powerToggleIndex);
        const toggle = Number.isInteger(toggleIndex) ? toggles[toggleIndex] : null;
        if (!toggle) return;

        if (field.dataset.powerToggleField) {
            const property = field.dataset.powerToggleField;
            if (!Object.hasOwn({name:1, rollIndex:1}, property)) return;
            toggle[property] = property === "name"
                ? String(field.value ?? "").slice(0, 80)
                : String(field.value ?? "");
        } else {
            const tiedIndex = Number(field.dataset.powerToggleTiedIndex);
            const tied = toggle.tiedModifiers[tiedIndex];
            const path = String(field.dataset.powerToggleTiedField ?? "");
            if (!tied || !path || path.split(".").some(part => !/^(?:[a-zA-Z][a-zA-Z0-9]*|\d+)$/.test(part))) return;
            const previous = foundry.utils.getProperty(tied, path);
            let value;
            if (field.type === "checkbox") value = field.checked;
            else if (field.type === "number") {
                const raw = String(field.value ?? "").trim();
                value = raw === "" && field.dataset.nullable === "true" ? null : Number(raw);
                const minimum = field.min === "" ? Number.NEGATIVE_INFINITY : Number(field.min);
                const maximum = field.max === "" ? Number.POSITIVE_INFINITY : Number(field.max);
                if (value !== null && (!Number.isInteger(value) || value < minimum || value > maximum)) {
                    field.value = previous === null || previous === undefined ? "" : String(previous);
                    return;
                }
            } else value = String(field.value ?? "");
            if (path === "modifierType" && !Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, value)) return;
            if (path === "attributeKey" && !isValidAttributeModifierTarget(value)) return;
            if (path === "endOfRoundCard") {
                value = String(value ?? "").slice(0, 2000);
                field.value = value;
            }
            foundry.utils.setProperty(tied, path, value);
        }

        this._saveScrollPosition();
        try {
            await this._saveTogglesForVersion(version, toggles);
        } catch (error) {
            console.error("Beyond | Could not save Power Toggle fields", error);
            ui.notifications.error("Could not save this Toggle setting.");
        }
    }

    async _onModifierSectionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.powerModifierSectionAction;
        const type = button.dataset.powerModifierType;
        const version = button.dataset.powerVersion ?? "base";
        if (!Object.hasOwn(BEYONDER_MODIFIER_TYPES, type) || !["add", "remove"].includes(action)) return;
        if (action === "add") {
            const modifierSection = button.closest(".modifier-builder-shell")?.querySelector(".beyonder-power-modifiers");
            if (modifierSection) modifierSection.open = true;
        }
        this._saveScrollPosition();

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const upgradeIndex = version === "base" ? -1 : Number(version);
        const upgrade = upgradeIndex >= 0 ? upgrades[upgradeIndex] : null;
        if (upgradeIndex >= 0 && !upgrade) return;
        const effectiveVersion = upgrade
            ? getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence))
            : null;
        const modifierTypes = [...getPowerModifierTypes(originalSystem, upgrade, effectiveVersion)];
        const typeIndex = modifierTypes.indexOf(type);
        if (action === "add" && typeIndex < 0) modifierTypes.push(type);
        if (action === "remove" && typeIndex >= 0) modifierTypes.splice(typeIndex, 1);

        const update = {};
        const baseAfter = cloneData(originalSystem);
        const setVersionValue = (path, value) => {
            if (version === "base") {
                update[`system.${path}`] = value;
                foundry.utils.setProperty(baseAfter, path, cloneData(value));
            }
            else foundry.utils.setProperty(upgrade, path, value);
        };
        setVersionValue("modifierTypes", modifierTypes);
        setVersionValue("modifierTypesConfigured", true);

        if (type === "abilities" && action === "remove") {
            const settings = version === "base" ? migrateBaseSettings(this.item.system) : cloneData(upgrade.abilityModifiers ?? createDefaultAbilityModifiers());
            for (const setting of Object.values(settings)) setting.enabled = false;
            setVersionValue("abilityModifiers", settings);
            setVersionValue("abilityModifiersConfigured", true);
        } else if (type === "attributes" && action === "remove") {
            const settings = version === "base" ? migrateBaseAttributeSettings(this.item.system) : cloneData(upgrade.attributeModifiers ?? createDefaultAttributeModifiers());
            for (const setting of Object.values(settings)) setting.enabled = false;
            setVersionValue("attributeModifiers", settings);
            setVersionValue("attributeModifiersConfigured", true);
        } else if (type === "attackModifiers") {
            const settings = action === "remove"
                ? createDefaultAttackModifiers()
                : upgrade
                    ? effectiveVersion.attackModifiers
                    : normalizeAttackModifiers(originalSystem.attackModifiers);
            setVersionValue("attackModifiers", settings);
            setVersionValue("attackModifiersConfigured", true);
        } else if (Object.hasOwn({lossOfControlRoll:1, stabilityRoll:1, determinationRoll:1, sequenceRoll:1, ritualisticMagicRoll:1, divinationRoll:1}, type)) {
            const property = `${type}Modifier`;
            const settings = action === "remove"
                ? createDefaultSpecialRollSettings(property)
                : upgrade
                    ? effectiveVersion[property]
                    : normalizeSpecialRollSettings(property, originalSystem[property]);
            setVersionValue(property, settings);
            setVersionValue(`${property}Configured`, true);
        } else if (type === "unspecifiedRoll") {
            const settings = action === "remove"
                ? createDefaultUnspecifiedRollModifier()
                : upgrade
                    ? effectiveVersion.unspecifiedRoll
                    : normalizeUnspecifiedRollModifier(originalSystem.unspecifiedRoll);
            setVersionValue("unspecifiedRoll", settings);
            setVersionValue("unspecifiedRollConfigured", true);
        } else if (type === "reduceSanityPenalty") {
            const settings = action === "remove"
                ? createDefaultSanityPenaltyReduction()
                : upgrade
                    ? effectiveVersion.sanityPenaltyReduction
                    : normalizeSanityPenaltyReduction(originalSystem.sanityPenaltyReduction);
            setVersionValue("sanityPenaltyReduction", settings);
            setVersionValue("sanityPenaltyReductionConfigured", true);
        } else if (type === "reduceDamagePenalty") {
            const settings = action === "remove"
                ? createDefaultDamagePenaltyReduction()
                : upgrade
                    ? effectiveVersion.damagePenaltyReduction
                    : normalizeDamagePenaltyReduction(originalSystem.damagePenaltyReduction);
            setVersionValue("damagePenaltyReduction", settings);
            setVersionValue("damagePenaltyReductionConfigured", true);
        } else if (type === "movementSpeedIncrease") {
            const settings = action === "remove"
                ? createDefaultMovementSpeedIncrease()
                : upgrade
                    ? effectiveVersion.movementSpeedIncrease
                    : normalizeMovementSpeedIncrease(originalSystem.movementSpeedIncrease);
            setVersionValue("movementSpeedIncrease", settings);
            setVersionValue("movementSpeedIncreaseConfigured", true);
        } else if (type === "tiedItem") {
            const settings = action === "remove"
                ? createDefaultTiedItem()
                : normalizeTiedItem(upgrade
                    ? effectiveVersion?.tiedItem ?? originalSystem.tiedItem
                    : originalSystem.tiedItem);
            setVersionValue("tiedItem", settings);
            setVersionValue("tiedItemConfigured", action !== "remove");
        } else if (type === "mentalDamageBuffer") {
            setVersionValue("mentalDamageBuffer", action === "remove" ? 0 : Math.max(1, Math.trunc(Number(effectiveVersion?.mentalDamageBuffer ?? originalSystem.mentalDamageBuffer) || 0)));
            setVersionValue("mentalDamageBufferConfigured", true);
        } else if (type === "reduceDigestionTarget") {
            const inherited = upgrade
                ? effectiveVersion.digestionTargetReduction
                : originalSystem.digestionTargetReduction;
            setVersionValue("digestionTargetReduction", action === "remove" ? 0 : Math.max(0, Math.trunc(Number(inherited) || 0)));
            setVersionValue("digestionTargetReductionConfigured", true);
        } else if (type === "onTheBrink") {
            const settings = action === "remove"
                ? createDefaultOnTheBrinkModifier()
                : upgrade
                    ? effectiveVersion.onTheBrinkModifier
                    : normalizeOnTheBrinkModifier(originalSystem.onTheBrinkModifier);
            setVersionValue("onTheBrinkModifier", settings);
            setVersionValue("onTheBrinkModifierConfigured", true);
        } else if (type === "integrityRecovery") {
            let settings;
            if (version === "base") settings = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
            else settings = upgrade.integrityRecoveryConfigured === true
                ? normalizeIntegrityRecovery(upgrade.integrityRecovery)
                : getIntegrityRecoveryForUpgrade(upgrade, upgrades, this.item.system.integrityRecovery);
            settings.enabled = action === "add";
            settings.levels = null;
            setVersionValue("integrityRecovery", settings);
            setVersionValue("integrityRecoveryConfigured", true);
        } else if (type === "damageImmunities") {
            let settings;
            if (version === "base") settings = action === "remove"
                ? createDefaultDamageImmunities()
                : normalizeDamageImmunities(this.item.system.damageImmunities);
            else settings = action === "remove"
                ? createDefaultDamageImmunities()
                : getDamageImmunitiesForUpgrade(upgrade, upgrades, this.item.system.damageImmunities);
            setVersionValue("damageImmunities", settings);
            setVersionValue("damageImmunitiesConfigured", true);
        } else if (type === "damageLevelConversion") {
            const settings = action === "remove" ? createDefaultDamageLevelConversions()
                : (upgrade ? effectiveVersion.damageLevelConversions : normalizeDamageLevelConversions(originalSystem.damageLevelConversions));
            setVersionValue("damageLevelConversions", settings);
            setVersionValue("damageLevelConversionsConfigured", true);
        } else if (type === "changeAbilityCategory") {
            const settings = action === "remove" ? []
                : (upgrade ? effectiveVersion.abilityCategoryChanges : normalizeAbilityCategoryChanges(originalSystem.abilityCategoryChanges));
            setVersionValue("abilityCategoryChanges", settings);
            setVersionValue("abilityCategoryChangesConfigured", true);
        } else if (type === "ignoreConditions") {
            const settings = action === "remove"
                ? []
                : upgrade
                    ? getIgnoreConditionsForUpgrade(upgrade, upgrades, originalSystem.ignoreConditions)
                    : normalizeIgnoreConditions(originalSystem.ignoreConditions);
            setVersionValue("ignoreConditions", settings);
            setVersionValue("ignoreConditionsConfigured", true);
        } else if (type === "increaseAttributeCap") {
            const settings = action === "remove"
                ? []
                : upgrade
                    ? effectiveVersion.attributeCapIncreases
                    : normalizeAttributeCapIncreases(originalSystem.attributeCapIncreases);
            setVersionValue("attributeCapIncreases", settings);
            setVersionValue("attributeCapIncreasesConfigured", true);
        } else if (type === "endOfRoundCard") {
            const inheritedContent = upgrade
                ? effectiveVersion.endOfRoundCard
                : originalSystem.endOfRoundCard;
            setVersionValue("endOfRoundCard", action === "add" ? String(inheritedContent ?? "") : "");
            if (version !== "base") setVersionValue("endOfRoundCardConfigured", true);
        } else if (type === "newResource") {
            const inheritedResource = upgrade
                ? getNewResourceForUpgrade(upgrade, upgrades, originalSystem.newResource)
                : normalizeNewResource(originalSystem.newResource);
            setVersionValue("newResource", action === "add" ? inheritedResource : createDefaultNewResource());
            setVersionValue("newResourceConfigured", true);
        } else if (type === "toggle") {
            const inheritedToggles = upgrade
                ? getPowerTogglesForUpgrade(upgrade, upgrades, originalSystem.toggles)
                : normalizePowerToggles(originalSystem.toggles);
            setVersionValue("toggles", action === "add" ? inheritedToggles : []);
            setVersionValue("togglesConfigured", true);
        }

        try {
            if (version === "base") {
                baseAfter.upgrades = upgrades;
                update["system.upgrades"] = propagateModifierChangesToLowerVersions(
                    originalSystem,
                    baseAfter,
                    Number(originalSystem.sequence)
                );
                await this.item.update(update);
                return;
            }
            const systemAfter = cloneData(originalSystem);
            systemAfter.upgrades = upgrades;
            await this.item.update({
                "system.upgrades":propagateModifierChangesToLowerVersions(
                    originalSystem,
                    systemAfter,
                    Number(upgrade.sequence)
                )
            });
        } catch (error) {
            console.error("Beyond | Could not update Beyonder Power modifier types", error);
            ui.notifications.error("Could not save this modifier section.");
        }
    }

    _getNewResourceForVersion(version) {
        if (version === "base") return normalizeNewResource(this.item.system.newResource);
        const upgrade = this.item.system.upgrades?.[Number(version)];
        return getNewResourceForUpgrade(upgrade, this.item.system.upgrades ?? [], this.item.system.newResource);
    }

    _getIgnoreConditionsForVersion(version) {
        if (version === "base") return normalizeIgnoreConditions(this.item.system.ignoreConditions);
        const upgrade = this.item.system.upgrades?.[Number(version)];
        return getIgnoreConditionsForUpgrade(upgrade, this.item.system.upgrades ?? [], this.item.system.ignoreConditions);
    }

    async _saveIgnoreConditions(version, settings) {
        const originalSystem = this.item.system;
        const normalized = normalizeIgnoreConditions(settings);
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.ignoreConditions = normalized;
            systemAfter.ignoreConditionsConfigured = true;
            systemAfter.modifierTypes = [...new Set([...getPowerModifierTypes(originalSystem), "ignoreConditions"])];
            systemAfter.modifierTypesConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.ignoreConditions":normalized,
                "system.ignoreConditionsConfigured":true,
                "system.modifierTypes":systemAfter.modifierTypes,
                "system.modifierTypesConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        upgrade.ignoreConditions = normalized;
        upgrade.ignoreConditionsConfigured = true;
        upgrade.modifierTypes = [...new Set([...getPowerModifierTypes(originalSystem, originalSystem.upgrades?.[index]), "ignoreConditions"])];
        upgrade.modifierTypesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onAttributeCapIncreaseAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const action = button.dataset.powerAttributeCapAction;
        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const upgradeIndex = version === "base" ? -1 : Number(version);
        const upgrade = upgradeIndex >= 0 ? upgrades[upgradeIndex] : null;
        if (upgradeIndex >= 0 && !upgrade) return;
        const effective = upgrade ? getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)) : null;
        const current = upgrade
            ? upgrade.attributeCapIncreasesConfigured === true
                ? normalizeAttributeCapIncreases(upgrade.attributeCapIncreases)
                : effective.attributeCapIncreases
            : normalizeAttributeCapIncreases(originalSystem.attributeCapIncreases);
        const entries = changeAttributeCapIncreases(current, {
            action,
            target:button.closest(".attribute-cap-add")?.querySelector("[data-power-attribute-cap-target]")?.value,
            index:Number(button.dataset.powerAttributeCapIndex)
        });
        if (!entries) return;

        this._saveScrollPosition();
        if (!upgrade) {
            const systemAfter = cloneData(originalSystem);
            systemAfter.attributeCapIncreases = entries;
            systemAfter.attributeCapIncreasesConfigured = true;
            systemAfter.modifierTypes = [...new Set([...getPowerModifierTypes(originalSystem), "increaseAttributeCap"])];
            systemAfter.modifierTypesConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.attributeCapIncreases":entries,
                "system.attributeCapIncreasesConfigured":true,
                "system.modifierTypes":systemAfter.modifierTypes,
                "system.modifierTypesConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }
        upgrade.attributeCapIncreases = entries;
        upgrade.attributeCapIncreasesConfigured = true;
        upgrade.modifierTypes = [...new Set([...getPowerModifierTypes(originalSystem, upgrade, effective), "increaseAttributeCap"])];
        upgrade.modifierTypesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onAttributeCapIncreaseFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const version = field.dataset.powerVersion ?? "base";
        const index = Number(field.dataset.powerAttributeCapIndex);
        const property = field.dataset.powerAttributeCapField;
        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const upgradeIndex = version === "base" ? -1 : Number(version);
        const upgrade = upgradeIndex >= 0 ? upgrades[upgradeIndex] : null;
        if (upgradeIndex >= 0 && !upgrade) return;
        const effective = upgrade ? getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)) : null;
        const entries = upgrade
            ? upgrade.attributeCapIncreasesConfigured === true
                ? normalizeAttributeCapIncreases(upgrade.attributeCapIncreases)
                : effective.attributeCapIncreases
            : normalizeAttributeCapIncreases(originalSystem.attributeCapIncreases);
        const entry = entries[index];
        if (!entry || !Object.hasOwn({target:1, amount:1}, property)) return;
        if (property === "target") {
            if (!ATTRIBUTE_CAP_TARGET_OPTIONS.some(option => option.value === field.value)) return;
            entry.target = field.value;
        } else {
            const amount = Number(field.value);
            if (!Number.isInteger(amount) || amount < 1 || amount > 10) {
                field.value = String(entry.amount);
                ui.notifications.warn("Attribute cap increases must be whole numbers from 1 to 10.");
                return;
            }
            entry.amount = amount;
        }
        this._saveScrollPosition();
        if (!upgrade) {
            const systemAfter = cloneData(originalSystem);
            systemAfter.attributeCapIncreases = entries;
            systemAfter.attributeCapIncreasesConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.attributeCapIncreases":entries,
                "system.attributeCapIncreasesConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }
        upgrade.attributeCapIncreases = entries;
        upgrade.attributeCapIncreasesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onIgnoreConditionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const action = button.dataset.powerIgnoreConditionAction;
        const condition = button.dataset.powerIgnoreCondition;
        const index = Number(button.dataset.powerIgnoreConditionIndex);
        const tiedIndex = button.dataset.powerTiedIndex === undefined ? null : Number(button.dataset.powerTiedIndex);
        if (tiedIndex !== null) {
            const resource = this._getNewResourceForVersion(version);
            let changed = false;
            const tiedModifiers = resource.tiedModifiers.map((modifier, modifierIndex) => {
                if (modifierIndex !== tiedIndex) return modifier;
                const settings = changeIgnoreConditionEntries(modifier.ignoreConditions, {action, condition, index});
                if (!settings) return modifier;
                changed = true;
                return {...modifier, ignoreConditions:settings};
            });
            if (!changed) return;
            this._saveScrollPosition();
            try {
                await this._updateNewResource(version, {tiedModifiers});
            } catch (error) {
                console.error("Beyond | Could not update tied Ignore Condition modifier", error);
                ui.notifications.error("Could not save this Ignore Condition modifier.");
            }
            return;
        }
        const settings = changeIgnoreConditionEntries(this._getIgnoreConditionsForVersion(version), {action, condition, index});
        if (!settings) return;
        this._saveScrollPosition();
        try {
            await this._saveIgnoreConditions(version, settings);
        } catch (error) {
            console.error("Beyond | Could not update Beyonder Power Ignore Condition", error);
            ui.notifications.error("Could not save this Ignore Condition modifier.");
        }
    }

    async _onIgnoreConditionLevelChange(version, index, value, field, tiedIndex = null) {
        const sourceSettings = tiedIndex === null
            ? this._getIgnoreConditionsForVersion(version)
            : normalizeIgnoreConditions(this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.ignoreConditions);
        const {settings, valid} = setIgnoreConditionLevel(sourceSettings, index, value);
        if (!valid) {
            field.value = String(settings[index]?.levels ?? 1);
            return;
        }
        this._saveScrollPosition();
        if (tiedIndex === null) await this._saveIgnoreConditions(version, settings);
        else {
            const resource = this._getNewResourceForVersion(version);
            const tiedModifiers = resource.tiedModifiers.map((modifier, modifierIndex) => modifierIndex === tiedIndex
                ? {...modifier, ignoreConditions:settings}
                : modifier);
            await this._updateNewResource(version, {tiedModifiers});
        }
    }

    async _updateNewResource(version, changes) {
        const originalSystem = this.item.system;
        const newResource = normalizeNewResource({...this._getNewResourceForVersion(version), ...changes});
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.newResource = newResource;
            systemAfter.newResourceConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.newResource":newResource,
                "system.newResourceConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        if (!Number.isInteger(index) || !upgrades[index]) return;
        upgrades[index].newResource = newResource;
        upgrades[index].newResourceConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrades[index].sequence)
            )
        });
    }

    async _onFieldChange(event) {
        if (!this.isEditable) return;

        this._saveScrollPosition();

        const field = event.currentTarget;
        const property = field.dataset.powerField;
        const version = field.dataset.powerVersion ?? "base";
        const settingKey = field.dataset.powerAbility;
        const selectedUpgradeForVersion = version === "base" ? null : this.item.system.upgrades?.[Number(version)];
        const resolvedVersion = selectedUpgradeForVersion
            ? getEffectiveBeyonderPowerVersion(this.item.system, Number(selectedUpgradeForVersion.sequence))
            : null;

        try {
            const movementProperty = {
                movementSpeedIncreaseFlat:"flat",
                movementSpeedIncreasePercent:"percent"
            }[property];
            if (movementProperty) {
                const value = Number(field.value);
                if (!Number.isInteger(value) || value < 0 || value > 10000) {
                    ui.notifications.warn("Movement speed increase must be a whole number from 0 to 10,000.");
                    field.value = String(normalizeMovementSpeedIncrease(resolvedVersion?.movementSpeedIncrease ?? this.item.system.movementSpeedIncrease)[movementProperty]);
                    return;
                }
                await this._updateMovementSpeedIncrease(version, movementProperty, value);
                return;
            }
            if (property === "ignoreConditionLevels") {
                const index = Number(field.dataset.powerIgnoreConditionIndex);
                const tiedIndex = field.dataset.powerTiedIndex === undefined ? null : Number(field.dataset.powerTiedIndex);
                const value = Number(field.value);
                await this._onIgnoreConditionLevelChange(version, index, value, field, tiedIndex);
                return;
            }
            const newResourceProperties = {
                newResourceName:"name",
                newResourceMinimum:"minimum",
                newResourceMaximum:"maximum",
                newResourceTiedThreshold:"threshold",
                newResourceTiedModifierType:"modifierType",
                newResourceTiedAbilityKey:"abilityKey",
                newResourceTiedAttributeKey:"attributeKey",
                newResourceTiedModifier:"modifier",
                newResourceTiedDifficultyReduction:"difficultyReduction",
                newResourceTiedAutomaticSuccesses:"automaticSuccesses",
                newResourceTiedDoubleDice:"doubleDice",
                newResourceTiedDescription:"description",
                newResourceTiedAttackModifier:"attackModifiers",
                newResourceTiedAttackDifficultyReduction:"attackModifiers",
                newResourceTiedAttackAutomaticSuccesses:"attackModifiers",
                newResourceTiedAttackActiveByDefault:"attackModifiers",
                newResourceTiedAttackDescription:"attackModifiers",
                newResourceTiedAttackDamageMode:"attackModifiers",
                newResourceTiedAttackDamageLevel:"attackModifiers",
                newResourceTiedUnspecifiedRollModifier:"unspecifiedRoll",
                newResourceTiedUnspecifiedRollDifficultyReduction:"unspecifiedRoll",
                newResourceTiedUnspecifiedRollAutomaticSuccesses:"unspecifiedRoll",
                newResourceTiedUnspecifiedRollActiveByDefault:"unspecifiedRoll",
                newResourceTiedUnspecifiedRollDescription:"unspecifiedRoll",
                newResourceTiedDamagePenaltyReductionAmount:"damagePenaltyReduction",
                newResourceTiedDamagePenaltyReductionDescription:"damagePenaltyReduction",
                newResourceTiedMovementSpeedIncreaseFlat:"movementSpeedIncrease.flat",
                newResourceTiedMovementSpeedIncreasePercent:"movementSpeedIncrease.percent",
                newResourceTiedItemType:"tiedItem.itemType",
                newResourceTiedItemName:"tiedItem.name",
                newResourceTiedItemSlots:"tiedItem.slots",
                newResourceTiedItemDescription:"tiedItem.description",
                newResourceTiedItemWeaponType:"tiedItem.weaponType",
                newResourceTiedItemMeleeAttribute:"tiedItem.meleeAttribute",
                newResourceTiedItemMinimumRange:"tiedItem.minimumRange",
                newResourceTiedItemMaximumRange:"tiedItem.maximumRange",
                newResourceTiedItemDamageModifier:"tiedItem.damageModifier",
                newResourceTiedItemDamageType:"tiedItem.damageType",
                newResourceTiedItemShots:"tiedItem.shots",
                newResourceTiedItemArmorLayer:"tiedItem.armorLayer",
                newResourceTiedItemDefenseDice:"tiedItem.defenseDice",
                newResourceTiedItemMinimumStrength:"tiedItem.minimumStrength",
                newResourceTiedItemProtection:"tiedItem.protection",
                newResourceTiedItemProperty:"tiedItem.properties",
                newResourceTiedMentalDamageBuffer:"mentalDamageBuffer",
                newResourceTiedSanityPenaltyReductionAmount:"sanityPenaltyReduction",
                newResourceTiedDigestionTargetReduction:"digestionTargetReduction",
                newResourceTiedOnTheBrinkExtraDice:"onTheBrinkModifier.extraDice",
                newResourceTiedOnTheBrinkDifficultyReduction:"onTheBrinkModifier.difficultyReduction",
                newResourceTiedOnTheBrinkAutomaticSuccesses:"onTheBrinkModifier.automaticSuccesses",
                newResourceTiedEndOfRoundCard:"endOfRoundCard",
                newResourceTiedIntegrityRecoveryBashing:"integrityRecovery.entries.0.bashing",
                newResourceTiedIntegrityRecoveryLethal:"integrityRecovery.entries.0.lethal",
                newResourceTiedIntegrityRecoveryAggravated:"integrityRecovery.entries.0.aggravated",
                newResourceTiedIntegrityRecoveryTarget:"integrityRecovery.entries.0.target",
                newResourceTiedIntegrityRecoveryRollIndex:"integrityRecovery.entries.0.rollIndex"
            };
            if (Object.hasOwn(newResourceProperties, property)) {
                let key = newResourceProperties[property];
                const current = this._getNewResourceForVersion(version);
                const tiedIndex = Number(field.dataset.powerTiedIndex);
                const isTiedProperty = property.startsWith("newResourceTied");
                const currentTied = isTiedProperty ? current.tiedModifiers[tiedIndex] : null;
                if (isTiedProperty && (!Number.isInteger(tiedIndex) || !currentTied)) return;
                if (key === "attackModifiers") {
                    const track = field.dataset.powerAttackTrack;
                    const attackProperty = {
                        newResourceTiedAttackModifier:"modifier",
                        newResourceTiedAttackDifficultyReduction:"difficultyReduction",
                        newResourceTiedAttackAutomaticSuccesses:"automaticSuccesses",
                        newResourceTiedAttackActiveByDefault:"activeByDefault",
                        newResourceTiedAttackDescription:"description",
                        newResourceTiedAttackDamageMode:"damageMode",
                        newResourceTiedAttackDamageLevel:`damageLevels.${field.dataset.powerDamageType ?? ""}`
                    }[property];
                    if (!Object.hasOwn({attack:1, damage:1}, track) || !attackProperty || !isTiedProperty) return;
                    if (property === "newResourceTiedAttackDamageMode" && track !== "damage") return;
                    if (property === "newResourceTiedAttackDamageLevel" &&
                        (track !== "damage" || !DAMAGE_TYPE_OPTIONS.some(option => option.value === field.dataset.powerDamageType))) return;
                    key = `attackModifiers.${track}.${attackProperty}`;
                }
                if (key === "tiedItem.protection") {
                    const damageType = String(field.dataset.powerDamageType ?? "");
                    if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;
                    key = `tiedItem.protection.${damageType}`;
                }
                if (key === "tiedItem.properties") {
                    const propertyKey = String(field.dataset.powerProperty ?? "");
                    if (!Object.hasOwn({fast:1, piercing:1, concealable:1, throwable:1, nonlethal:1, entangling:1, twoHanded:1, improvised:1}, propertyKey)) return;
                    key = `tiedItem.properties.${propertyKey}`;
                }
                if (key === "unspecifiedRoll") {
                    const unspecifiedRollProperty = {
                        newResourceTiedUnspecifiedRollModifier:"modifier",
                        newResourceTiedUnspecifiedRollDifficultyReduction:"difficultyReduction",
                        newResourceTiedUnspecifiedRollAutomaticSuccesses:"automaticSuccesses",
                        newResourceTiedUnspecifiedRollActiveByDefault:"activeByDefault",
                        newResourceTiedUnspecifiedRollDescription:"description"
                    }[property];
                    if (!isTiedProperty || !unspecifiedRollProperty) return;
                    key = `unspecifiedRoll.${unspecifiedRollProperty}`;
                }
                if (key === "damagePenaltyReduction") {
                    const reductionProperty = {
                        newResourceTiedDamagePenaltyReductionAmount:"amount",
                        newResourceTiedDamagePenaltyReductionDescription:"description"
                    }[property];
                    if (!reductionProperty || !isTiedProperty) return;
                    key = `damagePenaltyReduction.${reductionProperty}`;
                }
                if (key === "sanityPenaltyReduction") {
                    if (property !== "newResourceTiedSanityPenaltyReductionAmount" || !isTiedProperty) return;
                    key = "sanityPenaltyReduction.amount";
                }
                let value;
                if (field.type === "checkbox") value = field.checked;
                else if (field.type === "number") {
                    const raw = String(field.value ?? "").trim();
                    value = isTiedProperty && key.startsWith("integrityRecovery.") && raw === ""
                        ? null
                        : key === "tiedItem.maximumRange" && raw === "" ? null : Number(raw);
                }
                else value = String(field.value ?? "");

                const numericLimits = {
                    minimum:[0, 100],
                    maximum:[0, 100],
                    threshold:[0, 100],
                    modifier:[-100, 100],
                    difficultyReduction:[-9, 9],
                    automaticSuccesses:[-100, 100],
                    "integrityRecovery.bashing":[0, 100],
                    "integrityRecovery.lethal":[0, 100],
                    "integrityRecovery.aggravated":[0, 100],
                    "attackModifiers.attack.modifier":[-100, 100],
                    "attackModifiers.damage.modifier":[-100, 100],
                    "attackModifiers.attack.difficultyReduction":[-9, 9],
                    "attackModifiers.damage.difficultyReduction":[-9, 9],
                    "attackModifiers.attack.automaticSuccesses":[-100, 100],
                    "attackModifiers.damage.automaticSuccesses":[-100, 100],
                    "unspecifiedRoll.modifier":[-100, 100],
                    "unspecifiedRoll.difficultyReduction":[-9, 9],
                    "unspecifiedRoll.automaticSuccesses":[-100, 100],
                    "damagePenaltyReduction.amount":[0, 5],
                    "movementSpeedIncrease.flat":[0, 10000],
                    "movementSpeedIncrease.percent":[0, 10000],
                    mentalDamageBuffer:[1, 100],
                    "sanityPenaltyReduction.amount":[1, 10],
                    digestionTargetReduction:[0, Number.MAX_SAFE_INTEGER],
                    "onTheBrinkModifier.extraDice":[0, 100],
                    "onTheBrinkModifier.difficultyReduction":[-9, 9],
                    "onTheBrinkModifier.automaticSuccesses":[-100, 100]
                };
                if (isTiedProperty && currentTied.modifierType === "increaseAttributeCap") {
                    numericLimits.modifier = [1, 10];
                }
                if (key.startsWith("attackModifiers.damage.damageLevels.")) numericLimits[key] = [0, 100];
                if (key.endsWith(".damageMode") && !["roll", "level"].includes(value)) return;
                if (Object.hasOwn(numericLimits, key) && value !== null) {
                    const [minimum, maximum] = numericLimits[key];
                    if (!Number.isInteger(value) || value < minimum || value > maximum) {
                        ui.notifications.warn(`New Resource ${key} must be a whole number from ${minimum} to ${maximum}.`);
                        const oldValue = key.startsWith("integrityRecovery.")
                            ? currentTied?.integrityRecovery?.[key.split(".")[1]]
                            : key.startsWith("attackModifiers.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : key.startsWith("damagePenaltyReduction.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : key.startsWith("movementSpeedIncrease.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : key.startsWith("sanityPenaltyReduction.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : key.startsWith("onTheBrinkModifier.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : key.startsWith("unspecifiedRoll.")
                                ? foundry.utils.getProperty(currentTied, key)
                            : (isTiedProperty ? currentTied?.[key] : current[key]);
                        field.value = String(oldValue ?? "");
                        return;
                    }
                }
                if (key === "name") value = value.trim().slice(0, 80);
                if (key === "description" || key.endsWith(".description")) value = value.slice(0, 200);
                if (key === "endOfRoundCard") value = value.slice(0, 2000);
                if (key === "modifierType" && !Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, value)) return;
                if (key === "tiedItem.itemType" && !["weapon", "armor", "shield", "container", "other"].includes(value)) return;
                if (key === "tiedItem.damageType" && !DAMAGE_TYPE_OPTIONS.some(option => option.value === value)) return;
                if (key === "abilityKey" && value !== "all" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === value)) return;
                if (key === "attributeKey" && !isValidAttributeModifierTarget(value)) return;

                const changes = isTiedProperty
                    ? {tiedModifiers:current.tiedModifiers.map((modifier, index) => {
                        if (index !== tiedIndex) return modifier;
                        if (key.startsWith("integrityRecovery.")) {
                            const integrityRecovery = normalizeIntegrityRecovery(modifier.integrityRecovery);
                            foundry.utils.setProperty(integrityRecovery, key.slice("integrityRecovery.".length), value);
                            return {
                                ...modifier,
                                integrityRecovery:{...integrityRecovery, enabled:true}
                            };
                        }
                        if (key.startsWith("attackModifiers.")) {
                            const attackModifiers = normalizeAttackModifiers(modifier.attackModifiers);
                            foundry.utils.setProperty(attackModifiers, key.slice("attackModifiers.".length), value);
                            return {...modifier, attackModifiers};
                        }
                        if (key.startsWith("damagePenaltyReduction.")) {
                            const damagePenaltyReduction = normalizeDamagePenaltyReduction(modifier.damagePenaltyReduction);
                            foundry.utils.setProperty(damagePenaltyReduction, key.slice("damagePenaltyReduction.".length), value);
                            return {...modifier, damagePenaltyReduction};
                        }
                        if (key.startsWith("movementSpeedIncrease.")) {
                            const movementSpeedIncrease = normalizeMovementSpeedIncrease(modifier.movementSpeedIncrease);
                            foundry.utils.setProperty(movementSpeedIncrease, key.slice("movementSpeedIncrease.".length), value);
                            return {...modifier, movementSpeedIncrease};
                        }
                        if (key.startsWith("sanityPenaltyReduction.")) {
                            const sanityPenaltyReduction = normalizeSanityPenaltyReduction(modifier.sanityPenaltyReduction);
                            foundry.utils.setProperty(sanityPenaltyReduction, key.slice("sanityPenaltyReduction.".length), value);
                            return {...modifier, sanityPenaltyReduction};
                        }
                        if (key.startsWith("onTheBrinkModifier.")) {
                            const onTheBrinkModifier = normalizeOnTheBrinkModifier(modifier.onTheBrinkModifier);
                            foundry.utils.setProperty(onTheBrinkModifier, key.slice("onTheBrinkModifier.".length), value);
                            return {...modifier, onTheBrinkModifier};
                        }
                        if (key.startsWith("unspecifiedRoll.")) {
                            const unspecifiedRoll = normalizeUnspecifiedRollModifier(modifier.unspecifiedRoll);
                            foundry.utils.setProperty(unspecifiedRoll, key.slice("unspecifiedRoll.".length), value);
                            return {...modifier, unspecifiedRoll};
                        }
                        if (key.startsWith("tiedItem.")) {
                            const tiedItem = normalizeTiedItem(modifier.tiedItem);
                            foundry.utils.setProperty(tiedItem, key.slice("tiedItem.".length), value);
                            return {...modifier, tiedItem:normalizeTiedItem(tiedItem)};
                        }
                        return {...modifier, [key]:value};
                    })}
                    : {[key]:value};
                if (!isTiedProperty && key === "minimum" && value > current.maximum) changes.maximum = value;
                if (!isTiedProperty && key === "maximum" && value < current.minimum) {
                    ui.notifications.warn("The maximum amount cannot be lower than the minimum amount.");
                    field.value = String(current.maximum);
                    return;
                }
                await this._updateNewResource(version, changes);
                return;
            }

            const attackModifierProperty = {
                attackModifierModifier:"modifier",
                attackModifierDifficultyReduction:"difficultyReduction",
                attackModifierAutomaticSuccesses:"automaticSuccesses",
                attackModifierActiveByDefault:"activeByDefault",
                attackModifierDescription:"description",
                attackModifierDamageMode:"damageMode",
                attackModifierDamageLevel:"damageLevel"
            }[property];
            if (attackModifierProperty) {
                const track = field.dataset.powerAttackTrack;
                const variationIndex = field.dataset.powerAttackVariationIndex === undefined
                    ? null
                    : Number(field.dataset.powerAttackVariationIndex);
                if (!Object.hasOwn({attack:1, damage:1}, track)) return;
                if (variationIndex !== null && (!Number.isInteger(variationIndex) || variationIndex < 0)) return;
                let value;
                if (attackModifierProperty === "activeByDefault") value = field.checked;
                else if (attackModifierProperty === "description") value = String(field.value ?? "").slice(0, 200);
                else if (attackModifierProperty === "damageMode") {
                    if (track !== "damage" || !["roll", "level"].includes(field.value)) return;
                    value = field.value;
                }
                else if (attackModifierProperty === "damageLevel") {
                    const damageType = field.dataset.powerDamageType;
                    value = Number(field.value);
                    if (track !== "damage" || !DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType) ||
                        !Number.isInteger(value) || value < 0 || value > 100) return;
                    await this._updateAttackModifier(version, track, `damageLevels.${damageType}`, value, variationIndex);
                    return;
                }
                else {
                    value = Number(field.value);
                    const [minimum, maximum] = attackModifierProperty === "modifier"
                        ? [-100, 100]
                        : attackModifierProperty === "difficultyReduction" ? [-9, 9] : [-100, 100];
                    if (!Number.isInteger(value) || value < minimum || value > maximum) {
                        ui.notifications.warn(`Attack modifier must be a whole number from ${minimum} to ${maximum}.`);
                        const upgrade = this.item.system.upgrades?.[Number(version)];
                        const settings = version === "base"
                            ? normalizeAttackModifiers(this.item.system.attackModifiers)
                            : resolvedVersion.attackModifiers;
                        const current = variationIndex === null ? settings[track] : settings[track].variations[variationIndex];
                        field.value = String(current?.[attackModifierProperty] ?? 0);
                        return;
                    }
                }
                await this._updateAttackModifier(version, track, attackModifierProperty, value, variationIndex);
                return;
            }

            const unspecifiedRollProperty = {
                unspecifiedRollModifier:"modifier",
                unspecifiedRollDifficultyReduction:"difficultyReduction",
                unspecifiedRollAutomaticSuccesses:"automaticSuccesses",
                unspecifiedRollActiveByDefault:"activeByDefault",
                unspecifiedRollDescription:"description"
            }[property];
            if (Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, unspecifiedRollProperty)) {
                let value;
                if (unspecifiedRollProperty === "activeByDefault") value = field.checked;
                else if (unspecifiedRollProperty === "description") value = String(field.value ?? "").slice(0, 200);
                else {
                    value = Number(field.value);
                    const [minimum, maximum] = unspecifiedRollProperty === "modifier"
                        ? [-100, 100]
                        : unspecifiedRollProperty === "difficultyReduction" ? [-9, 9] : [-100, 100];
                    if (!Number.isInteger(value) || value < minimum || value > maximum) {
                        ui.notifications.warn(`Unspecified Roll modifier must be a whole number from ${minimum} to ${maximum}.`);
                        const settings = version === "base"
                            ? normalizeUnspecifiedRollModifier(this.item.system.unspecifiedRoll)
                            : resolvedVersion.unspecifiedRoll;
                        field.value = String(settings[unspecifiedRollProperty] ?? 0);
                        return;
                    }
                }
                await this._updateUnspecifiedRollModifier(version, unspecifiedRollProperty, value);
                return;
            }

            const damagePenaltyReductionProperty = {
                damagePenaltyReductionAmount:"amount",
                damagePenaltyReductionActiveByDefault:"activeByDefault",
                damagePenaltyReductionDescription:"description"
            }[property];
            if (damagePenaltyReductionProperty) {
                let value;
                if (damagePenaltyReductionProperty === "activeByDefault") value = field.checked;
                else if (damagePenaltyReductionProperty === "description") value = String(field.value ?? "").slice(0, 200);
                else {
                    value = Number(field.value);
                    if (!Number.isInteger(value) || value < 0 || value > 5) {
                        ui.notifications.warn("Damage penalty reduction must be a whole number from 0 to 5.");
                        const settings = version === "base"
                            ? normalizeDamagePenaltyReduction(this.item.system.damagePenaltyReduction)
                            : resolvedVersion.damagePenaltyReduction;
                        field.value = String(settings.amount);
                        return;
                    }
                }
                await this._updateDamagePenaltyReduction(version, damagePenaltyReductionProperty, value);
                return;
            }

            if (property === "mentalDamageBufferAmount") {
                const amount = Number(field.value);
                if (!Number.isInteger(amount) || amount < 0 || amount > 100) {
                    ui.notifications.warn("Mental damage buffer must be a whole number from 0 to 100.");
                    field.value = String(Math.max(0, Math.min(100, Math.trunc(Number(resolvedVersion.mentalDamageBuffer) || 0))));
                    return;
                }
                await this._updateMentalDamageBuffer(version, amount);
                return;
            }

            if (property === "sanityPenaltyReductionAmount") {
                const amount = Number(field.value);
                if (!Number.isInteger(amount) || amount < 1 || amount > 10) {
                    ui.notifications.warn("Sanity penalty reduction must be a whole number from 1 to 10.");
                    const settings = version === "base"
                        ? normalizeSanityPenaltyReduction(this.item.system.sanityPenaltyReduction)
                        : resolvedVersion.sanityPenaltyReduction;
                    field.value = String(settings.amount);
                    return;
                }
                await this._updateSanityPenaltyReduction(version, amount);
                return;
            }

            if (property === "digestionTargetReductionAmount") {
                const amount = Number(field.value);
                if (!Number.isSafeInteger(amount) || amount < 0) {
                    ui.notifications.warn("Digestion target reduction must be a non-negative whole number.");
                    field.value = String(version === "base"
                        ? Number(this.item.system.digestionTargetReduction) || 0
                        : resolvedVersion.digestionTargetReduction);
                    return;
                }
                await this._updateDigestionTargetReduction(version, amount);
                return;
            }

            const onTheBrinkProperty = {
                onTheBrinkExtraDice:"extraDice",
                onTheBrinkDifficultyReduction:"difficultyReduction",
                onTheBrinkAutomaticSuccesses:"automaticSuccesses"
            }[property];
            if (Object.hasOwn({extraDice:1, difficultyReduction:1, automaticSuccesses:1}, onTheBrinkProperty)) {
                const ranges = {extraDice:[0, 100], difficultyReduction:[-9, 9], automaticSuccesses:[-100, 100]};
                const [minimum, maximum] = ranges[onTheBrinkProperty];
                const value = Number(field.value);
                if (!Number.isInteger(value) || value < minimum || value > maximum) {
                    ui.notifications.warn(`On the Brink modifier must be a whole number from ${minimum} to ${maximum}.`);
                    const settings = version === "base"
                        ? normalizeOnTheBrinkModifier(this.item.system.onTheBrinkModifier)
                        : resolvedVersion.onTheBrinkModifier;
                    field.value = String(settings[onTheBrinkProperty]);
                    return;
                }
                await this._updateOnTheBrinkModifier(version, onTheBrinkProperty, value);
                return;
            }

            if (property === "abilityEnabled" || property === "abilityModifier" || property === "abilityDifficultyReduction" || property === "abilityAutomaticSuccesses" || property === "abilityActiveByDefault" || property === "abilityDescription" ||
                property === "attributeEnabled" || property === "attributeModifier" || property === "attributeDifficultyReduction" || property === "attributeAutomaticSuccesses" || property === "attributeDoubleDice" || property === "attributeActiveByDefault" || property === "attributeDescription") {
                await this._updatePowerSetting({
                    version,
                    settingKey,
                    property,
                    variationIndex:field.dataset.powerModifierVariationIndex === undefined
                        ? null
                        : Number(field.dataset.powerModifierVariationIndex),
                    value:property.endsWith("Enabled") || property.endsWith("DoubleDice") || property.endsWith("ActiveByDefault")
                        ? field.checked
                        : property.endsWith("Modifier") || property.endsWith("DifficultyReduction") || property.endsWith("AutomaticSuccesses") ? Number(field.value) : field.value
                });
                return;
            }

            const recoveryProperty = {
                integrityRecoveryBashing:"bashing",
                integrityRecoveryLethal:"lethal",
                integrityRecoveryAggravated:"aggravated"
            }[property];
            if (property === "integrityRecoveryEnabled" || recoveryProperty) {
                let value;
                if (property === "integrityRecoveryEnabled") {
                    value = field.checked;
                } else {
                    const raw = String(field.value ?? "").trim();
                    value = raw === "" ? null : Number(raw);
                    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 100)) {
                        ui.notifications.warn("Integrity recovery must be blank or a whole number from 0 to 100.");
                        const recovery = version === "base"
                            ? normalizeIntegrityRecovery(this.item.system.integrityRecovery)
                            : normalizeIntegrityRecovery(this.item.system.upgrades?.[Number(version)]?.integrityRecovery);
                        if (version === "base") {
                            field.value = String(recovery[recoveryProperty] ?? "");
                        } else {
                            field.value = String(recovery[recoveryProperty] ?? "");
                        }
                        return;
                    }
                }
                await this._updateIntegrityRecovery(version, property === "integrityRecoveryEnabled" ? "enabled" : recoveryProperty, value);
                return;
            }

            if (["damageImmunityEffect", "damageImmunityAmount", "damageImmunityLimit", "damageImmunityChangeTo", "damageImmunityDescription"].includes(property)) {
                const damageType = field.dataset.powerDamageType;
                const ruleIndex = Number(field.dataset.powerDamageRuleIndex);
                const tiedIndex = field.dataset.powerTiedIndex === undefined ? null : Number(field.dataset.powerTiedIndex);
                if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;
                if (!Number.isInteger(ruleIndex) || ruleIndex < 0) return;
                let value;
                if (property === "damageImmunityAmount") {
                    value = Number(field.value);
                    if (!Number.isInteger(value) || value < 1 || value > 100) {
                        ui.notifications.warn("Damage reduction must be a whole number from 1 to 100.");
                        const tiedSettings = Number.isInteger(tiedIndex)
                            ? this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.damageImmunities
                            : null;
                        const settings = Number.isInteger(tiedIndex)
                            ? normalizeDamageImmunities(tiedSettings)
                            : (version === "base"
                                ? normalizeDamageImmunities(this.item.system.damageImmunities)
                                : getDamageImmunitiesForUpgrade(this.item.system.upgrades?.[Number(version)], this.item.system.upgrades ?? [], this.item.system.damageImmunities));
                        field.value = String(settings[damageType]?.rules?.[ruleIndex]?.amount ?? 1);
                        return;
                    }
                } else if (property === "damageImmunityLimit") {
                    const raw = String(field.value ?? "").trim();
                    value = raw === "" ? null : Number(raw);
                    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 100)) {
                        ui.notifications.warn("Damage immunity limit must be empty or a whole number from 1 to 100.");
                        const tiedSettings = Number.isInteger(tiedIndex)
                            ? this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.damageImmunities
                            : null;
                        const settings = Number.isInteger(tiedIndex)
                            ? normalizeDamageImmunities(tiedSettings)
                            : (version === "base"
                                ? normalizeDamageImmunities(this.item.system.damageImmunities)
                                : getDamageImmunitiesForUpgrade(this.item.system.upgrades?.[Number(version)], this.item.system.upgrades ?? [], this.item.system.damageImmunities));
                        field.value = settings[damageType]?.rules?.[ruleIndex]?.limit ?? "";
                        return;
                    }
                } else if (property === "damageImmunityEffect") {
                    if (!Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, field.value)) return;
                    value = field.value;
                } else if (property === "damageImmunityChangeTo") {
                    if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === field.value)) return;
                    value = field.value;
                } else value = String(field.value ?? "").slice(0, 200);

                await this._updateDamageImmunity(version, damageType, ruleIndex, property, value, tiedIndex);
                return;
            }

            if (property === "upgradeSequence") {
                const upgrades = cloneData(this.item.system.upgrades);
                const index = Number(field.dataset.upgradeIndex);
                const sequence = Number(field.value);
                const baseSequence = Number(this.item.system.sequence);

                if (!Number.isInteger(index) || !upgrades[index] || !Number.isInteger(sequence) || sequence < 0 || sequence >= baseSequence) return;
                if (upgrades.some((upgrade, upgradeIndex) => upgradeIndex !== index && Number(upgrade.sequence) === sequence)) {
                    ui.notifications.warn("Another upgrade already uses that Sequence.");
                    field.value = String(this.item.system.upgrades[index].sequence);
                    return;
                }

                upgrades[index].sequence = sequence;
                await this.item.update({"system.upgrades":upgrades});
                return;
            }

            if (property === "upgradeDescription") {
                const upgrades = cloneData(this.item.system.upgrades);
                const index = Number(field.dataset.upgradeIndex);
                if (!Number.isInteger(index) || !upgrades[index]) return;

                upgrades[index].description = String(field.value ?? "").slice(0, 2000);
                await this.item.update({"system.upgrades":upgrades});
                return;
            }

            if (property === "upgradeSpiritualityCostModifier") {
                const upgrades = cloneData(this.item.system.upgrades);
                const index = Number(field.dataset.upgradeIndex);
                const value = Number(field.value);
                if (!Number.isInteger(index) || !upgrades[index]) return;
                if (!Number.isInteger(value) || value < -20 || value > 20) {
                    ui.notifications.warn("Spirituality cost changes must be whole numbers from -20 to 20.");
                    field.value = String(upgrades[index].spiritualityCostModifier ?? 0);
                    return;
                }
                upgrades[index].spiritualityCostModifier = value;
                await this.item.update({"system.upgrades":upgrades});
                return;
            }

            if (property === "endOfRoundCard") {
                const value = String(field.value ?? "").slice(0, 2000);
                if (version === "base") {
                    const originalSystem = this.item.system;
                    const systemAfter = cloneData(originalSystem);
                    systemAfter.endOfRoundCard = value;
                    systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                        originalSystem,
                        systemAfter,
                        Number(originalSystem.sequence)
                    );
                    await this.item.update({
                        "system.endOfRoundCard":value,
                        "system.upgrades":systemAfter.upgrades
                    });
                } else {
                    const originalSystem = this.item.system;
                    const upgrades = cloneData(originalSystem.upgrades);
                    const index = Number(version);
                    if (!Number.isInteger(index) || !upgrades[index]) return;
                    upgrades[index].endOfRoundCard = value;
                    upgrades[index].endOfRoundCardConfigured = true;
                    const systemAfter = cloneData(originalSystem);
                    systemAfter.upgrades = upgrades;
                    await this.item.update({
                        "system.upgrades":propagateModifierChangesToLowerVersions(
                            originalSystem,
                            systemAfter,
                            Number(upgrades[index].sequence)
                        )
                    });
                }
                return;
            }

            let value = field.value;
            if (property === "spiritualityCost") {
                value = Number(value);
                if (!Number.isInteger(value) || value < 0 || value > 20) {
                    ui.notifications.warn("Spirituality cost must be a whole number from 0 to 20.");
                    field.value = String(this.item.system.spiritualityCost ?? 0);
                    return;
                }
            }
            if (property === "sequence") {
                value = Number(value);
                if (!Number.isInteger(value) || value < 0 || value > 9) return;
                const hasInvalidUpgrade = (this.item.system.upgrades ?? []).some(upgrade => Number(upgrade.sequence) >= value);
                if (hasInvalidUpgrade) {
                    ui.notifications.warn("The original Sequence must be higher than every upgrade Sequence.");
                    field.value = String(this.item.system.sequence);
                    return;
                }
            }

            if (property === "name") {
                await this.item.update({name:value});
                return;
            }

            if (property === "tags") {
                await this.item.update({"system.tags":normalizeBeyonderPowerTags(value)});
                return;
            }

            await this.item.update({[`system.${property}`]:value});
        } catch (error) {
            console.error("Beyond | Could not update Beyonder Power", error);
            ui.notifications.error("Could not save Beyonder Power changes.");
        }
    }

    async _updatePowerSetting({version, settingKey, property, value, variationIndex = null}) {
        const isAttribute = property.startsWith("attribute");
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!settingKey || (isAttribute
            ? !isValidAttributeModifierTarget(settingKey)
            : settingKey !== "all" && !options.some(option => option.fieldKey === settingKey))) return;

        if (property.endsWith("Modifier") && (!Number.isInteger(value) || value < -100 || value > 100)) {
            ui.notifications.warn("Power modifiers must be whole numbers between -100 and 100.");
            return;
        }
        if (property.endsWith("DifficultyReduction") && (!Number.isInteger(value) || value < -9 || value > 9)) {
            ui.notifications.warn("Difficulty reduction must be a whole number from -9 to 9.");
            return;
        }
        if (property.endsWith("AutomaticSuccesses") && (!Number.isInteger(value) || value < -100 || value > 100)) {
            ui.notifications.warn("Automatic successes must be a whole number from -100 to 100.");
            return;
        }
        if (property.endsWith("DoubleDice") && typeof value !== "boolean") return;
        if (property.endsWith("ActiveByDefault") && typeof value !== "boolean") return;

        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const configuredKey = isAttribute ? "attributeModifiersConfigured" : "abilityModifiersConfigured";
        const createDefaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;

        if (version === "base") {
            const settings = isAttribute
                ? migrateBaseAttributeSettings(this.item.system)
                : migrateBaseSettings(this.item.system);
            settings[settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]};
            settings[settingKey].variations ??= [];
            const target = variationIndex === null
                ? settings[settingKey]
                : settings[settingKey].variations?.[variationIndex];
            if (!target || (variationIndex !== null && (!Number.isInteger(variationIndex) || variationIndex < 0))) return;
            if (property.endsWith("Enabled")) target.enabled = value;
            else if (property.endsWith("ActiveByDefault")) target.activeByDefault = value;
            else if (property.endsWith("Modifier")) target.modifier = value;
            else if (property.endsWith("DifficultyReduction")) target.difficultyReduction = value;
            else if (property.endsWith("AutomaticSuccesses")) target.automaticSuccesses = value;
            else if (property.endsWith("DoubleDice")) target.doubleDice = value;
            else target.description = String(value ?? "").slice(0, 200);

            const originalSystem = this.item.system;
            const systemAfter = cloneData(originalSystem);
            systemAfter[settingsKey] = settings;
            systemAfter[configuredKey] = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                [`system.${settingsKey}`]:settings,
                [`system.${configuredKey}`]:true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;

        upgrade[settingsKey] ??= createDefaults();
        upgrade[settingsKey][settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]};
        upgrade[settingsKey][settingKey].variations ??= [];
        const target = variationIndex === null
            ? upgrade[settingsKey][settingKey]
            : upgrade[settingsKey][settingKey].variations?.[variationIndex];
        if (!target || (variationIndex !== null && (!Number.isInteger(variationIndex) || variationIndex < 0))) return;
        if (property.endsWith("Enabled")) target.enabled = value;
        else if (property.endsWith("ActiveByDefault")) target.activeByDefault = value;
        else if (property.endsWith("Modifier")) target.modifier = value;
        else if (property.endsWith("DifficultyReduction")) target.difficultyReduction = value;
        else if (property.endsWith("AutomaticSuccesses")) target.automaticSuccesses = value;
        else if (property.endsWith("DoubleDice")) target.doubleDice = value;
        else target.description = String(value ?? "").slice(0, 200);
        upgrade[configuredKey] = true;

        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _onModifierVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const kind = button.dataset.powerModifierVariationKind;
        const settingKey = button.dataset.powerAbility;
        const version = button.dataset.powerVersion ?? "base";
        const action = button.dataset.powerModifierVariationAction;
        const variationIndex = Number(button.dataset.powerModifierVariationIndex);
        const isAttribute = kind === "attribute";
        if (!isAttribute && kind !== "ability") return;
        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const createDefaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        let settings;
        if (version === "base") {
            settings = isAttribute ? migrateBaseAttributeSettings(this.item.system) : migrateBaseSettings(this.item.system);
        } else {
            const upgrade = this.item.system.upgrades?.[Number(version)];
            if (!upgrade) return;
            settings = cloneData(upgrade[settingsKey] ?? createDefaults());
        }
        const setting = settings[settingKey];
        if (!setting) return;
        setting.variations ??= [];
        if (action === "add") {
            setting.variations.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, activeByDefault:false, description:""});
        } else if (action === "remove" && Number.isInteger(variationIndex) && setting.variations[variationIndex]) {
            setting.variations.splice(variationIndex, 1);
        } else return;

        this._saveScrollPosition();
        const configuredKey = `${settingsKey}Configured`;
        const originalSystem = this.item.system;
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter[settingsKey] = settings;
            systemAfter[configuredKey] = true;
            await this.item.update({
                [`system.${settingsKey}`]:settings,
                [`system.${configuredKey}`]:true,
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence))
            });
        } else {
            const upgrades = cloneData(originalSystem.upgrades);
            const upgrade = upgrades[Number(version)];
            if (!upgrade) return;
            upgrade[settingsKey] = settings;
            upgrade[configuredKey] = true;
            const systemAfter = cloneData(originalSystem);
            systemAfter.upgrades = upgrades;
            await this.item.update({
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
            });
        }
    }

    async _updateIntegrityRecovery(version, changes, value) {
        const updates = typeof changes === "string" ? {[changes]:value} : changes;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeIntegrityRecovery(originalSystem.integrityRecovery);
            Object.assign(settings, updates);
            settings.levels = null;
            const systemAfter = cloneData(originalSystem);
            systemAfter.integrityRecovery = settings;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.integrityRecovery":settings,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        if (upgrade.integrityRecoveryConfigured !== true) {
            upgrade.integrityRecovery = getIntegrityRecoveryForUpgrade(
                upgrade,
                upgrades,
                this.item.system.integrityRecovery
            );
        } else {
            upgrade.integrityRecovery = normalizeIntegrityRecovery(upgrade.integrityRecovery);
        }
        Object.assign(upgrade.integrityRecovery, updates);
        upgrade.integrityRecovery.levels = null;
        upgrade.integrityRecoveryConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _onIntegrityRecoveryAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const action = button.dataset.powerIntegrityRecoveryAction;
        const settings = version === "base"
            ? normalizeIntegrityRecovery(this.item.system.integrityRecovery)
            : getIntegrityRecoveryForUpgrade(
                this.item.system.upgrades?.[Number(version)],
                this.item.system.upgrades ?? [],
                this.item.system.integrityRecovery
            );
        const entries = Array.from(settings.entries ?? []);
        if (action === "add") entries.push(createDefaultIntegrityRecoveryEntry());
        else if (action === "remove") {
            const index = Number(button.dataset.powerIntegrityRecoveryIndex);
            if (!Number.isInteger(index) || !entries[index]) return;
            entries.splice(index, 1);
        } else return;
        this._saveScrollPosition();
        await this._updateIntegrityRecovery(version, {entries, enabled:entries.length > 0});
    }

    async _onIntegrityRecoveryEntryChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const version = field.dataset.powerVersion ?? "base";
        const index = Number(field.dataset.powerIntegrityRecoveryIndex);
        const property = field.dataset.powerIntegrityRecoveryEntryField;
        if (!Number.isInteger(index) || index < 0 || !Object.hasOwn({bashing:1, lethal:1, aggravated:1, target:1, rollIndex:1}, property)) return;
        const settings = version === "base"
            ? normalizeIntegrityRecovery(this.item.system.integrityRecovery)
            : getIntegrityRecoveryForUpgrade(
                this.item.system.upgrades?.[Number(version)],
                this.item.system.upgrades ?? [],
                this.item.system.integrityRecovery
            );
        const entry = settings.entries[index];
        if (!entry) return;
        let value;
        if (["bashing", "lethal", "aggravated"].includes(property)) {
            const raw = String(field.value ?? "").trim();
            value = raw === "" ? null : Number(raw);
            if (value !== null && (!Number.isInteger(value) || value < 0 || value > 100)) {
                ui.notifications.warn("Integrity recovery must be blank or a whole number from 0 to 100.");
                field.value = String(entry[property] ?? "");
                return;
            }
        } else if (property === "target") {
            if (!Object.hasOwn({player:1, target:1, both:1}, field.value)) return;
            value = field.value;
        } else value = String(field.value ?? "").trim();
        entry[property] = value;
        settings.enabled = true;
        this._saveScrollPosition();
        await this._updateIntegrityRecovery(version, {entries:settings.entries, enabled:true});
    }

    async _updateAttackModifier(version, track, property, value, variationIndex = null) {
        if (!Object.hasOwn({attack:1, damage:1}, track) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1, damageMode:1}, property) &&
            !/^damageLevels\.(bashing|lethal|aggravated|mental|spiritual)$/.test(property)) return;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeAttackModifiers(originalSystem.attackModifiers);
            const target = variationIndex === null ? settings[track] : settings[track].variations[variationIndex];
            if (!target) return;
            foundry.utils.setProperty(target, property, value);
            const systemAfter = cloneData(originalSystem);
            systemAfter.attackModifiers = settings;
            systemAfter.attackModifiersConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.attackModifiers":settings,
                "system.attackModifiersConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).attackModifiers;
        const target = variationIndex === null ? settings[track] : settings[track].variations[variationIndex];
        if (!target) return;
        foundry.utils.setProperty(target, property, value);
        upgrade.attackModifiers = settings;
        upgrade.attackModifiersConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _onAttackVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.powerAttackVariationAction;
        const track = button.dataset.powerAttackTrack;
        const version = button.dataset.powerVersion ?? "base";
        const index = Number(button.dataset.powerAttackVariationIndex);
        if (!Object.hasOwn({attack:1, damage:1}, track)) return;
        const originalSystem = this.item.system;
        const upgradeIndex = version === "base" ? -1 : Number(version);
        const sourceUpgrade = upgradeIndex >= 0 ? originalSystem.upgrades?.[upgradeIndex] : null;
        if (upgradeIndex >= 0 && !sourceUpgrade) return;
        const settings = upgradeIndex < 0
            ? normalizeAttackModifiers(originalSystem.attackModifiers)
            : getEffectiveBeyonderPowerVersion(originalSystem, Number(sourceUpgrade.sequence)).attackModifiers;
        if (action === "add") settings[track].variations.push(createDefaultAttackModifierVariation(track));
        else if (action === "remove" && Number.isInteger(index) && settings[track].variations[index]) settings[track].variations.splice(index, 1);
        else return;

        this._saveScrollPosition();
        if (upgradeIndex < 0) {
            const systemAfter = cloneData(originalSystem);
            systemAfter.attackModifiers = settings;
            systemAfter.attackModifiersConfigured = true;
            const propagated = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.attackModifiers":settings,
                "system.attackModifiersConfigured":true,
                "system.upgrades":propagated
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const upgrade = upgrades[upgradeIndex];
        if (!upgrade) return;
        upgrade.attackModifiers = settings;
        upgrade.attackModifiersConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _updateUnspecifiedRollModifier(version, property, value) {
        if (!Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1, additionalRules:1}, property)) return;
        this._saveScrollPosition();
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeUnspecifiedRollModifier(originalSystem.unspecifiedRoll);
            settings[property] = value;
            const systemAfter = cloneData(originalSystem);
            systemAfter.unspecifiedRoll = settings;
            systemAfter.unspecifiedRollConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.unspecifiedRoll":settings,
                "system.unspecifiedRollConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).unspecifiedRoll;
        settings[property] = value;
        upgrade.unspecifiedRoll = settings;
        upgrade.unspecifiedRollConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        this._saveScrollPosition();
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _onUnspecifiedRollRuleFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.powerUnspecifiedRollRule;
        const index = Number(field.dataset.powerUnspecifiedRollIndex);
        const version = field.dataset.powerVersion ?? "base";
        const tiedIndex = field.dataset.powerTiedIndex === undefined ? null : Number(field.dataset.powerTiedIndex);
        if (!Number.isInteger(index) || !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, property)) return;
        const resource = tiedIndex === null ? null : this._getNewResourceForVersion(version);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const upgrade = this.item.system.upgrades?.[Number(version)];
        const settings = normalizeUnspecifiedRollModifier(tiedIndex !== null
            ? resource.tiedModifiers[tiedIndex].unspecifiedRoll
            : version === "base"
                ? this.item.system.unspecifiedRoll
                : getEffectiveBeyonderPowerVersion(this.item.system, Number(upgrade?.sequence)).unspecifiedRoll);
        const rule = settings.additionalRules[index];
        if (!rule) return;
        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else {
            value = Number(field.value);
            const [minimum, maximum] = property === "modifier" ? [-100, 100] : property === "difficultyReduction" ? [-9, 9] : [-100, 100];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`Unspecified Roll modifier must be a whole number from ${minimum} to ${maximum}.`);
                field.value = String(rule[property] ?? 0);
                return;
            }
        }
        rule[property] = value;
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].unspecifiedRoll = settings;
            this._saveScrollPosition();
            await this._updateNewResource(version, resource);
            return;
        }
        await this._updateUnspecifiedRollModifier(version, "additionalRules", settings.additionalRules);
    }

    async _onUnspecifiedRollRuleAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.powerUnspecifiedRollAction;
        const version = button.dataset.powerVersion ?? "base";
        const tiedIndex = button.dataset.powerTiedIndex === undefined ? null : Number(button.dataset.powerTiedIndex);
        const resource = tiedIndex === null ? null : this._getNewResourceForVersion(version);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const upgrade = this.item.system.upgrades?.[Number(version)];
        const settings = normalizeUnspecifiedRollModifier(tiedIndex !== null
            ? resource.tiedModifiers[tiedIndex].unspecifiedRoll
            : version === "base"
                ? this.item.system.unspecifiedRoll
                : getEffectiveBeyonderPowerVersion(this.item.system, Number(upgrade?.sequence)).unspecifiedRoll);
        if (action === "add") settings.additionalRules.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:""});
        else if (action === "remove") {
            const index = Number(button.dataset.powerUnspecifiedRollIndex);
            if (!Number.isInteger(index) || !settings.additionalRules[index]) return;
            settings.additionalRules.splice(index, 1);
        } else return;
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].unspecifiedRoll = settings;
            this._saveScrollPosition();
            await this._updateNewResource(version, resource);
            return;
        }
        await this._updateUnspecifiedRollModifier(version, "additionalRules", settings.additionalRules);
    }

    async _onSpecialRollModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const modifierKey = field.dataset.powerSpecialRoll;
        const property = field.dataset.powerSpecialRollProperty;
        const version = field.dataset.powerVersion ?? "base";
        const variationIndex = field.dataset.powerSpecialRollVariationIndex === undefined
            ? null
            : Number(field.dataset.powerSpecialRollVariationIndex);
        if (!isSpecialRollModifierKey(modifierKey) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1, target:1}, property)) return;

        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else if (property === "target") {
            value = String(field.value ?? "");
            const choices = getSpecialRollTargetChoices(modifierKey);
            if (!choices || !Object.hasOwn(choices, value)) return;
        }
        else {
            value = Number(field.value);
            const [minimum, maximum] = property === "modifier" ? [-100, 100] : property === "difficultyReduction" ? [-9, 9] : [-100, 100];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`Roll modifier must be a whole number from ${minimum} to ${maximum}.`);
                const tiedIndex = field.dataset.powerTiedIndex === undefined ? null : Number(field.dataset.powerTiedIndex);
                const toggleIndex = field.dataset.powerToggleIndex === undefined ? null : Number(field.dataset.powerToggleIndex);
                const toggleTiedIndex = field.dataset.powerToggleTiedIndex === undefined ? null : Number(field.dataset.powerToggleTiedIndex);
                const resource = tiedIndex === null ? null : this._getNewResourceForVersion(version);
                const tied = tiedIndex === null ? null : resource?.tiedModifiers?.[tiedIndex];
                const toggle = toggleIndex === null ? null : this._getTogglesForVersion(version)?.[toggleIndex]?.tiedModifiers?.[toggleTiedIndex];
                const upgrade = this.item.system.upgrades?.[Number(version)];
                const settings = normalizeSpecialRollSettings(modifierKey, tied?.[modifierKey] ?? toggle?.[modifierKey] ?? (version === "base"
                    ? this.item.system[modifierKey]
                    : getEffectiveBeyonderPowerVersion(this.item.system, Number(upgrade?.sequence))[modifierKey]));
                const current = variationIndex === null ? settings : settings.variations[variationIndex];
                field.value = String(current?.[property] ?? 0);
                return;
            }
        }

        this._saveScrollPosition();
        const tiedIndex = field.dataset.powerTiedIndex === undefined ? null : Number(field.dataset.powerTiedIndex);
        const toggleIndex = field.dataset.powerToggleIndex === undefined ? null : Number(field.dataset.powerToggleIndex);
        const toggleTiedIndex = field.dataset.powerToggleTiedIndex === undefined ? null : Number(field.dataset.powerToggleTiedIndex);
        if (tiedIndex !== null) {
            const resource = this._getNewResourceForVersion(version);
            const tied = resource.tiedModifiers[tiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            const target = variationIndex === null ? settings : settings.variations[variationIndex];
            if (!target) return;
            target[property] = value;
            tied[modifierKey] = settings;
            await this._updateNewResource(version, resource);
            return;
        }
        if (toggleIndex !== null) {
            const toggles = this._getTogglesForVersion(version);
            const tied = toggles?.[toggleIndex]?.tiedModifiers?.[toggleTiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            const target = variationIndex === null ? settings : settings.variations[variationIndex];
            if (!target) return;
            target[property] = value;
            tied[modifierKey] = settings;
            await this._saveTogglesForVersion(version, toggles);
            return;
        }
        await this._updateSpecialRollModifier(version, modifierKey, property, value, variationIndex);
    }

    async _updateSpecialRollModifier(version, modifierKey, property, value, variationIndex = null) {
        if (!isSpecialRollModifierKey(modifierKey) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1, target:1}, property)) return;
        this._saveScrollPosition();
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeSpecialRollSettings(modifierKey, originalSystem[modifierKey]);
            const target = variationIndex === null ? settings : settings.variations[variationIndex];
            if (!target) return;
            target[property] = value;
            const systemAfter = cloneData(originalSystem);
            systemAfter[modifierKey] = settings;
            systemAfter[`${modifierKey}Configured`] = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                [`system.${modifierKey}`]:settings,
                [`system.${modifierKey}Configured`]:true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = normalizeSpecialRollSettings(modifierKey, getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence))[modifierKey]);
        const target = variationIndex === null ? settings : settings.variations[variationIndex];
        if (!target) return;
        target[property] = value;
        upgrade[modifierKey] = settings;
        upgrade[`${modifierKey}Configured`] = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onSpecialRollVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const modifierKey = button.dataset.powerSpecialRoll;
        const version = button.dataset.powerVersion ?? "base";
        const action = button.dataset.powerSpecialRollAction;
        const index = Number(button.dataset.powerSpecialRollVariationIndex);
        if (!isSpecialRollModifierKey(modifierKey)) return;
        const originalSystem = this.item.system;
        const tiedIndex = button.dataset.powerTiedIndex === undefined ? null : Number(button.dataset.powerTiedIndex);
        if (tiedIndex !== null) {
            const resource = this._getNewResourceForVersion(version);
            const tied = resource?.tiedModifiers?.[tiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
            else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
            else return;
            tied[modifierKey] = settings;
            this._saveScrollPosition();
            await this._updateNewResource(version, resource);
            return;
        }
        const toggleIndex = button.dataset.powerToggleIndex === undefined ? null : Number(button.dataset.powerToggleIndex);
        if (toggleIndex !== null) {
            const toggles = this._getTogglesForVersion(version);
            const tied = toggles?.[toggleIndex]?.tiedModifiers?.[Number(button.dataset.powerToggleTiedIndex)];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
            else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
            else return;
            tied[modifierKey] = settings;
            this._saveScrollPosition();
            await this._saveTogglesForVersion(version, toggles);
            return;
        }
        const upgradeIndex = version === "base" ? -1 : Number(version);
        const sourceUpgrade = upgradeIndex >= 0 ? originalSystem.upgrades?.[upgradeIndex] : null;
        if (upgradeIndex >= 0 && !sourceUpgrade) return;
        const settings = upgradeIndex < 0
            ? normalizeSpecialRollSettings(modifierKey, originalSystem[modifierKey])
            : normalizeSpecialRollSettings(modifierKey, getEffectiveBeyonderPowerVersion(originalSystem, Number(sourceUpgrade.sequence))[modifierKey]);
        if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
        else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
        else return;
        this._saveScrollPosition();
        if (upgradeIndex < 0) {
            const systemAfter = cloneData(originalSystem);
            systemAfter[modifierKey] = settings;
            systemAfter[`${modifierKey}Configured`] = true;
            await this.item.update({
                [`system.${modifierKey}`]:settings,
                [`system.${modifierKey}Configured`]:true,
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence))
            });
        } else {
            const upgrades = cloneData(originalSystem.upgrades);
            const upgrade = upgrades[upgradeIndex];
            upgrade[modifierKey] = settings;
            upgrade[`${modifierKey}Configured`] = true;
            const systemAfter = cloneData(originalSystem);
            systemAfter.upgrades = upgrades;
            await this.item.update({
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
            });
        }
    }

    async _updateDamagePenaltyReduction(version, property, value) {
        if (!Object.hasOwn({amount:1, activeByDefault:1, description:1}, property)) return;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeDamagePenaltyReduction(originalSystem.damagePenaltyReduction);
            settings[property] = value;
            const systemAfter = cloneData(originalSystem);
            systemAfter.damagePenaltyReduction = settings;
            systemAfter.damagePenaltyReductionConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.damagePenaltyReduction":settings,
                "system.damagePenaltyReductionConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).damagePenaltyReduction;
        settings[property] = value;
        upgrade.damagePenaltyReduction = settings;
        upgrade.damagePenaltyReductionConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _updateMovementSpeedIncrease(version, property, value) {
        if (!Object.hasOwn({flat:1, percent:1}, property) || !Number.isInteger(value) || value < 0 || value > 10000) return;
        const originalSystem = this.item.system;
        if (version === "base") {
            const settings = normalizeMovementSpeedIncrease(originalSystem.movementSpeedIncrease);
            settings[property] = value;
            const systemAfter = cloneData(originalSystem);
            systemAfter.movementSpeedIncrease = settings;
            systemAfter.movementSpeedIncreaseConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.movementSpeedIncrease":settings,
                "system.movementSpeedIncreaseConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = normalizeMovementSpeedIncrease(
            getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).movementSpeedIncrease
        );
        settings[property] = value;
        upgrade.movementSpeedIncrease = settings;
        upgrade.movementSpeedIncreaseConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _onTiedItemFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const path = String(field.dataset.powerTiedItemField ?? "");
        const version = field.dataset.powerVersion ?? "base";
        if (!path || path.split(".").some(part => !/^(?:[a-zA-Z][a-zA-Z0-9]*|\d+)$/.test(part))) return;
        let value;
        if (field.type === "checkbox") value = field.checked;
        else if (field.type === "number") {
            const raw = String(field.value ?? "").trim();
            value = path === "maximumRange" && raw === "" ? null : Number(raw);
            if (value !== null && !Number.isFinite(value)) return;
        } else value = String(field.value ?? "");
        if (path === "itemType" && !["weapon", "armor", "shield", "container", "other"].includes(value)) return;
        if (path === "damageType" && !DAMAGE_TYPE_OPTIONS.some(option => option.value === value)) return;

        const originalSystem = this.item.system;
        const updateItem = source => {
            const settings = normalizeTiedItem(source);
            foundry.utils.setProperty(settings, path, value);
            return normalizeTiedItem(settings);
        };
        if (version === "base") {
            const settings = updateItem(originalSystem.tiedItem);
            const systemAfter = cloneData(originalSystem);
            systemAfter.tiedItem = settings;
            systemAfter.tiedItemConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            this._saveScrollPosition();
            await this.item.update({
                "system.tiedItem":settings,
                "system.tiedItemConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = updateItem(getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).tiedItem);
        upgrade.tiedItem = settings;
        upgrade.tiedItemConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        this._saveScrollPosition();
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _onTiedItemConfigure(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const kind = button.dataset.powerTiedItemKind;
        const version = button.dataset.powerVersion ?? "base";
        const resource = kind === "resource" ? this._getNewResourceForVersion(version) : null;
        const tiedModifiers = resource?.tiedModifiers ?? [];
        const toggles = kind === "toggle" ? this._getTogglesForVersion(version) : [];
        const toggle = kind === "toggle" ? toggles[Number(button.dataset.powerToggleIndex)] : null;
        const tiedIndex = Number(button.dataset.powerTiedIndex);
        const tied = kind === "resource"
            ? tiedModifiers[tiedIndex]
            : kind === "toggle" ? toggle?.tiedModifiers?.[tiedIndex] : null;
        const current = kind === "direct"
            ? getEffectiveBeyonderPowerVersion(this.item.system, version === "base" ? null : Number(this.item.system.upgrades?.[Number(version)]?.sequence)).tiedItem
            : tied?.tiedItem;
        if (kind !== "direct" && !tied) return;
        const configured = await promptTiedItemConfiguration(current, "Configure Tied Item");
        if (!configured) return;
        this._saveScrollPosition();
        try {
            if (kind === "direct") {
                await this._saveTiedItemForVersion(version, configured);
            } else if (kind === "resource") {
                tiedModifiers[tiedIndex] = {...tied, tiedItem:configured};
                await this._updateNewResource(version, {tiedModifiers});
            } else if (kind === "toggle") {
                tied.tiedItem = configured;
                await this._saveTogglesForVersion(version, toggles);
            }
            const actor = this.item.parent;
            if (actor?.createEmbeddedDocuments) {
                if (kind === "direct") {
                    const sequence = version === "base"
                        ? Number(this.item.system.sequence)
                        : Number(this.item.system.upgrades?.[Number(version)]?.sequence);
                    await refreshExistingTiedItem(actor, configured, `direct:${this.item.id}:${sequence}`);
                } else {
                    await syncConditionalTiedItems(actor);
                }
            }
        } catch (error) {
            console.error("Beyond | Could not save Tied Item configuration", error);
            ui.notifications.error("Could not save this Tied Item.");
        }
    }

    async _saveTiedItemForVersion(version, settings) {
        const originalSystem = this.item.system;
        const tiedItem = normalizeTiedItem(settings);
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.tiedItem = tiedItem;
            systemAfter.tiedItemConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.tiedItem":tiedItem,
                "system.tiedItemConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }
        const upgrades = cloneData(originalSystem.upgrades);
        const upgrade = upgrades[Number(version)];
        if (!upgrade) return;
        upgrade.tiedItem = tiedItem;
        upgrade.tiedItemConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    async _updateMentalDamageBuffer(version, amount) {
        if (!Number.isInteger(amount) || amount < 0 || amount > 100) return;
        const originalSystem = this.item.system;
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.mentalDamageBuffer = amount;
            systemAfter.mentalDamageBufferConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.mentalDamageBuffer":amount,
                "system.mentalDamageBufferConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        upgrade.mentalDamageBuffer = amount;
        upgrade.mentalDamageBufferConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _updateDigestionTargetReduction(version, amount) {
        if (!Number.isSafeInteger(amount) || amount < 0) return;
        const originalSystem = this.item.system;
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter.digestionTargetReduction = amount;
            systemAfter.digestionTargetReductionConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.digestionTargetReduction":amount,
                "system.digestionTargetReductionConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const upgrades = cloneData(originalSystem.upgrades);
        const upgrade = upgrades[Number(version)];
        if (!upgrade) return;
        upgrade.digestionTargetReduction = amount;
        upgrade.digestionTargetReductionConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _updateSanityPenaltyReduction(version, amount) {
        if (!Number.isInteger(amount) || amount < 1 || amount > 10) return;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeSanityPenaltyReduction(originalSystem.sanityPenaltyReduction);
            settings.amount = amount;
            const systemAfter = cloneData(originalSystem);
            systemAfter.sanityPenaltyReduction = settings;
            systemAfter.sanityPenaltyReductionConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.sanityPenaltyReduction":settings,
                "system.sanityPenaltyReductionConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const upgrade = upgrades[Number(version)];
        if (!upgrade) return;
        const settings = getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).sanityPenaltyReduction;
        settings.amount = amount;
        upgrade.sanityPenaltyReduction = settings;
        upgrade.sanityPenaltyReductionConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _updateOnTheBrinkModifier(version, property, value) {
        if (!Object.hasOwn({extraDice:1, difficultyReduction:1, automaticSuccesses:1}, property)) return;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeOnTheBrinkModifier(originalSystem.onTheBrinkModifier);
            settings[property] = value;
            const systemAfter = cloneData(originalSystem);
            systemAfter.onTheBrinkModifier = settings;
            systemAfter.onTheBrinkModifierConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence));
            await this.item.update({
                "system.onTheBrinkModifier":settings,
                "system.onTheBrinkModifierConfigured":true,
                "system.modifierTypes":[...new Set([...getPowerModifierTypes(originalSystem), "onTheBrink"])],
                "system.modifierTypesConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        const settings = getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).onTheBrinkModifier;
        settings[property] = value;
        upgrade.onTheBrinkModifier = settings;
        upgrade.onTheBrinkModifierConfigured = true;
        upgrade.modifierTypes = [...new Set([...getPowerModifierTypes(originalSystem, originalSystem.upgrades?.[index]), "onTheBrink"])];
        upgrade.modifierTypesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))
        });
    }

    _getCustomModifierEntries(version, property, {owner = "", tiedIndex = -1, toggleIndex = -1} = {}) {
        if (owner === "resource" || owner === "toggle") {
            const tied = owner === "resource"
                ? this._getNewResourceForVersion(version).tiedModifiers?.[tiedIndex]
                : this._getTogglesForVersion(version)?.[toggleIndex]?.tiedModifiers?.[tiedIndex];
            return property === "abilityCategoryChanges"
                ? normalizeAbilityCategoryChanges(tied?.abilityCategoryChanges)
                : normalizeDamageLevelConversions(tied?.damageLevelConversions);
        }
        if (version === "base") {
            return property === "abilityCategoryChanges"
                ? normalizeAbilityCategoryChanges(this.item.system.abilityCategoryChanges)
                : normalizeDamageLevelConversions(this.item.system.damageLevelConversions);
        }
        const upgrade = this.item.system.upgrades?.[Number(version)];
        if (!upgrade) return property === "abilityCategoryChanges" ? [] : createDefaultDamageLevelConversions();
        const effective = getEffectiveBeyonderPowerVersion(this.item.system, Number(upgrade.sequence));
        return property === "abilityCategoryChanges" ? effective.abilityCategoryChanges : effective.damageLevelConversions;
    }

    async _saveCustomModifierEntries(version, property, entries, {owner = "", tiedIndex = -1, toggleIndex = -1} = {}) {
        const configuredKey = `${property}Configured`;
        if (owner === "resource") {
            const resource = this._getNewResourceForVersion(version);
            const tiedModifiers = resource.tiedModifiers.map((tied, index) => index === tiedIndex ? {...tied, [property]:entries} : tied);
            await this._updateNewResource(version, {tiedModifiers});
            return;
        }
        if (owner === "toggle") {
            const toggles = this._getTogglesForVersion(version);
            const updated = toggles.map((toggle, index) => index === toggleIndex ? {
                ...toggle,
                tiedModifiers:toggle.tiedModifiers.map((tied, tiedEntryIndex) => tiedEntryIndex === tiedIndex ? {...tied, [property]:entries} : tied)
            } : toggle);
            await this._saveTogglesForVersion(version, updated);
            return;
        }
        const originalSystem = this.item.system;
        if (version === "base") {
            const systemAfter = cloneData(originalSystem);
            systemAfter[property] = entries;
            systemAfter[configuredKey] = true;
            await this.item.update({
                [`system.${property}`]:entries,
                [`system.${configuredKey}`]:true,
                "system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(originalSystem.sequence))
            });
            return;
        }
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        upgrade[property] = entries;
        upgrade[configuredKey] = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({"system.upgrades":propagateModifierChangesToLowerVersions(originalSystem, systemAfter, Number(upgrade.sequence))});
    }

    async _onAbilityCategoryChangeAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const index = Number(button.dataset.powerAbilityCategoryIndex);
        const action = button.dataset.powerAbilityCategoryAction;
        const selectedAbility = button.dataset.powerAbilityKey ?? button.parentElement?.querySelector("[data-power-ability-category-add-select]")?.value;
        const owner = button.dataset.powerCustomOwner ?? "";
        const tiedIndex = Number(button.dataset.powerTiedIndex ?? -1);
        const toggleIndex = Number(button.dataset.powerToggleIndex ?? -1);
        const control = {owner, tiedIndex, toggleIndex};
        const entries = changeAbilityCategoryEntries(this._getCustomModifierEntries(version, "abilityCategoryChanges", control), {
            action,
            abilityKey:selectedAbility,
            index
        });
        if (!entries) return;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries(version, "abilityCategoryChanges", entries, control);
    }

    async _onAbilityCategoryChangeField(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const control = {owner:field.dataset.powerCustomOwner ?? "", tiedIndex:Number(field.dataset.powerTiedIndex ?? -1), toggleIndex:Number(field.dataset.powerToggleIndex ?? -1)};
        const entries = this._getCustomModifierEntries(field.dataset.powerVersion ?? "base", "abilityCategoryChanges", control);
        const entry = entries[Number(field.dataset.powerAbilityCategoryIndex)];
        const property = field.dataset.powerAbilityCategoryField;
        if (!entry || !Object.hasOwn({abilityKey:1, category:1}, property)) return;
        if (property === "abilityKey" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === field.value)) return;
        if (property === "category" && !Object.hasOwn({talents:1, skills:1, knowledges:1}, field.value)) return;
        entry[property] = field.value;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries(field.dataset.powerVersion ?? "base", "abilityCategoryChanges", normalizeAbilityCategoryChanges(entries), control);
    }

    async _onDamageLevelConversionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const version = button.dataset.powerVersion ?? "base";
        const control = {owner:button.dataset.powerCustomOwner ?? "", tiedIndex:Number(button.dataset.powerTiedIndex ?? -1), toggleIndex:Number(button.dataset.powerToggleIndex ?? -1)};
        const settings = changeDamageLevelConversionEntries(this._getCustomModifierEntries(version, "damageLevelConversions", control), {
            damageType:button.dataset.powerDamageType,
            action:button.dataset.powerDamageConversionAction,
            ruleIndex:Number(button.dataset.powerDamageRuleIndex)
        });
        if (!settings) return;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries(version, "damageLevelConversions", settings, control);
    }

    async _onDamageLevelConversionField(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const version = field.dataset.powerVersion ?? "base";
        const damageType = field.dataset.powerDamageType;
        const index = Number(field.dataset.powerDamageRuleIndex);
        const property = field.dataset.powerDamageConversionField;
        const control = {owner:field.dataset.powerCustomOwner ?? "", tiedIndex:Number(field.dataset.powerTiedIndex ?? -1), toggleIndex:Number(field.dataset.powerToggleIndex ?? -1)};
        const settings = this._getCustomModifierEntries(version, "damageLevelConversions", control);
        const rule = settings?.[damageType]?.[index];
        if (!rule || !Object.hasOwn({amount:1, changeTo:1, description:1}, property)) return;
        let value = field.value;
        if (property === "amount") {
            value = Number(value);
            if (!Number.isInteger(value) || value < 1 || value > 100) { field.value = String(rule.amount); return; }
        } else if (property === "changeTo") {
            if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === value)) return;
        } else value = String(value ?? "").slice(0, 200);
        rule[property] = value;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries(version, "damageLevelConversions", normalizeDamageLevelConversions(settings), control);
    }

    async _onDamageImmunityAction(event) {
        if (!this.isEditable) return;
        this._saveScrollPosition();

        const button = event.currentTarget;
        const action = button.dataset.powerDamageImmunityAction;
        const version = button.dataset.powerVersion ?? "base";
        const tiedIndex = button.dataset.powerTiedIndex === undefined ? null : Number(button.dataset.powerTiedIndex);
        const damageType = button.dataset.powerDamageType;
        const ruleIndex = Number(button.dataset.powerDamageRuleIndex);
        if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;

        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || tiedIndex < 0)) return;
        const sourceSettings = tiedIndex !== null
            ? this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.damageImmunities
            : (version === "base"
                ? normalizeDamageImmunities(this.item.system.damageImmunities)
                : getDamageImmunitiesForUpgrade(
                    this.item.system.upgrades?.[Number(version)],
                    this.item.system.upgrades ?? [],
                    this.item.system.damageImmunities
                ));
        if (!sourceSettings) return;
        const normalizedSettings = changeDamageImmunityRules(sourceSettings, {damageType, action, ruleIndex});
        if (!normalizedSettings) return;

        if (tiedIndex !== null) {
            await this._saveNewResourceTiedDamageImmunities(version, tiedIndex, normalizedSettings);
        } else {
            await this._saveDamageImmunities(version, normalizedSettings);
        }
    }

    async _updateDamageImmunity(version, damageType, ruleIndex, property, value, tiedIndex = null) {
        const fieldKey = {
            damageImmunityEffect:"effect",
            damageImmunityAmount:"amount",
            damageImmunityLimit:"limit",
            damageImmunityChangeTo:"changeTo",
            damageImmunityDescription:"description"
        }[property];
        if (!fieldKey) return;

        const settings = tiedIndex !== null
            ? normalizeDamageImmunities(this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.damageImmunities)
            : (version === "base"
                ? normalizeDamageImmunities(this.item.system.damageImmunities)
                : getDamageImmunitiesForUpgrade(
                    this.item.system.upgrades?.[Number(version)],
                    this.item.system.upgrades ?? [],
                    this.item.system.damageImmunities
                ));
        const rule = settings[damageType]?.rules?.[ruleIndex];
        if (!rule) return;
        rule[fieldKey] = value;
        if (tiedIndex !== null) await this._saveNewResourceTiedDamageImmunities(version, tiedIndex, settings);
        else await this._saveDamageImmunities(version, settings);
    }

    async _saveNewResourceTiedDamageImmunities(version, tiedIndex, settings) {
        const resource = this._getNewResourceForVersion(version);
        if (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex]) return;
        const tiedModifiers = resource.tiedModifiers.map((modifier, index) => index === tiedIndex
            ? {...modifier, damageImmunities:settings}
            : modifier);
        await this._updateNewResource(version, {tiedModifiers});
    }

    async _saveDamageImmunities(version, settings) {
        if (version === "base") {
            const originalSystem = this.item.system;
            const systemAfter = cloneData(originalSystem);
            systemAfter.damageImmunities = settings;
            systemAfter.damageImmunitiesConfigured = true;
            systemAfter.upgrades = propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(originalSystem.sequence)
            );
            await this.item.update({
                "system.damageImmunities":settings,
                "system.damageImmunitiesConfigured":true,
                "system.upgrades":systemAfter.upgrades
            });
            return;
        }

        const originalSystem = this.item.system;
        const upgrades = cloneData(originalSystem.upgrades);
        const index = Number(version);
        const upgrade = upgrades[index];
        if (!upgrade) return;
        upgrade.damageImmunities = settings;
        upgrade.damageImmunitiesConfigured = true;
        const systemAfter = cloneData(originalSystem);
        systemAfter.upgrades = upgrades;
        await this.item.update({
            "system.upgrades":propagateModifierChangesToLowerVersions(
                originalSystem,
                systemAfter,
                Number(upgrade.sequence)
            )
        });
    }

    async _savePremadeRollsForVersion(version, rolls) {
        if (version === "base") {
            await this.item.update({"system.preMadeRolls":rolls});
            return true;
        }

        const upgrades = cloneData(this.item.system.upgrades);
        const index = Number(version);
        if (!Number.isInteger(index) || !upgrades[index]) return false;
        upgrades[index].preMadeRolls = rolls;
        upgrades[index].preMadeRollsConfigured = true;
        await this.item.update({"system.upgrades":upgrades});
        return true;
    }

    async _onAddPremadeRoll(version = "base") {
        if (!this.isEditable) return;

        const upgrades = cloneData(this.item.system.upgrades);
        const upgrade = version === "base" ? null : upgrades[Number(version)];
        if (version !== "base" && !upgrade) return;
        const rolls = version === "base"
            ? cloneData(this.item.system.preMadeRolls)
            : getPremadeRollsForUpgrade(this.item.system, upgrade, upgrades);
        rolls.push({
            name:"",
            poolType:"ability",
            attribute:"strength",
            ability:"talents.Initiative",
            difficulty:null,
            successEffect:""
        });
        this._saveScrollPosition();
        await this._savePremadeRollsForVersion(version, rolls);
    }

    async _onRemovePremadeRoll(index, version = "base") {
        if (!this.isEditable) return;

        const upgrades = cloneData(this.item.system.upgrades);
        const upgrade = version === "base" ? null : upgrades[Number(version)];
        if (version !== "base" && !upgrade) return;
        const rolls = version === "base"
            ? cloneData(this.item.system.preMadeRolls)
            : getPremadeRollsForUpgrade(this.item.system, upgrade, upgrades);
        if (!Number.isInteger(index) || !rolls[index]) return;

        rolls.splice(index, 1);
        this._saveScrollPosition();
        await this._savePremadeRollsForVersion(version, rolls);
    }

    async _onPremadeRollFieldChange(event) {
        if (!this.isEditable) return;

        const field = event.currentTarget;
        const version = field.dataset.premadeRollVersion ?? "base";
        const index = Number(field.dataset.premadeRollIndex);
        const property = field.dataset.premadeRollField;
        const upgrades = cloneData(this.item.system.upgrades);
        const upgrade = version === "base" ? null : upgrades[Number(version)];
        if (version !== "base" && !upgrade) return;
        const rolls = version === "base"
            ? cloneData(this.item.system.preMadeRolls)
            : getPremadeRollsForUpgrade(this.item.system, upgrade, upgrades);
        const roll = rolls[index];
        if (!roll) return;

        let value = field.value;
        if (property === "difficulty") {
            const rawDifficulty = String(value ?? "").trim();
            value = rawDifficulty === "" ? null : Number(rawDifficulty);
            if (value !== null && (!Number.isInteger(value) || value < 3 || value > 10)) {
                ui.notifications.warn("Premade roll difficulty must be a whole number from 3 to 10.");
                field.value = String(roll.difficulty ?? "");
                return;
            }
        } else if (property === "poolType") {
            if (!Object.hasOwn(BEYONDER_POWER_BASE_POOL_TYPES, value)) return;
        } else if (property === "attribute") {
            if (!BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === value)) return;
        } else if (property === "ability") {
            if (value !== "none" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === value)) return;
        } else if (property !== "name" && property !== "successEffect") {
            return;
        }

        roll[property] = value;
        this._saveScrollPosition();
        try {
            await this._savePremadeRollsForVersion(version, rolls);
        } catch (error) {
            console.error("Beyond | Could not update premade Power roll", error);
            ui.notifications.error("Could not save this premade roll.");
        }
    }

    async _onAddUpgrade() {
        if (!this.isEditable) return;

        const system = this.item.system;
        const baseSequence = Number(system.sequence);
        const upgrades = cloneData(system.upgrades);
        const usedSequences = new Set([baseSequence, ...upgrades.map(upgrade => Number(upgrade.sequence))]);
        let sequence = null;

        for (let candidate = baseSequence - 1; candidate >= 0; candidate--) {
            if (!usedSequences.has(candidate)) {
                sequence = candidate;
                break;
            }
        }

        if (sequence === null) {
            ui.notifications.info("There are no higher Sequences left to add.");
            return;
        }

        const inheritedVersion = getEffectiveBeyonderPowerVersion(system, sequence);
        const inheritedUpgrade = upgrades
            .filter(upgrade => Number(upgrade.sequence) > sequence)
            .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
        const inheritedModifierTypes = [...getPowerModifierTypes(system, inheritedUpgrade, inheritedVersion)];
        const inheritedIgnoreConditions = cloneData(inheritedVersion.ignoreConditions);
        const inheritedOnTheBrinkModifier = cloneData(inheritedVersion.onTheBrinkModifier);
        const inheritedEndOfRoundCard = String(inheritedVersion.endOfRoundCard ?? "");
        const inheritedNewResource = cloneData(inheritedVersion.newResource);
        const inheritedToggles = cloneData(inheritedVersion.toggles);
        if (inheritedToggles.length && !inheritedModifierTypes.includes("toggle")) inheritedModifierTypes.push("toggle");
        if (inheritedIgnoreConditions.length && !inheritedModifierTypes.includes("ignoreConditions")) inheritedModifierTypes.push("ignoreConditions");
        if ((inheritedOnTheBrinkModifier.extraDice || inheritedOnTheBrinkModifier.difficultyReduction || inheritedOnTheBrinkModifier.automaticSuccesses) && !inheritedModifierTypes.includes("onTheBrink")) inheritedModifierTypes.push("onTheBrink");
        if (String(inheritedEndOfRoundCard ?? "").trim() && !inheritedModifierTypes.includes("endOfRoundCard")) {
            inheritedModifierTypes.push("endOfRoundCard");
        }

        const inheritedAbilitySettings = inheritedUpgrade
            ? cloneData(inheritedUpgrade.abilityModifiers ?? createDefaultAbilityModifiers())
            : migrateBaseSettings(system);
        const inheritedAttributeSettings = inheritedUpgrade
            ? cloneData(inheritedUpgrade.attributeModifiers ?? createDefaultAttributeModifiers())
            : migrateBaseAttributeSettings(system);
        upgrades.push({
            sequence,
            description:"",
            spiritualityCostModifier:Math.trunc(Number(inheritedUpgrade?.spiritualityCostModifier) || 0),
            preMadeRolls:cloneData(inheritedVersion.preMadeRolls),
            preMadeRollsConfigured:true,
            abilityModifiers:inheritedAbilitySettings,
            abilityModifiersConfigured:true,
            attributeModifiers:inheritedAttributeSettings,
            attributeModifiersConfigured:true,
            modifierTypes:inheritedModifierTypes,
            modifierTypesConfigured:true,
            attackModifiers:cloneData(inheritedVersion.attackModifiers),
            attackModifiersConfigured:true,
            stabilityRollModifier:cloneData(inheritedVersion.stabilityRollModifier),
            stabilityRollModifierConfigured:true,
            determinationRollModifier:cloneData(inheritedVersion.determinationRollModifier),
            determinationRollModifierConfigured:true,
            sequenceRollModifier:cloneData(inheritedVersion.sequenceRollModifier),
            sequenceRollModifierConfigured:true,
            ritualisticMagicRollModifier:cloneData(inheritedVersion.ritualisticMagicRollModifier),
            ritualisticMagicRollModifierConfigured:true,
            divinationRollModifier:cloneData(inheritedVersion.divinationRollModifier),
            divinationRollModifierConfigured:true,
            unspecifiedRoll:cloneData(inheritedVersion.unspecifiedRoll),
            unspecifiedRollConfigured:true,
            sanityPenaltyReduction:cloneData(inheritedVersion.sanityPenaltyReduction),
            sanityPenaltyReductionConfigured:true,
            damagePenaltyReduction:cloneData(inheritedVersion.damagePenaltyReduction),
            damagePenaltyReductionConfigured:true,
            movementSpeedIncrease:cloneData(inheritedVersion.movementSpeedIncrease),
            movementSpeedIncreaseConfigured:true,
            tiedItem:cloneData(inheritedVersion.tiedItem),
            tiedItemConfigured:inheritedVersion.tiedItemConfigured === true,
            mentalDamageBuffer:Math.max(0, Math.trunc(Number(inheritedVersion.mentalDamageBuffer) || 0)),
            mentalDamageBufferConfigured:true,
            digestionTargetReduction:Math.max(0, Math.trunc(Number(inheritedVersion.digestionTargetReduction) || 0)),
            digestionTargetReductionConfigured:true,
            onTheBrinkModifier:inheritedOnTheBrinkModifier,
            onTheBrinkModifierConfigured:true,
            integrityRecovery:normalizeIntegrityRecovery(inheritedVersion.integrityRecovery),
            integrityRecoveryConfigured:true,
            damageImmunities:cloneData(inheritedVersion.damageImmunities),
            damageImmunitiesConfigured:true,
            damageLevelConversions:cloneData(inheritedVersion.damageLevelConversions),
            damageLevelConversionsConfigured:true,
            abilityCategoryChanges:cloneData(inheritedVersion.abilityCategoryChanges),
            abilityCategoryChangesConfigured:true,
            ignoreConditions:inheritedIgnoreConditions,
            ignoreConditionsConfigured:true,
            attributeCapIncreases:cloneData(inheritedVersion.attributeCapIncreases),
            attributeCapIncreasesConfigured:true,
            endOfRoundCard:String(inheritedEndOfRoundCard ?? ""),
            endOfRoundCardConfigured:true,
            newResource:inheritedNewResource,
            newResourceConfigured:true,
            toggles:inheritedToggles,
            togglesConfigured:true
        });

        upgrades.sort((a, b) => Number(b.sequence) - Number(a.sequence));

        this._saveScrollPosition();
        await this.item.update({"system.upgrades":upgrades});
    }

    async _onRemoveUpgrade(index) {
        if (!this.isEditable) return;

        const upgrades = cloneData(this.item.system.upgrades);
        if (!Number.isInteger(index) || !upgrades[index]) return;

        upgrades.splice(index, 1);

        this._saveScrollPosition();
        await this.item.update({"system.upgrades":upgrades});
    }
}
