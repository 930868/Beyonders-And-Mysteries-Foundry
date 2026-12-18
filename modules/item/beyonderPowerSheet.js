import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_POWER_BASE_POOL_TYPES,
    BEYONDER_MODIFIER_TYPES,
    NEW_RESOURCE_TIED_MODIFIER_TYPES,
    DAMAGE_TYPE_OPTIONS,
    DAMAGE_IMMUNITY_EFFECTS,
    getEffectiveBeyonderPowerVersion,
    createDefaultAttackModifiers,
    normalizeAttackModifiers,
    normalizeIntegrityRecovery,
    createDefaultAbilityModifiers,
    createDefaultAttributeModifiers,
    createDefaultDamageImmunities,
    createDefaultNewResourceTiedModifier,
    normalizeDamageImmunities,
    createDefaultNewResource,
    normalizeNewResource,
    getNewResourceForUpgrade
} from "../models/beyonderPower.js";
import {captureSheetViewState, preserveSheetViewState} from "../sheets/sheetViewState.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ItemSheetV2} = foundry.applications.sheets;

const ABILITY_GROUPS = [
    {key:"talents", label:"Talents"},
    {key:"skills", label:"Skills"},
    {key:"knowledges", label:"Knowledges"}
];

const ATTRIBUTE_GROUPS = [
    {key:"physical", label:"Physical"},
    {key:"social", label:"Social"},
    {key:"mental", label:"Mental"}
];

function cloneData(value) {
    return foundry.utils.deepClone(value ?? {});
}

function buildAbilityGroups(settings, configured, legacyAbilities = [], legacyModifier = 0) {
    const legacySet = new Set(legacyAbilities ?? []);

    return ABILITY_GROUPS.map(group => ({
        key:group.key,
        label:group.label,
        options:BEYONDER_POWER_ABILITY_OPTIONS
            .filter(option => option.value.startsWith(`${group.key}.`))
            .map(option => {
                const setting = settings?.[option.fieldKey];
                const selected = configured
                    ? setting?.enabled === true
                    : legacySet.has(option.value);

                return {
                    ...option,
                    selected,
                    activeByDefault:setting?.activeByDefault === true,
                    description:String(setting?.description ?? ""),
                    difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(setting?.difficultyReduction) || 0))),
                    automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(setting?.automaticSuccesses) || 0))),
                    doubleDice:setting?.doubleDice === true,
                    modifier:configured
                        ? Number(setting?.modifier) || 0
                        : (selected ? Number(legacyModifier) || 0 : 0)
                };
            })
            .filter(option => option.selected)
    })).filter(group => group.options.length > 0);
}

function migrateBaseSettings(system) {
    const settings = createDefaultAbilityModifiers();

    for (const option of BEYONDER_POWER_ABILITY_OPTIONS) {
        const existing = system.abilityModifiers?.[option.fieldKey];
        settings[option.fieldKey] = {
            enabled:existing?.enabled === true,
            activeByDefault:existing?.activeByDefault === true,
            modifier:Number(existing?.modifier) || 0,
            difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(existing?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(existing?.automaticSuccesses) || 0))),
            doubleDice:existing?.doubleDice === true,
            description:String(existing?.description ?? "")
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

    for (const option of BEYONDER_POWER_ATTRIBUTE_OPTIONS) {
        const existing = system.attributeModifiers?.[option.fieldKey];
        settings[option.fieldKey] = {
            enabled:existing?.enabled === true,
            activeByDefault:existing?.activeByDefault === true,
            modifier:Number(existing?.modifier) || 0,
            difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(existing?.difficultyReduction) || 0))),
            automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(existing?.automaticSuccesses) || 0))),
            doubleDice:existing?.doubleDice === true,
            description:String(existing?.description ?? "")
        };
    }

    return settings;
}

function buildAttributeGroups(settings, configured) {
    return ATTRIBUTE_GROUPS.map(group => ({
        key:group.key,
        label:group.label,
        options:BEYONDER_POWER_ATTRIBUTE_OPTIONS
            .filter(option => option.category === group.key)
            .map(option => {
                const setting = settings?.[option.fieldKey];
                return {
                    ...option,
                    selected:configured && setting?.enabled === true,
                    activeByDefault:setting?.activeByDefault === true,
                    modifier:configured ? Number(setting?.modifier) || 0 : 0,
                    difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(setting?.difficultyReduction) || 0))),
                    automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(setting?.automaticSuccesses) || 0))),
                    doubleDice:setting?.doubleDice === true,
                    description:String(setting?.description ?? "")
                };
            })
            .filter(option => option.selected)
    })).filter(group => group.options.length > 0);
}

