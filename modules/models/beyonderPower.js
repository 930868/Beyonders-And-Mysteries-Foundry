import {DAMAGE_TYPE_OPTIONS} from "./damageTypes.js";

const fields = foundry.data.fields;

export {DAMAGE_TYPE_OPTIONS};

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

export function normalizeBeyonderPowerTags(value) {
    const entries = Array.isArray(value) ? value : String(value ?? "").split(",");
    const seen = new Set();
    return entries
        .map(tag => {
            const trimmed = String(tag ?? "").trim().slice(0, 48);
            const normalized = trimmed.toLocaleLowerCase();
            return normalized ? normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1) : "";
        })
        .filter(tag => {
            const key = tag.toLocaleLowerCase();
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, 30);
}

export const ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS = Object.freeze([
    {value:"category_physical", category:"physical", label:"All Physical Attributes"},
    {value:"category_social", category:"social", label:"All Social Attributes"},
    {value:"category_mental", category:"mental", label:"All Mental Attributes"}
]);

export function isValidAttributeModifierTarget(value) {
    return value === "all" ||
        ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.some(option => option.value === value) ||
        BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === value || option.fieldKey === value);
}

export const ATTRIBUTE_CAP_TARGET_OPTIONS = Object.freeze([
    {value:"all", label:"All Attributes"},
    ...ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.map(option => ({value:option.value, label:option.label})),
    ...BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({value:option.value, label:option.label, category:option.category}))
]);
const ATTRIBUTE_CAP_TARGET_CHOICES = Object.fromEntries(ATTRIBUTE_CAP_TARGET_OPTIONS.map(option => [option.value, option.label]));

export function createAttributeCapIncreaseSchema() {
    return new fields.ArrayField(new fields.SchemaField({
        target:new fields.StringField({required:true, choices:ATTRIBUTE_CAP_TARGET_CHOICES, initial:"strength"}),
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:10, initial:1})
    }), {initial:() => []});
}

export function normalizeAttributeCapIncreases(entries) {
    return Array.from(entries ?? []).flatMap(entry => {
        const target = ATTRIBUTE_CAP_TARGET_OPTIONS.find(option => option.value === entry?.target)?.value;
        if (!target) return [];
        return [{target, amount:Math.max(1, Math.min(10, Math.trunc(Number(entry?.amount) || 1)))}];
    });
}

export function createDefaultAttributeCapIncrease() {
    return {target:"strength", amount:1};
}

export function changeAttributeCapIncreases(entries, {action, target, index = -1} = {}) {
    const normalized = normalizeAttributeCapIncreases(entries);
    if (action === "add" && ATTRIBUTE_CAP_TARGET_OPTIONS.some(option => option.value === target)) {
        normalized.push({target, amount:1});
        return normalized;
    }
    if (action === "remove" && Number.isInteger(index) && normalized[index]) {
        normalized.splice(index, 1);
        return normalized;
    }
    return null;
}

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

export const INTEGRITY_RECOVERY_TARGETS = Object.freeze({
    player:"Player",
    target:"Target",
    both:"Both"
});

export const DAMAGE_IMMUNITY_EFFECTS = Object.freeze({
    reduce:"Reduce amount",
    halve:"Split damage in half",
    change:"Change type",
    ignore:"Ignore completely"
});

export const ABILITY_CATEGORY_OPTIONS = Object.freeze({
    talents:"Talent",
    skills:"Skill",
    knowledges:"Knowledge"
});

export const ABILITY_CATEGORY_ABILITY_OPTIONS = Object.freeze([...BEYONDER_POWER_ABILITY_OPTIONS]);
const ABILITY_CATEGORY_ABILITY_CHOICES = Object.fromEntries(ABILITY_CATEGORY_ABILITY_OPTIONS.map(option => [option.value, option.label]));
const ABILITY_CATEGORY_CHOICES = {...ABILITY_CATEGORY_OPTIONS};

/** Conditions which can have their effects ignored by an owned Power or Advantage. */
export const IGNORE_CONDITION_OPTIONS = Object.freeze([
    {value:"physical.prone", label:"Prone", category:"Physical"},
    {value:"physical.grappled", label:"Grappled", category:"Physical"},
    {value:"physical.immobilized", label:"Immobilized", category:"Physical"},
    {value:"physical.stunned", label:"Stunned", category:"Physical"},
    {value:"physical.slowed", label:"Slowed", category:"Physical"},
    {value:"physical.blinded", label:"Blinded", category:"Physical"},
    {value:"physical.deafened", label:"Deafened", category:"Physical"},
    {value:"physical.silenced", label:"Silenced", category:"Physical"},
    {value:"physical.paralyzed", label:"Paralyzed", category:"Physical"},
    {value:"physical.petrified", label:"Petrified", category:"Physical"},
    {value:"physical.exhausted", label:"Exhausted", category:"Physical", maxLevels:3},
    {value:"physical.offGuard", label:"Off-Guard", category:"Physical"},
    {value:"physical.flanked", label:"Flanked", category:"Physical"},
    {value:"mental.frightened", label:"Frightened", category:"Mental"},
    {value:"mental.confused", label:"Confused", category:"Mental"},
    {value:"mental.apathetic", label:"Apathetic", category:"Mental"},
    {value:"mental.asleep", label:"Asleep", category:"Mental"},
    {value:"mental.charmed", label:"Charmed", category:"Mental"},
    {value:"mental.dominated", label:"Dominated", category:"Mental"},
    {value:"mental.possessed", label:"Possessed", category:"Mental"},
    {value:"mental.maddened", label:"Maddened", category:"Mental"},
    {value:"lastingEffects.bleeding", label:"Bleeding", category:"Lasting Effects", maxLevels:4},
    {value:"lastingEffects.burning", label:"Burning", category:"Lasting Effects"},
    {value:"lastingEffects.poisoned", label:"Poisoned", category:"Lasting Effects"},
    {value:"lastingEffects.sick", label:"Sick", category:"Lasting Effects"},
    {value:"lastingEffects.corrupted", label:"Corrupted", category:"Lasting Effects"}
]);

const IGNORE_CONDITION_CHOICES = Object.fromEntries(IGNORE_CONDITION_OPTIONS.map(option => [option.value, option.label]));

export function normalizeIgnoreConditions(entries) {
    const seen = new Set();
    return Array.from(entries ?? []).flatMap(entry => {
        const option = IGNORE_CONDITION_OPTIONS.find(candidate => candidate.value === entry?.condition);
        if (!option || seen.has(option.value)) return [];
        seen.add(option.value);
        const levels = option.maxLevels
            ? Math.max(1, Math.min(option.maxLevels, Math.trunc(Number(entry?.levels) || 1)))
            : 1;
        return [{condition:option.value, levels}];
    });
}

export function createIgnoreConditionsSchema() {
    return new fields.ArrayField(new fields.SchemaField({
        condition:new fields.StringField({required:true, choices:IGNORE_CONDITION_CHOICES, initial:"physical.prone"}),
        levels:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:4, initial:1})
    }), {initial:() => []});
}

