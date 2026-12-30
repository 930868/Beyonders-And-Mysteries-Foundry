import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    ABILITY_CATEGORY_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS,
    ATTRIBUTE_CAP_TARGET_OPTIONS,
    INTEGRITY_RECOVERY_TARGETS,
    NEW_RESOURCE_TIED_MODIFIER_TYPES,
    DAMAGE_TYPE_OPTIONS,
    DAMAGE_IMMUNITY_EFFECTS,
    ABILITY_CATEGORY_OPTIONS,
    IGNORE_CONDITION_OPTIONS,
    normalizeDamageImmunities,
    normalizeDamageLevelConversions,
    normalizeAbilityCategoryChanges,
    changeDamageLevelConversionRules,
    normalizeIntegrityRecovery,
    normalizeIgnoreConditions,
    normalizeNewResource,
    normalizeRollModifierSettings,
    normalizeMovementSpeedIncrease,
    normalizeTiedItem,
    TIED_ITEM_TYPE_OPTIONS,
    normalizeTargetedRollModifierSettings,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    normalizePowerToggles,
    normalizeAttributeCapIncreases
} from "../models/beyonderPower.js";

export const ABILITY_GROUPS = Object.freeze([
    {key:"talents", label:"Talents"},
    {key:"skills", label:"Skills"},
    {key:"knowledges", label:"Knowledges"}
]);

export const ATTRIBUTE_GROUPS = Object.freeze([
    {key:"physical", label:"Physical"},
    {key:"social", label:"Social"},
    {key:"mental", label:"Mental"}
]);

export function cloneSheetData(value) {
    return foundry.utils.deepClone(value ?? {});
}

export function makeAttackModifierTrackContext(attackModifiers) {
    return ["attack", "damage"].map(track => {
        const setting = attackModifiers?.[track] ?? {};
        const damageMode = setting.damageMode === "level" ? "level" : "roll";
        return {
            ...setting,
            track,
            isDamage:track === "damage",
            isDamageLevelMode:track === "damage" && damageMode === "level",
            variations:(setting.variations ?? []).map((variation, index) => ({
                ...variation,
                index,
                displayNumber:index + 1,
                damageTypeLevels:DAMAGE_TYPE_OPTIONS.map(option => ({
                    ...option,
                    amount:Math.max(0, Math.min(100, Math.trunc(Number(variation.damageLevels?.[option.value]) || 0)))
                }))
            })),
            damageModeOptions:[
                {value:"roll", label:"Roll", selected:damageMode === "roll"},
                {value:"level", label:"Level", selected:damageMode === "level"}
            ],
            damageTypeLevels:DAMAGE_TYPE_OPTIONS.map(option => ({
                ...option,
                amount:Math.max(0, Math.min(100, Math.trunc(Number(setting.damageLevels?.[option.value]) || 0)))
            }))
        };
    });
}