function getPowerModifierTypes(system, upgrade = null) {
    const source = upgrade ?? system;
    const configured = source?.modifierTypesConfigured === true;
    const types = new Set(Array.from(source?.modifierTypes ?? []));
    if (configured) return types;

    const abilitySettings = source?.abilityModifiers ?? (upgrade ? {} : system?.abilityModifiers);
    const attributeSettings = source?.attributeModifiers ?? (upgrade ? {} : system?.attributeModifiers);
    const hasAbilities = Object.values(abilitySettings ?? {}).some(setting => setting?.enabled === true) ||
        (!upgrade && (system?.relevantAbilities ?? []).length > 0 && Number(system?.rollModifier) !== 0);
    if (hasAbilities) types.add("abilities");
    if (Object.values(attributeSettings ?? {}).some(setting => setting?.enabled === true)) types.add("attributes");
    const attackModifiers = normalizeAttackModifiers(source?.attackModifiers ?? system?.attackModifiers);
    if (source?.attackModifiersConfigured === true || Object.values(attackModifiers).some(setting =>
        setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.description
    )) types.add("attackModifiers");

    const integrityRecovery = source?.integrityRecovery ?? (upgrade ? {} : system?.integrityRecovery);
    if (integrityRecovery?.enabled === true) types.add("integrityRecovery");
    const damageImmunities = normalizeDamageImmunities(source?.damageImmunities ?? system?.damageImmunities);
    if (Object.values(damageImmunities).some(entry => entry.rules.length > 0)) types.add("damageImmunities");
    if (String(source?.endOfRoundCard ?? "").trim()) types.add("endOfRoundCard");
    if (String(source?.newResource?.name ?? "").trim()) types.add("newResource");
    return types;
}

function makeNewResourceContext(value) {
    const resource = normalizeNewResource(value);
    return {
        ...resource,
        tiedModifiers:resource.tiedModifiers.map((modifier, index) => ({
            ...modifier,
            index,
            isAbilities:modifier.modifierType === "abilities",
            isAttributes:modifier.modifierType === "attributes",
            isAttackModifiers:modifier.modifierType === "attackModifiers",
            isIntegrityRecovery:modifier.modifierType === "integrityRecovery",
            isDamageImmunities:modifier.modifierType === "damageImmunities",
            isEndOfRoundCard:modifier.modifierType === "endOfRoundCard",
            modifierTypeOptions:Object.entries(NEW_RESOURCE_TIED_MODIFIER_TYPES).map(([value, label]) => ({
                value,
                label,
                selected:modifier.modifierType === value
            })),
            abilityOptions:BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({
                ...option,
                selected:modifier.abilityKey === option.value
            })),
            attributeOptions:BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({
                ...option,
                selected:modifier.attributeKey === option.value
            })),
            damageImmunityTypes:buildDamageImmunityOptions(modifier.damageImmunities)
        }))
    };
}

