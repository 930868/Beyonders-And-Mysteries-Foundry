import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_MODIFIER_TYPES,
    createAttackModifiersSchema,
    createRollModifierSettingsSchema,
    createUnspecifiedRollModifierSchema,
    createModifierSchema,
    createDamageImmunitySchema,
    createIgnoreConditionsSchema,
    createDamagePenaltyReductionSchema,
    createSanityPenaltyReductionSchema,
    createOnTheBrinkModifierSchema,
    createNewResourceSchema,
    normalizeAttackModifiers,
    normalizeRollModifierSettings,
    normalizeUnspecifiedRollModifier,
    normalizeDamagePenaltyReduction,
    normalizeSanityPenaltyReduction,
    normalizeOnTheBrinkModifier,
    normalizeDamageImmunities,
    normalizeIgnoreConditions,
    normalizeNewResource,
    normalizeIntegrityRecovery,
    getEffectiveBeyonderPowerVersion,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers
} from "./beyonderPower.js";

const fields = foundry.data.fields;

export const ADVANTAGE_POLARITIES = {
    advantage:"Advantage",
    disadvantage:"Disadvantage"
};

export function getAdvantageIcon(polarity) {
    const filename = polarity === "disadvantage" ? "arrow_down.svg" : "arrow_up.svg";
    return `systems/Beyond/assets/icons/${filename}`;
}

/** Return the Main Effect and any unsuppressed Flaw modifier systems on artifacts. */
export function getSealedArtifactModifierSources(items) {
    return Array.from(items ?? [])
        .filter(item => item.type === "SealedArtifact")
        .flatMap(item => [
            {key:"mainEffect", label:"Main Effect", enabled:true},
            {key:"flaw", label:"Flaw", enabled:item.system?.sealingProtocol?.intact === false}
        ].filter(effect => effect.enabled).map(effect => ({
            id:`${item.id}:${effect.key}`,
            name:`${item.name} · ${effect.label}`,
            sourceCategory:"sealedArtifact",
            item,
            effectKey:effect.key,
            system:item.system?.[effect.key] ?? {}
        })));
}

/** Make enabled Advantages and Disadvantages available as optional roll modifiers. */
export function getApplicableAdvantageRollModifiers(items, {abilityKey = null, attributeKey = null, rollType = null, rollCategory = null} = {}) {
    const itemList = Array.from(items ?? []);
    const applicableItems = itemList
        .filter(item => ["Advantage", "Transgression", "Derangement"].includes(item.type) && item.system?.applicableDuringRoll === true)
        .concat(getSealedArtifactModifierSources(itemList).map(effect => ({...effect, type:"SealedArtifactEffect"})));

    return applicableItems.map(item => {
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
            const attributeModifiers = getBeyonderPowerAttributeModifiers(isArtifactEffect ? {} : item.system, null, version)
                .filter(attribute => !attributeKey || attribute.key === attributeKey);
            const attackSetting = rollType ? normalizeAttackModifiers(version.attackModifiers)?.[rollType] : null;
            const unspecifiedRoll = normalizeUnspecifiedRollModifier(version.unspecifiedRoll);
            const targetedRoll = rollCategory
                ? normalizeRollModifierSettings(version[`${rollCategory}RollModifier`])
                : null;
            const damagePenaltyReduction = normalizeDamagePenaltyReduction(version.damagePenaltyReduction);

            return {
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
                attributeModifiers,
                attackModifier:attackSetting?.modifier ?? 0,
                attackDifficultyReduction:attackSetting?.difficultyReduction ?? 0,
                attackAutomaticSuccesses:attackSetting?.automaticSuccesses ?? 0,
                attackActiveByDefault:attackSetting?.activeByDefault === true,
                attackDescription:attackSetting?.description ?? "",
                unspecifiedRoll,
                targetedRoll,
                damagePenaltyReduction:damagePenaltyReduction.amount,
                damagePenaltyReductionActiveByDefault:damagePenaltyReduction.activeByDefault,
                damagePenaltyReductionDescription:damagePenaltyReduction.description,
                integrityRecovery:normalizeIntegrityRecovery(version.integrityRecovery),
                allowStandaloneIntegrityRecovery:true,
                sanityPenaltyReduction:normalizeSanityPenaltyReduction(version.sanityPenaltyReduction),
                digestionTargetReduction:Math.max(0, Math.trunc(Number(version.digestionTargetReduction) || 0)),
                onTheBrinkModifier:normalizeOnTheBrinkModifier(version.onTheBrinkModifier),
                damageImmunities:normalizeDamageImmunities(version.damageImmunities),
                ignoreConditions:normalizeIgnoreConditions(version.ignoreConditions),
                endOfRoundCard:String(version.endOfRoundCard ?? ""),
                newResource:normalizeNewResource(version.newResource)
            };
        })
        .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction > 0 || item.abilityAutomaticSuccesses > 0 ||
            item.integrityRecovery.enabled === true ||
            item.attackModifier !== 0 || item.attackDifficultyReduction > 0 || item.attackAutomaticSuccesses > 0 ||
            item.unspecifiedRoll.modifier !== 0 || item.unspecifiedRoll.difficultyReduction > 0 || item.unspecifiedRoll.automaticSuccesses > 0 ||
            item.unspecifiedRoll.additionalRules.some(rule => rule.modifier !== 0 || rule.difficultyReduction > 0 || rule.automaticSuccesses > 0) ||
            item.targetedRoll?.modifier || item.targetedRoll?.difficultyReduction || item.targetedRoll?.automaticSuccesses ||
            item.damagePenaltyReduction > 0 ||
            item.attributeModifiers.some(attribute => attribute.modifier !== 0 || attribute.difficultyReduction > 0 || attribute.automaticSuccesses > 0 || attribute.doubleDice));
}

