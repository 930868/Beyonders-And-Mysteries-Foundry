import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_MODIFIER_TYPES,
    createAttackModifiersSchema,
    createModifierSchema,
    createDamageImmunitySchema,
    normalizeAttackModifiers,
    normalizeIntegrityRecovery,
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

/** Make enabled Advantages and Disadvantages available as optional roll modifiers. */
export function getApplicableAdvantageRollModifiers(items, {abilityKey = null, attributeKey = null, rollType = null} = {}) {
    return Array.from(items ?? [])
        .filter(item => item.type === "Advantage" && item.system?.applicableDuringRoll === true)
        .map(item => {
            const abilitySetting = abilityKey
                ? getBeyonderPowerAbilityModifiers(item.system, null).find(ability => ability.key === abilityKey)
                : null;
            const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, null)
                .filter(attribute => !attributeKey || attribute.key === attributeKey);
            const attackSetting = rollType ? normalizeAttackModifiers(item.system.attackModifiers)?.[rollType] : null;

            return {
                id:item.id,
                name:item.name,
                sourceCategory:item.system.polarity === "disadvantage" ? "disadvantage" : "advantage",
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
                integrityRecovery:normalizeIntegrityRecovery(item.system.integrityRecovery),
                allowStandaloneIntegrityRecovery:true
            };
        })
        .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction > 0 || item.abilityAutomaticSuccesses > 0 ||
            item.integrityRecovery.enabled === true ||
            item.attackModifier !== 0 || item.attackDifficultyReduction > 0 || item.attackAutomaticSuccesses > 0 ||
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
            endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
            modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
            modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
            abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
            abilityModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS)),
            attributeModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attackModifiers:createAttackModifiersSchema(),
            attackModifiersConfigured:new fields.BooleanField({required:true, initial:false})
        };
    }
}
