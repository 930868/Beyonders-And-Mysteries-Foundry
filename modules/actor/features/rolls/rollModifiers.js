import {
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion,
    normalizeRollModifierSettings,
    normalizeTargetedRollModifierSettings,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    normalizeOnTheBrinkModifier,
    normalizeAbilityCategoryChanges
} from "../../../models/beyonderPower.js";
import {getActiveTiedModifiers} from "./resourceModifiers.js";
import {getApplicableAdvantageRollModifiers, getSealedArtifactModifierSources} from "../../../models/advantage.js";

function hasRollModifierEffect(modifier, {includeOnTheBrink = false} = {}) {
    return Boolean(
        modifier.abilityModifier || modifier.abilityDifficultyReduction || modifier.abilityAutomaticSuccesses || modifier.abilityCategoryChange ||
        modifier.integrityRecovery?.enabled === true ||
        String(modifier.tiedItem?.name ?? "").trim() !== "" ||
        modifier.attributeModifiers?.some(entry => entry.modifier || entry.difficultyReduction || entry.automaticSuccesses || entry.doubleDice) ||
        modifier.attackModifier || modifier.attackDifficultyReduction || modifier.attackAutomaticSuccesses ||
        Object.values(modifier.attackDamageLevels ?? {}).some(levels => Number(levels) > 0) ||
        modifier.unspecifiedRoll?.modifier || modifier.unspecifiedRoll?.difficultyReduction || modifier.unspecifiedRoll?.automaticSuccesses ||
        modifier.unspecifiedRoll?.additionalRules?.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses) ||
        modifier.targetedRoll?.modifier || modifier.targetedRoll?.difficultyReduction || modifier.targetedRoll?.automaticSuccesses ||
        modifier.damagePenaltyReduction ||
        (includeOnTheBrink && (
            modifier.onTheBrinkModifier?.extraDice || modifier.onTheBrinkModifier?.difficultyReduction ||
            modifier.onTheBrinkModifier?.automaticSuccesses
        ))
    );
}

