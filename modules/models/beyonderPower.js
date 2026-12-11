const fields = foundry.data.fields;

/** Ability keys use the same category and property names as AbilitiesDM. */
export const BEYONDER_POWER_ABILITY_OPTIONS = [
    {value:"talents.Initiative", fieldKey:"talents_Initiative", label:"Initiative"},
    {value:"talents.Athletics", fieldKey:"talents_Athletics", label:"Athletics"},
    {value:"talents.Brawl", fieldKey:"talents_Brawl", label:"Brawl"},
    {value:"talents.Dodge", fieldKey:"talents_Dodge", label:"Dodge"},
    {value:"talents.Empathy", fieldKey:"talents_Empathy", label:"Empathy"},
    {value:"talents.Expression", fieldKey:"talents_Expression", label:"Expression"},
    {value:"talents.Intimidation", fieldKey:"talents_Intimidation", label:"Intimidation"},
    {value:"talents.Leadership", fieldKey:"talents_Leadership", label:"Leadership"},
    {value:"talents.SleightofHand", fieldKey:"talents_SleightofHand", label:"Sleight of Hand"},
    {value:"talents.Subterfuge", fieldKey:"talents_Subterfuge", label:"Subterfuge"},

    {value:"skills.Crafts", fieldKey:"skills_Crafts", label:"Crafts"},
    {value:"skills.Drive", fieldKey:"skills_Drive", label:"Drive"},
    {value:"skills.Etiquette", fieldKey:"skills_Etiquette", label:"Etiquette"},
    {value:"skills.Firearms", fieldKey:"skills_Firearms", label:"Firearms"},
    {value:"skills.Meditation", fieldKey:"skills_Meditation", label:"Meditation"},
    {value:"skills.Melee", fieldKey:"skills_Melee", label:"Melee"},
    {value:"skills.Performance", fieldKey:"skills_Performance", label:"Performance"},
    {value:"skills.Stealth", fieldKey:"skills_Stealth", label:"Stealth"},
    {value:"skills.Survival", fieldKey:"skills_Survival", label:"Survival"},
    {value:"skills.Machinery", fieldKey:"skills_Machinery", label:"Machinery"},

    {value:"knowledges.Academics", fieldKey:"knowledges_Academics", label:"Academics"},
    {value:"knowledges.engineering", fieldKey:"knowledges_engineering", label:"Engineering"},
    {value:"knowledges.Cosmology", fieldKey:"knowledges_Cosmology", label:"Cosmology"},
    {value:"knowledges.Enigmas", fieldKey:"knowledges_Enigmas", label:"Enigmas"},
    {value:"knowledges.Investigation", fieldKey:"knowledges_Investigation", label:"Investigation"},
    {value:"knowledges.Law", fieldKey:"knowledges_Law", label:"Law"},
    {value:"knowledges.linguistics", fieldKey:"knowledges_linguistics", label:"Linguistics"},
    {value:"knowledges.Medicine", fieldKey:"knowledges_Medicine", label:"Medicine"},
    {value:"knowledges.Mysticism", fieldKey:"knowledges_Mysticism", label:"Mysticism"},
    {value:"knowledges.Occult", fieldKey:"knowledges_Occult", label:"Occult"}
];

/** Attribute keys use the same property names as AttributesDM. */
export const BEYONDER_POWER_ATTRIBUTE_OPTIONS = [
    {value:"strength", fieldKey:"physical_strength", category:"physical", label:"Strength"},
    {value:"dexterity", fieldKey:"physical_dexterity", category:"physical", label:"Dexterity"},
    {value:"stamina", fieldKey:"physical_stamina", category:"physical", label:"Stamina"},
    {value:"presence", fieldKey:"social_presence", category:"social", label:"Presence"},
    {value:"manipulation", fieldKey:"social_manipulation", category:"social", label:"Manipulation"},
    {value:"appearance", fieldKey:"social_appearance", category:"social", label:"Appearance"},
    {value:"perception", fieldKey:"mental_perception", category:"mental", label:"Perception"},
    {value:"intelligence", fieldKey:"mental_intelligence", category:"mental", label:"Intelligence"},
    {value:"wisdom", fieldKey:"mental_wisdom", category:"mental", label:"Wisdom"}
];

const ABILITY_CHOICES = Object.fromEntries(
    [["none", "None"], ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.value, option.label])]
);
const ATTRIBUTE_CHOICES = Object.fromEntries(
    BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.value, option.label])
);