export class AdvantageData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            polarity:new fields.StringField({required:true, choices:ADVANTAGE_POLARITIES, initial:"advantage"}),
            points:new fields.NumberField({required:true, nullable:false, integer:true, initial:1}),
            description:new fields.StringField({required:true, blank:true, initial:""}),
            applicableDuringRoll:new fields.BooleanField({required:true, initial:false}),
            integrityRecovery:new fields.SchemaField({
                enabled:new fields.BooleanField({required:true, initial:false}),
                bashing:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
                lethal:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
                aggravated:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
                // Legacy single-value recovery for existing Advantage and Disadvantage items.
                levels:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null})
            }),
            integrityRecoveryConfigured:new fields.BooleanField({required:true, initial:false}),
            damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
            damageImmunitiesConfigured:new fields.BooleanField({required:true, initial:false}),
            ignoreConditions:createIgnoreConditionsSchema(),
            endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
            modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
            modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
            abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
            abilityModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS)),
            attributeModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attackModifiers:createAttackModifiersSchema(),
            attackModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            stabilityRollModifier:createRollModifierSettingsSchema(),
            determinationRollModifier:createRollModifierSettingsSchema(),
            sequenceRollModifier:createRollModifierSettingsSchema(),
            sanityPenaltyReduction:createSanityPenaltyReductionSchema(),
            sanityPenaltyReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            unspecifiedRoll:createUnspecifiedRollModifierSchema(),
            unspecifiedRollConfigured:new fields.BooleanField({required:true, initial:false}),
            onTheBrinkModifier:createOnTheBrinkModifierSchema(),
            onTheBrinkModifierConfigured:new fields.BooleanField({required:true, initial:false}),
            damagePenaltyReduction:createDamagePenaltyReductionSchema(),
            damagePenaltyReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            digestionTargetReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:0, initial:0}),
            digestionTargetReductionConfigured:new fields.BooleanField({required:true, initial:false}),
            newResource:createNewResourceSchema(),
            newResourceConfigured:new fields.BooleanField({required:true, initial:false})
        };
    }
}

/** Transgressions use the same modifier builder as Advantages but have no point polarity. */
export class TransgressionData extends AdvantageData {
    static defineSchema() {
        const schema = super.defineSchema();
        delete schema.polarity;
        delete schema.points;
        schema.applicableDuringRoll = new fields.BooleanField({required:true, initial:true});
        return schema;
    }
}

/** Derangements share the same flexible modifier builder and have no point polarity. */
export class DerangementData extends TransgressionData {}