/** Collect the optional Power, Advantage and Disadvantage modifiers for a roll. */
export function getActorRollModifiers(actor, abilityKey = null, attributeKey = null, rollType = null, rollCategory = null, rollSubtype = null) {
    const sequence = actor?.system?.pathway?.sequence?.number;
    const powers = Array.from(actor?.items ?? [])
        .filter(item => item.type === "BeyonderPower")
        .flatMap(item => {
            const version = getEffectiveBeyonderPowerVersion(item.system, sequence);
            const ability = getBeyonderPowerAbilityModifiers(item.system, sequence, version)
                .find(modifier => modifier.key === abilityKey);
            const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, sequence, version)
                .filter(modifier => modifier.key === attributeKey);
            const attackSetting = rollType ? version.attackModifiers?.[rollType] : null;
            const fullTargetedRoll = rollCategory
                ? (rollCategory === "ritualisticMagic"
                    ? normalizeTargetedRollModifierSettings(version.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS)
                    : rollCategory === "divination"
                        ? normalizeTargetedRollModifierSettings(version.divinationRollModifier, DIVINATION_ROLL_TARGETS)
                        : normalizeRollModifierSettings(version[`${rollCategory}RollModifier`]))
                : null;
            const hasMatchingSubtype = !["ritualisticMagic", "divination"].includes(rollCategory) ||
                fullTargetedRoll?.target === "all" || fullTargetedRoll?.target === rollSubtype;
            const targetedRoll = fullTargetedRoll && hasMatchingSubtype ? {...fullTargetedRoll, variations:[]} : null;
            const abilityCategoryChange = normalizeAbilityCategoryChanges(version.abilityCategoryChanges)
                .find(change => change.abilityKey === abilityKey) ?? null;
            const primary = {
                id:item.id,
                name:item.name,
                sourceCategory:"power",
                abilityModifier:ability?.modifier ?? 0,
                abilityDifficultyReduction:ability?.difficultyReduction ?? 0,
                abilityAutomaticSuccesses:ability?.automaticSuccesses ?? 0,
                abilityActiveByDefault:ability?.activeByDefault === true,
                abilityDescription:ability?.description ?? "",
                abilityCategoryChange,
                attributeModifiers,
                attackModifier:attackSetting?.modifier ?? 0,
                attackDifficultyReduction:attackSetting?.difficultyReduction ?? 0,
                attackAutomaticSuccesses:attackSetting?.automaticSuccesses ?? 0,
                attackActiveByDefault:attackSetting?.activeByDefault === true,
                attackDescription:attackSetting?.description ?? "",
                attackDamageMode:attackSetting?.damageMode === "level" ? "level" : "roll",
                attackDamageLevels:attackSetting?.damageMode === "level" ? {...attackSetting.damageLevels} : {},
                unspecifiedRoll:version.unspecifiedRoll,
                targetedRoll,
                damagePenaltyReduction:version.damagePenaltyReduction?.amount ?? 0,
                damagePenaltyReductionActiveByDefault:version.damagePenaltyReduction?.activeByDefault === true,
                damagePenaltyReductionDescription:version.damagePenaltyReduction?.description ?? "",
                integrityRecovery:version.integrityRecovery,
                tiedItem:String(version.tiedItem?.name ?? "").trim() ? version.tiedItem : null,
                versionSequence:version.sequence,
                modifierActiveByDefault:String(version.tiedItem?.name ?? "").trim() !== ""
            };
            const variations = (attackSetting?.variations ?? []).map((setting, index) => ({
                id:`${item.id}:attack-${rollType}-variation-${index}`,
                name:`${item.name} · ${rollType === "attack" ? "Attack" : "Damage"} variation ${index + 1}`,
                sourceCategory:"power",
                abilityModifier:0,
                abilityDifficultyReduction:0,
                abilityAutomaticSuccesses:0,
                abilityActiveByDefault:false,
                abilityDescription:"",
                attributeModifiers:[],
                attackModifier:setting.modifier,
                attackDifficultyReduction:setting.difficultyReduction,
                attackAutomaticSuccesses:setting.automaticSuccesses,
                attackActiveByDefault:setting.activeByDefault === true,
                attackDescription:setting.description,
                attackDamageMode:rollType === "damage" && attackSetting?.damageMode === "level" ? "level" : "roll",
                attackDamageLevels:rollType === "damage" && attackSetting?.damageMode === "level" ? {...setting.damageLevels} : {},
                unspecifiedRoll:null,
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                tiedItem:null,
                allowStandaloneIntegrityRecovery:false
            }));
            const targetedRollVariations = (hasMatchingSubtype ? (fullTargetedRoll?.variations ?? []) : []).map((setting, index) => ({
                id:`${item.id}:${rollCategory}-roll-variation-${index}`,
                name:`${item.name} · ${rollCategory[0].toUpperCase()}${rollCategory.slice(1)} Roll variation ${index + 1}`,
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
                attackDescription:"",
                attackDamageMode:"roll",
                attackDamageLevels:{},
                unspecifiedRoll:null,
                targetedRoll:setting,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                tiedItem:null,
                allowStandaloneIntegrityRecovery:false
            }));
            const abilityVariations = (ability?.variations ?? []).map((setting, index) => ({
                id:`${item.id}:ability-${abilityKey}-variation-${index}`,
                name:`${item.name} · ${ability.label} variation ${index + 1}`,
                sourceCategory:"power",
                abilityModifier:setting.modifier,
                abilityDifficultyReduction:setting.difficultyReduction,
                abilityAutomaticSuccesses:setting.automaticSuccesses,
                abilityActiveByDefault:setting.activeByDefault === true,
                abilityDescription:setting.description,
                attributeModifiers:[],
                attackModifier:0,
                attackDifficultyReduction:0,
                attackAutomaticSuccesses:0,
                attackActiveByDefault:false,
                attackDescription:"",
                attackDamageMode:"roll",
                attackDamageLevels:{},
                unspecifiedRoll:null,
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                tiedItem:null,
                allowStandaloneIntegrityRecovery:false
            }));
            const attributeVariations = attributeModifiers.flatMap(attribute => (attribute.variations ?? []).map((setting, index) => ({
                id:`${item.id}:attribute-${attribute.key}-variation-${index}`,
                name:`${item.name} · ${attribute.label} variation ${index + 1}`,
                sourceCategory:"power",
                abilityModifier:0,
                abilityDifficultyReduction:0,
                abilityAutomaticSuccesses:0,
                abilityActiveByDefault:false,
                abilityDescription:"",
                attributeModifiers:[{
                    key:attribute.key,
                    label:attribute.label,
                    modifier:setting.modifier,
                    difficultyReduction:setting.difficultyReduction,
                    automaticSuccesses:setting.automaticSuccesses,
                    doubleDice:setting.doubleDice === true,
                    activeByDefault:setting.activeByDefault === true,
                    description:setting.description
                }],
                attackModifier:0,
                attackDifficultyReduction:0,
                attackAutomaticSuccesses:0,
                attackActiveByDefault:false,
                attackDescription:"",
                attackDamageMode:"roll",
                attackDamageLevels:{},
                unspecifiedRoll:null,
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                tiedItem:null,
                allowStandaloneIntegrityRecovery:false
            })));
            return [primary, ...variations, ...targetedRollVariations, ...abilityVariations, ...attributeVariations];
        })
        .filter(item => hasRollModifierEffect(item));

    powers.push(...getApplicableAdvantageRollModifiers(actor?.items, {abilityKey, attributeKey, rollType, rollCategory, rollSubtype}));
    return powers;
}

