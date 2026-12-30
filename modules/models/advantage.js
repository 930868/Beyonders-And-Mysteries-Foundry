import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_MODIFIER_TYPES,
    createAttackModifiersSchema,
    createRollModifierSettingsSchema,
    createTargetedRollModifierSettingsSchema,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    createUnspecifiedRollModifierSchema,
    createModifierSchema,
    createDamageImmunitySchema,
    createDamageLevelConversionSchema,
    createAbilityCategoryChangesSchema,
    createIgnoreConditionsSchema,
    createAttributeCapIncreaseSchema,
    createDamagePenaltyReductionSchema,
    createMovementSpeedIncreaseSchema,
    createSanityPenaltyReductionSchema,
    createOnTheBrinkModifierSchema,
    createIntegrityRecoveryField,
    createNewResourceSchema,
    createPowerToggleSchema,
    createTiedItemSchema,
    normalizeAttackModifiers,
    normalizeRollModifierSettings,
    normalizeTargetedRollModifierSettings,
    normalizeUnspecifiedRollModifier,
    normalizeDamagePenaltyReduction,
    normalizeSanityPenaltyReduction,
    normalizeOnTheBrinkModifier,
    normalizeDamageImmunities,
    normalizeDamageLevelConversions,
    normalizeAbilityCategoryChanges,
    normalizeIgnoreConditions,
    normalizeNewResource,
    normalizeIntegrityRecovery,
    getEffectiveBeyonderPowerVersion,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers
} from "./beyonderPower.js";
import {getSealedArtifactFlawLabel, getSealedArtifactFlaws} from "./sealedArtifacts.js";

const fields = foundry.data.fields;

export const ADVANTAGE_POLARITIES = {
    advantage:"Advantage",
    disadvantage:"Disadvantage"
};

export function getAdvantageIcon(polarity) {
    const filename = polarity === "disadvantage" ? "arrow_down.svg" : "arrow_up.svg";
    return `systems/Beyond/assets/icons/${filename}`;
}

function makeSealedArtifactFlawModifierSystem(item, flaw) {
    const grade = Number(item?.system?.grade ?? 3);
    const abilityModifiers = foundry.utils.deepClone(flaw?.abilityModifiers ?? {});
    const attributeModifiers = foundry.utils.deepClone(flaw?.attributeModifiers ?? {});
    const setting = modifier => ({
        enabled:true,
        activeByDefault:true,
        modifier,
        difficultyReduction:0,
        automaticSuccesses:0,
        doubleDice:false,
        description:"Sealed Artifact Flaw"
    });
    const addBuiltIn = (settings, key, modifier) => {
        const existing = settings[key] ?? {};
        settings[key] = {
            ...existing,
            ...setting(modifier + (Number(existing.modifier) || 0)),
            difficultyReduction:Number(existing.difficultyReduction) || 0,
            automaticSuccesses:Number(existing.automaticSuccesses) || 0,
            doubleDice:existing.doubleDice === true,
            description:String(existing.description || "Sealed Artifact Flaw")
        };
    };

    if (flaw.type === "whispers") {
        addBuiltIn(attributeModifiers, "mental_perception", grade >= 2 ? -1 : -2);
    }
    if (flaw.type === "mark" && grade >= 2) {
        const sceneId = String(globalThis.canvas?.scene?.id ?? globalThis.game?.scenes?.current?.id ?? "world");
        const sceneCount = Math.max(0, Math.trunc(Number(item.parent?.getFlag?.("Beyond", "narrativeSceneCount")) || 0));
        if (String(flaw.markedScene ?? "") === `${sceneId}:${sceneCount}`) {
            addBuiltIn(abilityModifiers, "skills_Stealth", -2);
            addBuiltIn(abilityModifiers, "talents_Subterfuge", -2);
        }
    }

    return {
        ...flaw,
        abilityModifiers,
        abilityModifiersConfigured:flaw?.abilityModifiersConfigured === true || Object.values(abilityModifiers).some(entry => entry.enabled),
        attributeModifiers,
        attributeModifiersConfigured:flaw?.attributeModifiersConfigured === true || Object.values(attributeModifiers).some(entry => entry.enabled)
    };
}

