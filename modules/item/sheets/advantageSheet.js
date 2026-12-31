import {
    ADVANTAGE_POLARITIES,
    getAdvantageIcon
} from "../../models/advantage.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    ATTRIBUTE_CAP_TARGET_OPTIONS,
    changeAttributeCapIncreases,
    isValidAttributeModifierTarget,
    BEYONDER_MODIFIER_TYPES,
    NEW_RESOURCE_TIED_MODIFIER_TYPES,
    DAMAGE_TYPE_OPTIONS,
    DAMAGE_IMMUNITY_EFFECTS,
    createDefaultAbilityModifiers,
    createDefaultAttributeModifiers,
    createDefaultDamageImmunities,
    createDefaultDamageLevelConversions,
    createDefaultAttackModifiers,
    createDefaultAttackModifierVariation,
    createDefaultUnspecifiedRollModifier,
    createDefaultRollModifierSettings,
    createDefaultTargetedRollModifierSettings,
    createDefaultDamagePenaltyReduction,
    createDefaultMovementSpeedIncrease,
    createDefaultSanityPenaltyReduction,
    createDefaultOnTheBrinkModifier,
    createDefaultTiedItem,
    createDefaultIntegrityRecoveryEntry,
    createDefaultNewResource,
    createDefaultAdditionalResource,
    createDefaultNewResourceTiedModifier,
    createDefaultPowerToggle,
    normalizePowerToggles,
    normalizeAttackModifiers,
    normalizeUnspecifiedRollModifier,
    normalizeRollModifierSettings,
    normalizeTargetedRollModifierSettings,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    normalizeDamagePenaltyReduction,
    normalizeMovementSpeedIncrease,
    normalizeTiedItem,
    normalizeSanityPenaltyReduction,
    normalizeOnTheBrinkModifier,
    normalizeDamageImmunities,
    normalizeDamageLevelConversions,
    normalizeAbilityCategoryChanges,
    normalizeIgnoreConditions,
    normalizeAttributeCapIncreases,
    normalizeIntegrityRecovery,
    normalizeNewResource
} from "../../models/beyonderPower.js";
import {captureSheetViewState, preserveSheetViewState} from "../../sheets/sheetViewState.js";
import {
    ABILITY_GROUPS,
    ATTRIBUTE_GROUPS,
    buildModifierGroups as buildGroups,
    makeModifierSectionContext as buildModifierSectionContext,
    makeAvailableModifierOptions as makeAvailableOptions,
    buildDamageImmunityOptions,
    changeDamageImmunityRules,
    buildDamageLevelConversionOptions,
    changeDamageLevelConversionEntries,
    buildAbilityCategoryChangeOptions,
    changeAbilityCategoryEntries,
    buildIgnoreConditionOptions,
    changeIgnoreConditionEntries,
    setIgnoreConditionLevel,
    makeAttackModifierTrackContext,
    makeNewResourceContext,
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

export function getModifierTypes(system) {
    const types = new Set(Array.from(system?.modifierTypes ?? []));
    for (const [type, property] of [
        ["lossOfControlRoll", "lossOfControlRollModifier"],
        ["stabilityRoll", "stabilityRollModifier"],
        ["determinationRoll", "determinationRollModifier"],
        ["sequenceRoll", "sequenceRollModifier"],
        ["ritualisticMagicRoll", "ritualisticMagicRollModifier"],
        ["divinationRoll", "divinationRollModifier"]
    ]) {
        const setting = normalizeSpecialRollSettings(property, system?.[property]);
        if (setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.activeByDefault || setting.description ||
            setting.variations.some(variation => variation.modifier || variation.difficultyReduction || variation.automaticSuccesses || variation.activeByDefault || variation.description)) types.add(type);
    }
    if (Number(system?.digestionTargetReduction) > 0) {
        types.add("reduceDigestionTarget");
    }
    if (system?.modifierTypesConfigured === true) {
        if (system?.tiedItemConfigured === true || String(system?.tiedItem?.name ?? "").trim()) types.add("tiedItem");
        const unspecifiedRoll = normalizeUnspecifiedRollModifier(system?.unspecifiedRoll);
        if (unspecifiedRoll.modifier || unspecifiedRoll.difficultyReduction || unspecifiedRoll.automaticSuccesses || unspecifiedRoll.description ||
            unspecifiedRoll.additionalRules.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses || rule.description)) types.add("unspecifiedRoll");
        if (normalizeIgnoreConditions(system?.ignoreConditions).length) types.add("ignoreConditions");
        if (normalizeAttributeCapIncreases(system?.attributeCapIncreases).length) types.add("increaseAttributeCap");
        const brinkModifier = normalizeOnTheBrinkModifier(system?.onTheBrinkModifier);
        if (brinkModifier.extraDice || brinkModifier.difficultyReduction || brinkModifier.automaticSuccesses) types.add("onTheBrink");
        const movementSpeedIncrease = normalizeMovementSpeedIncrease(system?.movementSpeedIncrease);
        if (movementSpeedIncrease.flat > 0 || movementSpeedIncrease.percent > 0) types.add("movementSpeedIncrease");
        if (String(system?.newResource?.name ?? "").trim() || (system?.newResource?.additionalResources ?? []).some(resource => String(resource?.name ?? "").trim())) types.add("newResource");
        if (normalizePowerToggles(system?.toggles).length) types.add("toggle");
        return types;
    }
    if (Object.values(system?.abilityModifiers ?? {}).some(setting => setting?.enabled === true)) types.add("abilities");
    if (Object.values(system?.attributeModifiers ?? {}).some(setting => setting?.enabled === true)) types.add("attributes");
    const unspecifiedRoll = normalizeUnspecifiedRollModifier(system?.unspecifiedRoll);
    if (system?.unspecifiedRollConfigured === true || unspecifiedRoll.modifier || unspecifiedRoll.difficultyReduction || unspecifiedRoll.automaticSuccesses || unspecifiedRoll.description ||
        unspecifiedRoll.additionalRules.some(rule => rule.modifier || rule.difficultyReduction || rule.automaticSuccesses || rule.description)) types.add("unspecifiedRoll");
    const attackModifiers = normalizeAttackModifiers(system?.attackModifiers);
    if (system?.attackModifiersConfigured === true || Object.values(attackModifiers).some(setting =>
        setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.description ||
        setting.variations.some(variation => variation.modifier || variation.difficultyReduction || variation.automaticSuccesses || variation.description)
    )) types.add("attackModifiers");
    if (system?.integrityRecovery?.enabled === true) types.add("integrityRecovery");
    const damagePenaltyReduction = normalizeDamagePenaltyReduction(system?.damagePenaltyReduction);
    if (system?.damagePenaltyReductionConfigured === true || damagePenaltyReduction.amount > 0 || damagePenaltyReduction.description) types.add("reduceDamagePenalty");
    const movementSpeedIncrease = normalizeMovementSpeedIncrease(system?.movementSpeedIncrease);
    if (movementSpeedIncrease.flat > 0 || movementSpeedIncrease.percent > 0) types.add("movementSpeedIncrease");
    if (Number(system?.mentalDamageBuffer) > 0) types.add("mentalDamageBuffer");
    const immunities = normalizeDamageImmunities(system?.damageImmunities);
    if (Object.values(immunities).some(entry => entry.rules.length > 0)) types.add("damageImmunities");
    if (Object.values(normalizeDamageLevelConversions(system?.damageLevelConversions)).some(rules => rules.length)) types.add("damageLevelConversion");
    if (normalizeAbilityCategoryChanges(system?.abilityCategoryChanges).length) types.add("changeAbilityCategory");
    if (normalizeIgnoreConditions(system?.ignoreConditions).length) types.add("ignoreConditions");
    if (normalizeAttributeCapIncreases(system?.attributeCapIncreases).length) types.add("increaseAttributeCap");
    if (String(system?.endOfRoundCard ?? "").trim()) types.add("endOfRoundCard");
    const brinkModifier = normalizeOnTheBrinkModifier(system?.onTheBrinkModifier);
    if (brinkModifier.extraDice || brinkModifier.difficultyReduction || brinkModifier.automaticSuccesses) types.add("onTheBrink");
    if (system?.tiedItemConfigured === true || String(system?.tiedItem?.name ?? "").trim()) types.add("tiedItem");
    if (String(system?.newResource?.name ?? "").trim() || (system?.newResource?.additionalResources ?? []).some(resource => String(resource?.name ?? "").trim())) types.add("newResource");
    if (normalizePowerToggles(system?.toggles).length) types.add("toggle");
    return types;
}