/** Whether an owned, currently applicable modifier changes this Ability's category. */
export function hasAbilityCategoryChange(actor, abilityKey, attributeKey = null) {
    const key = String(abilityKey ?? "");
    const sourceCategory = key.split(".")[0];
    if (!key || !sourceCategory) return false;
    const modifiers = [
        ...getActorRollModifiers(actor, key, attributeKey),
        ...getActorTiedResourceRollModifiers(actor, key, attributeKey)
    ];
    return modifiers.some(modifier =>
        modifier.abilityCategoryChange?.abilityKey === key &&
        modifier.abilityCategoryChange.category !== sourceCategory
    );
}

/** Return resource-gated roll modifiers whose resource is currently above its threshold. */
export function getActorTiedResourceRollModifiers(actor, abilityKey = null, attributeKey = null, rollContext = null, rollCategory = null, rollSubtype = null) {
    const rollType = rollContext === "meleeAttack" || rollContext === "rangedAttack"
        ? "attack"
        : rollContext === "weaponDamage" ? "damage" : null;
    const modifiers = [];

    for (const entry of getActiveTiedModifiers(actor)) {
        const {item, resource, tied, index} = entry;
        const id = String(entry.resourceId ?? item.id) + (entry.isToggle ? ":toggle-tied:" : ":new-resource-tied:") + index;
        const name = String(entry.sourceName ?? item.name) + " · " + resource.name + " · Tied " + (index + 1);
        const appliesWhen = tied.description || (entry.isToggle ? `Active while ${resource.name} is on.` : resource.name + " is above " + tied.threshold + ".");
        const normalizedAttributeKey = String(attributeKey ?? "").split(".").at(-1);
        const selectedAttribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option =>
            option.value === normalizedAttributeKey || option.fieldKey === normalizedAttributeKey
        );
        const modifier = {
            id,
            name,
            sourceCategory:entry.sourceCategory === "SealedArtifact"
                ? "sealedArtifact"
                : item.type === "Transgression"
                ? "transgression"
                : item.type === "Derangement"
                    ? "derangement"
                : item.type === "Advantage"
                    ? (item.system?.polarity === "disadvantage" ? "disadvantage" : "advantage")
                : "power",
            abilityModifier:0,
            abilityDifficultyReduction:0,
            abilityAutomaticSuccesses:0,
            abilityActiveByDefault:false,
            abilityDescription:"",
            abilityCategoryChange:null,
            attributeModifiers:[],
            attackModifier:0,
            attackDifficultyReduction:0,
            attackAutomaticSuccesses:0,
            attackActiveByDefault:false,
            attackDescription:"",
            unspecifiedRoll:null,
            targetedRoll:null,
            damagePenaltyReduction:0,
            damagePenaltyReductionActiveByDefault:false,
            damagePenaltyReductionDescription:"",
            modifierActiveByDefault:false
        };
        const tiedVariations = [];

        if (tied.modifierType === "abilities" && abilityKey && (tied.abilityKey === "all" || abilityKey === tied.abilityKey)) {
            modifier.abilityModifier = tied.modifier;
            modifier.abilityDifficultyReduction = tied.difficultyReduction;
            modifier.abilityAutomaticSuccesses = tied.automaticSuccesses;
            modifier.abilityActiveByDefault = true;
            modifier.abilityDescription = appliesWhen;
            for (const [variationIndex, variation] of Array.from(tied.variations ?? []).entries()) {
                tiedVariations.push({
                    ...modifier,
                    id:`${id}:variation:${variationIndex}`,
                    name:`${name} · Variation ${variationIndex + 1}`,
                    abilityModifier:variation.modifier,
                    abilityDifficultyReduction:variation.difficultyReduction,
                    abilityAutomaticSuccesses:variation.automaticSuccesses,
                    abilityActiveByDefault:variation.activeByDefault === true,
                    abilityDescription:variation.description || appliesWhen,
                    attributeModifiers:[],
                    modifierActiveByDefault:false
                });
            }
        } else if (tied.modifierType === "changeAbilityCategory" && abilityKey) {
            modifier.abilityCategoryChange = normalizeAbilityCategoryChanges(tied.abilityCategoryChanges).find(change => change.abilityKey === abilityKey) ?? null;
            modifier.abilityCategoryChangeDescription = appliesWhen;
        } else if (tied.modifierType === "attributes" && selectedAttribute && (
            tied.attributeKey === "all" ||
            tied.attributeKey === selectedAttribute.value ||
            tied.attributeKey === `category_${selectedAttribute.category}`
        )) {
            const appliedAttributeKey = selectedAttribute.value;
            const attribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === appliedAttributeKey);
            modifier.attributeModifiers.push({
                key:appliedAttributeKey,
                category:attribute?.category ?? "",
                label:attribute?.label ?? appliedAttributeKey,
                activeByDefault:true,
                modifier:tied.modifier,
                difficultyReduction:tied.difficultyReduction,
                automaticSuccesses:tied.automaticSuccesses,
                doubleDice:tied.doubleDice,
                description:appliesWhen
            });
            for (const [variationIndex, variation] of Array.from(tied.variations ?? []).entries()) {
                tiedVariations.push({
                    ...modifier,
                    id:`${id}:variation:${variationIndex}`,
                    name:`${name} · Variation ${variationIndex + 1}`,
                    abilityModifier:0,
                    abilityDifficultyReduction:0,
                    abilityAutomaticSuccesses:0,
                    abilityActiveByDefault:false,
                    abilityDescription:"",
                    attributeModifiers:[{
                        key:appliedAttributeKey,
                        category:attribute?.category ?? "",
                        label:attribute?.label ?? appliedAttributeKey,
                        activeByDefault:variation.activeByDefault === true,
                        modifier:variation.modifier,
                        difficultyReduction:variation.difficultyReduction,
                        automaticSuccesses:variation.automaticSuccesses,
                        doubleDice:variation.doubleDice === true,
                        description:variation.description || appliesWhen
                    }],
                    modifierActiveByDefault:false
                });
            }
        } else if (tied.modifierType === "integrityRecovery") {
            modifier.integrityRecovery = tied.integrityRecovery;
            modifier.allowStandaloneIntegrityRecovery = true;
            modifier.modifierActiveByDefault = true;
        } else if (tied.modifierType === "attackModifiers" && rollType) {
            const setting = tied.attackModifiers?.[rollType];
            modifier.attackModifier = Number(setting?.modifier) || 0;
            modifier.attackDifficultyReduction = Number(setting?.difficultyReduction) || 0;
            modifier.attackAutomaticSuccesses = Number(setting?.automaticSuccesses) || 0;
            modifier.attackDamageMode = setting?.damageMode === "level" ? "level" : "roll";
            modifier.attackDamageLevels = setting?.damageMode === "level" ? {...setting.damageLevels} : {};
            modifier.attackActiveByDefault = true;
            modifier.attackDescription = String(setting?.description || appliesWhen);
            for (const [variationIndex, variation] of Array.from(setting?.variations ?? []).entries()) {
                tiedVariations.push({
                    ...modifier,
                    id:`${id}:attack:${rollType}:variation:${variationIndex}`,
                    name:`${name} · ${rollType === "attack" ? "Attack" : "Damage"} variation ${variationIndex + 1}`,
                    abilityModifier:0,
                    abilityDifficultyReduction:0,
                    abilityAutomaticSuccesses:0,
                    abilityActiveByDefault:false,
                    abilityDescription:"",
                    attributeModifiers:[],
                    attackModifier:Number(variation.modifier) || 0,
                    attackDifficultyReduction:Number(variation.difficultyReduction) || 0,
                    attackAutomaticSuccesses:Number(variation.automaticSuccesses) || 0,
                    attackDamageMode:rollType === "damage" && setting?.damageMode === "level" ? "level" : "roll",
                    attackDamageLevels:rollType === "damage" && setting?.damageMode === "level" ? {...variation.damageLevels} : {},
                    attackActiveByDefault:variation.activeByDefault === true,
                    attackDescription:variation.description || appliesWhen,
                    modifierActiveByDefault:false
                });
            }
        } else if (tied.modifierType === "unspecifiedRoll") {
            modifier.unspecifiedRoll = tied.unspecifiedRoll;
            modifier.modifierActiveByDefault = tied.unspecifiedRoll?.activeByDefault === true;
        } else if (rollCategory && tied.modifierType === `${rollCategory}Roll`) {
            const targeted = rollCategory === "ritualisticMagic"
                ? normalizeTargetedRollModifierSettings(tied.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS)
                : rollCategory === "divination"
                    ? normalizeTargetedRollModifierSettings(tied.divinationRollModifier, DIVINATION_ROLL_TARGETS)
                    : normalizeRollModifierSettings(tied[`${rollCategory}RollModifier`]);
            if (!["ritualisticMagic", "divination"].includes(rollCategory) || targeted.target === "all" || targeted.target === rollSubtype) {
                modifier.targetedRoll = targeted;
                for (const [variationIndex, variation] of Array.from(targeted.variations ?? []).entries()) {
                    tiedVariations.push({
                        ...modifier,
                        id:`${id}:${rollCategory}:variation:${variationIndex}`,
                        name:`${name} · ${rollCategory} variation ${variationIndex + 1}`,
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
                        targetedRoll:{...variation, target:targeted.target},
                        modifierActiveByDefault:false
                    });
                }
            }
        } else if (tied.modifierType === "reduceDamagePenalty" && (!attributeKey ||
            BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === normalizedAttributeKey && option.category === "physical"))) {
            modifier.damagePenaltyReduction = Math.max(0, Math.min(5, Math.trunc(Number(tied.damagePenaltyReduction?.amount) || 0)));
            modifier.damagePenaltyReductionActiveByDefault = true;
            modifier.damagePenaltyReductionDescription = tied.damagePenaltyReduction?.description || appliesWhen;
        } else if (tied.modifierType === "onTheBrink" && rollContext === "onTheBrink") {
            modifier.onTheBrinkModifier = normalizeOnTheBrinkModifier(tied.onTheBrinkModifier);
            modifier.onTheBrinkDescription = appliesWhen;
            modifier.modifierActiveByDefault = true;
        }

        if (hasRollModifierEffect(modifier, {includeOnTheBrink:true})) {
            modifiers.push(modifier);
        }
        modifiers.push(...tiedVariations.filter(variation => hasRollModifierEffect(variation, {includeOnTheBrink:true})));
    }
    return modifiers;
}