/** Prepare selected Ability or Attribute settings for the shared editor templates. */
export function buildModifierGroups(groups, options, settings, {
    configured = true,
    legacyValues = [],
    legacyModifier = 0,
    allLabel = "All"
} = {}) {
    const legacySet = new Set(legacyValues ?? []);
    const allSetting = settings?.all;
    const allGroup = allSetting?.enabled === true ? [{
        key:"all",
        label:"All",
        options:[{
            fieldKey:"all",
            label:allLabel,
            selected:true,
            activeByDefault:allSetting.activeByDefault === true,
            modifier:Number(allSetting.modifier) || 0,
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(allSetting.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(allSetting.automaticSuccesses) || 0))),
            doubleDice:allSetting.doubleDice === true,
            description:String(allSetting.description ?? ""),
            variations:Array.from(allSetting.variations ?? []).map((variation, index) => ({...variation, index}))
        }]
    }] : [];

    const selectedGroups = groups.map(group => {
        const categorySetting = settings?.[`category_${group.key}`];
        const categoryOption = categorySetting?.enabled === true ? [{
            fieldKey:`category_${group.key}`,
            label:`All ${group.label} Attributes`,
            selected:true,
            activeByDefault:categorySetting.activeByDefault === true,
            modifier:Number(categorySetting.modifier) || 0,
            difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(categorySetting.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(categorySetting.automaticSuccesses) || 0))),
            doubleDice:categorySetting.doubleDice === true,
            description:String(categorySetting.description ?? ""),
            variations:Array.from(categorySetting.variations ?? []).map((variation, index) => ({...variation, index}))
        }] : [];
        return {
            key:group.key,
            label:group.label,
            options:[...categoryOption, ...options
            .filter(option => group.key === option.category || option.value.startsWith(`${group.key}.`))
            .map(option => {
                const setting = settings?.[option.fieldKey] ?? {};
                const selected = configured ? setting.enabled === true : legacySet.has(option.value);
                return {
                    ...option,
                    selected,
                    activeByDefault:setting.activeByDefault === true,
                    modifier:configured
                        ? Number(setting.modifier) || 0
                        : (selected ? Number(legacyModifier) || 0 : 0),
                    difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(setting.difficultyReduction) || 0))),
                    automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(setting.automaticSuccesses) || 0))),
                    doubleDice:setting.doubleDice === true,
                    description:String(setting.description ?? ""),
                    variations:Array.from(setting.variations ?? []).map((variation, index) => ({...variation, index}))
                };
            })
            .filter(option => option.selected)]
        };
    });

    return [...allGroup, ...selectedGroups].filter(group => group.options.length > 0);
}

export function makeModifierSectionContext(types) {
    const selected = types instanceof Set ? types : new Set(types ?? []);
    return Object.fromEntries([
        "abilities", "attributes", "attackModifiers", "unspecifiedRoll", "lossOfControlRoll", "stabilityRoll",
        "determinationRoll", "sequenceRoll", "ritualisticMagicRoll", "divinationRoll", "reduceSanityPenalty", "reduceDamagePenalty",
        "reduceDigestionTarget", "mentalDamageBuffer", "integrityRecovery", "damageImmunities", "damageLevelConversion",
        "changeAbilityCategory", "ignoreConditions",
        "increaseAttributeCap", "onTheBrink", "endOfRoundCard", "movementSpeedIncrease", "tiedItem", "newResource", "toggle"
    ].map(type => [type, selected.has(type)]));
}

export function makeTiedItemContext(value) {
    const tiedItem = normalizeTiedItem(value);
    return {
        ...tiedItem,
        displayType:TIED_ITEM_TYPE_OPTIONS[tiedItem.itemType] ?? "Other",
        isWeapon:tiedItem.itemType === "weapon",
        isArmor:tiedItem.itemType === "armor",
        isShield:tiedItem.itemType === "shield",
        isContainer:tiedItem.itemType === "container",
        isOther:tiedItem.itemType === "other",
        itemTypeOptions:Object.entries(TIED_ITEM_TYPE_OPTIONS).map(([value, label]) => ({value, label, selected:tiedItem.itemType === value})),
        weaponTypeOptions:[{value:"melee", label:"Melee", selected:tiedItem.weaponType === "melee"}, {value:"ranged", label:"Ranged", selected:tiedItem.weaponType === "ranged"}],
        meleeAttributeOptions:[{value:"strength", label:"Strength", selected:tiedItem.meleeAttribute === "strength"}, {value:"dexterity", label:"Dexterity", selected:tiedItem.meleeAttribute === "dexterity"}],
        damageTypeOptions:DAMAGE_TYPE_OPTIONS.map(option => ({...option, selected:tiedItem.damageType === option.value})),
        armorLayerOptions:[{value:"inner", label:"Inner", selected:tiedItem.armorLayer === "inner"}, {value:"middle", label:"Middle", selected:tiedItem.armorLayer === "middle"}, {value:"outer", label:"Outer", selected:tiedItem.armorLayer === "outer"}],
        protectionTypes:DAMAGE_TYPE_OPTIONS.map(option => ({...option, amount:tiedItem.protection[option.value]}))
    };
}