function makeModifierSnapshot(system, upgrade = null) {
    const source = upgrade ?? system;
    const abilities = upgrade
        ? cloneData(upgrade.abilityModifiers ?? createDefaultAbilityModifiers())
        : migrateBaseSettings(system);
    const attributes = upgrade
        ? cloneData(upgrade.attributeModifiers ?? createDefaultAttributeModifiers())
        : migrateBaseAttributeSettings(system);
    return {
        abilityModifiers:abilities,
        attributeModifiers:attributes,
        modifierTypes:[...getPowerModifierTypes(system, upgrade)],
        attackModifiers:normalizeAttackModifiers(upgrade
            ? getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence)).attackModifiers
            : system.attackModifiers),
        integrityRecovery:cloneData(upgrade
            ? getIntegrityRecoveryForUpgrade(upgrade, system.upgrades ?? [], system.integrityRecovery)
            : normalizeIntegrityRecovery(system.integrityRecovery)),
        damageImmunities:normalizeDamageImmunities(upgrade
            ? getDamageImmunitiesForUpgrade(upgrade, system.upgrades ?? [], system.damageImmunities)
            : system.damageImmunities),
        endOfRoundCard:String(upgrade
            ? getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence)).endOfRoundCard
            : source?.endOfRoundCard ?? ""),
        newResource:normalizeNewResource(upgrade
            ? getNewResourceForUpgrade(upgrade, system.upgrades ?? [], system.newResource)
            : source?.newResource)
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
            ["attackModifiers", "attackModifiers", "attackModifiersConfigured", createDefaultAttackModifiers]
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

        const oldTypes = new Set(beforeSource.modifierTypes);
        const newTypes = new Set(afterSource.modifierTypes);
        const targetTypes = new Set(beforeTarget.modifierTypes);
        for (const type of newTypes) if (!oldTypes.has(type)) targetTypes.add(type);
        for (const type of oldTypes) if (!newTypes.has(type)) targetTypes.delete(type);
        if (!sameModifierValue([...targetTypes].sort(), beforeTarget.modifierTypes.slice().sort())) {
            targetAfter.modifierTypes = [...targetTypes];
            targetAfter.modifierTypesConfigured = true;
        }

        for (const [key, configuredKey] of [
            ["integrityRecovery", "integrityRecoveryConfigured"],
            ["attackModifiers", "attackModifiersConfigured"],
            ["damageImmunities", "damageImmunitiesConfigured"],
            ["endOfRoundCard", "endOfRoundCardConfigured"],
            ["newResource", "newResourceConfigured"]
        ]) {
            if (sameModifierValue(beforeSource[key], afterSource[key]) || !sameModifierValue(beforeSource[key], beforeTarget[key])) continue;
            targetAfter[key] = cloneData(afterSource[key]);
            targetAfter[configuredKey] = true;
        }
    }

    return afterUpgrades;
}

function makeModifierSectionContext(system) {
    const types = getPowerModifierTypes(system);
    return {
        abilities:types.has("abilities"),
        attributes:types.has("attributes"),
        attackModifiers:types.has("attackModifiers"),
        integrityRecovery:types.has("integrityRecovery"),
        damageImmunities:types.has("damageImmunities"),
        endOfRoundCard:types.has("endOfRoundCard"),
        newResource:types.has("newResource")
    };
}