/** Return owned sources that can raise Effective Determination by reducing its Stability penalty. */
export function getSanityPenaltyModifierSources(actor) {
    if (!actor) return [];
    const sources = [];
    const sequence = actor.system?.pathway?.sequence?.number;
    for (const item of Array.from(actor.items ?? [])) {
        let enabled = false;
        let sourceType = "Power";
        let reduction = null;
        if (item.type === "BeyonderPower") {
            const version = getEffectiveBeyonderPowerVersion(item.system, sequence);
            enabled = version.reduceSanityPenalty === true;
            reduction = version.sanityPenaltyReduction;
        } else if (item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") {
            enabled = Array.isArray(item.system?.modifierTypes) &&
                item.system.modifierTypes.includes("reduceSanityPenalty");
            reduction = item.system?.sanityPenaltyReduction;
            sourceType = item.type === "Transgression"
                ? "Transgression"
                : item.type === "Derangement" ? "Derangement"
                    : item.system?.polarity === "disadvantage" ? "Disadvantage" : "Advantage";
        }
        if (!enabled) continue;
        const id = String(item.id);
        sources.push({
            id,
            item,
            name:String(item.name ?? sourceType),
            sourceType,
            image:String(item.img ?? ""),
            description:String(item.system?.description ?? "").trim(),
            amount:Math.max(1, Math.min(10, Math.trunc(Number(reduction?.amount) || 2)))
        });
    }

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        if (!source.system?.modifierTypes?.includes("reduceSanityPenalty")) continue;
        sources.push({
            id:source.id,
            item:source.item,
            name:source.name,
            sourceType:"Sealed Artifact",
            image:String(source.item?.img ?? ""),
            description:String(source.system?.description ?? "").trim(),
            amount:Math.max(1, Math.min(10, Math.trunc(Number(source.system?.sanityPenaltyReduction?.amount) || 2)))
        });
    }

    for (const entry of getActiveTiedModifiers(actor)) {
        const {item, resource, tied, index} = entry;
        if (tied.modifierType !== "reduceSanityPenalty") continue;
        const id = String(entry.resourceId ?? item.id) + (entry.isToggle ? ":toggle-tied:" : ":new-resource-tied:") + index;
        sources.push({
            id,
            item,
            name:String(entry.sourceName ?? item.name ?? "Power"),
            sourceType:entry.sourceCategory === "SealedArtifact"
                ? "Sealed Artifact"
                : item.type === "Transgression"
                ? "Transgression"
                : item.type === "Derangement"
                    ? "Derangement"
                : item.type === "Advantage"
                    ? (item.system?.polarity === "disadvantage" ? "Disadvantage" : "Advantage")
                : "Power",
            image:String(item.img ?? ""),
            description:String(item.system?.description ?? "").trim(),
            resourceName:String(resource.name ?? ""),
            threshold:Number(tied.threshold) || 0,
            amount:Math.max(1, Math.min(10, Math.trunc(Number(tied.sanityPenaltyReduction?.amount) || 2)))
        });
    }
    return sources;
}