export const BEYONDER_POWER_BASE_POOL_TYPES = Object.freeze({
    ability:"Ability",
    attribute:"Attribute",
    determination:"Determination",
    sequence:"Sequence"
});

export const DAMAGE_TYPE_OPTIONS = Object.freeze([
    {value:"bashing", label:"Bashing"},
    {value:"lethal", label:"Lethal"},
    {value:"aggravated", label:"Aggravated"}
]);

export const DAMAGE_IMMUNITY_EFFECTS = Object.freeze({
    reduce:"Reduce amount",
    change:"Change type",
    ignore:"Ignore completely"
});

export const BEYONDER_MODIFIER_TYPES = Object.freeze({
    abilities:"Abilities",
    attributes:"Attributes",
    integrityRecovery:"Integrity Recovery",
    damageImmunities:"Damage Immunities",
    endOfRoundCard:"End of Round Card"
});

const DAMAGE_TYPE_CHOICES = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, option.label]));

function createDamageImmunityEntrySchema() {
    return new fields.SchemaField({
        effect:new fields.StringField({required:true, choices:DAMAGE_IMMUNITY_EFFECTS, initial:"reduce"}),
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:100, initial:1}),
        changeTo:new fields.StringField({required:true, choices:DAMAGE_TYPE_CHOICES, initial:"bashing"}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

/** Create the editable rule group used by a Power or Advantage. */
export function createDamageImmunitySchema() {
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, new fields.SchemaField({
        rules:new fields.ArrayField(createDamageImmunityEntrySchema(), {initial:() => []}),
        // Retained to read Damage Immunities configured with the earlier single-rule editor.
        enabled:new fields.BooleanField({required:true, initial:false}),
        effect:new fields.StringField({required:true, choices:DAMAGE_IMMUNITY_EFFECTS, initial:"reduce"}),
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:100, initial:1}),
        changeTo:new fields.StringField({required:true, choices:DAMAGE_TYPE_CHOICES, initial:"bashing"}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    })]));
}

export function createDefaultDamageImmunities() {
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, {
        rules:[],
        enabled:false,
        effect:"reduce",
        amount:1,
        changeTo:"bashing",
        description:""
    }]));
}

export function normalizeDamageImmunities(settings) {
    const defaults = createDefaultDamageImmunities();
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => {
        const source = settings?.[option.value] ?? defaults[option.value];
        const configuredRules = Array.from(source.rules ?? []);
        const legacyRules = configuredRules.length || source.enabled !== true ? [] : [source];
        const rules = configuredRules.length ? configuredRules : legacyRules;
        return [option.value, {
            ...defaults[option.value],
            ...source,
            enabled:false,
            rules:rules.map(rule => ({
                effect:Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, rule.effect) ? rule.effect : "reduce",
                amount:Math.max(1, Math.min(100, Math.trunc(Number(rule.amount) || 1))),
                changeTo:DAMAGE_TYPE_OPTIONS.some(type => type.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "")
            }))
        }];
    }));
}

function getInheritedDamageImmunities(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeDamageImmunities(system?.damageImmunities);
    if (selectedUpgrade.damageImmunitiesConfigured === true) {
        return normalizeDamageImmunities(selectedUpgrade.damageImmunities);
    }

    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade =>
            Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            upgrade.damageImmunitiesConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return normalizeDamageImmunities(inheritedUpgrade?.damageImmunities ?? system?.damageImmunities);
}

const PATHWAY_SYMBOL_FILES = Object.freeze({
    abyss:"abyss-white.svg",
    "black emperor":"black-emperor-white.svg",
    chained:"chained-white.svg",
    darkness:"darkness-white.svg",
    death:"death-white.svg",
    demoness:"demoness-white.svg",
    door:"door-white.svg",
    error:"Error-white.svg",
    fool:"fool-white.svg",
    "hanged man":"hange-man-white.svg",
    hermit:"hermit-white.svg",
    justiciar:"justiciar-white.svg",
    moon:"moon-white.svg",
    mother:"mother-white.svg",
    paragon:"paragon-white.svg",
    "red priest":"red-priest-white.svg",
    sun:"sun-white.svg",
    "twilight giant":"twilight-giant-white.svg",
    tyrant:"tyrant-white.svg",
    visionary:"visionary-white.svg",
    "wheel of fortune":"wheel-fortune-white.svg",
    "white tower":"white-tower-white.svg"
});