function getInheritedAttributeCapIncreases(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeAttributeCapIncreases(system?.attributeCapIncreases);
    if (selectedUpgrade.attributeCapIncreasesConfigured === true) {
        return normalizeAttributeCapIncreases(selectedUpgrade.attributeCapIncreases);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.attributeCapIncreasesConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeAttributeCapIncreases(inheritedUpgrade?.attributeCapIncreases ?? system?.attributeCapIncreases);
}

export const BEYONDER_MODIFIER_TYPES = Object.freeze({
    abilities:"Abilities",
    attributes:"Attributes",
    attackModifiers:"Attack Modifiers",
    unspecifiedRoll:"Unspecified Roll",
    lossOfControlRoll:"Loss of Control Roll",
    stabilityRoll:"Stability Roll",
    determinationRoll:"Determination Roll",
    sequenceRoll:"Sequence Roll",
    ritualisticMagicRoll:"Ritualistic Magic Modifier",
    divinationRoll:"Divination Modifier",
    reduceDigestionTarget:"Reduce Digestion Target",
    reduceSanityPenalty:"Reduce Sanity Penalty",
    onTheBrink:"On the Brink",
    reduceDamagePenalty:"Reduce Damage Penalty",
    mentalDamageBuffer:"Mental Damage Buffer",
    integrityRecovery:"Integrity Recovery",
    damageImmunities:"Damage Immunities",
    damageLevelConversion:"Convert Damage Level",
    changeAbilityCategory:"Change Ability Category",
    ignoreConditions:"Ignore Condition",
    increaseAttributeCap:"Increase Attribute Cap",
    endOfRoundCard:"End of Round Card",
    movementSpeedIncrease:"Movement Speed Increase",
    tiedItem:"Tied Item",
    newResource:"New Resource",
    toggle:"Toggle"
});

export const RITUALISTIC_MAGIC_ROLL_TARGETS = Object.freeze({
    all:"All ritual steps",
    requirements:"Requirements",
    altar:"Altar",
    wall:"Spirituality Wall",
    symbol:"Symbol",
    incantation:"Incantation"
});

export const DIVINATION_ROLL_TARGETS = Object.freeze({
    all:"All divination",
    medium:"Divination Medium",
    dream:"Dream Divination"
});

export const NEW_RESOURCE_VALUES_FLAG = "powerNewResources";
export const POWER_TOGGLE_STATES_FLAG = "powerToggleStates";
export const NEW_RESOURCE_TIED_TARGET_TYPES = Object.freeze({
    ability:"Ability",
    attribute:"Attribute"
});
export const NEW_RESOURCE_TIED_MODIFIER_TYPES = Object.freeze(
    Object.fromEntries(Object.entries(BEYONDER_MODIFIER_TYPES).filter(([type]) => type !== "newResource" && type !== "toggle"))
);

export const TIED_ITEM_TYPE_OPTIONS = Object.freeze({
    weapon:"Weapon",
    armor:"Armor",
    shield:"Shield",
    container:"Container",
    other:"Other"
});

export function createDefaultTiedItem() {
    return {
        itemType:"weapon",
        name:"",
        slots:0,
        description:"",
        weaponType:"melee",
        meleeAttribute:"strength",
        minimumRange:0,
        maximumRange:null,
        damageModifier:0,
        damageType:"bashing",
        shots:1,
        armorLayer:"middle",
        defenseDice:0,
        minimumStrength:0,
        protection:{bashing:0, lethal:0, aggravated:0, mental:0, spiritual:0},
        properties:{fast:false, piercing:false, concealable:false, throwable:false, nonlethal:false, entangling:false, twoHanded:false, improvised:false}
    };
}

export function createTiedItemSchema() {
    const itemTypeChoices = TIED_ITEM_TYPE_OPTIONS;
    const damageTypeChoices = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, option.label]));
    return new fields.SchemaField({
        itemType:new fields.StringField({required:true, choices:itemTypeChoices, initial:"weapon"}),
        name:new fields.StringField({required:true, blank:true, initial:""}),
        slots:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        weaponType:new fields.StringField({required:true, choices:{melee:"Melee", ranged:"Ranged"}, initial:"melee"}),
        meleeAttribute:new fields.StringField({required:true, choices:{strength:"Strength", dexterity:"Dexterity"}, initial:"strength"}),
        minimumRange:new fields.NumberField({required:true, nullable:false, min:0, max:1000000, initial:0}),
        maximumRange:new fields.NumberField({required:true, nullable:true, min:0, max:1000000, initial:null}),
        damageModifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        damageType:new fields.StringField({required:true, choices:damageTypeChoices, initial:"bashing"}),
        shots:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:100, initial:1}),
        armorLayer:new fields.StringField({required:true, choices:{inner:"Inner", middle:"Middle", outer:"Outer"}, initial:"middle"}),
        defenseDice:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        minimumStrength:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:10, initial:0}),
        protection:new fields.SchemaField(Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
            option.value,
            new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0})
        ]))),
        properties:new fields.SchemaField({
            fast:new fields.BooleanField({required:true, initial:false}),
            piercing:new fields.BooleanField({required:true, initial:false}),
            concealable:new fields.BooleanField({required:true, initial:false}),
            throwable:new fields.BooleanField({required:true, initial:false}),
            nonlethal:new fields.BooleanField({required:true, initial:false}),
            entangling:new fields.BooleanField({required:true, initial:false}),
            twoHanded:new fields.BooleanField({required:true, initial:false}),
            improvised:new fields.BooleanField({required:true, initial:false})
        })
    });
}

export function normalizeTiedItem(source = null) {
    const defaults = createDefaultTiedItem();
    const validDamageTypes = new Set(DAMAGE_TYPE_OPTIONS.map(option => option.value));
    const itemType = Object.hasOwn(TIED_ITEM_TYPE_OPTIONS, source?.itemType) ? source.itemType : defaults.itemType;
    const maximumRaw = source?.maximumRange;
    const maximumRange = maximumRaw === null || maximumRaw === undefined || maximumRaw === ""
        ? null
        : Math.max(0, Math.min(1000000, Number(maximumRaw) || 0));
    return {
        itemType,
        name:String(source?.name ?? "").trim().slice(0, 100),
        slots:Math.max(0, Math.min(100, Math.trunc(Number(source?.slots) || 0))),
        description:String(source?.description ?? "").slice(0, 2000),
        weaponType:source?.weaponType === "ranged" ? "ranged" : "melee",
        meleeAttribute:source?.meleeAttribute === "dexterity" ? "dexterity" : "strength",
        minimumRange:Math.max(0, Math.min(1000000, Number(source?.minimumRange) || 0)),
        maximumRange,
        damageModifier:Math.max(-100, Math.min(100, Math.trunc(Number(source?.damageModifier) || 0))),
        damageType:validDamageTypes.has(source?.damageType) ? source.damageType : defaults.damageType,
        shots:Math.max(1, Math.min(100, Math.trunc(Number(source?.shots) || 1))),
        armorLayer:["inner", "middle", "outer"].includes(source?.armorLayer) ? source.armorLayer : defaults.armorLayer,
        defenseDice:Math.max(0, Math.min(100, Math.trunc(Number(source?.defenseDice) || 0))),
        minimumStrength:Math.max(0, Math.min(10, Math.trunc(Number(source?.minimumStrength) || 0))),
        protection:Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value,
            Math.max(0, Math.min(100, Math.trunc(Number(source?.protection?.[option.value]) || 0)))
        ])),
        properties:Object.fromEntries(Object.keys(defaults.properties).map(key => [key, source?.properties?.[key] === true]))
    };
}

const TIED_ABILITY_CHOICES = Object.fromEntries(
    [["all", "All Abilities"], ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.value, option.label])]
);
const TIED_ATTRIBUTE_CHOICES = Object.fromEntries(
    [
        ["all", "All Attributes"],
        ...ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.map(option => [option.value, option.label]),
        ...BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.value, option.label])
    ]
);

const DAMAGE_TYPE_CHOICES = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, option.label]));

function createDamageImmunityEntrySchema() {
    return new fields.SchemaField({
        effect:new fields.StringField({required:true, choices:DAMAGE_IMMUNITY_EFFECTS, initial:"reduce"}),
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:100, initial:1}),
        limit:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null}),
        changeTo:new fields.StringField({required:true, choices:DAMAGE_TYPE_CHOICES, initial:"bashing"}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

function createDamageLevelConversionEntrySchema() {
    return new fields.SchemaField({
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:100, initial:1}),
        changeTo:new fields.StringField({required:true, choices:DAMAGE_TYPE_CHOICES, initial:"aggravated"}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

export function createDamageLevelConversionSchema() {
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, new fields.ArrayField(
        createDamageLevelConversionEntrySchema(), {initial:() => []}
    )]));
}

export function createDefaultDamageLevelConversions() {
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, []]));
}

export function normalizeDamageLevelConversions(settings) {
    const defaults = createDefaultDamageLevelConversions();
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, Array.from(settings?.[option.value] ?? []).map(rule => ({
        amount:Math.max(1, Math.min(100, Math.trunc(Number(rule?.amount) || 1))),
        changeTo:DAMAGE_TYPE_OPTIONS.some(type => type.value === rule?.changeTo) ? rule.changeTo : "aggravated",
        description:String(rule?.description ?? "").slice(0, 200)
    }))]));
}

export function changeDamageLevelConversionRules(settings, {damageType, action, ruleIndex = -1} = {}) {
    if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return null;
    const normalized = normalizeDamageLevelConversions(settings);
    if (action === "add") normalized[damageType].push({amount:1, changeTo:damageType === "lethal" ? "aggravated" : "lethal", description:""});
    else if (action === "remove" && Number.isInteger(ruleIndex) && normalized[damageType][ruleIndex]) normalized[damageType].splice(ruleIndex, 1);
    else return null;
    return normalized;
}

export function normalizeAbilityCategoryChanges(entries) {
    const seen = new Set();
    return Array.from(entries ?? []).flatMap(entry => {
        const abilityKey = String(entry?.abilityKey ?? "");
        const category = String(entry?.category ?? "");
        if (!Object.hasOwn(ABILITY_CATEGORY_ABILITY_CHOICES, abilityKey) || !Object.hasOwn(ABILITY_CATEGORY_CHOICES, category) || seen.has(abilityKey)) return [];
        seen.add(abilityKey);
        return [{abilityKey, category}];
    });
}