/** Return the Digestion maximum after applying owned and active resource-tied reducers. */
export function getDigestionTarget(actor) {
    const rawMaximum = actor?.system?.pathway?.sequence?.digestionMax;
    const baseMaximum = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(
        rawMaximum === undefined || rawMaximum === null || rawMaximum === ""
            ? 100
            : Number(rawMaximum) || 0
    )));
    const sequence = actor?.system?.pathway?.sequence?.number;
    let reduction = 0;
    for (const item of Array.from(actor?.items ?? [])) {
        if (item.type === "BeyonderPower") {
            reduction += Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(
                Number(getEffectiveBeyonderPowerVersion(item.system, sequence).digestionTargetReduction) || 0
            )));
        } else if ((item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") &&
            (item.system?.modifierTypes?.includes("reduceDigestionTarget") ||
                item.system?.digestionTargetReductionConfigured === true)) {
            reduction += Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(item.system?.digestionTargetReduction) || 0)));
        }
    }
    for (const source of getSealedArtifactModifierSources(actor?.items)) {
        if (!source.system?.modifierTypes?.includes("reduceDigestionTarget") && source.system?.digestionTargetReductionConfigured !== true) continue;
        reduction += Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(source.system?.digestionTargetReduction) || 0)));
    }
    for (const {tied} of getActiveTiedModifiers(actor)) {
        if (tied.modifierType === "reduceDigestionTarget") {
            reduction += Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(tied.digestionTargetReduction) || 0)));
        }
    }
    return Math.max(0, baseMaximum - Math.min(Number.MAX_SAFE_INTEGER, reduction));
}