/** Return the white pathway symbol used as a Beyonder Power's item image. */
export function getPathwaySymbolIcon(pathwayName) {
    const key = String(pathwayName ?? "")
        .trim()
        .toLocaleLowerCase()
        .replace(/^the\s+/, "")
        .replace(/\s+pathway$/, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
    const filename = PATHWAY_SYMBOL_FILES[key];
    return filename
        ? `systems/Beyond/assets/icons/pathway symbols/white/${filename}`
        : null;
}

function createModifierField() {
    return new fields.SchemaField({
        enabled:new fields.BooleanField({required:true, initial:false}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        doubleDice:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

function createIntegrityRecoveryField() {
    return new fields.SchemaField({
        enabled:new fields.BooleanField({required:true, initial:false}),
        bashing:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        lethal:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        aggravated:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        // Kept to read existing powers. New editors and rolls use the typed fields above.
        levels:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null})
    });
}

export function normalizeIntegrityRecovery(value) {
    const readAmount = amount => {
        if (amount === null || amount === undefined || amount === "") return null;
        return Math.max(0, Math.min(100, Math.trunc(Number(amount) || 0)));
    };
    let bashing = readAmount(value?.bashing);
    let lethal = readAmount(value?.lethal);
    let aggravated = readAmount(value?.aggravated);

    if (bashing === null && lethal === null && aggravated === null && value?.levels !== null && value?.levels !== undefined && value?.levels !== "") {
        // Old recovery was one pool that healed Bashing, then Lethal, then Aggravated.
        bashing = readAmount(value.levels);
        lethal = 0;
        aggravated = 0;
    }

    return {enabled:value?.enabled === true, bashing, lethal, aggravated, levels:null};
}

function getInheritedIntegrityRecovery(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeIntegrityRecovery(system?.integrityRecovery);
    if (selectedUpgrade.integrityRecoveryConfigured === true) {
        return normalizeIntegrityRecovery(selectedUpgrade.integrityRecovery);
    }

    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade =>
            Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            upgrade.integrityRecoveryConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return normalizeIntegrityRecovery(inheritedUpgrade?.integrityRecovery ?? system?.integrityRecovery);
}

function getInheritedEndOfRoundCard(system, selectedUpgrade) {
    if (!selectedUpgrade) return String(system?.endOfRoundCard ?? "");
    if (selectedUpgrade.endOfRoundCardConfigured === true) return String(selectedUpgrade.endOfRoundCard ?? "");

    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.endOfRoundCardConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return String(inheritedUpgrade?.endOfRoundCard ?? system?.endOfRoundCard ?? "");
}

function createPremadeRollSchema() {
    return new fields.SchemaField({
        name:new fields.StringField({required:true, initial:"", blank:true}),
        poolType:new fields.StringField({required:true, choices:BEYONDER_POWER_BASE_POOL_TYPES, initial:"ability"}),
        attribute:new fields.StringField({required:true, initial:"strength", choices:ATTRIBUTE_CHOICES}),
        ability:new fields.StringField({required:true, initial:"talents.Initiative", choices:ABILITY_CHOICES}),
        difficulty:new fields.NumberField({required:true, nullable:false, integer:true, min:3, max:10, initial:6}),
        successEffect:new fields.StringField({required:true, initial:"", blank:true})
    });
}

export function createModifierSchema(options) {
    return Object.fromEntries(options.map(option => [option.fieldKey, createModifierField()]));
}

export function createDefaultAbilityModifiers() {
    return Object.fromEntries(
        BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.fieldKey, {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""}])
    );
}

export function createDefaultAttributeModifiers() {
    return Object.fromEntries(
        BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.fieldKey, {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""}])
    );
}

function getInheritedPremadeRolls(system, selectedUpgrade) {
    if (!selectedUpgrade) return system?.preMadeRolls ?? [];
    if (selectedUpgrade.preMadeRollsConfigured === true) return selectedUpgrade.preMadeRolls ?? [];

    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade =>
            Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            upgrade.preMadeRollsConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];

    return inheritedUpgrade?.preMadeRolls ?? system?.preMadeRolls ?? [];
}

/**
 * Returns the most advanced unlocked complete configuration.
 * An upgrade activates when the character reaches its configured Sequence.
 */