/** Return the Main Effect and any unsuppressed Flaw modifier systems on artifacts. */
export function getSealedArtifactModifierSources(items) {
    return Array.from(items ?? [])
        .filter(item => item.type === "SealedArtifact" && item.system?.carried !== false)
        .flatMap(item => [
            {
                id:`${item.id}:mainEffect`,
                name:`${item.name} · Passive Effect`,
                sourceCategory:"sealedArtifact",
                item,
                effectKey:"mainEffect",
                system:item.system?.mainEffect ?? {}
            },
            ...(item.system?.sealingProtocol?.intact === false
                ? getSealedArtifactFlaws(item.system).map((flaw, index) => ({
                    id:`${item.id}:flaw:${flaw.storage}:${flaw.index}`,
                    name:`${item.name} · Flaw: ${getSealedArtifactFlawLabel(flaw.type)}`,
                    sourceCategory:"sealedArtifact",
                    item,
                    effectKey:"flaw",
                    system:makeSealedArtifactFlawModifierSystem(item, flaw)
                }))
                : [])
        ]);
}

/** Make configured Advantage, Disadvantage, Transgression, and Derangement roll modifiers available when they match a roll. */
export function getApplicableAdvantageRollModifiers(items, {abilityKey = null, attributeKey = null, rollType = null, rollCategory = null, rollSubtype = null} = {}) {
    const itemList = Array.from(items ?? []);
    const applicableItems = itemList
        .filter(item => ["Advantage", "Transgression", "Derangement"].includes(item.type))
        .concat(getSealedArtifactModifierSources(itemList).map(effect => ({...effect, type:"SealedArtifactEffect"})));

    return applicableItems.flatMap(item => {
            const isArtifactEffect = item.type === "SealedArtifactEffect";
            const version = isArtifactEffect
                ? {
                    ...item.system,
                    abilityConfigured:item.system?.abilityModifiersConfigured === true ||
                        Object.values(item.system?.abilityModifiers ?? {}).some(setting => setting?.enabled === true),
                    attributeConfigured:item.system?.attributeModifiersConfigured === true ||
                        Object.values(item.system?.attributeModifiers ?? {}).some(setting => setting?.enabled === true)
                }
                : getEffectiveBeyonderPowerVersion(item.system, null);
            const abilitySetting = abilityKey
                ? getBeyonderPowerAbilityModifiers(isArtifactEffect ? {} : item.system, null, version).find(ability => ability.key === abilityKey)
                : null;
            const abilityCategoryChange = normalizeAbilityCategoryChanges(version.abilityCategoryChanges)
                .find(change => change.abilityKey === abilityKey) ?? null;
            const attributeModifiers = getBeyonderPowerAttributeModifiers(isArtifactEffect ? {} : item.system, null, version)
                .filter(attribute => !attributeKey || attribute.key === attributeKey);
            const attackSetting = rollType ? normalizeAttackModifiers(version.attackModifiers)?.[rollType] : null;
            const unspecifiedRoll = normalizeUnspecifiedRollModifier(version.unspecifiedRoll);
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
            const damagePenaltyReduction = normalizeDamagePenaltyReduction(version.damagePenaltyReduction);

            const primary = {
                id:item.id,
                name:item.name,
                sourceCategory:isArtifactEffect
                    ? "sealedArtifact"
                    : item.type === "Transgression"
                    ? "transgression"
                    : item.type === "Derangement"
                        ? "derangement"
                        : item.system.polarity === "disadvantage" ? "disadvantage" : "advantage",
                abilityModifier:abilitySetting?.modifier ?? 0,
                abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                abilityDescription:abilitySetting?.description ?? "",
                abilityCategoryChange,
                attributeModifiers,
                attackModifier:attackSetting?.modifier ?? 0,
                attackDifficultyReduction:attackSetting?.difficultyReduction ?? 0,
                attackAutomaticSuccesses:attackSetting?.automaticSuccesses ?? 0,
                attackActiveByDefault:attackSetting?.activeByDefault === true,
                attackDescription:attackSetting?.description ?? "",
                attackDamageMode:attackSetting?.damageMode === "level" ? "level" : "roll",
                attackDamageLevels:attackSetting?.damageMode === "level" ? {...attackSetting.damageLevels} : {},
                unspecifiedRoll,
                targetedRoll,
                damagePenaltyReduction:damagePenaltyReduction.amount,
                damagePenaltyReductionActiveByDefault:damagePenaltyReduction.activeByDefault,
                damagePenaltyReductionDescription:damagePenaltyReduction.description,
                integrityRecovery:normalizeIntegrityRecovery(version.integrityRecovery),
                tiedItem:String(version.tiedItem?.name ?? "").trim()
                    ? version.tiedItem
                    : null,
                modifierActiveByDefault:String(version.tiedItem?.name ?? "").trim() !== "",
                allowStandaloneIntegrityRecovery:true,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(version.sanityPenaltyReduction),
                digestionTargetReduction:Math.max(0, Math.trunc(Number(version.digestionTargetReduction) || 0)),
                onTheBrinkModifier:normalizeOnTheBrinkModifier(version.onTheBrinkModifier),
                damageImmunities:normalizeDamageImmunities(version.damageImmunities),
                damageLevelConversions:normalizeDamageLevelConversions(version.damageLevelConversions),
                abilityCategoryChanges:normalizeAbilityCategoryChanges(version.abilityCategoryChanges),
                ignoreConditions:normalizeIgnoreConditions(version.ignoreConditions),
                endOfRoundCard:String(version.endOfRoundCard ?? ""),
                newResource:normalizeNewResource(version.newResource)
            };
            const variations = (attackSetting?.variations ?? []).map((setting, index) => ({
                id:`${item.id}:attack-${rollType}-variation-${index}`,
                name:`${item.name} · ${rollType === "attack" ? "Attack" : "Damage"} variation ${index + 1}`,
                sourceCategory:primary.sourceCategory,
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
                unspecifiedRoll:normalizeUnspecifiedRollModifier(null),
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                allowStandaloneIntegrityRecovery:false,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(null),
                digestionTargetReduction:0,
                onTheBrinkModifier:normalizeOnTheBrinkModifier(null),
                damageImmunities:normalizeDamageImmunities(null),
                ignoreConditions:normalizeIgnoreConditions(null),
                endOfRoundCard:"",
                newResource:normalizeNewResource(null)
            }));
            const targetedRollVariations = (hasMatchingSubtype ? (fullTargetedRoll?.variations ?? []) : []).map((setting, index) => ({
                id:`${item.id}:${rollCategory}-roll-variation-${index}`,
                name:`${item.name} · ${rollCategory[0].toUpperCase()}${rollCategory.slice(1)} Roll variation ${index + 1}`,
                sourceCategory:primary.sourceCategory,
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
                unspecifiedRoll:normalizeUnspecifiedRollModifier(null),
                targetedRoll:setting,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                allowStandaloneIntegrityRecovery:false,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(null),
                digestionTargetReduction:0,
                onTheBrinkModifier:normalizeOnTheBrinkModifier(null),
                damageImmunities:normalizeDamageImmunities(null),
                ignoreConditions:normalizeIgnoreConditions(null),
                endOfRoundCard:"",
                newResource:normalizeNewResource(null)
            }));
            const abilityVariations = (abilitySetting?.variations ?? []).map((setting, index) => ({
                id:`${item.id}:ability-${abilityKey}-variation-${index}`,
                name:`${item.name} · ${abilitySetting.label} variation ${index + 1}`,
                sourceCategory:primary.sourceCategory,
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
                unspecifiedRoll:normalizeUnspecifiedRollModifier(null),
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                allowStandaloneIntegrityRecovery:false,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(null),
                digestionTargetReduction:0,
                onTheBrinkModifier:normalizeOnTheBrinkModifier(null),
                damageImmunities:normalizeDamageImmunities(null),
                ignoreConditions:normalizeIgnoreConditions(null),
                endOfRoundCard:"",
                newResource:normalizeNewResource(null)
            }));
            const attributeVariations = attributeModifiers.flatMap(attribute => (attribute.variations ?? []).map((setting, index) => ({
                id:`${item.id}:attribute-${attribute.key}-variation-${index}`,
                name:`${item.name} · ${attribute.label} variation ${index + 1}`,
                sourceCategory:primary.sourceCategory,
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
                unspecifiedRoll:normalizeUnspecifiedRollModifier(null),
                targetedRoll:null,
                damagePenaltyReduction:0,
                damagePenaltyReductionActiveByDefault:false,
                damagePenaltyReductionDescription:"",
                integrityRecovery:{enabled:false, bashing:null, lethal:null, aggravated:null, levels:null},
                allowStandaloneIntegrityRecovery:false,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(null),
                digestionTargetReduction:0,
                onTheBrinkModifier:normalizeOnTheBrinkModifier(null),
                damageImmunities:normalizeDamageImmunities(null),
                ignoreConditions:normalizeIgnoreConditions(null),
                endOfRoundCard:"",
                newResource:normalizeNewResource(null)
            })));
            return [primary, ...variations, ...targetedRollVariations, ...abilityVariations, ...attributeVariations];
        })
        .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction !== 0 || item.abilityAutomaticSuccesses !== 0 || item.abilityCategoryChange ||
            item.integrityRecovery.enabled === true ||
            item.attackModifier !== 0 || item.attackDifficultyReduction !== 0 || item.attackAutomaticSuccesses !== 0 ||
            Object.values(item.attackDamageLevels ?? {}).some(levels => Number(levels) > 0) ||
            item.unspecifiedRoll.modifier !== 0 || item.unspecifiedRoll.difficultyReduction !== 0 || item.unspecifiedRoll.automaticSuccesses !== 0 ||
            item.unspecifiedRoll.additionalRules.some(rule => rule.modifier !== 0 || rule.difficultyReduction !== 0 || rule.automaticSuccesses !== 0) ||
            item.targetedRoll?.modifier || item.targetedRoll?.difficultyReduction || item.targetedRoll?.automaticSuccesses ||
            item.damagePenaltyReduction > 0 ||
            Boolean(item.tiedItem?.name) ||
            item.attributeModifiers.some(attribute => attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice));
}