export function bindModifierTypeSearch(root) {
    root.querySelectorAll("[data-modifier-type-search]").forEach(input => {
        const options = input.closest(".modifier-type-picker-options");
        if (!options) return;

        const buttons = [...options.querySelectorAll("[data-modifier-type-option]")];
        const emptyMessage = options.querySelector("[data-modifier-type-search-empty]");
        const filterOptions = () => {
            const query = String(input.value ?? "").trim().toLocaleLowerCase();
            let visible = 0;
            for (const button of buttons) {
                const matches = !query || button.textContent.trim().toLocaleLowerCase().includes(query);
                button.hidden = !matches;
                if (matches) visible += 1;
            }
            if (emptyMessage) emptyMessage.hidden = visible > 0;
        };

        input.addEventListener("input", filterOptions);
        input.closest("details")?.addEventListener("toggle", event => {
            if (event.currentTarget.open) return;
            input.value = "";
            filterOptions();
        });
        filterOptions();
    });
}

export function makeAttributeCapIncreaseContext(entries) {
    return normalizeAttributeCapIncreases(entries).map((entry, index) => ({
        ...entry,
        index,
        targetLabel:ATTRIBUTE_CAP_TARGET_OPTIONS.find(option => option.value === entry.target)?.label ?? entry.target,
        targetOptions:ATTRIBUTE_CAP_TARGET_OPTIONS.map(option => ({...option, selected:option.value === entry.target}))
    }));
}

export function buildAbilityCategoryChangeOptions(entries) {
    const selected = normalizeAbilityCategoryChanges(entries).map((entry, index) => ({
        ...entry,
        index,
        abilityLabel:ABILITY_CATEGORY_ABILITY_OPTIONS.find(option => option.value === entry.abilityKey)?.label ?? entry.abilityKey,
        abilityOptions:ABILITY_CATEGORY_ABILITY_OPTIONS.map(option => ({...option, selected:option.value === entry.abilityKey})),
        categoryOptions:Object.entries(ABILITY_CATEGORY_OPTIONS)
            .filter(([value]) => value !== String(entry.abilityKey).split(".")[0] || value === entry.category)
            .map(([value, label]) => ({value, label, selected:value === entry.category}))
    }));
    const selectedKeys = new Set(selected.map(entry => entry.abilityKey));
    return {
        selected,
        available:ABILITY_CATEGORY_ABILITY_OPTIONS.filter(option => !selectedKeys.has(option.value)).map(option => ({...option}))
    };
}

export function changeAbilityCategoryEntries(entries, {action, abilityKey, index = -1} = {}) {
    const normalized = normalizeAbilityCategoryChanges(entries);
    if (action === "add" && ABILITY_CATEGORY_ABILITY_OPTIONS.some(option => option.value === abilityKey) &&
        !normalized.some(entry => entry.abilityKey === abilityKey)) {
        normalized.push({abilityKey, category:String(abilityKey).split(".")[0] === "skills" ? "talents" : "skills"});
        return normalized;
    }
    if (action === "remove" && Number.isInteger(index) && normalized[index]) {
        normalized.splice(index, 1);
        return normalized;
    }
    return null;
}

export function buildDamageLevelConversionOptions(settings) {
    const normalized = normalizeDamageLevelConversions(settings);
    return DAMAGE_TYPE_OPTIONS.map(option => ({
        ...option,
        rules:normalized[option.value].map((rule, index) => ({
            ...rule,
            index,
            damageTypeOptions:DAMAGE_TYPE_OPTIONS.map(type => ({...type, selected:type.value === rule.changeTo}))
        }))
    }));
}

export function changeDamageLevelConversionEntries(settings, {damageType, action, ruleIndex = -1} = {}) {
    return changeDamageLevelConversionRules(settings, {damageType, action, ruleIndex});
}

