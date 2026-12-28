import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS
} from "./beyonderPower.js";
import {AdvantageData} from "./advantage.js";
import {
    SEALED_ARTIFACT_EFFECT_TIER_OPTIONS,
    SEALED_ARTIFACT_ACTIVE_POOL_TYPES,
    SEALED_ARTIFACT_FLAW_OPTIONS,
    SEALED_ARTIFACT_GRADE_OPTIONS
} from "./sealedArtifacts.js";

const fields = foundry.data.fields;

export const INVENTORY_DAMAGE_TYPES = Object.freeze({
    bashing:"Bashing",
    lethal:"Lethal",
    aggravated:"Aggravated",
    mental:"Mental",
    spiritual:"Spiritual"
});

export const WEAPON_PROPERTIES = Object.freeze({
    fast:"Allows a second attack in the same main action, with -2 dice on both attacks.",
    piercing:"Ignores 1 point of the target's Armor.",
    concealable:"Can be hidden under ordinary clothing with Dexterity + Sleight of Hand, difficulty 6.",
    throwable:"Can be thrown using Dexterity + Athletics, keeping the weapon's damage modifier.",
    nonlethal:"Bashing damage it causes does not overflow into Lethal; excess damage is lost.",
    entangling:"Instead of damage, can impose Grappled (Strength + Athletics opposed by Strength + Athletics or Dexterity + Dodge).",
    twoHanded:"A shield cannot be used; adds +1 die to the damage pool.",
    improvised:"-2 dice on the attack."
});

export function parseWeaponRangeMeters(value) {
    const text = String(value ?? "").trim();
    const match = text.match(/(\d+(?:\.\d+)?)\s*(km|kilometers?|m|meters?|ft|feet|mi|miles?)?/i);
    if (!match) return null;
    let distance = Number(match[1]);
    const unit = String(match[2] ?? "m").toLowerCase();
    if (unit.startsWith("km")) distance *= 1000;
    else if (unit.startsWith("mi")) distance *= 1609.344;
    else if (unit === "ft" || unit.startsWith("feet")) distance *= 0.3048;
    return Number.isFinite(distance) && distance >= 0 ? distance : null;
}

export function getWeaponRangeMeters(system = {}) {
    const minimum = Math.max(0, Number(system.minimumRange) || 0);
    const explicitMaximum = system.maximumRange;
    if (explicitMaximum !== null && explicitMaximum !== undefined && explicitMaximum !== "") {
        return {minimum, maximum:Math.max(minimum, Math.max(0, Number(explicitMaximum) || 0))};
    }
    const legacyMaximum = parseWeaponRangeMeters(system.range);
    if (legacyMaximum !== null) return {minimum, maximum:Math.max(minimum, legacyMaximum)};
    return minimum > 0 ? {minimum, maximum:null} : null;
}

const MODIFIER_FIELD = () => new fields.SchemaField({
    enabled:new fields.BooleanField({required:true, initial:false}),
    modifier:new fields.NumberField({required:true, integer:true, min:-100, max:100, initial:0}),
    difficultyReduction:new fields.NumberField({required:true, integer:true, min:0, max:9, initial:0}),
    automaticSuccesses:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
    doubleDice:new fields.BooleanField({required:true, initial:false}),
    description:new fields.StringField({required:true, blank:true, initial:""})
});

function makeModifierMap(options) {
    return new fields.SchemaField(Object.fromEntries(
        options.map(option => [option.fieldKey, MODIFIER_FIELD()])
    ));
}

function makeArmorModifierGroup() {
    return new fields.SchemaField({
        description:new fields.StringField({required:true, blank:true, initial:""}),
        abilityModifiers:makeModifierMap(BEYONDER_POWER_ABILITY_OPTIONS),
        attributeModifiers:makeModifierMap(BEYONDER_POWER_ATTRIBUTE_OPTIONS)
    });
}

const COMMON_FIELDS = () => ({
    carried:new fields.BooleanField({required:true, initial:true}),
    slots:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
    description:new fields.StringField({required:true, blank:true, initial:""})
});