export class AdvantageData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            polarity:new fields.StringField({required:true, choices:ADVANTAGE_POLARITIES, initial:"advantage"}),
            points:new fields.NumberField({required:true, nullable:false, integer:true, initial:1}),
            description:new fields.StringField({required:true, blank:true, initial:""}),
            integrityRecovery:createIntegrityRecoveryField(),
            integrityRecoveryConfigured:new fields.BooleanField({required:true, initial:false}),
            damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
            damageImmunitiesConfigured:new fields.BooleanField({required:true, initial:false}),
            damageLevelConversions:new fields.SchemaField(createDamageLevelConversionSchema()),
            damageLevelConversionsConfigured:new fields.BooleanField({required:true, initial:false}),
            abilityCategoryChanges:createAbilityCategoryChangesSchema(),
            abilityCategoryChangesConfigured:new fields.BooleanField({required:true, initial:false}),
            ignoreConditions:createIgnoreConditionsSchema(),
            attributeCapIncreases:createAttributeCapIncreaseSchema(),
            attributeCapIncreasesConfigured:new fields.BooleanField({required:true, initial:false}),
            endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
            modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
            modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
            abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
            abilityModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS, {includeCategories:true})),
            attributeModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attackModifiers:createAttackModifiersSchema(),
            attackModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            lossOfControlRollModifier:createRollModifierSettingsSchema(),
            stabilityRollModifier:createRollModifierSettingsSchema(),
            determinationRollModifier:createRollModifierSettingsSchema(),
            sequenceRollModifier:createRollModifierSettingsSchema(),
            ritualisticMagicRollModifier:createTargetedRollModifierSettingsSchema(RITUALISTIC_MAGIC_ROLL_TARGETS),
            divinationRollModifier:createTargetedRollModifierSettingsSchema(DIVINATION_ROLL_TARGETS),
            sanityPenaltyReduction:createSanityPenaltyReductionSchema(),
            sanityPenaltyReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            unspecifiedRoll:createUnspecifiedRollModifierSchema(),
            unspecifiedRollConfigured:new fields.BooleanField({required:true, initial:false}),
            onTheBrinkModifier:createOnTheBrinkModifierSchema(),
            onTheBrinkModifierConfigured:new fields.BooleanField({required:true, initial:false}),
            damagePenaltyReduction:createDamagePenaltyReductionSchema(),
            damagePenaltyReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            movementSpeedIncrease:createMovementSpeedIncreaseSchema(),
            movementSpeedIncreaseConfigured:new fields.BooleanField({required:true, initial:false}),
            tiedItem:createTiedItemSchema(),
            tiedItemConfigured:new fields.BooleanField({required:true, initial:false}),
            mentalDamageBuffer:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
            mentalDamageBufferConfigured:new fields.BooleanField({required:true, initial:false}),
            digestionTargetReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:0, initial:0}),
            digestionTargetReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            newResource:createNewResourceSchema(),
            newResourceConfigured:new fields.BooleanField({required:true, initial:false}),
            toggles:new fields.ArrayField(createPowerToggleSchema(), {initial:() => []}),
            togglesConfigured:new fields.BooleanField({required:true, initial:false})
        };
    }
}

/** Transgressions use the same modifier builder as Advantages but have no point polarity. */
export class TransgressionData extends AdvantageData {
    static defineSchema() {
        const schema = super.defineSchema();
        delete schema.polarity;
        delete schema.points;
        return schema;
    }
}

/** Derangements share the same flexible modifier builder and have no point polarity. */
export class DerangementData extends TransgressionData {}