export function createAbilityCategoryChangesSchema() {
    return new fields.ArrayField(new fields.SchemaField({
        abilityKey:new fields.StringField({required:true, choices:ABILITY_CATEGORY_ABILITY_CHOICES, initial:ABILITY_CATEGORY_ABILITY_OPTIONS[0].value}),
        category:new fields.StringField({required:true, choices:ABILITY_CATEGORY_CHOICES, initial:"talents"})
    }), {initial:() => []});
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

export function createDefaultNewResource() {
    return {
        name:"",
        minimum:0,
        maximum:1,
        tiedModifiers:[],
        additionalResources:[],
        // Retained to migrate powers that used the original single tied modifier.
        tiedEnabled:false,
        tiedThreshold:0,
        tiedTargetType:"ability",
        tiedAbility:BEYONDER_POWER_ABILITY_OPTIONS[0].value,
        tiedAttribute:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value,
        tiedModifier:0,
        tiedDifficultyReduction:0,
        tiedAutomaticSuccesses:0,
        tiedDoubleDice:false,
        tiedDescription:""
    };
}

function createAdditionalResourceSchema() {
    return new fields.SchemaField({
        id:new fields.StringField({required:true, blank:true, initial:""}),
        name:new fields.StringField({required:true, blank:true, initial:""}),
        minimum:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        maximum:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:1}),
        tiedModifiers:new fields.ArrayField(createNewResourceTiedModifierSchema(), {initial:() => []})
    });
}

function normalizeAdditionalResource(source = null, index = 0) {
    const minimum = Math.max(0, Math.min(100, Math.trunc(Number(source?.minimum) || 0)));
    return {
        id:String(source?.id ?? "").trim() || `resource-${index + 1}`,
        name:String(source?.name ?? "").trim().slice(0, 80),
        minimum,
        maximum:Math.max(minimum, Math.max(0, Math.min(100, Math.trunc(Number(source?.maximum) || 0)))),
        tiedModifiers:Array.from(source?.tiedModifiers ?? []).map(normalizeNewResourceTiedModifier)
    };
}