export class AdvantageSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes:["beyond", "advantage-item-sheet"],
        position:{width:820, height:800},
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
        form:{template:"systems/Beyond/templates/item/advantage/sheet.hbs"}
    };

    get title() {
        return this.item.name || (this.item.type === "Transgression" ? "Transgression" : this.item.type === "Derangement" ? "Derangement" : "Advantage / Disadvantage");
    }

    _saveScrollPosition() {
        captureSheetViewState(this);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const system = this.item.system;

        context.item = this.item;
        context.system = system;
        context.isModifierMark = ["Transgression", "Derangement"].includes(this.item.type);
        context.integrityRecovery = makeIntegrityRecoveryContext(system.integrityRecovery);
        context.attackModifiers = makeAttackModifierTrackContext(normalizeAttackModifiers(system.attackModifiers));
        context.unspecifiedRoll = normalizeUnspecifiedRollModifier(system.unspecifiedRoll);
        context.lossOfControlRollModifier = normalizeRollModifierSettings(system.lossOfControlRollModifier);
        context.stabilityRollModifier = normalizeRollModifierSettings(system.stabilityRollModifier);
        context.determinationRollModifier = normalizeRollModifierSettings(system.determinationRollModifier);
        context.sequenceRollModifier = normalizeRollModifierSettings(system.sequenceRollModifier);
        context.ritualisticMagicRollModifier = normalizeTargetedRollModifierSettings(system.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS);
        context.divinationRollModifier = normalizeTargetedRollModifierSettings(system.divinationRollModifier, DIVINATION_ROLL_TARGETS);
        context.ritualisticMagicTargetOptions = Object.entries(RITUALISTIC_MAGIC_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:context.ritualisticMagicRollModifier.target === value}));
        context.divinationTargetOptions = Object.entries(DIVINATION_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:context.divinationRollModifier.target === value}));
        context.damagePenaltyReduction = normalizeDamagePenaltyReduction(system.damagePenaltyReduction);
        context.movementSpeedIncrease = normalizeMovementSpeedIncrease(system.movementSpeedIncrease);
        context.tiedItem = makeTiedItemContext(system.tiedItem);
        context.mentalDamageBuffer = Math.max(0, Math.min(100, Math.trunc(Number(system.mentalDamageBuffer) || 0)));
        context.sanityPenaltyReduction = normalizeSanityPenaltyReduction(system.sanityPenaltyReduction);
        context.onTheBrinkModifier = normalizeOnTheBrinkModifier(system.onTheBrinkModifier);
        context.newResource = makeNewResourceContext(system.newResource);
        context.toggles = makePowerToggleContext(system.toggles, []);
        context.editable = this.isEditable;
        context.polarityOptions = Object.entries(ADVANTAGE_POLARITIES).map(([value, label]) => ({
            value,
            label,
            selected:system.polarity === value
        }));
        context.abilityGroups = buildGroups(
            ABILITY_GROUPS,
            BEYONDER_POWER_ABILITY_OPTIONS,
            system.abilityModifiers,
            {allLabel:"All Abilities"}
        );
        context.attributeGroups = buildGroups(
            ATTRIBUTE_GROUPS,
            BEYONDER_POWER_ATTRIBUTE_OPTIONS,
            system.attributeModifiers,
            {allLabel:"All Attributes"}
        );
        context.modifierSections = buildModifierSectionContext(getModifierTypes(system));
        context.availableModifierTypes = Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !context.modifierSections[type])
            .map(([value, label]) => ({value, label}));
        context.availableAbilities = makeAvailableOptions(BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers, "All Abilities");
        context.availableAttributes = makeAvailableOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers, "All Attributes", ATTRIBUTE_GROUPS);
        context.damageImmunities = buildDamageImmunityOptions(system.damageImmunities);
        context.damageLevelConversions = buildDamageLevelConversionOptions(system.damageLevelConversions);
        const abilityCategoryContext = buildAbilityCategoryChangeOptions(system.abilityCategoryChanges);
        context.abilityCategoryChanges = abilityCategoryContext.selected;
        context.availableAbilityCategoryChanges = abilityCategoryContext.available;
        const ignoreConditionContext = buildIgnoreConditionOptions(system.ignoreConditions);
        context.ignoreConditions = ignoreConditionContext.selected;
        context.availableIgnoreConditions = ignoreConditionContext.available;
        context.attributeCapIncreases = makeAttributeCapIncreaseContext(system.attributeCapIncreases);
        context.attributeCapTargetOptions = ATTRIBUTE_CAP_TARGET_OPTIONS;

        return context;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);
        bindModifierTypeSearch(this.element);

        this.element.querySelectorAll("[data-advantage-field]").forEach(field => {
            field.addEventListener("change", event => void this._onFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-modifier]").forEach(field => {
            field.addEventListener("change", event => void this._onModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-modifier-variation-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onModifierVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-attack-modifier]").forEach(field => {
            field.addEventListener("change", event => void this._onAttackModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-attack-variation-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAttackVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-unspecified-roll]").forEach(field => {
            field.addEventListener("change", event => void this._onUnspecifiedRollModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-unspecified-roll-rule]").forEach(field => {
            field.addEventListener("change", event => void this._onUnspecifiedRollRuleFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-unspecified-roll-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onUnspecifiedRollRuleAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-special-roll]").forEach(field => {
            field.addEventListener("change", event => void this._onSpecialRollModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-special-roll-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onSpecialRollVariationAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-damage-penalty-reduction]").forEach(field => {
            field.addEventListener("change", event => void this._onDamagePenaltyReductionChange(event));
        });
        this.element.querySelectorAll("[data-advantage-movement-speed-increase]").forEach(field => {
            field.addEventListener("change", event => void this._onMovementSpeedIncreaseChange(event));
        });
        this.element.querySelectorAll("[data-advantage-tied-item-field]").forEach(field => {
            field.addEventListener("change", event => void this._onTiedItemFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-tied-item-configure]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onTiedItemConfigure(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-mental-damage-buffer]").forEach(field => {
            field.addEventListener("change", event => void this._onMentalDamageBufferChange(event));
        });
        this.element.querySelectorAll("[data-advantage-sanity-penalty-reduction]").forEach(field => {
            field.addEventListener("change", event => void this._onSanityPenaltyReductionChange(event));
        });
        this.element.querySelectorAll("[data-advantage-digestion-target-reduction]").forEach(field => {
            field.addEventListener("change", event => void this._onDigestionTargetReductionChange(event));
        });
        this.element.querySelectorAll("[data-advantage-on-the-brink]").forEach(field => {
            field.addEventListener("change", event => void this._onOnTheBrinkModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-new-resource-field]").forEach(field => {
            field.addEventListener("change", event => void this._onNewResourceFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-additional-resource-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAdditionalResourceAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-additional-resource-field]").forEach(field => {
            field.addEventListener("change", event => void this._onAdditionalResourceFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-integrity-recovery-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onIntegrityRecoveryAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-integrity-recovery-entry-field]").forEach(field => {
            field.addEventListener("change", event => void this._onIntegrityRecoveryEntryChange(event));
        });
        this.element.querySelectorAll("[data-advantage-new-resource-tied-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onNewResourceTiedAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-toggle-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onToggleAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-toggle-field], [data-advantage-toggle-tied-field]").forEach(field => {
            field.addEventListener("change", event => void this._onToggleFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-add-modifier-target]").forEach(field => {
            field.addEventListener("change", event => void this._onModifierTargetChange(event));
        });
        this.element.querySelectorAll("[data-advantage-modifier-section-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onModifierSectionAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-immunity]").forEach(field => {
            field.addEventListener("change", event => void this._onDamageImmunityChange(event));
        });
        this.element.querySelectorAll("[data-advantage-damage-immunity-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onDamageImmunityAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-ability-category-action]").forEach(button => button.addEventListener("click", event => {
            event.preventDefault(); event.stopPropagation(); void this._onAbilityCategoryChangeAction(event);
        }));
        this.element.querySelectorAll("[data-advantage-ability-category-field]").forEach(field => field.addEventListener("change", event => void this._onAbilityCategoryChangeField(event)));
        this.element.querySelectorAll("[data-advantage-damage-conversion-action]").forEach(button => button.addEventListener("click", event => {
            event.preventDefault(); event.stopPropagation(); void this._onDamageLevelConversionAction(event);
        }));
        this.element.querySelectorAll("[data-advantage-damage-conversion-field]").forEach(field => field.addEventListener("change", event => void this._onDamageLevelConversionField(event)));
        this.element.querySelectorAll("[data-advantage-ignore-condition-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onIgnoreConditionAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-ignore-condition-levels]").forEach(field => {
            field.addEventListener("change", event => void this._onIgnoreConditionLevelChange(event));
        });
        this.element.querySelectorAll("[data-advantage-attribute-cap-action]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAttributeCapIncreaseAction(event);
            });
        });
        this.element.querySelectorAll("[data-advantage-attribute-cap-field]").forEach(field => {
            field.addEventListener("change", event => void this._onAttributeCapIncreaseFieldChange(event));
        });
        this.form?.addEventListener("submit", event => event.preventDefault());
    }

    async _onFieldChange(event) {
        if (!this.isEditable) return;

        const field = event.currentTarget;
        const property = field.dataset.advantageField;
        this._saveScrollPosition();

        try {
            if (property === "name") {
                await this.item.update({name:String(field.value ?? "").slice(0, 100)});
                return;
            }

            if (property === "polarity") {
                if (!Object.hasOwn(ADVANTAGE_POLARITIES, field.value)) return;
                const points = Math.abs(Math.trunc(Number(this.item.system.points) || 0));
                await this.item.update({
                    "system.polarity":field.value,
                    "system.points":field.value === "disadvantage" ? -points : points,
                    img:getAdvantageIcon(field.value)
                });
                return;
            }

            if (property === "points") {
                const points = Number(field.value);
                if (!Number.isSafeInteger(points)) {
                    ui.notifications.warn("Points must be a whole number.");
                    field.value = String(this.item.system.points ?? 0);
                    return;
                }
                const amount = Math.abs(points);
                const signedPoints = this.item.system.polarity === "disadvantage" ? -amount : amount;
                await this.item.update({"system.points":signedPoints});
                return;
            }

            if (property === "integrityRecoveryEnabled") {
                const integrityRecovery = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
                integrityRecovery.enabled = field.checked;
                integrityRecovery.levels = null;
                await this.item.update({"system.integrityRecovery":integrityRecovery});
                return;
            }

            const recoveryProperty = {
                integrityRecoveryBashing:"bashing",
                integrityRecoveryLethal:"lethal",
                integrityRecoveryAggravated:"aggravated"
            }[property];
            if (recoveryProperty) {
                const raw = String(field.value ?? "").trim();
                const amount = raw === "" ? null : Number(raw);
                if (amount !== null && (!Number.isInteger(amount) || amount < 0 || amount > 100)) {
                    ui.notifications.warn("Integrity recovery must be blank or a whole number from 0 to 100.");
                    field.value = String(normalizeIntegrityRecovery(this.item.system.integrityRecovery)[recoveryProperty] ?? "");
                    return;
                }
                const integrityRecovery = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
                integrityRecovery[recoveryProperty] = amount;
                integrityRecovery.levels = null;
                await this.item.update({"system.integrityRecovery":integrityRecovery});
                return;
            }

            if (property === "endOfRoundCard") {
                await this.item.update({"system.endOfRoundCard":String(field.value ?? "").slice(0, 2000)});
                return;
            }

            if (property === "description") {
                await this.item.update({"system.description":String(field.value ?? "").slice(0, 2000)});
            }
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage", error);
            ui.notifications.error("Could not save this Advantage / Disadvantage.");
        }
    }

    async _onModifierChange(event) {
        if (!this.isEditable) return;

        const field = event.currentTarget;
        const property = field.dataset.advantageModifier;
        const settingKey = field.dataset.advantageKey;
        const variationIndex = field.dataset.advantageModifierVariationIndex === undefined
            ? null
            : Number(field.dataset.advantageModifierVariationIndex);
        const isAttribute = property.startsWith("attribute");
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (isAttribute ? !isValidAttributeModifierTarget(settingKey) : settingKey !== "all" && !options.some(option => option.fieldKey === settingKey)) return;

        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const configuredKey = isAttribute ? "attributeModifiersConfigured" : "abilityModifiersConfigured";
        const defaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        const settings = cloneData(this.item.system[settingsKey] ?? defaults());
        settings[settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:"", variations:[]};
        settings[settingKey].variations ??= [];
        const target = variationIndex === null ? settings[settingKey] : settings[settingKey].variations[variationIndex];
        if (!target || (variationIndex !== null && (!Number.isInteger(variationIndex) || variationIndex < 0))) return;
        const modifierType = isAttribute ? "attributes" : "abilities";

        let value;
        if (property.endsWith("Enabled")) {
            value = field.checked;
            target.enabled = value;
        } else if (property.endsWith("ActiveByDefault")) {
            value = field.checked;
            target.activeByDefault = value;
        } else if (property.endsWith("Modifier")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < -100 || value > 100) {
                ui.notifications.warn("Roll modifiers must be whole numbers between -100 and 100.");
                field.value = String(target.modifier ?? 0);
                return;
            }
            target.modifier = value;
        } else if (property.endsWith("DifficultyReduction")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < -9 || value > 9) {
                ui.notifications.warn("Difficulty reduction must be a whole number from -9 to 9.");
                field.value = String(target.difficultyReduction ?? 0);
                return;
            }
            target.difficultyReduction = value;
        } else if (property.endsWith("AutomaticSuccesses")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < -100 || value > 100) {
                ui.notifications.warn("Automatic successes must be whole numbers from -100 to 100.");
                field.value = String(target.automaticSuccesses ?? 0);
                return;
            }
            target.automaticSuccesses = value;
        } else if (property.endsWith("DoubleDice")) {
            value = field.checked;
            target.doubleDice = value;
        } else if (property.endsWith("Description")) {
            target.description = String(field.value ?? "").slice(0, 200);
        } else {
            return;
        }

        this._saveScrollPosition();
        try {
            await this.item.update({
                [`system.${settingsKey}`]:settings,
                [`system.${configuredKey}`]:true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), modifierType])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage modifier", error);
            ui.notifications.error("Could not save this roll modifier.");
        }
    }

    async _onModifierVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const kind = button.dataset.advantageModifierVariationKind;
        const settingKey = button.dataset.advantageKey;
        const action = button.dataset.advantageModifierVariationAction;
        const index = Number(button.dataset.advantageModifierVariationIndex);
        const isAttribute = kind === "attribute";
        if (!isAttribute && kind !== "ability") return;
        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const defaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        const settings = cloneData(this.item.system[settingsKey] ?? defaults());
        const setting = settings[settingKey];
        if (!setting) return;
        setting.variations ??= [];
        if (action === "add") setting.variations.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, activeByDefault:false, description:""});
        else if (action === "remove" && Number.isInteger(index) && setting.variations[index]) setting.variations.splice(index, 1);
        else return;
        this._saveScrollPosition();
        await this.item.update({
            [`system.${settingsKey}`]:settings,
            [`system.${settingsKey}Configured`]:true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), isAttribute ? "attributes" : "abilities"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onModifierTargetChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const type = field.dataset.advantageAddModifierTarget;
        const settingKey = String(field.value ?? "");
        if (!settingKey) return;
        field.value = "";
        const isAttribute = type === "attribute";
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (isAttribute ? !isValidAttributeModifierTarget(settingKey) : settingKey !== "all" && !options.some(option => option.fieldKey === settingKey)) return;
        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const configuredKey = isAttribute ? "attributeModifiersConfigured" : "abilityModifiersConfigured";
        const defaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        const settings = cloneData(this.item.system[settingsKey] ?? defaults());
        settings[settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
        settings[settingKey].enabled = true;
        this._saveScrollPosition();
        try {
            await this.item.update({
                [`system.${settingsKey}`]:settings,
                [`system.${configuredKey}`]:true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), isAttribute ? "attributes" : "abilities"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not add Advantage / Disadvantage roll modifier", error);
            ui.notifications.error("Could not add this roll modifier.");
        }
    }

    async _onIntegrityRecoveryAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageIntegrityRecoveryAction;
        const settings = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
        if (action === "add") settings.entries.push(createDefaultIntegrityRecoveryEntry());
        else if (action === "remove") {
            const index = Number(button.dataset.advantageIntegrityRecoveryIndex);
            if (!Number.isInteger(index) || !settings.entries[index]) return;
            settings.entries.splice(index, 1);
        } else return;
        settings.enabled = settings.entries.length > 0;
        settings.levels = null;
        this._saveScrollPosition();
        await this.item.update({"system.integrityRecovery":settings, "system.integrityRecoveryConfigured":true});
    }

    async _onIntegrityRecoveryEntryChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const index = Number(field.dataset.advantageIntegrityRecoveryIndex);
        const property = field.dataset.advantageIntegrityRecoveryEntryField;
        if (!Number.isInteger(index) || index < 0 || !Object.hasOwn({bashing:1, lethal:1, aggravated:1, target:1, rollIndex:1}, property)) return;
        const settings = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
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
        settings.levels = null;
        this._saveScrollPosition();
        await this.item.update({"system.integrityRecovery":settings, "system.integrityRecoveryConfigured":true});
    }

    async _onModifierSectionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageModifierSectionAction;
        const type = button.dataset.advantageModifierType;
        if (!Object.hasOwn(BEYONDER_MODIFIER_TYPES, type) || !["add", "remove"].includes(action)) return;
        if (action === "add") {
            const modifierSection = button.closest(".modifier-builder-shell")?.querySelector(".beyonder-power-modifiers");
            if (modifierSection) modifierSection.open = true;
        }
        this._saveScrollPosition();

        const modifierTypes = [...getModifierTypes(this.item.system)];
        const typeIndex = modifierTypes.indexOf(type);
        if (action === "add" && typeIndex < 0) modifierTypes.push(type);
        if (action === "remove" && typeIndex >= 0) modifierTypes.splice(typeIndex, 1);
        const update = {
            "system.modifierTypes":modifierTypes,
            "system.modifierTypesConfigured":true
        };

        if (type === "abilities" && action === "remove") {
            const settings = cloneData(this.item.system.abilityModifiers ?? createDefaultAbilityModifiers());
            for (const setting of Object.values(settings)) setting.enabled = false;
            update["system.abilityModifiers"] = settings;
            update["system.abilityModifiersConfigured"] = true;
        } else if (type === "attributes" && action === "remove") {
            const settings = cloneData(this.item.system.attributeModifiers ?? createDefaultAttributeModifiers());
            for (const setting of Object.values(settings)) setting.enabled = false;
            update["system.attributeModifiers"] = settings;
            update["system.attributeModifiersConfigured"] = true;
        } else if (type === "attackModifiers") {
            update["system.attackModifiers"] = action === "remove"
                ? createDefaultAttackModifiers()
                : normalizeAttackModifiers(this.item.system.attackModifiers);
            update["system.attackModifiersConfigured"] = true;
        } else if (type === "unspecifiedRoll") {
            update["system.unspecifiedRoll"] = action === "remove"
                ? createDefaultUnspecifiedRollModifier()
                : normalizeUnspecifiedRollModifier(this.item.system.unspecifiedRoll);
            update["system.unspecifiedRollConfigured"] = true;
        } else if (Object.hasOwn({lossOfControlRoll:1, stabilityRoll:1, determinationRoll:1, sequenceRoll:1, ritualisticMagicRoll:1, divinationRoll:1}, type)) {
            const property = `${type}Modifier`;
            update[`system.${property}`] = action === "remove"
                ? createDefaultSpecialRollSettings(property)
                : normalizeSpecialRollSettings(property, this.item.system[property]);
        } else if (type === "reduceDamagePenalty") {
            update["system.damagePenaltyReduction"] = action === "remove"
                ? createDefaultDamagePenaltyReduction()
                : normalizeDamagePenaltyReduction(this.item.system.damagePenaltyReduction);
            update["system.damagePenaltyReductionConfigured"] = true;
        } else if (type === "movementSpeedIncrease") {
            update["system.movementSpeedIncrease"] = action === "remove"
                ? createDefaultMovementSpeedIncrease()
                : normalizeMovementSpeedIncrease(this.item.system.movementSpeedIncrease);
            update["system.movementSpeedIncreaseConfigured"] = true;
        } else if (type === "tiedItem") {
            update["system.tiedItem"] = action === "remove"
                ? createDefaultTiedItem()
                : normalizeTiedItem(this.item.system.tiedItem);
            update["system.tiedItemConfigured"] = action !== "remove";
        } else if (type === "mentalDamageBuffer") {
            update["system.mentalDamageBuffer"] = action === "remove"
                ? 0
                : Math.max(1, Math.min(100, Math.trunc(Number(this.item.system.mentalDamageBuffer) || 0)));
            update["system.mentalDamageBufferConfigured"] = true;
        } else if (type === "reduceSanityPenalty") {
            update["system.sanityPenaltyReduction"] = action === "remove"
                ? createDefaultSanityPenaltyReduction()
                : normalizeSanityPenaltyReduction(this.item.system.sanityPenaltyReduction);
            update["system.sanityPenaltyReductionConfigured"] = true;
        } else if (type === "reduceDigestionTarget") {
            update["system.digestionTargetReduction"] = action === "remove"
                ? 0
                : Math.max(0, Math.trunc(Number(this.item.system.digestionTargetReduction) || 0));
            update["system.digestionTargetReductionConfigured"] = true;
        } else if (type === "integrityRecovery") {
            const integrityRecovery = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
            integrityRecovery.enabled = action === "add";
            integrityRecovery.levels = null;
            update["system.integrityRecovery"] = integrityRecovery;
            update["system.integrityRecoveryConfigured"] = true;
        } else if (type === "damageImmunities") {
            if (action === "remove") update["system.damageImmunities"] = createDefaultDamageImmunities();
            update["system.damageImmunitiesConfigured"] = true;
        } else if (type === "damageLevelConversion") {
            if (action === "remove") update["system.damageLevelConversions"] = createDefaultDamageLevelConversions();
            update["system.damageLevelConversionsConfigured"] = true;
        } else if (type === "changeAbilityCategory") {
            if (action === "remove") update["system.abilityCategoryChanges"] = [];
            update["system.abilityCategoryChangesConfigured"] = true;
        } else if (type === "increaseAttributeCap") {
            update["system.attributeCapIncreases"] = action === "remove"
                ? []
                : normalizeAttributeCapIncreases(this.item.system.attributeCapIncreases);
            update["system.attributeCapIncreasesConfigured"] = true;
        } else if (type === "ignoreConditions" && action === "remove") {
            update["system.ignoreConditions"] = [];
        } else if (type === "onTheBrink") {
            update["system.onTheBrinkModifier"] = action === "remove"
                ? createDefaultOnTheBrinkModifier()
                : normalizeOnTheBrinkModifier(this.item.system.onTheBrinkModifier);
            update["system.onTheBrinkModifierConfigured"] = true;
        } else if (type === "newResource") {
            update["system.newResource"] = action === "remove"
                ? createDefaultNewResource()
                : normalizeNewResource(this.item.system.newResource);
            update["system.newResourceConfigured"] = true;
        } else if (type === "toggle") {
            update["system.toggles"] = action === "remove" ? [] : normalizePowerToggles(this.item.system.toggles);
            update["system.togglesConfigured"] = true;
        } else if (type === "endOfRoundCard" && action === "remove") {
            update["system.endOfRoundCard"] = "";
        }

        try {
            await this.item.update(update);
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage modifier types", error);
            ui.notifications.error("Could not save this modifier section.");
        }
    }

    async _onAttackModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const track = field.dataset.advantageAttackTrack;
        let property = field.dataset.advantageAttackModifier;
        const variationIndex = field.dataset.advantageAttackVariationIndex === undefined
            ? null
            : Number(field.dataset.advantageAttackVariationIndex);
        if (!Object.hasOwn({attack:1, damage:1}, track) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1, damageMode:1, damageLevel:1}, property) ||
            (variationIndex !== null && (!Number.isInteger(variationIndex) || variationIndex < 0))) return;
        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else if (property === "damageMode") {
            if (track !== "damage" || !["roll", "level"].includes(field.value)) return;
            value = field.value;
        }
        else if (property === "damageLevel") {
            const damageType = field.dataset.advantageDamageType;
            value = Number(field.value);
            if (track !== "damage" || !DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType) ||
                !Number.isInteger(value) || value < 0 || value > 100) return;
            property = `damageLevels.${damageType}`;
        }
        else {
            value = Number(field.value);
            const [minimum, maximum] = property === "modifier" ? [-100, 100] : property === "difficultyReduction" ? [-9, 9] : [-100, 100];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`Attack modifier must be a whole number from ${minimum} to ${maximum}.`);
                const current = normalizeAttackModifiers(this.item.system.attackModifiers)[track];
                field.value = String((variationIndex === null ? current : current.variations[variationIndex])?.[property] ?? 0);
                return;
            }
        }
        const settings = normalizeAttackModifiers(this.item.system.attackModifiers);
        const target = variationIndex === null ? settings[track] : settings[track].variations[variationIndex];
        if (!target) return;
        foundry.utils.setProperty(target, property, value);
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.attackModifiers":settings,
                "system.attackModifiersConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "attackModifiers"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage Attack Modifier", error);
            ui.notifications.error("Could not save this Attack Modifier.");
        }
    }

    async _onAttackVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const track = button.dataset.advantageAttackTrack;
        const action = button.dataset.advantageAttackVariationAction;
        const index = Number(button.dataset.advantageAttackVariationIndex);
        if (!Object.hasOwn({attack:1, damage:1}, track)) return;
        const settings = normalizeAttackModifiers(this.item.system.attackModifiers);
        if (action === "add") settings[track].variations.push(createDefaultAttackModifierVariation(track));
        else if (action === "remove" && Number.isInteger(index) && settings[track].variations[index]) settings[track].variations.splice(index, 1);
        else return;
        this._saveScrollPosition();
        await this.item.update({
            "system.attackModifiers":settings,
            "system.attackModifiersConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "attackModifiers"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onUnspecifiedRollModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageUnspecifiedRoll;
        if (!Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, property)) return;
        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else {
            value = Number(field.value);
            const [minimum, maximum] = property === "modifier" ? [-100, 100] : property === "difficultyReduction" ? [-9, 9] : [-100, 100];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`Unspecified Roll modifier must be a whole number from ${minimum} to ${maximum}.`);
                field.value = String(normalizeUnspecifiedRollModifier(this.item.system.unspecifiedRoll)[property] ?? 0);
                return;
            }
        }
        const settings = normalizeUnspecifiedRollModifier(this.item.system.unspecifiedRoll);
        settings[property] = value;
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.unspecifiedRoll":settings,
                "system.unspecifiedRollConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "unspecifiedRoll"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage Unspecified Roll Modifier", error);
            ui.notifications.error("Could not save this Unspecified Roll Modifier.");
        }
    }

    async _onUnspecifiedRollRuleFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageUnspecifiedRollRule;
        const index = Number(field.dataset.advantageUnspecifiedRollIndex);
        const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(field.dataset.advantageResourceTiedIndex);
        if (!Number.isInteger(index) || !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, property)) return;
        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const settings = normalizeUnspecifiedRollModifier(tiedIndex === null
            ? this.item.system.unspecifiedRoll
            : resource.tiedModifiers[tiedIndex].unspecifiedRoll);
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
        settings.additionalRules[index][property] = value;
        this._saveScrollPosition();
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].unspecifiedRoll = settings;
            await this._updateNewResource(resource);
            return;
        }
        await this.item.update({
            "system.unspecifiedRoll":settings,
            "system.unspecifiedRollConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "unspecifiedRoll"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onUnspecifiedRollRuleAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageUnspecifiedRollAction;
        const tiedIndex = button.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(button.dataset.advantageResourceTiedIndex);
        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const settings = normalizeUnspecifiedRollModifier(tiedIndex === null
            ? this.item.system.unspecifiedRoll
            : resource.tiedModifiers[tiedIndex].unspecifiedRoll);
        if (action === "add") settings.additionalRules.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, activeByDefault:false, description:""});
        else if (action === "remove") {
            const index = Number(button.dataset.advantageUnspecifiedRollIndex);
            if (!Number.isInteger(index) || !settings.additionalRules[index]) return;
            settings.additionalRules.splice(index, 1);
        } else return;
        this._saveScrollPosition();
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].unspecifiedRoll = settings;
            await this._updateNewResource(resource);
            return;
        }
        await this.item.update({
            "system.unspecifiedRoll":settings,
            "system.unspecifiedRollConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "unspecifiedRoll"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onSpecialRollModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const modifierKey = field.dataset.advantageSpecialRoll;
        const property = field.dataset.advantageSpecialRollProperty;
        const variationIndex = field.dataset.advantageSpecialRollVariationIndex === undefined
            ? null
            : Number(field.dataset.advantageSpecialRollVariationIndex);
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
                const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
                    ? null
                    : Number(field.dataset.advantageResourceTiedIndex);
                const toggleIndex = field.dataset.advantageToggleIndex === undefined ? null : Number(field.dataset.advantageToggleIndex);
                const toggleTiedIndex = field.dataset.advantageToggleTiedIndex === undefined ? null : Number(field.dataset.advantageToggleTiedIndex);
                const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
                const toggle = toggleIndex === null ? null : normalizePowerToggles(this.item.system.toggles)?.[toggleIndex]?.tiedModifiers?.[toggleTiedIndex];
                const settings = normalizeSpecialRollSettings(modifierKey, tiedIndex === null
                    ? (toggle?.[modifierKey] ?? this.item.system[modifierKey])
                    : resource.tiedModifiers[tiedIndex]?.[modifierKey]);
                const current = variationIndex === null ? settings : settings.variations[variationIndex];
                field.value = String(current?.[property] ?? 0);
                return;
            }
        }

        this._saveScrollPosition();
        const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(field.dataset.advantageResourceTiedIndex);
        const toggleIndex = field.dataset.advantageToggleIndex === undefined ? null : Number(field.dataset.advantageToggleIndex);
        const toggleTiedIndex = field.dataset.advantageToggleTiedIndex === undefined ? null : Number(field.dataset.advantageToggleTiedIndex);
        if (tiedIndex !== null) {
            const resource = normalizeNewResource(this.item.system.newResource);
            const tied = resource.tiedModifiers[tiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            const target = variationIndex === null ? settings : settings.variations[variationIndex];
            if (!target) return;
            target[property] = value;
            tied[modifierKey] = settings;
            await this._updateNewResource(resource);
            return;
        }
        if (toggleIndex !== null) {
            const toggles = normalizePowerToggles(this.item.system.toggles);
            const tied = toggles?.[toggleIndex]?.tiedModifiers?.[toggleTiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            const target = variationIndex === null ? settings : settings.variations[variationIndex];
            if (!target) return;
            target[property] = value;
            tied[modifierKey] = settings;
            this._saveScrollPosition();
            await this.item.update({"system.toggles":normalizePowerToggles(toggles), "system.togglesConfigured":true});
            return;
        }

        const settings = normalizeSpecialRollSettings(modifierKey, this.item.system[modifierKey]);
        const target = variationIndex === null ? settings : settings.variations[variationIndex];
        if (!target) return;
        target[property] = value;
        await this.item.update({
            [`system.${modifierKey}`]:settings,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), modifierKey.replace(/Modifier$/, "")])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onSpecialRollVariationAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const modifierKey = button.dataset.advantageSpecialRoll;
        const action = button.dataset.advantageSpecialRollAction;
        const index = Number(button.dataset.advantageSpecialRollVariationIndex);
        const tiedIndex = button.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(button.dataset.advantageResourceTiedIndex);
        const toggleIndex = button.dataset.advantageToggleIndex === undefined ? null : Number(button.dataset.advantageToggleIndex);
        const toggleTiedIndex = button.dataset.advantageToggleTiedIndex === undefined ? null : Number(button.dataset.advantageToggleTiedIndex);
        if (!isSpecialRollModifierKey(modifierKey)) return;
        if (tiedIndex !== null) {
            const resource = normalizeNewResource(this.item.system.newResource);
            const tied = Number.isInteger(tiedIndex) ? resource.tiedModifiers[tiedIndex] : null;
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
            else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
            else return;
            tied[modifierKey] = settings;
            this._saveScrollPosition();
            await this._updateNewResource(resource);
            return;
        }
        if (toggleIndex !== null) {
            const toggles = normalizePowerToggles(this.item.system.toggles);
            const tied = toggles?.[toggleIndex]?.tiedModifiers?.[toggleTiedIndex];
            if (!tied) return;
            const settings = normalizeSpecialRollSettings(modifierKey, tied[modifierKey]);
            if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
            else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
            else return;
            tied[modifierKey] = settings;
            this._saveScrollPosition();
            await this.item.update({"system.toggles":normalizePowerToggles(toggles), "system.togglesConfigured":true});
            return;
        }
        const settings = normalizeSpecialRollSettings(modifierKey, this.item.system[modifierKey]);
        if (action === "add") settings.variations.push(createDefaultRollModifierSettings());
        else if (action === "remove" && Number.isInteger(index) && settings.variations[index]) settings.variations.splice(index, 1);
        else return;
        this._saveScrollPosition();
        await this.item.update({
            [`system.${modifierKey}`]:settings,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), modifierKey.replace(/Modifier$/, "")])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onDamagePenaltyReductionChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageDamagePenaltyReduction;
        if (!Object.hasOwn({amount:1, activeByDefault:1, description:1}, property)) return;

        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 0 || value > 5) {
                ui.notifications.warn("Damage penalty reduction must be a whole number from 0 to 5.");
                field.value = String(normalizeDamagePenaltyReduction(this.item.system.damagePenaltyReduction).amount);
                return;
            }
        }

        const settings = normalizeDamagePenaltyReduction(this.item.system.damagePenaltyReduction);
        settings[property] = value;
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.damagePenaltyReduction":settings,
                "system.damagePenaltyReductionConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "reduceDamagePenalty"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage damage penalty reduction", error);
            ui.notifications.error("Could not save this Damage Penalty Reduction.");
        }
    }

    async _onMovementSpeedIncreaseChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageMovementSpeedIncrease;
        if (!Object.hasOwn({flat:1, percent:1}, property)) return;
        const value = Number(field.value);
        if (!Number.isInteger(value) || value < 0 || value > 10000) {
            ui.notifications.warn("Movement speed increase must be a whole number from 0 to 10,000.");
            field.value = String(normalizeMovementSpeedIncrease(this.item.system.movementSpeedIncrease)[property]);
            return;
        }
        const settings = normalizeMovementSpeedIncrease(this.item.system.movementSpeedIncrease);
        settings[property] = value;
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.movementSpeedIncrease":settings,
                "system.movementSpeedIncreaseConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "movementSpeedIncrease"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update movement speed increase", error);
            ui.notifications.error("Could not save this Movement Speed Increase.");
        }
    }

    async _onTiedItemFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const path = String(field.dataset.advantageTiedItemField ?? "");
        if (!path || path.split(".").some(part => !/^(?:[a-zA-Z][a-zA-Z0-9]*|\d+)$/.test(part))) return;
        const settings = normalizeTiedItem(this.item.system.tiedItem);
        let value = field.type === "checkbox" ? field.checked : field.type === "number" ? Number(field.value) : String(field.value ?? "");
        if (path === "itemType" && !["weapon", "armor", "shield", "container", "other"].includes(value)) return;
        if (path === "damageType" && !DAMAGE_TYPE_OPTIONS.some(option => option.value === value)) return;
        if (field.type === "number" && !Number.isFinite(value)) return;
        foundry.utils.setProperty(settings, path, value);
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.tiedItem":normalizeTiedItem(settings),
                "system.tiedItemConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "tiedItem"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Tied Item", error);
            ui.notifications.error("Could not save this Tied Item.");
        }
    }

    async _onTiedItemConfigure(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const kind = button.dataset.advantageTiedItemKind;
        const resource = kind === "resource" ? normalizeNewResource(this.item.system.newResource) : null;
        const resourceIndex = Number(button.dataset.advantageResourceTiedIndex);
        const toggles = kind === "toggle" ? normalizePowerToggles(this.item.system.toggles) : [];
        const toggle = kind === "toggle" ? toggles[Number(button.dataset.advantageToggleIndex)] : null;
        const tiedIndex = Number(button.dataset.advantageTiedIndex);
        const tied = kind === "resource"
            ? resource?.tiedModifiers?.[resourceIndex]
            : kind === "toggle" ? toggle?.tiedModifiers?.[tiedIndex] : null;
        if (kind !== "direct" && !tied) return;
        const configured = await promptTiedItemConfiguration(kind === "direct" ? this.item.system.tiedItem : tied.tiedItem, "Configure Tied Item");
        if (!configured) return;
        this._saveScrollPosition();
        try {
            if (kind === "direct") {
                await this.item.update({
                    "system.tiedItem":configured,
                    "system.tiedItemConfigured":true,
                    "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "tiedItem"])],
                    "system.modifierTypesConfigured":true
                });
            } else if (kind === "resource") {
                resource.tiedModifiers[resourceIndex] = {...tied, tiedItem:configured};
                await this._updateNewResource(resource);
            } else if (kind === "toggle") {
                tied.tiedItem = configured;
                await this.item.update({"system.toggles":normalizePowerToggles(toggles), "system.togglesConfigured":true});
            }
            const actor = this.item.parent;
            if (actor?.createEmbeddedDocuments) {
                if (kind === "direct") await refreshExistingTiedItem(actor, configured, `direct:${this.item.id}:`);
                else await syncConditionalTiedItems(actor);
            }
        } catch (error) {
            console.error("Beyond | Could not save Tied Item configuration", error);
            ui.notifications.error("Could not save this Tied Item.");
        }
    }

    async _onMentalDamageBufferChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const amount = Number(field.value);
        if (!Number.isInteger(amount) || amount < 0 || amount > 100) {
            ui.notifications.warn("Mental damage buffer must be a whole number from 0 to 100.");
            field.value = String(Math.max(0, Math.min(100, Math.trunc(Number(this.item.system.mentalDamageBuffer) || 0))));
            return;
        }
        this._saveScrollPosition();
        await this.item.update({
            "system.mentalDamageBuffer":amount,
            "system.mentalDamageBufferConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "mentalDamageBuffer"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onSanityPenaltyReductionChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        if (field.dataset.advantageSanityPenaltyReduction !== "amount") return;
        const amount = Number(field.value);
        if (!Number.isInteger(amount) || amount < 1 || amount > 10) {
            ui.notifications.warn("Sanity Penalty reduction must be a whole number from 1 to 10.");
            field.value = String(normalizeSanityPenaltyReduction(this.item.system.sanityPenaltyReduction).amount);
            return;
        }
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.sanityPenaltyReduction":{amount},
                "system.sanityPenaltyReductionConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "reduceSanityPenalty"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage Sanity Penalty reduction", error);
            ui.notifications.error("Could not save this Sanity Penalty Reduction.");
        }
    }

    async _onDigestionTargetReductionChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const amount = Number(field.value);
        if (!Number.isSafeInteger(amount) || amount < 0) {
            ui.notifications.warn("Digestion target reduction must be a non-negative whole number.");
            field.value = String(Math.max(0, Math.trunc(Number(this.item.system.digestionTargetReduction) || 0)));
            return;
        }
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.digestionTargetReduction":amount,
                "system.digestionTargetReductionConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "reduceDigestionTarget"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage Digestion Target reduction", error);
            ui.notifications.error("Could not save this Digestion Target Reduction.");
        }
    }

    async _onOnTheBrinkModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageOnTheBrink;
        if (!Object.hasOwn({extraDice:1, difficultyReduction:1, automaticSuccesses:1}, property)) return;
        const ranges = {extraDice:[0, 100], difficultyReduction:[-9, 9], automaticSuccesses:[-100, 100]};
        const [minimum, maximum] = ranges[property];
        const value = Number(field.value);
        if (!Number.isInteger(value) || value < minimum || value > maximum) {
            ui.notifications.warn(`On the Brink ${property === "extraDice" ? "dice" : property === "difficultyReduction" ? "difficulty reduction" : "automatic successes"} must be a whole number from ${minimum} to ${maximum}.`);
            field.value = String(normalizeOnTheBrinkModifier(this.item.system.onTheBrinkModifier)[property]);
            return;
        }
        const settings = normalizeOnTheBrinkModifier(this.item.system.onTheBrinkModifier);
        settings[property] = value;
        this._saveScrollPosition();
        await this.item.update({
            "system.onTheBrinkModifier":settings,
            "system.onTheBrinkModifierConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "onTheBrink"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onAdditionalResourceAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const resource = normalizeNewResource(this.item.system.newResource);
        const resources = Array.from(resource.additionalResources ?? []);
        if (button.dataset.advantageAdditionalResourceAction === "add") resources.push(createDefaultAdditionalResource());
        else if (button.dataset.advantageAdditionalResourceAction === "remove") {
            const index = Number(button.dataset.advantageAdditionalResourceIndex);
            if (!Number.isInteger(index) || !resources[index]) return;
            resources.splice(index, 1);
        } else return;
        this._saveScrollPosition();
        await this._updateNewResource({...resource, additionalResources:resources});
    }

    async _onAdditionalResourceFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const index = Number(field.dataset.advantageAdditionalResourceIndex);
        const property = field.dataset.advantageAdditionalResourceField;
        if (!Number.isInteger(index) || index < 0 || !Object.hasOwn({name:1, minimum:1, maximum:1}, property)) return;
        const resource = normalizeNewResource(this.item.system.newResource);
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
        await this._updateNewResource({...resource, additionalResources:resources});
    }

    async _onNewResourceFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = field.dataset.advantageNewResourceField;
        const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(field.dataset.advantageResourceTiedIndex);
        const resource = normalizeNewResource(this.item.system.newResource);
        const properties = {
            name:"name",
            minimum:"minimum",
            maximum:"maximum",
            threshold:"threshold",
            modifierType:"modifierType",
            abilityKey:"abilityKey",
            attributeKey:"attributeKey",
            modifier:"modifier",
            difficultyReduction:"difficultyReduction",
            automaticSuccesses:"automaticSuccesses",
            doubleDice:"doubleDice",
            description:"description",
            attackModifier:"attackModifiers",
            attackDifficultyReduction:"attackModifiers",
            attackAutomaticSuccesses:"attackModifiers",
            attackActiveByDefault:"attackModifiers",
            attackDescription:"attackModifiers",
            attackDamageMode:"attackModifiers",
            attackDamageLevel:"attackModifiers",
            unspecifiedRollModifier:"unspecifiedRoll",
            unspecifiedRollDifficultyReduction:"unspecifiedRoll",
            unspecifiedRollAutomaticSuccesses:"unspecifiedRoll",
            unspecifiedRollActiveByDefault:"unspecifiedRoll",
            unspecifiedRollDescription:"unspecifiedRoll",
            damagePenaltyReductionAmount:"damagePenaltyReduction",
            damagePenaltyReductionDescription:"damagePenaltyReduction",
            movementSpeedIncreaseFlat:"movementSpeedIncrease.flat",
            movementSpeedIncreasePercent:"movementSpeedIncrease.percent",
            tiedItemType:"tiedItem.itemType",
            tiedItemName:"tiedItem.name",
            tiedItemSlots:"tiedItem.slots",
            tiedItemDescription:"tiedItem.description",
            tiedItemWeaponType:"tiedItem.weaponType",
            tiedItemMeleeAttribute:"tiedItem.meleeAttribute",
            tiedItemMinimumRange:"tiedItem.minimumRange",
            tiedItemMaximumRange:"tiedItem.maximumRange",
            tiedItemDamageModifier:"tiedItem.damageModifier",
            tiedItemDamageType:"tiedItem.damageType",
            tiedItemShots:"tiedItem.shots",
            tiedItemArmorLayer:"tiedItem.armorLayer",
            tiedItemDefenseDice:"tiedItem.defenseDice",
            tiedItemMinimumStrength:"tiedItem.minimumStrength",
            tiedItemProtection:"tiedItem.protection",
            tiedItemProperty:"tiedItem.properties",
            mentalDamageBuffer:"mentalDamageBuffer",
            sanityPenaltyReductionAmount:"sanityPenaltyReduction",
            digestionTargetReduction:"digestionTargetReduction",
            onTheBrinkExtraDice:"onTheBrinkModifier.extraDice",
            onTheBrinkDifficultyReduction:"onTheBrinkModifier.difficultyReduction",
            onTheBrinkAutomaticSuccesses:"onTheBrinkModifier.automaticSuccesses",
            integrityRecoveryBashing:"integrityRecovery.entries.0.bashing",
            integrityRecoveryLethal:"integrityRecovery.entries.0.lethal",
            integrityRecoveryAggravated:"integrityRecovery.entries.0.aggravated",
            integrityRecoveryTarget:"integrityRecovery.entries.0.target",
            integrityRecoveryRollIndex:"integrityRecovery.entries.0.rollIndex",
            endOfRoundCard:"endOfRoundCard"
        };
        if (!Object.hasOwn(properties, property)) return;
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;

        let key = properties[property];
        let value;
        if (field.type === "checkbox") value = field.checked;
        else if (field.type === "number") {
            const raw = String(field.value ?? "").trim();
            value = tiedIndex !== null && key.startsWith("integrityRecovery.") && raw === ""
                ? null
                : key === "tiedItem.maximumRange" && raw === "" ? null : Number(raw);
        } else value = String(field.value ?? "");

        if (key === "attackModifiers") {
            const track = field.dataset.advantageResourceTrack;
            const settingKey = {
                attackModifier:"modifier",
                attackDifficultyReduction:"difficultyReduction",
                attackAutomaticSuccesses:"automaticSuccesses",
                attackActiveByDefault:"activeByDefault",
                attackDescription:"description",
                attackDamageMode:"damageMode",
                attackDamageLevel:`damageLevels.${field.dataset.advantageDamageType ?? ""}`
            }[property];
            if (!Object.hasOwn({attack:1, damage:1}, track) || tiedIndex === null || !settingKey) return;
            if (property === "attackDamageMode" && track !== "damage") return;
            if (property === "attackDamageLevel" &&
                (track !== "damage" || !DAMAGE_TYPE_OPTIONS.some(option => option.value === field.dataset.advantageDamageType))) return;
            key = `attackModifiers.${track}.${settingKey}`;
        }
        if (key === "tiedItem.protection") {
            const damageType = String(field.dataset.advantageDamageType ?? "");
            if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;
            key = `tiedItem.protection.${damageType}`;
        }
        if (key === "tiedItem.properties") {
            const propertyKey = String(field.dataset.advantageProperty ?? "");
            if (!Object.hasOwn({fast:1, piercing:1, concealable:1, throwable:1, nonlethal:1, entangling:1, twoHanded:1, improvised:1}, propertyKey)) return;
            key = `tiedItem.properties.${propertyKey}`;
        }
        if (key === "unspecifiedRoll") {
            const settingKey = {
                unspecifiedRollModifier:"modifier",
                unspecifiedRollDifficultyReduction:"difficultyReduction",
                unspecifiedRollAutomaticSuccesses:"automaticSuccesses",
                unspecifiedRollActiveByDefault:"activeByDefault",
                unspecifiedRollDescription:"description"
            }[property];
            if (tiedIndex === null || !settingKey) return;
            key = `unspecifiedRoll.${settingKey}`;
        }
        if (key === "damagePenaltyReduction") {
            const settingKey = property === "damagePenaltyReductionAmount" ? "amount" : "description";
            key = `damagePenaltyReduction.${settingKey}`;
        }
        if (key.startsWith("movementSpeedIncrease.")) {
            if (tiedIndex === null) return;
        }
        if (key === "sanityPenaltyReduction") key = "sanityPenaltyReduction.amount";

        const numericLimits = {
            minimum:[0, 100], maximum:[0, 100], threshold:[0, 100], modifier:[-100, 100],
            difficultyReduction:[-9, 9], automaticSuccesses:[-100, 100],
            "damagePenaltyReduction.amount":[0, 5],
            "movementSpeedIncrease.flat":[0, 10000],
            "movementSpeedIncrease.percent":[0, 10000],
            mentalDamageBuffer:[1, 100],
            "sanityPenaltyReduction.amount":[1, 10],
            digestionTargetReduction:[0, Number.MAX_SAFE_INTEGER],
            "onTheBrinkModifier.extraDice":[0, 100],
            "onTheBrinkModifier.difficultyReduction":[-9, 9],
            "onTheBrinkModifier.automaticSuccesses":[-100, 100],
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
            "unspecifiedRoll.automaticSuccesses":[-100, 100]
        };
        if (key.startsWith("attackModifiers.damage.damageLevels.")) numericLimits[key] = [0, 100];
        if (key.endsWith(".damageMode") && !["roll", "level"].includes(value)) return;
        if (tiedIndex !== null && resource.tiedModifiers[tiedIndex]?.modifierType === "increaseAttributeCap") {
            numericLimits.modifier = [1, 10];
        }
        if (Object.hasOwn(numericLimits, key) && value !== null) {
            const [minimum, maximum] = numericLimits[key];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`New Resource ${key} must be a whole number from ${minimum} to ${maximum}.`);
                const oldValue = tiedIndex === null ? resource[key] : foundry.utils.getProperty(resource.tiedModifiers[tiedIndex], key);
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

        if (tiedIndex === null) resource[key] = value;
        else if (key.startsWith("integrityRecovery.")) {
            const recovery = normalizeIntegrityRecovery(resource.tiedModifiers[tiedIndex].integrityRecovery);
            recovery.enabled = true;
            foundry.utils.setProperty(recovery, key.slice("integrityRecovery.".length), value);
            resource.tiedModifiers[tiedIndex].integrityRecovery = recovery;
        } else if (key.startsWith("attackModifiers.")) {
            const attack = normalizeAttackModifiers(resource.tiedModifiers[tiedIndex].attackModifiers);
            foundry.utils.setProperty(attack, key.slice("attackModifiers.".length), value);
            resource.tiedModifiers[tiedIndex].attackModifiers = attack;
        } else if (key.startsWith("damagePenaltyReduction.")) {
            const reduction = normalizeDamagePenaltyReduction(resource.tiedModifiers[tiedIndex].damagePenaltyReduction);
            foundry.utils.setProperty(reduction, key.slice("damagePenaltyReduction.".length), value);
            resource.tiedModifiers[tiedIndex].damagePenaltyReduction = reduction;
        } else if (key.startsWith("movementSpeedIncrease.")) {
            const movement = normalizeMovementSpeedIncrease(resource.tiedModifiers[tiedIndex].movementSpeedIncrease);
            foundry.utils.setProperty(movement, key.slice("movementSpeedIncrease.".length), value);
            resource.tiedModifiers[tiedIndex].movementSpeedIncrease = movement;
        } else if (key.startsWith("sanityPenaltyReduction.")) {
            const reduction = normalizeSanityPenaltyReduction(resource.tiedModifiers[tiedIndex].sanityPenaltyReduction);
            foundry.utils.setProperty(reduction, key.slice("sanityPenaltyReduction.".length), value);
            resource.tiedModifiers[tiedIndex].sanityPenaltyReduction = reduction;
        } else if (key.startsWith("onTheBrinkModifier.")) {
            const modifier = normalizeOnTheBrinkModifier(resource.tiedModifiers[tiedIndex].onTheBrinkModifier);
            foundry.utils.setProperty(modifier, key.slice("onTheBrinkModifier.".length), value);
            resource.tiedModifiers[tiedIndex].onTheBrinkModifier = modifier;
        } else if (key.startsWith("unspecifiedRoll.")) {
            const modifier = normalizeUnspecifiedRollModifier(resource.tiedModifiers[tiedIndex].unspecifiedRoll);
            foundry.utils.setProperty(modifier, key.slice("unspecifiedRoll.".length), value);
            resource.tiedModifiers[tiedIndex].unspecifiedRoll = modifier;
        } else if (key.startsWith("tiedItem.")) {
            const tiedItem = normalizeTiedItem(resource.tiedModifiers[tiedIndex].tiedItem);
            foundry.utils.setProperty(tiedItem, key.slice("tiedItem.".length), value);
            resource.tiedModifiers[tiedIndex].tiedItem = normalizeTiedItem(tiedItem);
        } else {
            resource.tiedModifiers[tiedIndex][key] = value;
        }
        if (tiedIndex === null && key === "minimum" && value > resource.maximum) resource.maximum = value;
        if (tiedIndex === null && key === "maximum" && value < resource.minimum) {
            ui.notifications.warn("The maximum amount cannot be lower than the minimum amount.");
            field.value = String(resource.maximum);
            return;
        }
        this._saveScrollPosition();
        await this._updateNewResource(resource);
    }

    async _onNewResourceTiedAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageNewResourceTiedAction;
        const resource = normalizeNewResource(this.item.system.newResource);
        if (action === "add") {
            const tied = createDefaultNewResourceTiedModifier();
            const selectedType = button.dataset.advantageTiedModifierType;
            if (selectedType && Object.hasOwn(NEW_RESOURCE_TIED_MODIFIER_TYPES, selectedType)) tied.modifierType = selectedType;
            resource.tiedModifiers.push(tied);
        }
        else {
            const index = Number(button.dataset.advantageResourceTiedIndex);
            if (action !== "remove" || !Number.isInteger(index) || !resource.tiedModifiers[index]) return;
            resource.tiedModifiers.splice(index, 1);
        }
        this._saveScrollPosition();
        await this._updateNewResource(resource);
    }

    async _onToggleAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageToggleAction;
        const toggles = normalizePowerToggles(this.item.system.toggles);
        const toggleIndex = Number(button.dataset.advantageToggleIndex);
        if (action === "add-toggle") toggles.push(createDefaultPowerToggle());
        else if (action === "remove-toggle") {
            if (!Number.isInteger(toggleIndex) || !toggles[toggleIndex]) return;
            toggles.splice(toggleIndex, 1);
        } else {
            const toggle = Number.isInteger(toggleIndex) ? toggles[toggleIndex] : null;
            const tiedIndex = Number(button.dataset.advantageToggleTiedIndex);
            if (!toggle) return;
            if (action === "add-modifier") {
                const tied = createDefaultNewResourceTiedModifier();
                const selectedType = button.dataset.advantageToggleModifierType;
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
                const variationIndex = Number(button.dataset.advantageToggleVariationIndex);
                if (action === "add-tied-variation") {
                    modifier.variations.push({modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, activeByDefault:false, description:""});
                } else if (Number.isInteger(variationIndex) && modifier.variations[variationIndex]) modifier.variations.splice(variationIndex, 1);
                else return;
            } else if (action === "add-attack-variation" || action === "remove-attack-variation") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                const track = button.dataset.advantageToggleAttackTrack;
                if (!modifier || !["attack", "damage"].includes(track)) return;
                modifier.attackModifiers = normalizeAttackModifiers(modifier.attackModifiers);
                const variations = modifier.attackModifiers[track].variations;
                const variationIndex = Number(button.dataset.advantageToggleVariationIndex);
                if (action === "add-attack-variation") variations.push(createDefaultAttackModifierVariation(track));
                else if (Number.isInteger(variationIndex) && variations[variationIndex]) variations.splice(variationIndex, 1);
                else return;
            } else if (action === "add-special-roll-variation" || action === "remove-special-roll-variation") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                const modifierKey = button.dataset.advantageToggleSpecialRoll;
                if (!modifier || !isSpecialRollModifierKey(modifierKey)) return;
                const settings = normalizeSpecialRollSettings(modifierKey, modifier[modifierKey]);
                const variationIndex = Number(button.dataset.advantageToggleVariationIndex);
                if (action === "add-special-roll-variation") settings.variations.push(createDefaultRollModifierSettings());
                else if (Number.isInteger(variationIndex) && settings.variations[variationIndex]) settings.variations.splice(variationIndex, 1);
                else return;
                modifier[modifierKey] = settings;
            } else if (action === "add-immunity-rule" || action === "remove-immunity-rule") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                if (!modifier) return;
                modifier.damageImmunities = changeDamageImmunityRules(modifier.damageImmunities, {
                    damageType:button.dataset.advantageToggleDamageType,
                    action:action === "add-immunity-rule" ? "add" : "remove",
                    ruleIndex:Number(button.dataset.advantageToggleRuleIndex)
                });
                if (!modifier.damageImmunities) return;
            } else if (action === "add-ignore-condition" || action === "remove-ignore-condition") {
                const modifier = toggle.tiedModifiers[tiedIndex];
                if (!modifier) return;
                modifier.ignoreConditions = changeIgnoreConditionEntries(modifier.ignoreConditions, {
                    action:action === "add-ignore-condition" ? "add" : "remove",
                    condition:button.dataset.advantageToggleCondition,
                    index:Number(button.dataset.advantageToggleConditionIndex)
                });
                if (!modifier.ignoreConditions) return;
            } else return;
        }
        this._saveScrollPosition();
        try {
            await this.item.update({
                "system.toggles":normalizePowerToggles(toggles),
                "system.togglesConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "toggle"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage Toggle", error);
            ui.notifications.error("Could not save this Toggle.");
        }
    }

    async _onToggleFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const toggles = normalizePowerToggles(this.item.system.toggles);
        const toggleIndex = Number(field.dataset.advantageToggleIndex);
        const toggle = Number.isInteger(toggleIndex) ? toggles[toggleIndex] : null;
        if (!toggle) return;
        if (field.dataset.advantageToggleField) {
            const property = field.dataset.advantageToggleField;
            if (!Object.hasOwn({name:1, rollIndex:1}, property)) return;
            toggle[property] = property === "name" ? String(field.value ?? "").slice(0, 80) : String(field.value ?? "");
        } else {
            const tiedIndex = Number(field.dataset.advantageToggleTiedIndex);
            const tied = toggle.tiedModifiers[tiedIndex];
            const path = String(field.dataset.advantageToggleTiedField ?? "");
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
            await this.item.update({
                "system.toggles":normalizePowerToggles(toggles),
                "system.togglesConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "toggle"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not save Advantage Toggle fields", error);
            ui.notifications.error("Could not save this Toggle setting.");
        }
    }

    async _updateNewResource(resource) {
        const normalized = normalizeNewResource(resource);
        try {
            await this.item.update({
                "system.newResource":normalized,
                "system.newResourceConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "newResource"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage New Resource", error);
            ui.notifications.error("Could not save this New Resource modifier.");
        }
    }

    _getCustomModifierEntries(property, {owner = "", tiedIndex = -1, toggleIndex = -1} = {}) {
        const tied = owner === "resource"
            ? normalizeNewResource(this.item.system.newResource).tiedModifiers?.[tiedIndex]
            : owner === "toggle"
                ? normalizePowerToggles(this.item.system.toggles)?.[toggleIndex]?.tiedModifiers?.[tiedIndex]
                : null;
        if (owner) return property === "abilityCategoryChanges"
            ? normalizeAbilityCategoryChanges(tied?.abilityCategoryChanges)
            : normalizeDamageLevelConversions(tied?.damageLevelConversions);
        return property === "abilityCategoryChanges"
            ? normalizeAbilityCategoryChanges(this.item.system.abilityCategoryChanges)
            : normalizeDamageLevelConversions(this.item.system.damageLevelConversions);
    }

    async _saveCustomModifierEntries(property, entries, {owner = "", tiedIndex = -1, toggleIndex = -1} = {}) {
        const modifierType = property === "abilityCategoryChanges" ? "changeAbilityCategory" : "damageLevelConversion";
        if (owner === "resource") {
            const resource = normalizeNewResource(this.item.system.newResource);
            resource.tiedModifiers[tiedIndex] = {...resource.tiedModifiers[tiedIndex], [property]:entries};
            await this._updateNewResource(resource);
            return;
        }
        if (owner === "toggle") {
            const toggles = normalizePowerToggles(this.item.system.toggles);
            toggles[toggleIndex].tiedModifiers[tiedIndex] = {...toggles[toggleIndex].tiedModifiers[tiedIndex], [property]:entries};
            await this.item.update({
                "system.toggles":normalizePowerToggles(toggles),
                "system.togglesConfigured":true,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "toggle"])],
                "system.modifierTypesConfigured":true
            });
            return;
        }
        await this.item.update({
            [`system.${property}`]:entries,
            [`system.${property}Configured`]:true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), modifierType])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onAbilityCategoryChangeAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const control = {owner:button.dataset.advantageCustomOwner ?? "", tiedIndex:Number(button.dataset.advantageTiedIndex ?? -1), toggleIndex:Number(button.dataset.advantageToggleIndex ?? -1)};
        const entries = changeAbilityCategoryEntries(this._getCustomModifierEntries("abilityCategoryChanges", control), {
            action:button.dataset.advantageAbilityCategoryAction,
            abilityKey:button.dataset.advantageAbilityKey ?? button.parentElement?.querySelector("[data-advantage-ability-category-add-select]")?.value,
            index:Number(button.dataset.advantageAbilityCategoryIndex)
        });
        if (!entries) return;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries("abilityCategoryChanges", entries, control);
    }

    async _onAbilityCategoryChangeField(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const control = {owner:field.dataset.advantageCustomOwner ?? "", tiedIndex:Number(field.dataset.advantageTiedIndex ?? -1), toggleIndex:Number(field.dataset.advantageToggleIndex ?? -1)};
        const entries = this._getCustomModifierEntries("abilityCategoryChanges", control);
        const entry = entries[Number(field.dataset.advantageAbilityCategoryIndex)];
        const property = field.dataset.advantageAbilityCategoryField;
        if (!entry || !Object.hasOwn({abilityKey:1, category:1}, property)) return;
        if (property === "abilityKey" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === field.value)) return;
        if (property === "category" && !Object.hasOwn({talents:1, skills:1, knowledges:1}, field.value)) return;
        entry[property] = field.value;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries("abilityCategoryChanges", normalizeAbilityCategoryChanges(entries), control);
    }

    async _onDamageLevelConversionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const control = {owner:button.dataset.advantageCustomOwner ?? "", tiedIndex:Number(button.dataset.advantageTiedIndex ?? -1), toggleIndex:Number(button.dataset.advantageToggleIndex ?? -1)};
        const settings = changeDamageLevelConversionEntries(this._getCustomModifierEntries("damageLevelConversions", control), {
            damageType:button.dataset.advantageDamageType,
            action:button.dataset.advantageDamageConversionAction,
            ruleIndex:Number(button.dataset.advantageDamageRuleIndex)
        });
        if (!settings) return;
        this._saveScrollPosition();
        await this._saveCustomModifierEntries("damageLevelConversions", settings, control);
    }

    async _onDamageLevelConversionField(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const control = {owner:field.dataset.advantageCustomOwner ?? "", tiedIndex:Number(field.dataset.advantageTiedIndex ?? -1), toggleIndex:Number(field.dataset.advantageToggleIndex ?? -1)};
        const settings = this._getCustomModifierEntries("damageLevelConversions", control);
        const damageType = field.dataset.advantageDamageType;
        const rule = settings?.[damageType]?.[Number(field.dataset.advantageDamageRuleIndex)];
        const property = field.dataset.advantageDamageConversionField;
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
        await this._saveCustomModifierEntries("damageLevelConversions", normalizeDamageLevelConversions(settings), control);
    }

    async _onDamageImmunityChange(event) {
        if (!this.isEditable) return;
        this._saveScrollPosition();

        const field = event.currentTarget;
        const property = field.dataset.advantageImmunity;
        const damageType = field.dataset.advantageDamageType;
        const ruleIndex = Number(field.dataset.advantageDamageRuleIndex);
        const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(field.dataset.advantageResourceTiedIndex);
        if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;
        if (!Number.isInteger(ruleIndex) || ruleIndex < 0) return;

        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const settings = normalizeDamageImmunities(tiedIndex === null
            ? this.item.system.damageImmunities
            : resource.tiedModifiers[tiedIndex].damageImmunities);

        let value;
        if (property === "effect") {
            if (!Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, field.value)) return;
            value = field.value;
        } else if (property === "amount") {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 1 || value > 100) {
                ui.notifications.warn("Damage reduction must be a whole number from 1 to 100.");
                field.value = String(settings[damageType]?.rules?.[ruleIndex]?.amount ?? 1);
                return;
            }
        } else if (property === "limit") {
            const raw = String(field.value ?? "").trim();
            value = raw === "" ? null : Number(raw);
            if (value !== null && (!Number.isInteger(value) || value < 1 || value > 100)) {
                ui.notifications.warn("Damage immunity limit must be empty or a whole number from 1 to 100.");
                field.value = settings[damageType]?.rules?.[ruleIndex]?.limit ?? "";
                return;
            }
        } else if (property === "changeTo") {
            if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === field.value)) return;
            value = field.value;
        } else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else return;

        const rule = settings[damageType]?.rules?.[ruleIndex];
        if (!rule) return;
        rule[property] = value;
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].damageImmunities = settings;
            await this._updateNewResource(resource);
            return;
        }
        try {
            await this.item.update({"system.damageImmunities":settings});
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage damage immunity", error);
            ui.notifications.error("Could not save this Damage Immunity.");
        }
    }

    async _onDamageImmunityAction(event) {
        if (!this.isEditable) return;
        this._saveScrollPosition();

        const button = event.currentTarget;
        const action = button.dataset.advantageDamageImmunityAction;
        const damageType = button.dataset.advantageDamageType;
        const ruleIndex = Number(button.dataset.advantageDamageRuleIndex);
        const tiedIndex = button.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(button.dataset.advantageResourceTiedIndex);
        if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;

        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const sourceSettings = tiedIndex === null
            ? this.item.system.damageImmunities
            : resource.tiedModifiers[tiedIndex].damageImmunities;
        const settings = changeDamageImmunityRules(sourceSettings, {damageType, action, ruleIndex});
        if (!settings) return;

        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].damageImmunities = settings;
            await this._updateNewResource(resource);
            return;
        }
        try {
            await this.item.update({"system.damageImmunities":settings});
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage damage immunity", error);
            ui.notifications.error("Could not save this Damage Immunity.");
        }
    }

    async _onAttributeCapIncreaseAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageAttributeCapAction;
        const entries = changeAttributeCapIncreases(this.item.system.attributeCapIncreases, {
            action,
            target:button.closest(".attribute-cap-add")?.querySelector("[data-advantage-attribute-cap-target]")?.value,
            index:Number(button.dataset.advantageAttributeCapIndex)
        });
        if (!entries) return;
        this._saveScrollPosition();
        await this.item.update({
            "system.attributeCapIncreases":entries,
            "system.attributeCapIncreasesConfigured":true,
            "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "increaseAttributeCap"])],
            "system.modifierTypesConfigured":true
        });
    }

    async _onAttributeCapIncreaseFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const entries = normalizeAttributeCapIncreases(this.item.system.attributeCapIncreases);
        const index = Number(field.dataset.advantageAttributeCapIndex);
        const entry = entries[index];
        const property = field.dataset.advantageAttributeCapField;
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
        await this.item.update({"system.attributeCapIncreases":entries, "system.attributeCapIncreasesConfigured":true});
    }

    async _onIgnoreConditionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageIgnoreConditionAction;
        const condition = button.dataset.advantageIgnoreCondition;
        const index = Number(button.dataset.advantageIgnoreConditionIndex);
        const tiedIndex = button.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(button.dataset.advantageResourceTiedIndex);
        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const sourceSettings = tiedIndex === null
            ? this.item.system.ignoreConditions
            : resource.tiedModifiers[tiedIndex].ignoreConditions;
        const settings = changeIgnoreConditionEntries(sourceSettings, {action, condition, index});
        if (!settings) return;
        this._saveScrollPosition();
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].ignoreConditions = settings;
            await this._updateNewResource(resource);
            return;
        }
        try {
            await this.item.update({
                "system.ignoreConditions":settings,
                "system.modifierTypes":[...new Set([...getModifierTypes(this.item.system), "ignoreConditions"])],
                "system.modifierTypesConfigured":true
            });
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage Ignore Condition", error);
            ui.notifications.error("Could not save this Ignore Condition modifier.");
        }
    }

    async _onIgnoreConditionLevelChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const index = Number(field.dataset.advantageIgnoreConditionLevels);
        const tiedIndex = field.dataset.advantageResourceTiedIndex === undefined
            ? null
            : Number(field.dataset.advantageResourceTiedIndex);
        const resource = tiedIndex === null ? null : normalizeNewResource(this.item.system.newResource);
        if (tiedIndex !== null && (!Number.isInteger(tiedIndex) || !resource.tiedModifiers[tiedIndex])) return;
        const sourceSettings = tiedIndex === null
            ? this.item.system.ignoreConditions
            : resource.tiedModifiers[tiedIndex].ignoreConditions;
        const value = Number(field.value);
        const {settings, valid} = setIgnoreConditionLevel(sourceSettings, index, value);
        if (!valid) {
            field.value = String(settings[index]?.levels ?? 1);
            return;
        }
        this._saveScrollPosition();
        if (tiedIndex !== null) {
            resource.tiedModifiers[tiedIndex].ignoreConditions = settings;
            await this._updateNewResource(resource);
        } else await this.item.update({"system.ignoreConditions":settings});
    }
}