export class WeaponData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            ...COMMON_FIELDS(),
            weaponType:new fields.StringField({required:true, initial:"melee", choices:{melee:"Melee", ranged:"Ranged"}}),
            meleeAttribute:new fields.StringField({required:true, initial:"strength", choices:{strength:"Strength", dexterity:"Dexterity"}}),
            range:new fields.StringField({required:true, blank:true, initial:""}),
            minimumRange:new fields.NumberField({required:true, min:0, max:1000000, initial:0}),
            maximumRange:new fields.NumberField({required:true, nullable:true, min:0, max:1000000, initial:null}),
            damageModifier:new fields.NumberField({required:true, integer:true, min:-100, max:100, initial:0}),
            damageType:new fields.StringField({required:true, initial:"bashing", choices:INVENTORY_DAMAGE_TYPES}),
            shots:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
            shotsRemaining:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:1}),
            jammed:new fields.BooleanField({required:true, initial:false}),
            reloadTurns:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
            reloadActionType:new fields.StringField({required:true, initial:"main", choices:{main:"Main", move:"Move"}}),
            reloadActions:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
            reloadPeople:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null}),
            reloadSingleUse:new fields.BooleanField({required:true, initial:false}),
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
        };
    }
}

export class ArmorData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            ...COMMON_FIELDS(),
            armorType:new fields.StringField({required:true, initial:"armor", choices:{armor:"Armor", shield:"Shield"}}),
            armorLayer:new fields.StringField({required:true, initial:"middle", choices:{inner:"Inner", middle:"Middle", outer:"Outer"}}),
            equipped:new fields.BooleanField({required:true, initial:false}),
            restriction:makeArmorModifierGroup(),
            socialImpact:makeArmorModifierGroup(),
            protection:new fields.SchemaField({
                bashing:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
                lethal:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
                aggravated:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
                mental:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
                spiritual:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0})
            }),
            defenseDice:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
            minimumStrength:new fields.NumberField({required:true, integer:true, min:0, max:10, initial:0})
        };
    }
}

export class OtherItemData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return COMMON_FIELDS();
    }
}

export class ContainerData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            carried:new fields.BooleanField({required:true, initial:true}),
            slots:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
            minimumStrength:new fields.NumberField({required:true, integer:true, min:0, max:10, initial:0}),
            penalty:makeArmorModifierGroup()
        };
    }
}

export class SealedArtifactData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const createModifierSchema = () => {
            const schema = AdvantageData.defineSchema();
            for (const key of ["polarity", "points", "description", "applicableDuringRoll"]) delete schema[key];
            return schema;
        };
        const attributeChoices = Object.fromEntries(BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.value, option.label]));
        const abilityChoices = Object.fromEntries([
            ["none", "None"],
            ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.value, option.label])
        ]);
        const flawSchema = () => new fields.SchemaField({
            type:new fields.StringField({required:true, choices:Object.fromEntries(SEALED_ARTIFACT_FLAW_OPTIONS.map(option => [option.value, option.label])), initial:"hunger"}),
            description:new fields.StringField({required:true, blank:true, initial:""}),
            markedScene:new fields.StringField({required:true, blank:true, initial:""})
        });
        const activeEffectSchema = new fields.SchemaField({
            name:new fields.StringField({required:true, blank:true, initial:""}),
            poolType:new fields.StringField({required:true, choices:SEALED_ARTIFACT_ACTIVE_POOL_TYPES, initial:"ability"}),
            attribute:new fields.StringField({required:true, choices:attributeChoices, initial:"strength"}),
            ability:new fields.StringField({required:true, choices:abilityChoices, initial:"talents.Initiative"}),
            customPool:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:1}),
            customPoolLabel:new fields.StringField({required:true, blank:true, initial:"Custom Pool", maxLength:80}),
            difficulty:new fields.NumberField({required:true, integer:true, min:3, max:10, initial:6}),
            successEffect:new fields.StringField({required:true, blank:true, initial:""})
        });
        return {
            // Kept for older artifacts created before the structured fields were added.
            description:new fields.StringField({required:true, blank:true, initial:""}),
            carried:new fields.BooleanField({required:true, initial:true}),
            slots:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:0}),
            grade:new fields.NumberField({required:true, integer:true, choices:Object.fromEntries(SEALED_ARTIFACT_GRADE_OPTIONS.map(option => [option.value, option.label])), initial:3}),
            effectTier:new fields.StringField({required:true, choices:Object.fromEntries(SEALED_ARTIFACT_EFFECT_TIER_OPTIONS.map(option => [option.value, option.label])), initial:"9-7"}),
            contaminationFailures:new fields.NumberField({required:true, integer:true, min:0, max:3, initial:0}),
            mainEffect:new fields.SchemaField({
                description:new fields.StringField({required:true, blank:true, initial:""}),
                ...createModifierSchema()
            }),
            flaw:new fields.SchemaField({
                type:new fields.StringField({required:true, blank:true, choices:Object.fromEntries([["", "No flaw selected"], ...SEALED_ARTIFACT_FLAW_OPTIONS.map(option => [option.value, option.label])]), initial:""}),
                description:new fields.StringField({required:true, blank:true, initial:""}),
                markedScene:new fields.StringField({required:true, blank:true, initial:""}),
            }),
            flaws:new fields.ArrayField(flawSchema(), {initial:() => []}),
            activeEffects:new fields.ArrayField(activeEffectSchema, {initial:() => []}),
            sealingProtocol:new fields.SchemaField({
                description:new fields.StringField({required:true, blank:true, initial:""}),
                intact:new fields.BooleanField({required:true, initial:true})
            })
        };
    }
}