/** Collect On the Brink-only modifiers, including Advantages that are not general roll modifiers. */
export function getActorOnTheBrinkRollModifiers(actor) {
    const sequence = actor?.system?.pathway?.sequence?.number;
    const modifiers = [];
    for (const item of Array.from(actor?.items ?? [])) {
        let setting = null;
        let sourceCategory = "power";
        if (item.type === "BeyonderPower") {
            setting = getEffectiveBeyonderPowerVersion(item.system, sequence).onTheBrinkModifier;
        } else if (item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") {
            setting = item.system?.onTheBrinkModifier;
            sourceCategory = item.type === "Transgression"
                ? "transgression"
                : item.type === "Derangement"
                    ? "derangement"
                : item.system?.polarity === "disadvantage" ? "disadvantage" : "advantage";
        }
        const onTheBrinkModifier = normalizeOnTheBrinkModifier(setting);
        if (!onTheBrinkModifier.extraDice && !onTheBrinkModifier.difficultyReduction && !onTheBrinkModifier.automaticSuccesses) continue;
        modifiers.push({
            id:item.id,
            name:item.name,
            sourceCategory,
            onTheBrinkModifier,
            modifierActiveByDefault:true
        });
    }
    for (const source of getSealedArtifactModifierSources(actor?.items)) {
        const onTheBrinkModifier = normalizeOnTheBrinkModifier(source.system?.onTheBrinkModifier);
        if (!onTheBrinkModifier.extraDice && !onTheBrinkModifier.difficultyReduction && !onTheBrinkModifier.automaticSuccesses) continue;
        modifiers.push({
            id:source.id,
            name:source.name,
            sourceCategory:"sealedArtifact",
            onTheBrinkModifier,
            modifierActiveByDefault:true
        });
    }
    return modifiers;
}