export function getEffectiveBeyonderPowerVersion(system, currentSequence) {
    const originSequence = Number(system?.sequence);
    const current = Number(currentSequence);

    if (!Number.isInteger(originSequence)) {
        return {
            sequence:system?.sequence ?? null,
            abilityModifiers:system?.abilityModifiers ?? {},
            abilityConfigured:system?.abilityModifiersConfigured === true,
            attributeModifiers:system?.attributeModifiers ?? {},
            attributeConfigured:system?.attributeModifiersConfigured === true,
            spiritualityCostModifier:0,
            preMadeRolls:system?.preMadeRolls ?? [],
            integrityRecovery:getInheritedIntegrityRecovery(system, null),
            damageImmunities:getInheritedDamageImmunities(system, null),
            endOfRoundCard:getInheritedEndOfRoundCard(system, null),
            enhancementDescription:"",
            isUpgrade:false
        };
    }

    if (
        currentSequence === null || currentSequence === undefined || currentSequence === "" ||
        !Number.isInteger(current) || current < 0 || current > 9
    ) {
        return {
            sequence:originSequence,
            abilityModifiers:system?.abilityModifiers ?? {},
            abilityConfigured:system?.abilityModifiersConfigured === true,
            attributeModifiers:system?.attributeModifiers ?? {},
            attributeConfigured:system?.attributeModifiersConfigured === true,
            spiritualityCostModifier:0,
            preMadeRolls:system?.preMadeRolls ?? [],
            integrityRecovery:getInheritedIntegrityRecovery(system, null),
            damageImmunities:getInheritedDamageImmunities(system, null),
            endOfRoundCard:getInheritedEndOfRoundCard(system, null),
            enhancementDescription:"",
            isUpgrade:false
        };
    }

    const eligibleUpgrades = (system?.upgrades ?? [])
        .filter(upgrade => {
            const sequence = Number(upgrade.sequence);
            return Number.isInteger(sequence) && sequence >= 0 && sequence < originSequence && sequence >= current;
        })
        .sort((a, b) => Number(a.sequence) - Number(b.sequence));

    const selected = eligibleUpgrades[0];
    if (selected) {
        return {
            sequence:Number(selected.sequence),
            abilityModifiers:selected.abilityModifiers ?? {},
            abilityConfigured:selected.abilityModifiersConfigured === true,
            attributeModifiers:selected.attributeModifiers ?? {},
            attributeConfigured:selected.attributeModifiersConfigured === true,
            spiritualityCostModifier:Math.trunc(Number(selected.spiritualityCostModifier) || 0),
            preMadeRolls:getInheritedPremadeRolls(system, selected),
            integrityRecovery:getInheritedIntegrityRecovery(system, selected),
            damageImmunities:getInheritedDamageImmunities(system, selected),
            endOfRoundCard:getInheritedEndOfRoundCard(system, selected),
            enhancementDescription:String(selected.description ?? "").trim(),
            isUpgrade:true
        };
    }

    return {
        sequence:originSequence,
        abilityModifiers:system?.abilityModifiers ?? {},
        abilityConfigured:system?.abilityModifiersConfigured === true,
        attributeModifiers:system?.attributeModifiers ?? {},
        attributeConfigured:system?.attributeModifiersConfigured === true,
        spiritualityCostModifier:0,
        preMadeRolls:system?.preMadeRolls ?? [],
        integrityRecovery:getInheritedIntegrityRecovery(system, null),
        damageImmunities:getInheritedDamageImmunities(system, null),
        endOfRoundCard:getInheritedEndOfRoundCard(system, null),
        enhancementDescription:"",
        isUpgrade:false
    };
}

export function getEffectiveBeyonderPowerSpiritualityCost(system, currentSequence) {
    const version = getEffectiveBeyonderPowerVersion(system, currentSequence);
    const baseCost = Math.trunc(Number(system?.spiritualityCost) || 0);
    return Math.max(0, baseCost + version.spiritualityCostModifier);
}