export function makeAvailableModifierOptions(options, settings, allLabel, categoryGroups = []) {
    return [
        ...(settings?.all?.enabled === true ? [] : [{value:"all", label:allLabel}]),
        ...categoryGroups
            .filter(group => settings?.[`category_${group.key}`]?.enabled !== true)
            .map(group => ({value:`category_${group.key}`, label:`All ${group.label} Attributes`})),
        ...options
            .filter(option => settings?.[option.fieldKey]?.enabled !== true)
            .map(option => ({value:option.fieldKey, label:option.label}))
    ];
}

export function buildDamageImmunityOptions(settings) {
    const normalized = normalizeDamageImmunities(settings);
    return DAMAGE_TYPE_OPTIONS.map(option => {
        const typeSettings = normalized[option.value];
        return {
            ...option,
            rules:typeSettings.rules.map((setting, index) => {
                const effect = Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, setting.effect) ? setting.effect : "reduce";
                const changeTo = DAMAGE_TYPE_OPTIONS.some(type => type.value === setting.changeTo) ? setting.changeTo : "bashing";
                return {
                    ...setting,
                    index,
                    effect,
                    amount:Math.max(1, Math.min(100, Math.trunc(Number(setting.amount) || 1))),
                    changeTo,
                    description:String(setting.description ?? ""),
                    isReduce:effect === "reduce",
                    isChange:effect === "change",
                    effectOptions:Object.entries(DAMAGE_IMMUNITY_EFFECTS).map(([value, label]) => ({value, label, selected:value === effect})),
                    damageTypeOptions:DAMAGE_TYPE_OPTIONS.map(type => ({...type, selected:type.value === changeTo}))
                };
            })
        };
    });
}

/** Apply an add/remove action to a normalized Damage Immunity rule list. */
export function changeDamageImmunityRules(settings, {damageType, action, ruleIndex = -1} = {}) {
    if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return null;
    const normalized = normalizeDamageImmunities(settings);
    const rules = normalized[damageType].rules;
    if (action === "add") rules.push({effect:"reduce", amount:1, limit:null, changeTo:"bashing", description:""});
    else if (action === "remove" && Number.isInteger(ruleIndex) && rules[ruleIndex]) rules.splice(ruleIndex, 1);
    else return null;
    return normalized;
}

export function buildIgnoreConditionOptions(entries) {
    const selected = normalizeIgnoreConditions(entries).map((entry, index) => {
        const option = IGNORE_CONDITION_OPTIONS.find(candidate => candidate.value === entry.condition);
        return {
            ...entry,
            index,
            label:option?.label ?? entry.condition,
            category:option?.category ?? "",
            hasLevels:Boolean(option?.maxLevels),
            maxLevels:option?.maxLevels ?? 1
        };
    });
    const selectedValues = new Set(selected.map(entry => entry.condition));
    return {
        selected,
        available:IGNORE_CONDITION_OPTIONS.filter(option => !selectedValues.has(option.value)).map(option => ({...option}))
    };
}

/** Apply an add/remove action to a normalized Ignore Condition list. */
export function changeIgnoreConditionEntries(entries, {action, condition, index = -1} = {}) {
    const normalized = normalizeIgnoreConditions(entries);
    if (action === "add" && IGNORE_CONDITION_OPTIONS.some(option => option.value === condition) &&
        !normalized.some(entry => entry.condition === condition)) {
        normalized.push({condition, levels:1});
        return normalized;
    }
    if (action === "remove" && Number.isInteger(index) && normalized[index]) {
        normalized.splice(index, 1);
        return normalized;
    }
    return null;
}

export function setIgnoreConditionLevel(entries, index, value) {
    const normalized = normalizeIgnoreConditions(entries);
    const rule = normalized[index];
    if (!rule) return {settings:normalized, valid:false};
    const option = IGNORE_CONDITION_OPTIONS.find(candidate => candidate.value === rule.condition);
    const valid = Boolean(option?.maxLevels) && Number.isInteger(value) && value >= 1 && value <= option.maxLevels;
    if (valid) rule.levels = value;
    return {settings:normalized, valid};
}