function readModifier(system, key) {
    const setting = system?.[key];
    if (setting?.enabled !== true) return null;
    return {
        key,
        modifier:Math.trunc(Number(setting.modifier) || 0),
        difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(setting.difficultyReduction) || 0))),
        automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(setting.automaticSuccesses) || 0))),
        doubleDice:setting.doubleDice === true,
        description:String(setting.description ?? "")
    };
}

/** Return the equipped armor and shield roll modifiers for the given roll. */
export function getInventoryRollModifiers(actor, {abilityKey = null, attributeKey = null} = {}) {
    const sequence = actor?.system?.pathway?.sequence?.number;
    const equipped = Array.from(actor?.items ?? []).filter(item =>
        item.type === "Armor" && item.system?.carried === true && item.system?.equipped === true
    );
    const results = [];

    for (const item of equipped) {
        const attributeModifiers = [];
        for (const option of BEYONDER_POWER_ATTRIBUTE_OPTIONS) {
            if (attributeKey && option.value !== attributeKey) continue;
            const restriction = readModifier(item.system?.restriction?.attributeModifiers, option.fieldKey);
            const socialImpact = readModifier(item.system?.socialImpact?.attributeModifiers, option.fieldKey);
            const modifier = (restriction?.modifier ?? 0) + (socialImpact?.modifier ?? 0);
            const difficultyReduction = (restriction?.difficultyReduction ?? 0) + (socialImpact?.difficultyReduction ?? 0);
            const automaticSuccesses = (restriction?.automaticSuccesses ?? 0) + (socialImpact?.automaticSuccesses ?? 0);
            const doubleDice = restriction?.doubleDice === true || socialImpact?.doubleDice === true;
            if (!modifier && !difficultyReduction && !automaticSuccesses && !doubleDice) continue;
            attributeModifiers.push({
                key:option.value,
                label:option.label,
                modifier,
                difficultyReduction,
                automaticSuccesses,
                doubleDice,
                activeByDefault:true,
                description:[restriction?.description, socialImpact?.description].filter(Boolean).join("; ")
            });
        }

        const abilitySetting = abilityKey
            ? BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey)
            : null;
        const restrictionAbility = abilitySetting
            ? readModifier(item.system?.restriction?.abilityModifiers, abilitySetting.fieldKey)
            : null;
        const socialImpactAbility = abilitySetting
            ? readModifier(item.system?.socialImpact?.abilityModifiers, abilitySetting.fieldKey)
            : null;
        const abilityModifier = (restrictionAbility?.modifier ?? 0) + (socialImpactAbility?.modifier ?? 0);
        const abilityDifficultyReduction = (restrictionAbility?.difficultyReduction ?? 0) + (socialImpactAbility?.difficultyReduction ?? 0);
        const abilityAutomaticSuccesses = (restrictionAbility?.automaticSuccesses ?? 0) + (socialImpactAbility?.automaticSuccesses ?? 0);

        if (abilityModifier || abilityDifficultyReduction || abilityAutomaticSuccesses || attributeModifiers.length) {
            results.push({
                id:`${item.id}:gear:${sequence ?? ""}`,
                name:item.name,
                sourceCategory:"equipment",
                abilityModifier,
                abilityDifficultyReduction,
                abilityAutomaticSuccesses,
                abilityActiveByDefault:true,
                abilityDescription:[restrictionAbility?.description, socialImpactAbility?.description].filter(Boolean).join("; "),
                attributeModifiers
            });
        }
    }

    const strength = Math.max(0, Math.trunc(Number(actor?.system?.attributes?.physical?.strength?.value) || 0));
    const containers = Array.from(actor?.items ?? []).filter(item =>
        item.type === "Container" && item.system?.carried !== false &&
        strength < Math.max(0, Math.trunc(Number(item.system?.minimumStrength) || 0))
    );
    for (const item of containers) {
        const penalty = item.system?.penalty ?? {};
        const attributeModifiers = [];
        for (const option of BEYONDER_POWER_ATTRIBUTE_OPTIONS) {
            if (attributeKey && option.value !== attributeKey) continue;
            const setting = readModifier(penalty.attributeModifiers, option.fieldKey);
            if (!setting || (!setting.modifier && !setting.difficultyReduction && !setting.automaticSuccesses && !setting.doubleDice)) continue;
            attributeModifiers.push({
                key:option.value,
                label:option.label,
                modifier:setting.modifier,
                difficultyReduction:setting.difficultyReduction,
                automaticSuccesses:setting.automaticSuccesses,
                doubleDice:setting.doubleDice,
                activeByDefault:true,
                description:[penalty.description, setting.description].filter(Boolean).join("; ")
            });
        }

        const abilityOption = abilityKey
            ? BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey)
            : null;
        const abilitySetting = abilityOption ? readModifier(penalty.abilityModifiers, abilityOption.fieldKey) : null;
        const abilityModifier = abilitySetting?.modifier ?? 0;
        const abilityDifficultyReduction = abilitySetting?.difficultyReduction ?? 0;
        const abilityAutomaticSuccesses = abilitySetting?.automaticSuccesses ?? 0;
        if (abilityModifier || abilityDifficultyReduction || abilityAutomaticSuccesses || attributeModifiers.length) {
            results.push({
                id:`${item.id}:container-penalty:${sequence ?? ""}`,
                name:item.name,
                sourceCategory:"equipment",
                abilityModifier,
                abilityDifficultyReduction,
                abilityAutomaticSuccesses,
                abilityActiveByDefault:true,
                abilityDescription:[penalty.description, abilitySetting?.description].filter(Boolean).join("; "),
                attributeModifiers
            });
        }
    }

    const socialSuitability = Math.trunc(Number(actor?.system?.inventory?.socialSuitability) || 0);
    const wornArmorCount = equipped.filter(item => item.system?.armorType === "armor").length;
    const physicalArmorPenalty = Math.max(0, wornArmorCount - 2);
    const isSocialAbility = abilityKey?.startsWith("social.") === true;
    const socialAttributes = new Set(BEYONDER_POWER_ATTRIBUTE_OPTIONS.filter(option => option.category === "social").map(option => option.value));
    const appliesSocialSuitability = socialSuitability !== 0 && (isSocialAbility || socialAttributes.has(attributeKey));
    const appliesArmorLayerPenalty = physicalArmorPenalty > 0 &&
        (attributeKey === "dexterity" || abilityKey === "talents.Athletics");
    const specialModifier = (appliesSocialSuitability ? socialSuitability : 0) - (appliesArmorLayerPenalty ? physicalArmorPenalty : 0);
    if (specialModifier) {
        results.push({
            id:`${actor.id}:inventory:general:${abilityKey ?? ""}:${attributeKey ?? ""}`,
            name:appliesArmorLayerPenalty ? "Worn Armor" : "Social Suitability",
            sourceCategory:"equipment",
            abilityModifier:isSocialAbility && appliesSocialSuitability ? socialSuitability : 0,
            abilityDescription:"Applies automatically to this roll.",
            attributeModifiers:!isSocialAbility && socialAttributes.has(attributeKey) && appliesSocialSuitability
                ? [{key:attributeKey, label:BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.label ?? attributeKey, modifier:socialSuitability, activeByDefault:true}]
                : attributeKey === "dexterity" && appliesArmorLayerPenalty
                    ? [{key:"dexterity", label:"Dexterity", modifier:-physicalArmorPenalty, activeByDefault:true, description:"Penalty for wearing more than two armor layers."}]
                    : [],
            abilityActiveByDefault:true,
            ...(abilityKey === "talents.Athletics" && appliesArmorLayerPenalty
                ? {abilityModifier:(isSocialAbility && appliesSocialSuitability ? socialSuitability : 0) - physicalArmorPenalty}
                : {})
        });
    }

    return results;
}