/** Returns enabled Ability modifiers for the active version. */
export function getBeyonderPowerAbilityModifiers(system, currentSequence) {
    const version = getEffectiveBeyonderPowerVersion(system, currentSequence);

    if (!version.abilityConfigured && !version.isUpgrade) {
        const legacyModifier = Math.trunc(Number(system?.rollModifier) || 0);
        const legacyAbilities = new Set(system?.relevantAbilities ?? []);
        return BEYONDER_POWER_ABILITY_OPTIONS
            .filter(option => legacyAbilities.has(option.value) && legacyModifier !== 0)
            .map(option => ({key:option.value, fieldKey:option.fieldKey, label:option.label, modifier:legacyModifier, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:""}));
    }

    return BEYONDER_POWER_ABILITY_OPTIONS
        .filter(option => version.abilityModifiers?.[option.fieldKey]?.enabled === true)
        .map(option => ({
            key:option.value,
            fieldKey:option.fieldKey,
            label:option.label,
            activeByDefault:version.abilityModifiers?.[option.fieldKey]?.activeByDefault === true,
            modifier:Math.trunc(Number(version.abilityModifiers?.[option.fieldKey]?.modifier) || 0),
            difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(version.abilityModifiers?.[option.fieldKey]?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(version.abilityModifiers?.[option.fieldKey]?.automaticSuccesses) || 0))),
            doubleDice:version.abilityModifiers?.[option.fieldKey]?.doubleDice === true,
            description:String(version.abilityModifiers?.[option.fieldKey]?.description ?? "")
        }));
}

/** Returns enabled Attribute modifiers for the active version. */
export function getBeyonderPowerAttributeModifiers(system, currentSequence) {
    const version = getEffectiveBeyonderPowerVersion(system, currentSequence);
    if (!version.attributeConfigured) return [];

    return BEYONDER_POWER_ATTRIBUTE_OPTIONS
        .filter(option => version.attributeModifiers?.[option.fieldKey]?.enabled === true)
        .map(option => ({
            key:option.value,
            fieldKey:option.fieldKey,
            category:option.category,
            label:option.label,
            activeByDefault:version.attributeModifiers?.[option.fieldKey]?.activeByDefault === true,
            modifier:Math.trunc(Number(version.attributeModifiers?.[option.fieldKey]?.modifier) || 0),
            difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(version.attributeModifiers?.[option.fieldKey]?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(version.attributeModifiers?.[option.fieldKey]?.automaticSuccesses) || 0))),
            doubleDice:version.attributeModifiers?.[option.fieldKey]?.doubleDice === true,
            description:String(version.attributeModifiers?.[option.fieldKey]?.description ?? "")
        }));
}

export class BeyonderPowerData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            pathwayName:new fields.StringField({required:true, blank:true, initial:""}),
            sequence:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:9, initial:9}),
            description:new fields.StringField({initial:""}),
            spiritualityCost:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:20, initial:0}),

            abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
            abilityModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS)),
            attributeModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
            modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
            modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
            integrityRecovery:createIntegrityRecoveryField(),
            integrityRecoveryConfigured:new fields.BooleanField({required:true, initial:false}),
            damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
            damageImmunitiesConfigured:new fields.BooleanField({required:true, initial:false}),
            endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),

            upgrades:new fields.ArrayField(
                new fields.SchemaField({
                    sequence:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:8, initial:8}),
                    description:new fields.StringField({required:true, blank:true, initial:""}),
                    spiritualityCostModifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-20, max:20, initial:0}),
                    preMadeRollsConfigured:new fields.BooleanField({required:true, initial:false}),
                    preMadeRolls:new fields.ArrayField(createPremadeRollSchema(), {initial:() => []}),
                    abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
                    abilityModifiersConfigured:new fields.BooleanField({required:true, initial:true}),
                    attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS)),
                    attributeModifiersConfigured:new fields.BooleanField({required:true, initial:true}),
                    modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
                    modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
                    integrityRecovery:createIntegrityRecoveryField(),
                    integrityRecoveryConfigured:new fields.BooleanField({required:true, initial:false}),
                    damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
                    damageImmunitiesConfigured:new fields.BooleanField({required:true, initial:false}),
                    endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
                    endOfRoundCardConfigured:new fields.BooleanField({required:true, initial:false})
                }),
                {initial:() => []}
            ),

            // Retained for legacy Items created with the earlier shared-modifier format.
            relevantAbilities:new fields.ArrayField(
                new fields.StringField({choices:ABILITY_CHOICES}),
                {initial:() => []}
            ),
            rollModifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
            effectRolls:new fields.StringField({initial:""}),
            preMadeRolls:new fields.ArrayField(
                createPremadeRollSchema(),
                {initial:() => []}
            )
        };
    }
}