export function makeNewResourceContext(value, premadeRolls = []) {
    const resource = normalizeNewResource(value);
    const makeTiedContext = (modifier, index) => {
        const ignoreContext = buildIgnoreConditionOptions(modifier.ignoreConditions);
        return {
            ...modifier,
            index,
            variations:modifier.variations.map((variation, variationIndex) => ({
                ...variation,
                index:variationIndex,
                displayNumber:variationIndex + 1
            })),
            isAbilities:modifier.modifierType === "abilities",
            isAttributes:modifier.modifierType === "attributes",
            isAttackModifiers:modifier.modifierType === "attackModifiers",
            isUnspecifiedRoll:modifier.modifierType === "unspecifiedRoll",
            isLossOfControlRoll:modifier.modifierType === "lossOfControlRoll",
            lossOfControlRollModifier:normalizeRollModifierSettings(modifier.lossOfControlRollModifier),
            isStabilityRoll:modifier.modifierType === "stabilityRoll",
            isDeterminationRoll:modifier.modifierType === "determinationRoll",
            isSequenceRoll:modifier.modifierType === "sequenceRoll",
            isRitualisticMagicRoll:modifier.modifierType === "ritualisticMagicRoll",
            isDivinationRoll:modifier.modifierType === "divinationRoll",
            ritualisticMagicRollModifier:normalizeTargetedRollModifierSettings(modifier.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS),
            divinationRollModifier:normalizeTargetedRollModifierSettings(modifier.divinationRollModifier, DIVINATION_ROLL_TARGETS),
            ritualisticMagicTargetOptions:Object.entries(RITUALISTIC_MAGIC_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:modifier.ritualisticMagicRollModifier.target === value})),
            divinationTargetOptions:Object.entries(DIVINATION_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:modifier.divinationRollModifier.target === value})),
            isReduceDigestionTarget:modifier.modifierType === "reduceDigestionTarget",
            isReduceSanityPenalty:modifier.modifierType === "reduceSanityPenalty",
            isReduceDamagePenalty:modifier.modifierType === "reduceDamagePenalty",
            isMovementSpeedIncrease:modifier.modifierType === "movementSpeedIncrease",
            movementSpeedIncrease:normalizeMovementSpeedIncrease(modifier.movementSpeedIncrease),
            isTiedItem:modifier.modifierType === "tiedItem",
            tiedItem:makeTiedItemContext(modifier.tiedItem),
            isMentalDamageBuffer:modifier.modifierType === "mentalDamageBuffer",
            isIntegrityRecovery:modifier.modifierType === "integrityRecovery",
            integrityRecoveryEntry:modifier.integrityRecovery?.entries?.[0] ?? {},
            integrityRecoveryTargetOptions:Object.entries(INTEGRITY_RECOVERY_TARGETS).map(([value, label]) => ({value, label, selected:(modifier.integrityRecovery?.entries?.[0]?.target ?? modifier.integrityRecovery?.target) === value})),
            integrityRecoveryRollOptions:[
                {value:"", label:"Any roll", selected:(modifier.integrityRecovery?.entries?.[0]?.rollIndex ?? modifier.integrityRecovery?.rollIndex) === ""},
                ...Array.from(premadeRolls ?? []).map((roll, rollIndex) => ({
                    value:String(rollIndex),
                    label:String(roll.name || roll.poolSummary || `Roll ${rollIndex + 1}`),
                    selected:(modifier.integrityRecovery?.entries?.[0]?.rollIndex ?? modifier.integrityRecovery?.rollIndex) === String(rollIndex)
                }))
            ],
            isDamageImmunities:modifier.modifierType === "damageImmunities",
            isDamageLevelConversion:modifier.modifierType === "damageLevelConversion",
            isChangeAbilityCategory:modifier.modifierType === "changeAbilityCategory",
            isIncreaseAttributeCap:modifier.modifierType === "increaseAttributeCap",
            attributeCapTargetOptions:ATTRIBUTE_CAP_TARGET_OPTIONS.map(option => ({...option, selected:option.value === modifier.attributeKey})),
            damageLevelConversions:buildDamageLevelConversionOptions(modifier.damageLevelConversions),
            abilityCategoryChanges:buildAbilityCategoryChangeOptions(modifier.abilityCategoryChanges).selected,
            availableAbilityCategoryChanges:buildAbilityCategoryChangeOptions(modifier.abilityCategoryChanges).available,
            isIgnoreConditions:modifier.modifierType === "ignoreConditions",
            isOnTheBrink:modifier.modifierType === "onTheBrink",
            isEndOfRoundCard:modifier.modifierType === "endOfRoundCard",
            modifierTypeOptions:Object.entries(NEW_RESOURCE_TIED_MODIFIER_TYPES).map(([type, label]) => ({value:type, label, selected:modifier.modifierType === type})),
            abilityOptions:[{value:"all", label:"All Abilities", selected:modifier.abilityKey === "all"}, ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({...option, selected:modifier.abilityKey === option.value}))],
            attributeOptions:[{value:"all", label:"All Attributes", selected:modifier.attributeKey === "all"}, ...ATTRIBUTE_MODIFIER_CATEGORY_OPTIONS.map(option => ({...option, selected:modifier.attributeKey === option.value})), ...BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({...option, selected:modifier.attributeKey === option.value}))],
            attackTracks:makeAttackModifierTrackContext(modifier.attackModifiers),
            damageImmunityTypes:buildDamageImmunityOptions(modifier.damageImmunities),
            ignoreConditions:ignoreContext.selected,
            availableIgnoreConditions:ignoreContext.available
        };
    };
    return {
        ...resource,
        availableTiedModifierTypes:Object.entries(NEW_RESOURCE_TIED_MODIFIER_TYPES).map(([value, label]) => ({value, label})),
        tiedModifiers:resource.tiedModifiers.map(makeTiedContext),
        additionalResources:resource.additionalResources.map((entry, resourceIndex) => ({
            ...entry,
            resourceIndex,
            tiedModifiers:entry.tiedModifiers.map(makeTiedContext)
        }))
    };
}