export function createDefaultAdditionalResource() {
    return {id:globalThis.foundry?.utils?.randomID?.() ?? `resource-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name:"", minimum:0, maximum:1, tiedModifiers:[]};
}

export function createDefaultNewResourceTiedModifier() {
    return {
        id:globalThis.foundry?.utils?.randomID?.() ?? `tied-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        threshold:0,
        modifierType:"abilities",
        abilityKey:BEYONDER_POWER_ABILITY_OPTIONS[0].value,
        attributeKey:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value,
        modifier:0,
        difficultyReduction:0,
        automaticSuccesses:0,
        doubleDice:false,
        description:"",
        variations:[],
        attackModifiers:createDefaultAttackModifiers(),
        lossOfControlRollModifier:createDefaultRollModifierSettings(),
        stabilityRollModifier:createDefaultRollModifierSettings(),
        determinationRollModifier:createDefaultRollModifierSettings(),
        sequenceRollModifier:createDefaultRollModifierSettings(),
        ritualisticMagicRollModifier:createDefaultTargetedRollModifierSettings(RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:createDefaultTargetedRollModifierSettings(DIVINATION_ROLL_TARGETS),
        unspecifiedRoll:createDefaultUnspecifiedRollModifier(),
        sanityPenaltyReduction:createDefaultSanityPenaltyReduction(),
        damagePenaltyReduction:createDefaultDamagePenaltyReduction(),
        mentalDamageBuffer:0,
        onTheBrinkModifier:createDefaultOnTheBrinkModifier(),
        integrityRecovery:{enabled:true, bashing:null, lethal:null, aggravated:null, levels:null},
        damageImmunities:createDefaultDamageImmunities(),
        damageLevelConversions:createDefaultDamageLevelConversions(),
        abilityCategoryChanges:[],
        ignoreConditions:[],
        endOfRoundCard:"",
        digestionTargetReduction:0,
        movementSpeedIncrease:createDefaultMovementSpeedIncrease(),
        tiedItem:createDefaultTiedItem(),
        // Legacy roll-only tied modifier fields are retained for migration.
        targetType:"ability",
        ability:BEYONDER_POWER_ABILITY_OPTIONS[0].value,
        attribute:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value,
    };
}

export function createDefaultPowerToggle() {
    return {
        id:globalThis.foundry?.utils?.randomID?.() ?? `toggle-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name:"",
        rollIndex:"",
        tiedModifiers:[]
    };
}

export function normalizePowerToggles(source = []) {
    return Array.from(source ?? []).map((entry, index) => ({
        id:String(entry?.id ?? "").trim() || `toggle-${index + 1}`,
        name:String(entry?.name ?? "").slice(0, 80),
        rollIndex:String(entry?.rollIndex ?? "").trim(),
        tiedModifiers:Array.from(entry?.tiedModifiers ?? []).map(normalizeNewResourceTiedModifier)
    }));
}

export function createPowerToggleSchema() {
    return new fields.SchemaField({
        id:new fields.StringField({required:true, blank:true, initial:""}),
        name:new fields.StringField({required:true, blank:true, initial:""}),
        rollIndex:new fields.StringField({required:true, blank:true, initial:""}),
        tiedModifiers:new fields.ArrayField(createNewResourceTiedModifierSchema(), {initial:() => []})
    });
}

function createNewResourceTiedModifierSchema() {
    return new fields.SchemaField({
        id:new fields.StringField({required:true, blank:true, initial:""}),
        threshold:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        modifierType:new fields.StringField({required:true, choices:NEW_RESOURCE_TIED_MODIFIER_TYPES, initial:"abilities"}),
        abilityKey:new fields.StringField({required:true, initial:BEYONDER_POWER_ABILITY_OPTIONS[0].value, choices:TIED_ABILITY_CHOICES}),
        attributeKey:new fields.StringField({required:true, initial:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value, choices:TIED_ATTRIBUTE_CHOICES}),
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        doubleDice:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        variations:new fields.ArrayField(createModifierVariationField(), {initial:() => []}),
        attackModifiers:createAttackModifiersSchema(),
        lossOfControlRollModifier:createRollModifierSettingsSchema(),
        stabilityRollModifier:createRollModifierSettingsSchema(),
        determinationRollModifier:createRollModifierSettingsSchema(),
        sequenceRollModifier:createRollModifierSettingsSchema(),
        ritualisticMagicRollModifier:createTargetedRollModifierSettingsSchema(RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:createTargetedRollModifierSettingsSchema(DIVINATION_ROLL_TARGETS),
        damagePenaltyReduction:createDamagePenaltyReductionSchema(),
        mentalDamageBuffer:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        sanityPenaltyReduction:createSanityPenaltyReductionSchema(),
        onTheBrinkModifier:createOnTheBrinkModifierSchema(),
        integrityRecovery:createIntegrityRecoveryField(),
        damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
        damageLevelConversions:new fields.SchemaField(createDamageLevelConversionSchema()),
        abilityCategoryChanges:createAbilityCategoryChangesSchema(),
        ignoreConditions:createIgnoreConditionsSchema(),
        endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
        digestionTargetReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:0, initial:0}),
        movementSpeedIncrease:createMovementSpeedIncreaseSchema(),
        tiedItem:createTiedItemSchema(),
        unspecifiedRoll:createUnspecifiedRollModifierSchema(),
        // Legacy roll-only fields are retained for migration.
        targetType:new fields.StringField({required:true, choices:NEW_RESOURCE_TIED_TARGET_TYPES, initial:"ability"}),
        ability:new fields.StringField({required:true, choices:TIED_ABILITY_CHOICES, initial:BEYONDER_POWER_ABILITY_OPTIONS[0].value}),
        attribute:new fields.StringField({required:true, choices:TIED_ATTRIBUTE_CHOICES, initial:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value})
    });
}

function normalizeNewResourceTiedModifier(source = null, index = 0) {
    const defaults = createDefaultNewResourceTiedModifier();
    const legacyType = source?.targetType === "attribute" ? "attributes" : "abilities";
    const migratedLegacyAttribute = source?.targetType === "attribute" && source?.modifierType !== "attributes";
    const modifierType = !migratedLegacyAttribute && Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, source?.modifierType)
        ? source.modifierType
        : legacyType;
    return {
        id:String(source?.id ?? "").trim() || `tied-${index + 1}`,
        threshold:Math.max(0, Math.min(100, Math.trunc(Number(source?.threshold) || 0))),
        modifierType,
        abilityKey:TIED_ABILITY_CHOICES[source?.abilityKey] ? source.abilityKey : TIED_ABILITY_CHOICES[source?.ability] ? source.ability : defaults.abilityKey,
        attributeKey:TIED_ATTRIBUTE_CHOICES[source?.attributeKey] ? source.attributeKey : TIED_ATTRIBUTE_CHOICES[source?.attribute] ? source.attribute : defaults.attributeKey,
        modifier:Math.max(-100, Math.min(100, Math.trunc(Number(source?.modifier) || 0))),
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(source?.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(source?.automaticSuccesses) || 0))),
        doubleDice:source?.doubleDice === true,
        description:String(source?.description ?? "").slice(0, 200),
        variations:Array.from(source?.variations ?? []).map(variation => ({
            modifier:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.modifier) || 0))),
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(variation?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.automaticSuccesses) || 0))),
            doubleDice:variation?.doubleDice === true,
            activeByDefault:variation?.activeByDefault === true,
            description:String(variation?.description ?? "").slice(0, 200)
        })),
        attackModifiers:normalizeAttackModifiers(source?.attackModifiers),
        lossOfControlRollModifier:normalizeRollModifierSettings(source?.lossOfControlRollModifier),
        stabilityRollModifier:normalizeRollModifierSettings(source?.stabilityRollModifier),
        determinationRollModifier:normalizeRollModifierSettings(source?.determinationRollModifier),
        sequenceRollModifier:normalizeRollModifierSettings(source?.sequenceRollModifier),
        ritualisticMagicRollModifier:normalizeTargetedRollModifierSettings(source?.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:normalizeTargetedRollModifierSettings(source?.divinationRollModifier, DIVINATION_ROLL_TARGETS),
        sanityPenaltyReduction:normalizeSanityPenaltyReduction(source?.sanityPenaltyReduction),
        damagePenaltyReduction:normalizeDamagePenaltyReduction(source?.damagePenaltyReduction),
        mentalDamageBuffer:Math.max(0, Math.min(100, Math.trunc(Number(source?.mentalDamageBuffer) || 0))),
        onTheBrinkModifier:normalizeOnTheBrinkModifier(source?.onTheBrinkModifier),
        integrityRecovery:normalizeIntegrityRecovery({...source?.integrityRecovery, enabled:true}),
        damageImmunities:normalizeDamageImmunities(source?.damageImmunities),
        damageLevelConversions:normalizeDamageLevelConversions(source?.damageLevelConversions),
        abilityCategoryChanges:normalizeAbilityCategoryChanges(source?.abilityCategoryChanges),
        ignoreConditions:normalizeIgnoreConditions(source?.ignoreConditions),
        endOfRoundCard:String(source?.endOfRoundCard ?? "").slice(0, 2000),
        digestionTargetReduction:Math.min(Number.MAX_SAFE_INTEGER,
            Math.max(0, Math.trunc(Number(source?.digestionTargetReduction) || 0))),
        movementSpeedIncrease:normalizeMovementSpeedIncrease(source?.movementSpeedIncrease),
        tiedItem:normalizeTiedItem(source?.tiedItem),
        unspecifiedRoll:normalizeUnspecifiedRollModifier(source?.unspecifiedRoll),
        targetType:defaults.targetType,
        ability:defaults.ability,
        attribute:defaults.attribute
    };
}

export function createNewResourceSchema() {
    return new fields.SchemaField({
        name:new fields.StringField({required:true, blank:true, initial:""}),
        minimum:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        maximum:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:1}),
        tiedModifiers:new fields.ArrayField(createNewResourceTiedModifierSchema(), {initial:() => []}),
        additionalResources:new fields.ArrayField(createAdditionalResourceSchema(), {initial:() => []}),
        // Legacy single tied modifier fields are kept for one-time migration.
        tiedEnabled:new fields.BooleanField({required:true, initial:false}),
        tiedThreshold:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        tiedTargetType:new fields.StringField({required:true, choices:NEW_RESOURCE_TIED_TARGET_TYPES, initial:"ability"}),
        tiedAbility:new fields.StringField({required:true, choices:TIED_ABILITY_CHOICES, initial:BEYONDER_POWER_ABILITY_OPTIONS[0].value}),
        tiedAttribute:new fields.StringField({required:true, choices:TIED_ATTRIBUTE_CHOICES, initial:BEYONDER_POWER_ATTRIBUTE_OPTIONS[0].value}),
        tiedModifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        tiedDifficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        tiedAutomaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        tiedDoubleDice:new fields.BooleanField({required:true, initial:false}),
        tiedDescription:new fields.StringField({required:true, blank:true, initial:""})
    });
}

export function normalizeNewResource(source = null) {
    const defaults = createDefaultNewResource();
    const rawMinimum = source?.minimum === undefined || source?.minimum === null || source?.minimum === ""
        ? defaults.minimum
        : Number(source.minimum);
    const minimum = Math.max(0, Math.min(100, Math.trunc(Number.isFinite(rawMinimum) ? rawMinimum : defaults.minimum)));
    const rawMaximum = source?.maximum === undefined || source?.maximum === null || source?.maximum === ""
        ? defaults.maximum
        : Number(source.maximum);
    const maximum = Math.max(minimum, Math.max(0, Math.min(100, Math.trunc(Number.isFinite(rawMaximum) ? rawMaximum : defaults.maximum))));
    const legacyTie = source?.tiedEnabled === true ? {
        threshold:source.tiedThreshold,
        targetType:source.tiedTargetType,
        ability:source.tiedAbility,
        attribute:source.tiedAttribute,
        modifier:source.tiedModifier,
        difficultyReduction:source.tiedDifficultyReduction,
        automaticSuccesses:source.tiedAutomaticSuccesses,
        doubleDice:source.tiedDoubleDice,
        description:source.tiedDescription
    } : null;
    const tiedModifierSources = Array.isArray(source?.tiedModifiers) ? [...source.tiedModifiers] : [];
    if (!tiedModifierSources.length && legacyTie) tiedModifierSources.push(legacyTie);
    return {
        ...defaults,
        name:String(source?.name ?? "").trim().slice(0, 80),
        minimum,
        maximum,
        tiedModifiers:tiedModifierSources.map(normalizeNewResourceTiedModifier),
        additionalResources:Array.from(source?.additionalResources ?? []).map(normalizeAdditionalResource),
        tiedEnabled:false,
        tiedThreshold:0,
        tiedTargetType:defaults.tiedTargetType,
        tiedAbility:defaults.tiedAbility,
        tiedAttribute:defaults.tiedAttribute,
        tiedModifier:0,
        tiedDifficultyReduction:0,
        tiedAutomaticSuccesses:0,
        tiedDoubleDice:false,
        tiedDescription:""
    };
}

export function getNewResourceEntries(value) {
    const resource = normalizeNewResource(value);
    const primary = {id:"base", name:resource.name, minimum:resource.minimum, maximum:resource.maximum, tiedModifiers:resource.tiedModifiers};
    return [primary, ...resource.additionalResources];
}

export function createDefaultDamageImmunities() {
    return Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, {
        rules:[],
        enabled:false,
        effect:"reduce",
        amount:1,
        limit:null,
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
                limit:rule.limit === null || rule.limit === undefined || rule.limit === ""
                    ? null
                    : Math.max(1, Math.min(100, Math.trunc(Number(rule.limit) || 1))),
                changeTo:DAMAGE_TYPE_OPTIONS.some(type => type.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "")
            }))
        }];
    }));
}

export function getInheritedDamageLevelConversions(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeDamageLevelConversions(system?.damageLevelConversions);
    if (selectedUpgrade.damageLevelConversionsConfigured === true) return normalizeDamageLevelConversions(selectedUpgrade.damageLevelConversions);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.damageLevelConversionsConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeDamageLevelConversions(inheritedUpgrade?.damageLevelConversions ?? system?.damageLevelConversions);
}

export function getInheritedAbilityCategoryChanges(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeAbilityCategoryChanges(system?.abilityCategoryChanges);
    if (selectedUpgrade.abilityCategoryChangesConfigured === true) return normalizeAbilityCategoryChanges(selectedUpgrade.abilityCategoryChanges);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.abilityCategoryChangesConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeAbilityCategoryChanges(inheritedUpgrade?.abilityCategoryChanges ?? system?.abilityCategoryChanges);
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

function getInheritedIgnoreConditions(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeIgnoreConditions(system?.ignoreConditions);
    if (selectedUpgrade.ignoreConditionsConfigured === true) return normalizeIgnoreConditions(selectedUpgrade.ignoreConditions);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.ignoreConditionsConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeIgnoreConditions(inheritedUpgrade?.ignoreConditions ?? system?.ignoreConditions);
}

function getInheritedAttackModifiers(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeAttackModifiers(system?.attackModifiers);
    if (selectedUpgrade.attackModifiersConfigured === true) {
        return normalizeAttackModifiers(selectedUpgrade.attackModifiers);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.attackModifiersConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeAttackModifiers(inheritedUpgrade?.attackModifiers ?? system?.attackModifiers);
}

function getInheritedRollModifierSettings(system, selectedUpgrade, property) {
    const configuredKey = `${property}Configured`;
    if (!selectedUpgrade) return normalizeRollModifierSettings(system?.[property]);
    if (selectedUpgrade[configuredKey] === true) return normalizeRollModifierSettings(selectedUpgrade[property]);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade[configuredKey] === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeRollModifierSettings(inheritedUpgrade?.[property] ?? system?.[property]);
}

function getInheritedTargetedRollModifierSettings(system, selectedUpgrade, property, targets) {
    const configuredKey = `${property}Configured`;
    if (!selectedUpgrade) return normalizeTargetedRollModifierSettings(system?.[property], targets);
    if (selectedUpgrade[configuredKey] === true) {
        return normalizeTargetedRollModifierSettings(selectedUpgrade[property], targets);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade[configuredKey] === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeTargetedRollModifierSettings(inheritedUpgrade?.[property] ?? system?.[property], targets);
}

function getInheritedUnspecifiedRollModifier(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeUnspecifiedRollModifier(system?.unspecifiedRoll);
    if (selectedUpgrade.unspecifiedRollConfigured === true) {
        return normalizeUnspecifiedRollModifier(selectedUpgrade.unspecifiedRoll);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.unspecifiedRollConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeUnspecifiedRollModifier(inheritedUpgrade?.unspecifiedRoll ?? system?.unspecifiedRoll);
}

function getInheritedReduceSanityPenalty(system, selectedUpgrade) {
    const hasModifier = source => Array.isArray(source?.modifierTypes) && source.modifierTypes.includes("reduceSanityPenalty");
    if (!selectedUpgrade) return hasModifier(system);
    if (selectedUpgrade.modifierTypesConfigured === true || hasModifier(selectedUpgrade)) return hasModifier(selectedUpgrade);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            (upgrade.modifierTypesConfigured === true || hasModifier(upgrade)))
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return hasModifier(inheritedUpgrade ?? system);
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
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        doubleDice:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        variations:new fields.ArrayField(createModifierVariationField(), {initial:() => []})
    });
}

function createModifierVariationField() {
    return new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        doubleDice:new fields.BooleanField({required:true, initial:false}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

function createAttackRollModifierField() {
    return new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

function createAttackDamageVariationField() {
    return new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        damageLevels:new fields.SchemaField(Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
            option.value,
            new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0})
        ])))
    });
}

export function createAttackModifiersSchema() {
    const createTrackField = (track) => new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        ...(track === "damage" ? {
            damageMode:new fields.StringField({required:true, choices:{roll:"Roll", level:"Level"}, initial:"roll"}),
            damageLevels:new fields.SchemaField(Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
                option.value,
                new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0})
            ])))
        } : {}),
        variations:new fields.ArrayField(
            track === "damage" ? createAttackDamageVariationField() : createAttackRollModifierField(),
            {initial:() => []}
        )
    });
    return new fields.SchemaField({
        attack:createTrackField("attack"),
        damage:createTrackField("damage")
    });
}

function createDefaultAttackRollModifier() {
    return {modifier:0, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:""};
}

function createDefaultAttackTrackModifier() {
    return {...createDefaultAttackRollModifier(), variations:[]};
}

function createDefaultAttackDamageTrackModifier() {
    return {
        ...createDefaultAttackTrackModifier(),
        damageMode:"roll",
        damageLevels:Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, 0]))
    };
}

export function createDefaultAttackModifierVariation(track = "attack") {
    const variation = createDefaultAttackRollModifier();
    if (track === "damage") {
        variation.damageLevels = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, 0]));
    }
    return variation;
}

export function createDefaultAttackModifiers() {
    return {attack:createDefaultAttackTrackModifier(), damage:createDefaultAttackDamageTrackModifier()};
}

export function createRollModifierSettingsSchema() {
    return new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        variations:new fields.ArrayField(createAttackRollModifierField(), {initial:() => []})
    });
}

export function createTargetedRollModifierSettingsSchema(targets) {
    return new fields.SchemaField({
        target:new fields.StringField({required:true, choices:targets, initial:"all"}),
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        variations:new fields.ArrayField(createAttackRollModifierField(), {initial:() => []})
    });
}

export function createDefaultRollModifierSettings() {
    return {...createDefaultAttackRollModifier(), variations:[]};
}

export function createDefaultTargetedRollModifierSettings() {
    return {...createDefaultRollModifierSettings(), target:"all"};
}

export function normalizeRollModifierSettings(source = null) {
    return {
        modifier:Math.max(-100, Math.min(100, Math.trunc(Number(source?.modifier) || 0))),
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(source?.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(source?.automaticSuccesses) || 0))),
        activeByDefault:source?.activeByDefault === true,
        description:String(source?.description ?? "").slice(0, 200),
        variations:Array.from(source?.variations ?? []).map(variation => ({
            modifier:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.modifier) || 0))),
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(variation?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.automaticSuccesses) || 0))),
            activeByDefault:variation?.activeByDefault === true,
            description:String(variation?.description ?? "").slice(0, 200)
        }))
    };
}

export function normalizeTargetedRollModifierSettings(source = null, targets = {}) {
    const setting = normalizeRollModifierSettings(source);
    const target = String(source?.target ?? "all");
    return {...setting, target:Object.hasOwn(targets, target) ? target : "all"};
}

export function createUnspecifiedRollModifierSchema() {
    return new fields.SchemaField({
        modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        additionalRules:new fields.ArrayField(new fields.SchemaField({
            modifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
            difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
            automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0}),
            activeByDefault:new fields.BooleanField({required:true, initial:false}),
            description:new fields.StringField({required:true, blank:true, initial:""})
        }), {initial:() => []})
    });
}

export function createDefaultUnspecifiedRollModifier() {
    return {modifier:0, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:"", additionalRules:[]};
}

export function normalizeUnspecifiedRollModifier(source = null) {
    const normalizeRule = rule => ({
        modifier:Math.max(-100, Math.min(100, Math.trunc(Number(rule?.modifier) || 0))),
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(rule?.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(rule?.automaticSuccesses) || 0))),
        activeByDefault:rule?.activeByDefault === true,
        description:String(rule?.description ?? "").slice(0, 200)
    });
    return {
        ...normalizeRule(source),
        additionalRules:Array.from(source?.additionalRules ?? []).map(normalizeRule)
    };
}

export function createOnTheBrinkModifierSchema() {
    return new fields.SchemaField({
        extraDice:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:100, initial:0}),
        difficultyReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:-9, max:9, initial:0}),
        automaticSuccesses:new fields.NumberField({required:true, nullable:false, integer:true, min:-100, max:100, initial:0})
    });
}

export function createDefaultOnTheBrinkModifier() {
    return {extraDice:0, difficultyReduction:0, automaticSuccesses:0};
}

export function normalizeOnTheBrinkModifier(source = null) {
    return {
        extraDice:Math.max(0, Math.min(100, Math.trunc(Number(source?.extraDice) || 0))),
        difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(source?.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(source?.automaticSuccesses) || 0)))
    };
}

function getInheritedOnTheBrinkModifier(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeOnTheBrinkModifier(system?.onTheBrinkModifier);
    if (selectedUpgrade.onTheBrinkModifierConfigured === true) return normalizeOnTheBrinkModifier(selectedUpgrade.onTheBrinkModifier);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.onTheBrinkModifierConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeOnTheBrinkModifier(inheritedUpgrade?.onTheBrinkModifier ?? system?.onTheBrinkModifier);
}

export function normalizeAttackModifiers(source = null) {
    const defaults = createDefaultAttackModifiers();
    const normalizeTrack = (key, isDamage = false) => {
        const setting = source?.[key] ?? defaults[key];
        return {
            modifier:Math.max(-100, Math.min(100, Math.trunc(Number(setting.modifier) || 0))),
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(setting.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(setting.automaticSuccesses) || 0))),
            activeByDefault:setting.activeByDefault === true,
            description:String(setting.description ?? "").slice(0, 200),
            ...(isDamage ? {
                damageMode:setting.damageMode === "level" ? "level" : "roll",
                damageLevels:Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
                    option.value,
                    Math.max(0, Math.min(100, Math.trunc(Number(setting.damageLevels?.[option.value]) || 0)))
                ]))
            } : {}),
            variations:Array.from(setting.variations ?? []).map(variation => ({
                modifier:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.modifier) || 0))),
                difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(variation?.difficultyReduction) || 0))),
                automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(variation?.automaticSuccesses) || 0))),
                activeByDefault:variation?.activeByDefault === true,
                description:String(variation?.description ?? "").slice(0, 200),
                ...(isDamage ? {
                    damageLevels:Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
                        option.value,
                        Math.max(0, Math.min(100, Math.trunc(Number(variation?.damageLevels?.[option.value]) || 0)))
                    ]))
                } : {})
            }))
        };
    };
    return {attack:normalizeTrack("attack"), damage:normalizeTrack("damage", true)};
}

export function createDamagePenaltyReductionSchema() {
    return new fields.SchemaField({
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:5, initial:0}),
        activeByDefault:new fields.BooleanField({required:true, initial:false}),
        description:new fields.StringField({required:true, blank:true, initial:""})
    });
}

export function createSanityPenaltyReductionSchema() {
    return new fields.SchemaField({
        amount:new fields.NumberField({required:true, nullable:false, integer:true, min:1, max:10, initial:2})
    });
}

export function createDefaultSanityPenaltyReduction() {
    return {amount:2};
}

export function normalizeSanityPenaltyReduction(source = null) {
    return {amount:Math.max(1, Math.min(10, Math.trunc(Number(source?.amount) || 2)))};
}

export function createDefaultDamagePenaltyReduction() {
    return {amount:0, activeByDefault:false, description:""};
}

export function normalizeDamagePenaltyReduction(source = null) {
    return {
        amount:Math.max(0, Math.min(5, Math.trunc(Number(source?.amount) || 0))),
        activeByDefault:source?.activeByDefault === true,
        description:String(source?.description ?? "").slice(0, 200)
    };
}

export function createDefaultMovementSpeedIncrease() {
    return {flat:0, percent:0};
}

export function createMovementSpeedIncreaseSchema() {
    return new fields.SchemaField({
        flat:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:10000, initial:0}),
        percent:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:10000, initial:0})
    });
}

export function normalizeMovementSpeedIncrease(source = null) {
    const normalize = value => Math.max(0, Math.min(10000, Math.trunc(Number(value) || 0)));
    return {flat:normalize(source?.flat), percent:normalize(source?.percent)};
}

function getInheritedMovementSpeedIncrease(system, selectedUpgrade = null) {
    if (!selectedUpgrade) return normalizeMovementSpeedIncrease(system?.movementSpeedIncrease);
    if (selectedUpgrade.movementSpeedIncreaseConfigured === true) {
        return normalizeMovementSpeedIncrease(selectedUpgrade.movementSpeedIncrease);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.movementSpeedIncreaseConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeMovementSpeedIncrease(inheritedUpgrade?.movementSpeedIncrease ?? system?.movementSpeedIncrease);
}

function getInheritedTiedItem(system, selectedUpgrade = null) {
    if (!selectedUpgrade) {
        return {
            tiedItem:normalizeTiedItem(system?.tiedItem),
            tiedItemConfigured:system?.tiedItemConfigured === true
        };
    }
    if (selectedUpgrade.tiedItemConfigured === true) {
        return {tiedItem:normalizeTiedItem(selectedUpgrade.tiedItem), tiedItemConfigured:true};
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.tiedItemConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return {
        tiedItem:normalizeTiedItem(inheritedUpgrade?.tiedItem ?? system?.tiedItem),
        tiedItemConfigured:inheritedUpgrade?.tiedItemConfigured === true || system?.tiedItemConfigured === true
    };
}

function getInheritedDamagePenaltyReduction(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeDamagePenaltyReduction(system?.damagePenaltyReduction);
    if (selectedUpgrade.damagePenaltyReductionConfigured === true) {
        return normalizeDamagePenaltyReduction(selectedUpgrade.damagePenaltyReduction);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.damagePenaltyReductionConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeDamagePenaltyReduction(inheritedUpgrade?.damagePenaltyReduction ?? system?.damagePenaltyReduction);
}

function getInheritedMentalDamageBuffer(system, selectedUpgrade) {
    const normalize = value => Math.max(0, Math.min(100, Math.trunc(Number(value) || 0)));
    if (!selectedUpgrade) return normalize(system?.mentalDamageBuffer);
    if (selectedUpgrade.mentalDamageBufferConfigured === true) return normalize(selectedUpgrade.mentalDamageBuffer);
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) && upgrade.mentalDamageBufferConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalize(inheritedUpgrade?.mentalDamageBuffer ?? system?.mentalDamageBuffer);
}

function getInheritedDigestionTargetReduction(system, selectedUpgrade = null) {
    const normalize = value => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(Number(value) || 0)));
    if (!selectedUpgrade) return normalize(system?.digestionTargetReduction);
    if (selectedUpgrade.digestionTargetReductionConfigured === true) {
        return normalize(selectedUpgrade.digestionTargetReduction);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade =>
            Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            upgrade.digestionTargetReductionConfigured === true
        )
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalize(inheritedUpgrade?.digestionTargetReduction ?? system?.digestionTargetReduction);
}

function getInheritedSanityPenaltyReduction(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeSanityPenaltyReduction(system?.sanityPenaltyReduction);
    if (selectedUpgrade.sanityPenaltyReductionConfigured === true) {
        return normalizeSanityPenaltyReduction(selectedUpgrade.sanityPenaltyReduction);
    }
    const inheritedUpgrade = (system?.upgrades ?? [])
        .filter(upgrade => Number(upgrade.sequence) > Number(selectedUpgrade.sequence) &&
            upgrade.sanityPenaltyReductionConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeSanityPenaltyReduction(inheritedUpgrade?.sanityPenaltyReduction ?? system?.sanityPenaltyReduction);
}

export function createIntegrityRecoveryField() {
    return new fields.SchemaField({
        enabled:new fields.BooleanField({required:true, initial:false}),
        bashing:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        lethal:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        aggravated:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
        target:new fields.StringField({required:true, choices:INTEGRITY_RECOVERY_TARGETS, initial:"player"}),
        rollIndex:new fields.StringField({required:true, blank:true, initial:""}),
        entries:new fields.ArrayField(new fields.SchemaField({
            bashing:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
            lethal:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
            aggravated:new fields.NumberField({required:true, nullable:true, integer:true, min:0, max:100, initial:null}),
            target:new fields.StringField({required:true, choices:INTEGRITY_RECOVERY_TARGETS, initial:"player"}),
            rollIndex:new fields.StringField({required:true, blank:true, initial:""})
        }), {initial:() => []}),
        // Kept to read existing powers. New editors and rolls use the typed fields above.
        levels:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null})
    });
}

export function createDefaultIntegrityRecoveryEntry() {
    return {bashing:null, lethal:null, aggravated:null, target:"player", rollIndex:""};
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

    let entries = Array.from(value?.entries ?? []).map(entry => ({
        bashing:readAmount(entry?.bashing),
        lethal:readAmount(entry?.lethal),
        aggravated:readAmount(entry?.aggravated),
        target:Object.hasOwn(INTEGRITY_RECOVERY_TARGETS, entry?.target) ? entry.target : "player",
        rollIndex:String(entry?.rollIndex ?? "").trim()
    }));
    if ((!Array.isArray(value?.entries) || value.entries.length === 0) && value?.enabled === true) {
        entries = [{
            ...createDefaultIntegrityRecoveryEntry(),
            target:Object.hasOwn(INTEGRITY_RECOVERY_TARGETS, value?.target) ? value.target : "player",
            bashing,
            lethal,
            aggravated,
            rollIndex:String(value?.rollIndex ?? "").trim()
        }];
    }
    return {
        enabled:value?.enabled === true || entries.length > 0,
        bashing,
        lethal,
        aggravated,
        target:Object.hasOwn(INTEGRITY_RECOVERY_TARGETS, value?.target) ? value.target : "player",
        rollIndex:String(value?.rollIndex ?? "").trim(),
        entries,
        levels:null
    };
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

export function getNewResourceForUpgrade(upgrade, allUpgrades = [], baseNewResource = null) {
    if (upgrade?.newResourceConfigured === true) return normalizeNewResource(upgrade.newResource);

    const inheritedUpgrade = allUpgrades
        .filter(entry => Number(entry.sequence) > Number(upgrade?.sequence) && entry.newResourceConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizeNewResource(inheritedUpgrade?.newResource ?? baseNewResource);
}

function getInheritedNewResource(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizeNewResource(system?.newResource);
    return getNewResourceForUpgrade(selectedUpgrade, system?.upgrades ?? [], system?.newResource);
}

export function getPowerTogglesForUpgrade(upgrade, allUpgrades = [], baseToggles = []) {
    if (upgrade?.togglesConfigured === true) return normalizePowerToggles(upgrade.toggles);
    const inheritedUpgrade = allUpgrades
        .filter(entry => Number(entry.sequence) > Number(upgrade?.sequence) && entry.togglesConfigured === true)
        .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
    return normalizePowerToggles(inheritedUpgrade?.toggles ?? baseToggles);
}

function getInheritedPowerToggles(system, selectedUpgrade) {
    if (!selectedUpgrade) return normalizePowerToggles(system?.toggles);
    return getPowerTogglesForUpgrade(selectedUpgrade, system?.upgrades ?? [], system?.toggles);
}

function createPremadeRollSchema() {
    return new fields.SchemaField({
        name:new fields.StringField({required:true, initial:"", blank:true}),
        poolType:new fields.StringField({required:true, choices:BEYONDER_POWER_BASE_POOL_TYPES, initial:"ability"}),
        attribute:new fields.StringField({required:true, initial:"strength", choices:ATTRIBUTE_CHOICES}),
        ability:new fields.StringField({required:true, initial:"talents.Initiative", choices:ABILITY_CHOICES}),
        difficulty:new fields.NumberField({required:true, nullable:true, integer:true, min:3, max:10, initial:null}),
        successEffect:new fields.StringField({required:true, initial:"", blank:true})
    });
}

export function createModifierSchema(options, {includeCategories = false} = {}) {
    return Object.fromEntries([
        ["all", createModifierField()],
        ...(includeCategories
            ? [...new Set(options.map(option => option.category))].map(category => [`category_${category}`, createModifierField()])
            : []),
        ...options.map(option => [option.fieldKey, createModifierField()])
    ]);
}

export function createDefaultAbilityModifiers() {
    return Object.fromEntries(
        [["all", {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]}],
        ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.fieldKey, {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]}])]
    );
}

export function createDefaultAttributeModifiers() {
    return Object.fromEntries(
        [["all", {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]}],
        ...ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.map(option => [option.value, {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]}]),
        ...BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.fieldKey, {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]}])]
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
            attackModifiers:getInheritedAttackModifiers(system, null),
            lossOfControlRollModifier:getInheritedRollModifierSettings(system, null, "lossOfControlRollModifier"),
            stabilityRollModifier:getInheritedRollModifierSettings(system, null, "stabilityRollModifier"),
            determinationRollModifier:getInheritedRollModifierSettings(system, null, "determinationRollModifier"),
            sequenceRollModifier:getInheritedRollModifierSettings(system, null, "sequenceRollModifier"),
            ritualisticMagicRollModifier:getInheritedTargetedRollModifierSettings(system, null, "ritualisticMagicRollModifier", RITUALISTIC_MAGIC_ROLL_TARGETS),
            divinationRollModifier:getInheritedTargetedRollModifierSettings(system, null, "divinationRollModifier", DIVINATION_ROLL_TARGETS),
            unspecifiedRoll:getInheritedUnspecifiedRollModifier(system, null),
            reduceSanityPenalty:getInheritedReduceSanityPenalty(system, null),
            sanityPenaltyReduction:getInheritedSanityPenaltyReduction(system, null),
            onTheBrinkModifier:getInheritedOnTheBrinkModifier(system, null),
            damagePenaltyReduction:getInheritedDamagePenaltyReduction(system, null),
            movementSpeedIncrease:getInheritedMovementSpeedIncrease(system, null),
            mentalDamageBuffer:getInheritedMentalDamageBuffer(system, null),
            digestionTargetReduction:getInheritedDigestionTargetReduction(system, null),
            spiritualityCostModifier:0,
            preMadeRolls:system?.preMadeRolls ?? [],
            integrityRecovery:getInheritedIntegrityRecovery(system, null),
            damageImmunities:getInheritedDamageImmunities(system, null),
            damageLevelConversions:getInheritedDamageLevelConversions(system, null),
            abilityCategoryChanges:getInheritedAbilityCategoryChanges(system, null),
            ignoreConditions:getInheritedIgnoreConditions(system, null),
            attributeCapIncreases:getInheritedAttributeCapIncreases(system, null),
            endOfRoundCard:getInheritedEndOfRoundCard(system, null),
            newResource:getInheritedNewResource(system, null),
            ...getInheritedTiedItem(system, null),
            toggles:getInheritedPowerToggles(system, null),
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
            attackModifiers:getInheritedAttackModifiers(system, null),
            lossOfControlRollModifier:getInheritedRollModifierSettings(system, null, "lossOfControlRollModifier"),
            stabilityRollModifier:getInheritedRollModifierSettings(system, null, "stabilityRollModifier"),
            determinationRollModifier:getInheritedRollModifierSettings(system, null, "determinationRollModifier"),
            sequenceRollModifier:getInheritedRollModifierSettings(system, null, "sequenceRollModifier"),
            ritualisticMagicRollModifier:getInheritedTargetedRollModifierSettings(system, null, "ritualisticMagicRollModifier", RITUALISTIC_MAGIC_ROLL_TARGETS),
            divinationRollModifier:getInheritedTargetedRollModifierSettings(system, null, "divinationRollModifier", DIVINATION_ROLL_TARGETS),
            unspecifiedRoll:getInheritedUnspecifiedRollModifier(system, null),
            reduceSanityPenalty:getInheritedReduceSanityPenalty(system, null),
            sanityPenaltyReduction:getInheritedSanityPenaltyReduction(system, null),
            onTheBrinkModifier:getInheritedOnTheBrinkModifier(system, null),
            damagePenaltyReduction:getInheritedDamagePenaltyReduction(system, null),
            movementSpeedIncrease:getInheritedMovementSpeedIncrease(system, null),
            mentalDamageBuffer:getInheritedMentalDamageBuffer(system, null),
            digestionTargetReduction:getInheritedDigestionTargetReduction(system, null),
            spiritualityCostModifier:0,
            preMadeRolls:system?.preMadeRolls ?? [],
            integrityRecovery:getInheritedIntegrityRecovery(system, null),
            damageImmunities:getInheritedDamageImmunities(system, null),
            damageLevelConversions:getInheritedDamageLevelConversions(system, null),
            abilityCategoryChanges:getInheritedAbilityCategoryChanges(system, null),
            ignoreConditions:getInheritedIgnoreConditions(system, null),
            attributeCapIncreases:getInheritedAttributeCapIncreases(system, null),
            endOfRoundCard:getInheritedEndOfRoundCard(system, null),
            newResource:getInheritedNewResource(system, null),
            ...getInheritedTiedItem(system, null),
            toggles:getInheritedPowerToggles(system, null),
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
            attackModifiers:getInheritedAttackModifiers(system, selected),
            lossOfControlRollModifier:getInheritedRollModifierSettings(system, selected, "lossOfControlRollModifier"),
            stabilityRollModifier:getInheritedRollModifierSettings(system, selected, "stabilityRollModifier"),
            determinationRollModifier:getInheritedRollModifierSettings(system, selected, "determinationRollModifier"),
            sequenceRollModifier:getInheritedRollModifierSettings(system, selected, "sequenceRollModifier"),
            ritualisticMagicRollModifier:getInheritedTargetedRollModifierSettings(system, selected, "ritualisticMagicRollModifier", RITUALISTIC_MAGIC_ROLL_TARGETS),
            divinationRollModifier:getInheritedTargetedRollModifierSettings(system, selected, "divinationRollModifier", DIVINATION_ROLL_TARGETS),
            unspecifiedRoll:getInheritedUnspecifiedRollModifier(system, selected),
            reduceSanityPenalty:getInheritedReduceSanityPenalty(system, selected),
            sanityPenaltyReduction:getInheritedSanityPenaltyReduction(system, selected),
            onTheBrinkModifier:getInheritedOnTheBrinkModifier(system, selected),
            damagePenaltyReduction:getInheritedDamagePenaltyReduction(system, selected),
            movementSpeedIncrease:getInheritedMovementSpeedIncrease(system, selected),
            mentalDamageBuffer:getInheritedMentalDamageBuffer(system, selected),
            digestionTargetReduction:getInheritedDigestionTargetReduction(system, selected),
            spiritualityCostModifier:Math.trunc(Number(selected.spiritualityCostModifier) || 0),
            preMadeRolls:getInheritedPremadeRolls(system, selected),
            integrityRecovery:getInheritedIntegrityRecovery(system, selected),
            damageImmunities:getInheritedDamageImmunities(system, selected),
            damageLevelConversions:getInheritedDamageLevelConversions(system, selected),
            abilityCategoryChanges:getInheritedAbilityCategoryChanges(system, selected),
            ignoreConditions:getInheritedIgnoreConditions(system, selected),
            attributeCapIncreases:getInheritedAttributeCapIncreases(system, selected),
            endOfRoundCard:getInheritedEndOfRoundCard(system, selected),
            newResource:getInheritedNewResource(system, selected),
            ...getInheritedTiedItem(system, selected),
            toggles:getInheritedPowerToggles(system, selected),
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
        attackModifiers:getInheritedAttackModifiers(system, null),
        lossOfControlRollModifier:getInheritedRollModifierSettings(system, null, "lossOfControlRollModifier"),
        stabilityRollModifier:getInheritedRollModifierSettings(system, null, "stabilityRollModifier"),
        determinationRollModifier:getInheritedRollModifierSettings(system, null, "determinationRollModifier"),
        sequenceRollModifier:getInheritedRollModifierSettings(system, null, "sequenceRollModifier"),
        ritualisticMagicRollModifier:getInheritedTargetedRollModifierSettings(system, null, "ritualisticMagicRollModifier", RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:getInheritedTargetedRollModifierSettings(system, null, "divinationRollModifier", DIVINATION_ROLL_TARGETS),
        unspecifiedRoll:getInheritedUnspecifiedRollModifier(system, null),
        reduceSanityPenalty:getInheritedReduceSanityPenalty(system, null),
        sanityPenaltyReduction:getInheritedSanityPenaltyReduction(system, null),
        onTheBrinkModifier:getInheritedOnTheBrinkModifier(system, null),
        damagePenaltyReduction:getInheritedDamagePenaltyReduction(system, null),
        movementSpeedIncrease:getInheritedMovementSpeedIncrease(system, null),
        mentalDamageBuffer:getInheritedMentalDamageBuffer(system, null),
        digestionTargetReduction:getInheritedDigestionTargetReduction(system, null),
        spiritualityCostModifier:0,
        preMadeRolls:system?.preMadeRolls ?? [],
        integrityRecovery:getInheritedIntegrityRecovery(system, null),
        damageImmunities:getInheritedDamageImmunities(system, null),
        damageLevelConversions:getInheritedDamageLevelConversions(system, null),
        abilityCategoryChanges:getInheritedAbilityCategoryChanges(system, null),
        ignoreConditions:getInheritedIgnoreConditions(system, null),
        attributeCapIncreases:getInheritedAttributeCapIncreases(system, null),
        endOfRoundCard:getInheritedEndOfRoundCard(system, null),
        newResource:getInheritedNewResource(system, null),
        ...getInheritedTiedItem(system, null),
        toggles:getInheritedPowerToggles(system, null),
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
export function getBeyonderPowerAbilityModifiers(system, currentSequence, resolvedVersion = null) {
    const version = resolvedVersion ?? getEffectiveBeyonderPowerVersion(system, currentSequence);
    const all = version.abilityModifiers?.all?.enabled === true ? version.abilityModifiers.all : null;

    if (!version.abilityConfigured && !version.isUpgrade && !all) {
        const legacyModifier = Math.trunc(Number(system?.rollModifier) || 0);
        const legacyAbilities = new Set(system?.relevantAbilities ?? []);
        return BEYONDER_POWER_ABILITY_OPTIONS
            .filter(option => legacyAbilities.has(option.value) && legacyModifier !== 0)
            .map(option => ({key:option.value, fieldKey:option.fieldKey, label:option.label, modifier:legacyModifier, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:""}));
    }

    return BEYONDER_POWER_ABILITY_OPTIONS
        .filter(option => all || version.abilityModifiers?.[option.fieldKey]?.enabled === true)
        .map(option => {
            const specific = version.abilityModifiers?.[option.fieldKey]?.enabled === true
                ? version.abilityModifiers[option.fieldKey]
                : null;
            return {
                key:option.value,
                fieldKey:option.fieldKey,
                label:option.label,
                activeByDefault:all?.activeByDefault === true || specific?.activeByDefault === true,
                modifier:Math.trunc(Number(all?.modifier ?? 0) || 0) + Math.trunc(Number(specific?.modifier) || 0),
                difficultyReduction:Math.max(-9, Math.min(9,
                    Math.trunc(Number(all?.difficultyReduction) || 0) + Math.trunc(Number(specific?.difficultyReduction) || 0)
                )),
                automaticSuccesses:Math.max(-100, Math.min(100,
                    Math.trunc(Number(all?.automaticSuccesses) || 0) + Math.trunc(Number(specific?.automaticSuccesses) || 0)
                )),
                doubleDice:all?.doubleDice === true || specific?.doubleDice === true,
                description:[all?.description, specific?.description].filter(Boolean).join("; "),
                variations:[
                    ...(all?.variations ?? []).map(variation => ({...normalizeRollModifierSettings(variation), doubleDice:variation.doubleDice === true, label:"All Abilities"})),
                    ...(specific?.variations ?? []).map(variation => ({...normalizeRollModifierSettings(variation), doubleDice:variation.doubleDice === true, label:option.label}))
                ]
            };
        });
}

/** Returns enabled Attribute modifiers for the active version. */
export function getBeyonderPowerAttributeModifiers(system, currentSequence, resolvedVersion = null) {
    const version = resolvedVersion ?? getEffectiveBeyonderPowerVersion(system, currentSequence);
    const all = version.attributeModifiers?.all?.enabled === true ? version.attributeModifiers.all : null;
    const categorySettings = new Map(ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.map(option => [
        option.category,
        version.attributeModifiers?.[option.value]?.enabled === true ? version.attributeModifiers[option.value] : null
    ]));
    if (!version.attributeConfigured && !all && !Array.from(categorySettings.values()).some(Boolean)) return [];

    return BEYONDER_POWER_ATTRIBUTE_OPTIONS
        .filter(option => all || categorySettings.get(option.category) || version.attributeModifiers?.[option.fieldKey]?.enabled === true)
        .map(option => {
            const category = categorySettings.get(option.category);
            const specific = version.attributeModifiers?.[option.fieldKey]?.enabled === true
                ? version.attributeModifiers[option.fieldKey]
                : null;
            const applicableSettings = [all, category, specific].filter(Boolean);
            return {
                key:option.value,
                fieldKey:option.fieldKey,
                category:option.category,
                label:option.label,
                activeByDefault:applicableSettings.some(setting => setting.activeByDefault === true),
                modifier:applicableSettings.reduce((total, setting) => total + Math.trunc(Number(setting.modifier) || 0), 0),
                difficultyReduction:Math.max(-9, Math.min(9,
                    applicableSettings.reduce((total, setting) => total + Math.trunc(Number(setting.difficultyReduction) || 0), 0)
                )),
                automaticSuccesses:Math.max(-100, Math.min(100,
                    applicableSettings.reduce((total, setting) => total + Math.trunc(Number(setting.automaticSuccesses) || 0), 0)
                )),
                doubleDice:applicableSettings.some(setting => setting.doubleDice === true),
                description:applicableSettings.map(setting => setting.description).filter(Boolean).join("; "),
                variations:applicableSettings.flatMap(setting => (setting.variations ?? []).map(variation => ({
                    ...normalizeRollModifierSettings(variation),
                    doubleDice:variation.doubleDice === true,
                    label:setting === all ? "All Attributes" : setting === category ? `All ${option.category} Attributes` : option.label
                })))
            };
        });
}

/** Build the modifier fields shared by a Power's base version and its upgrades. */
function createPowerModifierFields({upgrade = false} = {}) {
    return {
        abilityModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ABILITY_OPTIONS)),
        abilityModifiersConfigured:new fields.BooleanField({required:true, initial:upgrade}),
        attributeModifiers:new fields.SchemaField(createModifierSchema(BEYONDER_POWER_ATTRIBUTE_OPTIONS, {includeCategories:true})),
        attributeModifiersConfigured:new fields.BooleanField({required:true, initial:upgrade}),
        attackModifiers:createAttackModifiersSchema(),
        attackModifiersConfigured:new fields.BooleanField({required:true, initial:false}),
        lossOfControlRollModifier:createRollModifierSettingsSchema(),
        lossOfControlRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
        stabilityRollModifier:createRollModifierSettingsSchema(),
        stabilityRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
        determinationRollModifier:createRollModifierSettingsSchema(),
        determinationRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
        sequenceRollModifier:createRollModifierSettingsSchema(),
        ritualisticMagicRollModifier:createTargetedRollModifierSettingsSchema(RITUALISTIC_MAGIC_ROLL_TARGETS),
        divinationRollModifier:createTargetedRollModifierSettingsSchema(DIVINATION_ROLL_TARGETS),
        ritualisticMagicRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
        divinationRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
        sequenceRollModifierConfigured:new fields.BooleanField({required:true, initial:false}),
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
        sanityPenaltyReduction:createSanityPenaltyReductionSchema(),
        sanityPenaltyReductionConfigured:new fields.BooleanField({required:true, initial:false}),
        modifierTypes:new fields.ArrayField(new fields.StringField({choices:BEYONDER_MODIFIER_TYPES}), {initial:() => []}),
        modifierTypesConfigured:new fields.BooleanField({required:true, initial:false}),
        integrityRecovery:createIntegrityRecoveryField(),
        integrityRecoveryConfigured:new fields.BooleanField({required:true, initial:false}),
        damageImmunities:new fields.SchemaField(createDamageImmunitySchema()),
        damageImmunitiesConfigured:new fields.BooleanField({required:true, initial:false}),
        damageLevelConversions:new fields.SchemaField(createDamageLevelConversionSchema()),
        damageLevelConversionsConfigured:new fields.BooleanField({required:true, initial:false}),
        abilityCategoryChanges:createAbilityCategoryChangesSchema(),
        abilityCategoryChangesConfigured:new fields.BooleanField({required:true, initial:false}),
        ignoreConditions:createIgnoreConditionsSchema(),
        ignoreConditionsConfigured:new fields.BooleanField({required:true, initial:false}),
        attributeCapIncreases:createAttributeCapIncreaseSchema(),
        attributeCapIncreasesConfigured:new fields.BooleanField({required:true, initial:false}),
        endOfRoundCard:new fields.StringField({required:true, blank:true, initial:""}),
        ...(upgrade ? {endOfRoundCardConfigured:new fields.BooleanField({required:true, initial:false})} : {}),
        digestionTargetReduction:new fields.NumberField({required:true, nullable:false, integer:true, min:0, initial:0}),
        digestionTargetReductionConfigured:new fields.BooleanField({required:true, initial:false}),
        newResource:createNewResourceSchema(),
        newResourceConfigured:new fields.BooleanField({required:true, initial:false}),
        toggles:new fields.ArrayField(createPowerToggleSchema(), {initial:() => []}),
        togglesConfigured:new fields.BooleanField({required:true, initial:false})
    };
}

export class BeyonderPowerData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            pathwayName:new fields.StringField({required:true, blank:true, initial:""}),
            sequence:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:9, initial:9}),
            description:new fields.StringField({initial:""}),
            tags:new fields.ArrayField(new fields.StringField({required:true, blank:true, initial:""}), {initial:() => []}),
            spiritualityCost:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:20, initial:0}),
            ...createPowerModifierFields(),

            upgrades:new fields.ArrayField(
                new fields.SchemaField({
                    sequence:new fields.NumberField({required:true, nullable:false, integer:true, min:0, max:8, initial:8}),
                    description:new fields.StringField({required:true, blank:true, initial:""}),
                    spiritualityCostModifier:new fields.NumberField({required:true, nullable:false, integer:true, min:-20, max:20, initial:0}),
                    preMadeRollsConfigured:new fields.BooleanField({required:true, initial:false}),
                    preMadeRolls:new fields.ArrayField(createPremadeRollSchema(), {initial:() => []}),
                    ...createPowerModifierFields({upgrade:true})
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