function makeAvailableModifierOptions(options, settings) {
    return options
        .filter(option => settings?.[option.fieldKey]?.enabled !== true)
        .map(option => ({value:option.fieldKey, label:option.label}));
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

function buildDamageImmunityOptions(settings) {
    return DAMAGE_TYPE_OPTIONS.map(option => {
        const typeSettings = normalizeDamageImmunities(settings)[option.value];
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
    const usedSequences = new Set([
        Number(originSequence),
        ...allUpgrades.filter((entry, entryIndex) => entryIndex !== index).map(entry => Number(entry.sequence))
    ]);

    const sequenceOptions = Array.from({length:Number(originSequence)}, (_, offset) => Number(originSequence) - 1 - offset)
        .filter(sequence => sequence >= 0 && (!usedSequences.has(sequence) || sequence === Number(upgrade.sequence)))
        .map(value => ({value, selected:Number(upgrade.sequence) === value}));
    const inheritedIntegrityRecovery = getIntegrityRecoveryForUpgrade(upgrade, allUpgrades, baseIntegrityRecovery);
    const damageImmunities = getDamageImmunitiesForUpgrade(upgrade, allUpgrades, baseDamageImmunities);
    const endOfRoundCard = getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence)).endOfRoundCard;
    const attackModifiers = getEffectiveBeyonderPowerVersion(system, Number(upgrade.sequence)).attackModifiers;
    const newResource = getNewResourceForUpgrade(upgrade, allUpgrades, system.newResource);
    const modifierTypes = [...getPowerModifierTypes(system, upgrade)];
    if (upgrade.endOfRoundCardConfigured !== true && String(endOfRoundCard ?? "").trim() && !modifierTypes.includes("endOfRoundCard")) {
        modifierTypes.push("endOfRoundCard");
    }
    const modifierSections = makeModifierSectionContext({
        abilityModifiers:upgrade.abilityModifiers,
        attributeModifiers:upgrade.attributeModifiers,
        attackModifiers,
        integrityRecovery:inheritedIntegrityRecovery,
        damageImmunities,
        newResource,
        modifierTypes,
        modifierTypesConfigured:true
    });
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
        availableAbilities:makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, abilitySettings),
        availableAttributes:makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, attributeSettings),
        attackModifiers:normalizeAttackModifiers(attackModifiers),
        integrityRecovery:inheritedIntegrityRecovery,
        damageImmunities:buildDamageImmunityOptions(damageImmunities),
        newResource:makeNewResourceContext(newResource),
        endOfRoundCard:String(endOfRoundCard ?? ""),
        spiritualityCostModifier:Math.trunc(Number(upgrade.spiritualityCostModifier) || 0),
        preMadeRolls:makePremadeRollContext(
            upgrade.preMadeRollsConfigured === true
                ? upgrade.preMadeRolls
                : getPremadeRollsForUpgrade({sequence:originSequence, preMadeRolls:baseRolls, upgrades:allUpgrades}, upgrade, allUpgrades),
            String(index)
        ),
        sequenceOptions,
        abilityGroups:buildAbilityGroups(upgrade.abilityModifiers, upgrade.abilityModifiersConfigured === true)
            .map(group => ({
                ...group,
                options:group.options.map(option => ({...option, versionKey:String(index)}))
            })),
        attributeGroups:buildAttributeGroups(upgrade.attributeModifiers, upgrade.attributeModifiersConfigured === true)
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
        form:{template:"systems/Beyond/templates/item/beyonder-power-sheet.hbs"}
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
        context.editable = this.isEditable;
        context.baseIntegrityRecovery = normalizeIntegrityRecovery(system.integrityRecovery);
        context.baseAttackModifiers = normalizeAttackModifiers(system.attackModifiers);
        context.baseNewResource = makeNewResourceContext(system.newResource);
        context.baseModifierSections = makeModifierSectionContext(system);
        context.baseAvailableModifierTypes = Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !context.baseModifierSections[type])
            .map(([value, label]) => ({value, label}));
        const baseAbilitySettings = migrateBaseSettings(system);
        const baseAttributeSettings = migrateBaseAttributeSettings(system);
        context.baseAvailableAbilities = makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, baseAbilitySettings);
        context.baseAvailableAttributes = makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, baseAttributeSettings);
        context.sequenceOptions = Array.from({length:10}, (_, index) => ({
            value:9 - index,
            selected:Number(system.sequence) === 9 - index
        }));
        context.baseAbilityGroups = buildAbilityGroups(
            system.abilityModifiers,
            system.abilityModifiersConfigured === true,
            system.relevantAbilities,
            system.rollModifier
        ).map(group => ({
            ...group,
            options:group.options.map(option => ({...option, versionKey:"base"}))
        }));
        context.baseAttributeGroups = buildAttributeGroups(
            system.attributeModifiers,
            system.attributeModifiersConfigured === true
        ).map(group => ({
            ...group,
            options:group.options.map(option => ({...option, versionKey:"base"}))
        }));
        context.baseDamageImmunities = buildDamageImmunityOptions(system.damageImmunities ?? createDefaultDamageImmunities());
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

        return context;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);

        this.element.querySelectorAll("[data-power-field]").forEach(field => {
            field.addEventListener("change", event => this._onFieldChange(event));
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
        this.element.querySelectorAll("[data-new-resource-tied-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onNewResourceTiedAction(event);
            });
        });
        this.element.querySelectorAll("[data-power-damage-immunity-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onDamageImmunityAction(event);
            });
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

    async _onNewResourceTiedAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.newResourceTiedAction;
        const version = button.dataset.powerVersion ?? "base";
        const resource = this._getNewResourceForVersion(version);
        const tiedModifiers = Array.from(resource.tiedModifiers ?? []);

        if (action === "add") {
            tiedModifiers.push(createDefaultNewResourceTiedModifier());
        } else if (action === "remove") {
            const index = Number(button.dataset.powerTiedIndex);
            if (!Number.isInteger(index) || index < 0 || index >= tiedModifiers.length) return;
            tiedModifiers.splice(index, 1);
        } else return;

        this._saveScrollPosition();
        await this._updateNewResource(version, {tiedModifiers});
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
        const modifierTypes = [...getPowerModifierTypes(originalSystem, upgrade)];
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
                    ? getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).attackModifiers
                    : normalizeAttackModifiers(originalSystem.attackModifiers);
            setVersionValue("attackModifiers", settings);
            setVersionValue("attackModifiersConfigured", true);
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
        } else if (type === "endOfRoundCard") {
            const inheritedContent = upgrade
                ? getEffectiveBeyonderPowerVersion(originalSystem, Number(upgrade.sequence)).endOfRoundCard
                : originalSystem.endOfRoundCard;
            setVersionValue("endOfRoundCard", action === "add" ? String(inheritedContent ?? "") : "");
            if (version !== "base") setVersionValue("endOfRoundCardConfigured", true);
        } else if (type === "newResource") {
            const inheritedResource = upgrade
                ? getNewResourceForUpgrade(upgrade, upgrades, originalSystem.newResource)
                : normalizeNewResource(originalSystem.newResource);
            setVersionValue("newResource", action === "add" ? inheritedResource : createDefaultNewResource());
            setVersionValue("newResourceConfigured", true);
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

        try {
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
                newResourceTiedEndOfRoundCard:"endOfRoundCard",
                newResourceTiedIntegrityRecoveryBashing:"integrityRecovery.bashing",
                newResourceTiedIntegrityRecoveryLethal:"integrityRecovery.lethal",
                newResourceTiedIntegrityRecoveryAggravated:"integrityRecovery.aggravated"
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
                        newResourceTiedAttackDescription:"description"
                    }[property];
                    if (!Object.hasOwn({attack:1, damage:1}, track) || !attackProperty || !isTiedProperty) return;
                    key = `attackModifiers.${track}.${attackProperty}`;
                }
                let value;
                if (field.type === "checkbox") value = field.checked;
                else if (field.type === "number") {
                    const raw = String(field.value ?? "").trim();
                    value = isTiedProperty && key.startsWith("integrityRecovery.") && raw === "" ? null : Number(raw);
                }
                else value = String(field.value ?? "");

                const numericLimits = {
                    minimum:[0, 100],
                    maximum:[0, 100],
                    threshold:[0, 100],
                    modifier:[-100, 100],
                    difficultyReduction:[0, 9],
                    automaticSuccesses:[0, 100],
                    "integrityRecovery.bashing":[0, 100],
                    "integrityRecovery.lethal":[0, 100],
                    "integrityRecovery.aggravated":[0, 100],
                    "attackModifiers.attack.modifier":[-100, 100],
                    "attackModifiers.damage.modifier":[-100, 100],
                    "attackModifiers.attack.difficultyReduction":[0, 9],
                    "attackModifiers.damage.difficultyReduction":[0, 9],
                    "attackModifiers.attack.automaticSuccesses":[0, 100],
                    "attackModifiers.damage.automaticSuccesses":[0, 100]
                };
                if (Object.hasOwn(numericLimits, key) && value !== null) {
                    const [minimum, maximum] = numericLimits[key];
                    if (!Number.isInteger(value) || value < minimum || value > maximum) {
                        ui.notifications.warn(`New Resource ${key} must be a whole number from ${minimum} to ${maximum}.`);
                        const oldValue = key.startsWith("integrityRecovery.")
                            ? currentTied?.integrityRecovery?.[key.split(".")[1]]
                            : key.startsWith("attackModifiers.")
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
                if (key === "abilityKey" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === value)) return;
                if (key === "attributeKey" && !BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === value)) return;

                const changes = isTiedProperty
                    ? {tiedModifiers:current.tiedModifiers.map((modifier, index) => {
                        if (index !== tiedIndex) return modifier;
                        if (key.startsWith("integrityRecovery.")) {
                            const recoveryKey = key.split(".")[1];
                            return {
                                ...modifier,
                                integrityRecovery:{...modifier.integrityRecovery, enabled:true, [recoveryKey]:value}
                            };
                        }
                        if (key.startsWith("attackModifiers.")) {
                            const attackModifiers = normalizeAttackModifiers(modifier.attackModifiers);
                            foundry.utils.setProperty(attackModifiers, key.slice("attackModifiers.".length), value);
                            return {...modifier, attackModifiers};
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
                attackModifierDescription:"description"
            }[property];
            if (attackModifierProperty) {
                const track = field.dataset.powerAttackTrack;
                if (!Object.hasOwn({attack:1, damage:1}, track)) return;
                let value;
                if (attackModifierProperty === "activeByDefault") value = field.checked;
                else if (attackModifierProperty === "description") value = String(field.value ?? "").slice(0, 200);
                else {
                    value = Number(field.value);
                    const [minimum, maximum] = attackModifierProperty === "modifier"
                        ? [-100, 100]
                        : attackModifierProperty === "difficultyReduction" ? [0, 9] : [0, 100];
                    if (!Number.isInteger(value) || value < minimum || value > maximum) {
                        ui.notifications.warn(`Attack modifier must be a whole number from ${minimum} to ${maximum}.`);
                        const upgrade = this.item.system.upgrades?.[Number(version)];
                        const settings = version === "base"
                            ? normalizeAttackModifiers(this.item.system.attackModifiers)
                            : getEffectiveBeyonderPowerVersion(this.item.system, Number(upgrade?.sequence)).attackModifiers;
                        field.value = String(settings[track][attackModifierProperty] ?? 0);
                        return;
                    }
                }
                await this._updateAttackModifier(version, track, attackModifierProperty, value);
                return;
            }

            if (property === "abilityEnabled" || property === "abilityModifier" || property === "abilityDifficultyReduction" || property === "abilityAutomaticSuccesses" || property === "abilityActiveByDefault" || property === "abilityDescription" ||
                property === "attributeEnabled" || property === "attributeModifier" || property === "attributeDifficultyReduction" || property === "attributeAutomaticSuccesses" || property === "attributeDoubleDice" || property === "attributeActiveByDefault" || property === "attributeDescription") {
                await this._updatePowerSetting({
                    version,
                    settingKey,
                    property,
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

            if (["damageImmunityEffect", "damageImmunityAmount", "damageImmunityChangeTo", "damageImmunityDescription"].includes(property)) {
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

            await this.item.update({[`system.${property}`]:value});
        } catch (error) {
            console.error("Beyond | Could not update Beyonder Power", error);
            ui.notifications.error("Could not save Beyonder Power changes.");
        }
    }

    async _updatePowerSetting({version, settingKey, property, value}) {
        const isAttribute = property.startsWith("attribute");
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!settingKey || !options.some(option => option.fieldKey === settingKey)) return;

        if (property.endsWith("Modifier") && (!Number.isInteger(value) || value < -100 || value > 100)) {
            ui.notifications.warn("Power modifiers must be whole numbers between -100 and 100.");
            return;
        }
        if (property.endsWith("DifficultyReduction") && (!Number.isInteger(value) || value < 0 || value > 9)) {
            ui.notifications.warn("Difficulty reduction must be a whole number from 0 to 9.");
            return;
        }
        if (property.endsWith("AutomaticSuccesses") && (!Number.isInteger(value) || value < 0 || value > 100)) {
            ui.notifications.warn("Automatic successes must be a whole number from 0 to 100.");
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
            settings[settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
            if (property.endsWith("Enabled")) settings[settingKey].enabled = value;
            else if (property.endsWith("ActiveByDefault")) settings[settingKey].activeByDefault = value;
            else if (property.endsWith("Modifier")) settings[settingKey].modifier = value;
            else if (property.endsWith("DifficultyReduction")) settings[settingKey].difficultyReduction = value;
            else if (property.endsWith("AutomaticSuccesses")) settings[settingKey].automaticSuccesses = value;
            else if (property.endsWith("DoubleDice")) settings[settingKey].doubleDice = value;
            else settings[settingKey].description = String(value ?? "").slice(0, 200);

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
        upgrade[settingsKey][settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
        if (property.endsWith("Enabled")) upgrade[settingsKey][settingKey].enabled = value;
        else if (property.endsWith("ActiveByDefault")) upgrade[settingsKey][settingKey].activeByDefault = value;
        else if (property.endsWith("Modifier")) upgrade[settingsKey][settingKey].modifier = value;
        else if (property.endsWith("DifficultyReduction")) upgrade[settingsKey][settingKey].difficultyReduction = value;
        else if (property.endsWith("AutomaticSuccesses")) upgrade[settingsKey][settingKey].automaticSuccesses = value;
        else if (property.endsWith("DoubleDice")) upgrade[settingsKey][settingKey].doubleDice = value;
        else upgrade[settingsKey][settingKey].description = String(value ?? "").slice(0, 200);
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

    async _updateIntegrityRecovery(version, property, value) {
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeIntegrityRecovery(originalSystem.integrityRecovery);
            settings[property] = value;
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
        upgrade.integrityRecovery[property] = value;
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

    async _updateAttackModifier(version, track, property, value) {
        if (!Object.hasOwn({attack:1, damage:1}, track) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, property)) return;
        if (version === "base") {
            const originalSystem = this.item.system;
            const settings = normalizeAttackModifiers(originalSystem.attackModifiers);
            settings[track][property] = value;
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
        settings[track][property] = value;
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
        const settings = tiedIndex !== null
            ? this._getNewResourceForVersion(version).tiedModifiers[tiedIndex]?.damageImmunities
            : (version === "base"
                ? normalizeDamageImmunities(this.item.system.damageImmunities)
                : getDamageImmunitiesForUpgrade(
                    this.item.system.upgrades?.[Number(version)],
                    this.item.system.upgrades ?? [],
                    this.item.system.damageImmunities
                ));
        if (!settings) return;
        const normalizedSettings = normalizeDamageImmunities(settings);
        const rules = normalizedSettings[damageType].rules;
        if (action === "add") {
            rules.push({effect:"reduce", amount:1, changeTo:"bashing", description:""});
        } else if (action === "remove" && Number.isInteger(ruleIndex) && rules[ruleIndex]) {
            rules.splice(ruleIndex, 1);
        } else return;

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
            difficulty:6,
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
            value = Number(value);
            if (!Number.isInteger(value) || value < 3 || value > 10) {
                ui.notifications.warn("Premade roll difficulty must be a whole number from 3 to 10.");
                field.value = String(roll.difficulty ?? 6);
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

        const previousUpgrade = upgrades
            .filter(upgrade => Number(upgrade.sequence) > sequence)
            .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
        const inheritedModifierTypes = [...getPowerModifierTypes(system, previousUpgrade)];
        const inheritedEndOfRoundCard = getEffectiveBeyonderPowerVersion(system, sequence).endOfRoundCard;
        const inheritedNewResource = getEffectiveBeyonderPowerVersion(system, sequence).newResource;
        if (String(inheritedEndOfRoundCard ?? "").trim() && !inheritedModifierTypes.includes("endOfRoundCard")) {
            inheritedModifierTypes.push("endOfRoundCard");
        }

        const inheritedAbilitySettings = previousUpgrade
            ? cloneData(previousUpgrade.abilityModifiers)
            : migrateBaseSettings(system);
        const inheritedAttributeSettings = previousUpgrade
            ? cloneData(previousUpgrade.attributeModifiers ?? createDefaultAttributeModifiers())
            : migrateBaseAttributeSettings(system);
        const inheritedRollVersion = upgrades
            .filter(upgrade => Number(upgrade.sequence) > sequence && upgrade.preMadeRollsConfigured === true)
            .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
        const inheritedPremadeRolls = cloneData(inheritedRollVersion?.preMadeRolls ?? system.preMadeRolls ?? []);
        const inheritedIntegrityVersion = upgrades
            .filter(upgrade => Number(upgrade.sequence) > sequence && upgrade.integrityRecoveryConfigured === true)
            .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
        const inheritedIntegrityRecovery = inheritedIntegrityVersion
            ? normalizeIntegrityRecovery(inheritedIntegrityVersion.integrityRecovery)
            : normalizeIntegrityRecovery(system.integrityRecovery);
        const inheritedDamageImmunityVersion = upgrades
            .filter(upgrade => Number(upgrade.sequence) > sequence && upgrade.damageImmunitiesConfigured === true)
            .sort((a, b) => Number(a.sequence) - Number(b.sequence))[0];
        const inheritedDamageImmunities = cloneData(inheritedDamageImmunityVersion?.damageImmunities ?? system.damageImmunities ?? createDefaultDamageImmunities());
        const inheritedAttackModifiers = getEffectiveBeyonderPowerVersion(system, sequence).attackModifiers;
        upgrades.push({
            sequence,
            description:"",
            spiritualityCostModifier:Math.trunc(Number(previousUpgrade?.spiritualityCostModifier) || 0),
            preMadeRolls:inheritedPremadeRolls,
            preMadeRollsConfigured:true,
            abilityModifiers:inheritedAbilitySettings,
            abilityModifiersConfigured:true,
            attributeModifiers:inheritedAttributeSettings,
            attributeModifiersConfigured:true,
            modifierTypes:inheritedModifierTypes,
            modifierTypesConfigured:true,
            attackModifiers:inheritedAttackModifiers,
            attackModifiersConfigured:true,
            integrityRecovery:inheritedIntegrityRecovery,
            integrityRecoveryConfigured:true,
            damageImmunities:inheritedDamageImmunities,
            damageImmunitiesConfigured:true,
            endOfRoundCard:String(inheritedEndOfRoundCard ?? ""),
            endOfRoundCardConfigured:false,
            newResource:inheritedNewResource,
            newResourceConfigured:false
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