export function makePowerToggleContext(toggles, premadeRolls = []) {
    return normalizePowerToggles(toggles).map((toggle, index) => {
        const resourceContext = makeNewResourceContext({
            name:toggle.name,
            minimum:0,
            maximum:1,
            tiedModifiers:toggle.tiedModifiers
        }, premadeRolls);
        return {
            ...toggle,
            index,
            displayNumber:index + 1,
            rollOptions:[
                {value:"", label:"Manual activation", selected:toggle.rollIndex === ""},
                ...Array.from(premadeRolls ?? []).map((roll, rollIndex) => ({
                    value:String(rollIndex),
                    label:String(roll.name || roll.poolSummary || ("Roll " + (rollIndex + 1))) +
                        (roll.versionSequence === undefined ? "" : " · S." + Number(roll.versionSequence)) +
                        " · Difficulty " + (Number(roll.difficulty) || 6),
                    selected:toggle.rollIndex === String(rollIndex)
                }))
            ],
            modifiers:resourceContext.tiedModifiers.map(modifier => ({
                ...modifier,
                displayNumber:modifier.index + 1
            })),
            availableTiedModifierTypes:resourceContext.availableTiedModifierTypes
        };
    });
}

export function makeIntegrityRecoveryContext(value, premadeRolls = []) {
    const recovery = normalizeIntegrityRecovery(value);
    return {
        ...recovery,
        entries:recovery.entries.map((entry, index) => ({
            ...entry,
            index,
            targetOptions:Object.entries(INTEGRITY_RECOVERY_TARGETS).map(([value, label]) => ({
                value,
                label,
                selected:entry.target === value
            })),
            rollOptions:[
                {value:"", label:"Any roll", selected:entry.rollIndex === ""},
                ...Array.from(premadeRolls ?? []).map((roll, rollIndex) => ({
                    value:String(rollIndex),
                    label:String(roll.name || roll.poolSummary || `Roll ${rollIndex + 1}`),
                    selected:entry.rollIndex === String(rollIndex)
                }))
            ]
        }))
    };
}
