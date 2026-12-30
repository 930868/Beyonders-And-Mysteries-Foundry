import {
    BEYONDER_MODIFIER_TYPES,
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    ATTRIBUTE_CAP_TARGET_OPTIONS,
    RITUALISTIC_MAGIC_ROLL_TARGETS,
    DIVINATION_ROLL_TARGETS,
    normalizeAttackModifiers,
    normalizeDamagePenaltyReduction,
    normalizeMovementSpeedIncrease,
    normalizeOnTheBrinkModifier,
    normalizeRollModifierSettings,
    normalizeSanityPenaltyReduction,
    normalizeTargetedRollModifierSettings,
    normalizeUnspecifiedRollModifier
} from "../../models/beyonderPower.js";
import {AdvantageSheet, getModifierTypes} from "./advantageSheet.js";
import {
    ABILITY_GROUPS,
    ATTRIBUTE_GROUPS,
    buildDamageImmunityOptions,
    buildDamageLevelConversionOptions,
    buildAbilityCategoryChangeOptions,
    buildIgnoreConditionOptions,
    buildModifierGroups,
    makeAvailableModifierOptions,
    makeAttackModifierTrackContext,
    makeAttributeCapIncreaseContext,
    makeIntegrityRecoveryContext,
    makeModifierSectionContext,
    makeNewResourceContext,
    makePowerToggleContext,
    makeTiedItemContext,
    bindModifierTypeSearch
} from "../modifierSheetHelpers.js";
import {captureSheetViewState, preserveSheetViewState} from "../../sheets/sheetViewState.js";
import {
    SEALED_ARTIFACT_EFFECT_TIER_OPTIONS,
    SEALED_ARTIFACT_ACTIVE_POOL_TYPES,
    SEALED_ARTIFACT_FLAW_OPTIONS,
    SEALED_ARTIFACT_GRADE_OPTIONS,
    getSealedArtifactFlawRule,
    getSealedArtifactFlaws
} from "../../models/sealedArtifacts.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ItemSheetV2} = foundry.applications.sheets;

function makeModifierContext(system, editable, activeEffects = []) {
    const modifierSections = makeModifierSectionContext(getModifierTypes(system));
    const ignoreConditionContext = buildIgnoreConditionOptions(system.ignoreConditions);
    const ritualisticMagicRollModifier = normalizeTargetedRollModifierSettings(system.ritualisticMagicRollModifier, RITUALISTIC_MAGIC_ROLL_TARGETS);
    const divinationRollModifier = normalizeTargetedRollModifierSettings(system.divinationRollModifier, DIVINATION_ROLL_TARGETS);
    return {
        item:{name:"Artifact Modifier", type:"Advantage", img:""},
        system,
        isModifierMark:false,
        editable,
        integrityRecovery:makeIntegrityRecoveryContext(system.integrityRecovery, activeEffects),
        attackModifiers:makeAttackModifierTrackContext(normalizeAttackModifiers(system.attackModifiers)),
        unspecifiedRoll:normalizeUnspecifiedRollModifier(system.unspecifiedRoll),
        lossOfControlRollModifier:normalizeRollModifierSettings(system.lossOfControlRollModifier),
        stabilityRollModifier:normalizeRollModifierSettings(system.stabilityRollModifier),
        determinationRollModifier:normalizeRollModifierSettings(system.determinationRollModifier),
        sequenceRollModifier:normalizeRollModifierSettings(system.sequenceRollModifier),
        ritualisticMagicRollModifier,
        divinationRollModifier,
        ritualisticMagicTargetOptions:Object.entries(RITUALISTIC_MAGIC_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:ritualisticMagicRollModifier.target === value})),
        divinationTargetOptions:Object.entries(DIVINATION_ROLL_TARGETS).map(([value, label]) => ({value, label, selected:divinationRollModifier.target === value})),
        damagePenaltyReduction:normalizeDamagePenaltyReduction(system.damagePenaltyReduction),
        movementSpeedIncrease:normalizeMovementSpeedIncrease(system.movementSpeedIncrease),
        tiedItem:makeTiedItemContext(system.tiedItem),
        mentalDamageBuffer:Math.max(0, Math.min(100, Math.trunc(Number(system.mentalDamageBuffer) || 0))),
        sanityPenaltyReduction:normalizeSanityPenaltyReduction(system.sanityPenaltyReduction),
        onTheBrinkModifier:normalizeOnTheBrinkModifier(system.onTheBrinkModifier),
        newResource:makeNewResourceContext(system.newResource, activeEffects),
        toggles:makePowerToggleContext(system.toggles, activeEffects),
        attributeCapIncreases:makeAttributeCapIncreaseContext(system.attributeCapIncreases),
        attributeCapTargetOptions:ATTRIBUTE_CAP_TARGET_OPTIONS,
        abilityGroups:buildModifierGroups(ABILITY_GROUPS, BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers, {allLabel:"All Abilities"}),
        attributeGroups:buildModifierGroups(ATTRIBUTE_GROUPS, BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers, {allLabel:"All Attributes"}),
        modifierSections,
        availableModifierTypes:Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !modifierSections[type])
            .map(([value, label]) => ({value, label})),
        availableAbilities:makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers, "All Abilities"),
        availableAttributes:makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers, "All Attributes", ATTRIBUTE_GROUPS),
        damageImmunities:buildDamageImmunityOptions(system.damageImmunities),
        damageLevelConversions:buildDamageLevelConversionOptions(system.damageLevelConversions),
        abilityCategoryChanges:buildAbilityCategoryChangeOptions(system.abilityCategoryChanges).selected,
        availableAbilityCategoryChanges:buildAbilityCategoryChangeOptions(system.abilityCategoryChanges).available,
        ignoreConditions:ignoreConditionContext.selected,
        availableIgnoreConditions:ignoreConditionContext.available
    };
}

async function renderModifierEditor(system, sectionKey, viewKey, editable, activeEffects) {
    const rendered = await renderTemplate("systems/Beyond/templates/item/advantage/sheet.hbs", makeModifierContext(system, editable, activeEffects));
    const parsed = new DOMParser().parseFromString(rendered, "text/html");
    const modifierEditor = parsed.querySelector(".beyonder-power-version");
    if (!modifierEditor) return "";
    const heading = modifierEditor.querySelector(".beyonder-power-version-header h3");
    if (heading) heading.textContent = "Modifiers";
    const help = modifierEditor.querySelector(".beyonder-power-version-header p");
    if (help) help.textContent = "Configured modifiers use the same rules as Power and Advantage modifiers.";
    modifierEditor.querySelectorAll("[data-view-state-key]").forEach(element => {
        element.dataset.viewStateKey = `${viewKey}-${element.dataset.viewStateKey}`;
    });
    return `<div data-sealed-artifact-modifier-section="${sectionKey}">${modifierEditor.outerHTML}</div>`;
}

export class SealedArtifactSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes:["beyond", "sealed-artifact-item-sheet"],
        position:{width:760, height:800},
        editPermission:CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
        window:{...super.DEFAULT_OPTIONS.window, title:"", resizable:true, minimizable:true},
        form:{...super.DEFAULT_OPTIONS.form, submitOnChange:false, closeOnSubmit:false}
    };

    static PARTS = {
        form:{template:"systems/Beyond/templates/item/sealed-artifact/sheet.hbs"}
    };

    get title() {
        return this.document.name || "Sealed Artifact";
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.item = this.document;
        context.system = this.document.system;
        context.editable = this.isEditable;
        context.modifierBlocks = [];
        context.gradeOptions = SEALED_ARTIFACT_GRADE_OPTIONS.map(option => ({...option, selected:Number(context.system.grade) === option.value}));
        context.effectTierOptions = SEALED_ARTIFACT_EFFECT_TIER_OPTIONS.map(option => ({...option, selected:String(context.system.effectTier) === option.value}));
        context.flawTypeOptions = SEALED_ARTIFACT_FLAW_OPTIONS;
        context.activeEffects = Array.from(context.system.activeEffects ?? []).map((effect, index) => {
            const poolType = SEALED_ARTIFACT_ACTIVE_POOL_TYPES[effect.poolType] ? effect.poolType : "ability";
            return {
                ...effect,
                index,
                poolType,
                customPool:Math.max(0, Math.min(100, Math.trunc(Number(effect.customPool ?? 1) || 0))),
                customPoolLabel:String(effect.customPoolLabel || "Custom Pool"),
                isAbilityPool:poolType === "ability",
                hasAttributePool:poolType === "ability" || poolType === "attribute",
                isCustomPool:poolType === "custom",
                poolTypeOptions:Object.entries(SEALED_ARTIFACT_ACTIVE_POOL_TYPES).map(([value, label]) => ({value, label:value === "ability" ? "Ability + Attribute" : label, selected:value === poolType})),
                attributeOptions:BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({value:option.value, label:option.label, selected:option.value === effect.attribute})),
                abilityOptions:[{value:"none", label:"None", selected:effect.ability === "none"}, ...BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({value:option.value, label:option.label, selected:option.value === effect.ability}))]
            };
        });
        context.passiveModifierEditor = await renderModifierEditor(
            context.system.mainEffect ?? {}, "mainEffect", "sealed-artifact-passive", this.isEditable, context.activeEffects
        );
        context.flaws = await Promise.all(getSealedArtifactFlaws(context.system).map(async (flaw, index) => ({
            ...flaw,
            displayIndex:index,
            modifierSectionKey:flaw.storage === "legacy" ? "flaw" : `flaws.${flaw.index}`,
            modifierEditor:await renderModifierEditor(
                flaw,
                flaw.storage === "legacy" ? "flaw" : `flaws.${flaw.index}`,
                `sealed-artifact-flaw-${flaw.storage}-${flaw.index}`,
                this.isEditable,
                context.activeEffects
            ),
            label:SEALED_ARTIFACT_FLAW_OPTIONS.find(option => option.value === flaw.type)?.label ?? flaw.type,
            rule:getSealedArtifactFlawRule(flaw.type, context.system.grade)
        })));
        return context;
    }

    _saveScrollPosition() {
        captureSheetViewState(this);
        const content = this.element.querySelector(".inventory-item-editor");
        if (content) this._savedScrollTop = content.scrollTop;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);
        bindModifierTypeSearch(this.element);
        const form = this.element.querySelector(".inventory-item-editor");
        if (form && Number.isFinite(this._savedScrollTop)) form.scrollTop = this._savedScrollTop;
        this.element.querySelectorAll("[data-sealed-artifact-field]").forEach(field => {
            field.addEventListener("change", event => void this._onFieldChange(event));
        });
        this.element.querySelectorAll("[data-sealed-artifact-active-effect-field]").forEach(field => {
            field.addEventListener("change", event => void this._onActiveEffectFieldChange(event));
        });
        this.element.querySelectorAll("[data-sealed-artifact-flaw-description]").forEach(field => {
            field.addEventListener("change", event => void this._onFlawDescriptionChange(event));
        });
        this.element.querySelectorAll("[data-add-sealed-artifact-flaw]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onAddFlaw(event);
            });
        });
        this.element.querySelectorAll("[data-remove-sealed-artifact-flaw]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onRemoveFlaw(event);
            });
        });
        this.element.querySelector("[data-add-sealed-artifact-active-effect]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._onAddActiveEffect();
        });
        this.element.querySelectorAll("[data-remove-sealed-artifact-active-effect]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onRemoveActiveEffect(event);
            });
        });

        const changeHandlers = [
            ["[data-advantage-modifier]", "_onModifierChange"],
            ["[data-advantage-attack-modifier]", "_onAttackModifierChange"],
            ["[data-advantage-tied-item-field]", "_onTiedItemFieldChange"],
            ["[data-advantage-unspecified-roll]", "_onUnspecifiedRollModifierChange"],
            ["[data-advantage-unspecified-roll-rule]", "_onUnspecifiedRollRuleFieldChange"],
            ["[data-advantage-special-roll]", "_onSpecialRollModifierChange"],
            ["[data-advantage-damage-penalty-reduction]", "_onDamagePenaltyReductionChange"],
            ["[data-advantage-movement-speed-increase]", "_onMovementSpeedIncreaseChange"],
            ["[data-advantage-mental-damage-buffer]", "_onMentalDamageBufferChange"],
            ["[data-advantage-sanity-penalty-reduction]", "_onSanityPenaltyReductionChange"],
            ["[data-advantage-digestion-target-reduction]", "_onDigestionTargetReductionChange"],
            ["[data-advantage-on-the-brink]", "_onOnTheBrinkModifierChange"],
            ["[data-advantage-new-resource-field]", "_onNewResourceFieldChange"],
            ["[data-advantage-additional-resource-field]", "_onAdditionalResourceFieldChange"],
            ["[data-advantage-integrity-recovery-entry-field]", "_onIntegrityRecoveryEntryChange"],
            ["[data-advantage-toggle-field], [data-advantage-toggle-tied-field]", "_onToggleFieldChange"],
            ["[data-advantage-add-modifier-target]", "_onModifierTargetChange"],
            ["[data-advantage-immunity]", "_onDamageImmunityChange"],
            ["[data-advantage-ability-category-field]", "_onAbilityCategoryChangeField"],
            ["[data-advantage-damage-conversion-field]", "_onDamageLevelConversionField"],
            ["[data-advantage-ignore-condition-levels]", "_onIgnoreConditionLevelChange"],
            ["[data-advantage-attribute-cap-field]", "_onAttributeCapIncreaseFieldChange"]
        ];
        for (const [selector, method] of changeHandlers) {
            this.element.querySelectorAll(`[data-sealed-artifact-modifier-section] ${selector}`).forEach(field => {
                field.addEventListener("change", event => void this._runModifierHandler(event, method));
            });
        }

        const clickHandlers = [
            ["[data-advantage-modifier-variation-action]", "_onModifierVariationAction"],
            ["[data-advantage-attack-variation-action]", "_onAttackVariationAction"],
            ["[data-advantage-unspecified-roll-action]", "_onUnspecifiedRollRuleAction"],
            ["[data-advantage-special-roll-action]", "_onSpecialRollVariationAction"],
            ["[data-advantage-tied-item-configure]", "_onTiedItemConfigure"],
            ["[data-advantage-additional-resource-action]", "_onAdditionalResourceAction"],
            ["[data-advantage-integrity-recovery-action]", "_onIntegrityRecoveryAction"],
            ["[data-advantage-new-resource-tied-action]", "_onNewResourceTiedAction"],
            ["[data-advantage-toggle-action]", "_onToggleAction"],
            ["[data-advantage-modifier-section-action]", "_onModifierSectionAction"],
            ["[data-advantage-damage-immunity-action]", "_onDamageImmunityAction"],
            ["[data-advantage-ability-category-action]", "_onAbilityCategoryChangeAction"],
            ["[data-advantage-damage-conversion-action]", "_onDamageLevelConversionAction"],
            ["[data-advantage-ignore-condition-action]", "_onIgnoreConditionAction"],
            ["[data-advantage-attribute-cap-action]", "_onAttributeCapIncreaseAction"]
        ];
        for (const [selector, method] of clickHandlers) {
            this.element.querySelectorAll(`[data-sealed-artifact-modifier-section] ${selector}`).forEach(button => {
                button.addEventListener("click", event => {
                    event.preventDefault();
                    event.stopPropagation();
                    void this._runModifierHandler(event, method);
                });
            });
        }
        this.form?.addEventListener("submit", event => event.preventDefault());
    }

    async _runModifierHandler(event, method) {
        if (!this.isEditable || typeof AdvantageSheet.prototype[method] !== "function") return;
        const section = event.currentTarget.closest("[data-sealed-artifact-modifier-section]")?.dataset.sealedArtifactModifierSection;
        if (!/^(?:mainEffect|flaw|flaws\.\d+)$/.test(String(section ?? ""))) return;
        const document = this.document;
        const existingItemDescriptor = Object.getOwnPropertyDescriptor(this, "item");
        const scopedItem = new Proxy(document, {
            get:(target, property) => {
                if (property === "system") return foundry.utils.getProperty(target.system, section) ?? {};
                if (property === "update") return changes => {
                    const scopedChanges = Object.fromEntries(Object.entries(changes ?? {}).map(([key, value]) => [
                        key.startsWith("system.") ? `system.${section}.${key.slice("system.".length)}` : key,
                        value
                    ]));
                    return target.update(scopedChanges);
                };
                return Reflect.get(target, property, target);
            }
        });
        try {
            // AdvantageSheet handlers use `this.item`. Shadow the base sheet alias
            // for this call while keeping `this` itself as the real sheet instance,
            // so Foundry's private document fields remain valid.
            Object.defineProperty(this, "item", {
                configurable:true,
                enumerable:existingItemDescriptor?.enumerable ?? true,
                writable:true,
                value:scopedItem
            });
            await AdvantageSheet.prototype[method].call(this, event);
        } catch (error) {
            console.error("Beyond | Could not save Sealed Artifact modifier", error);
            ui.notifications.error("Could not save this artifact modifier.");
        } finally {
            if (existingItemDescriptor) Object.defineProperty(this, "item", existingItemDescriptor);
            else delete this.item;
        }
    }

    _updateNewResource(resource) {
        return AdvantageSheet.prototype._updateNewResource.call(this, resource);
    }

    _getCustomModifierEntries(property, options) {
        return AdvantageSheet.prototype._getCustomModifierEntries.call(this, property, options);
    }

    _saveCustomModifierEntries(property, entries, options) {
        return AdvantageSheet.prototype._saveCustomModifierEntries.call(this, property, entries, options);
    }

    async _onFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = String(field.dataset.sealedArtifactField ?? "");
        if (!property) return;
        let value = field.type === "checkbox" ? field.checked : String(field.value ?? "");
        if (property === "name") value = String(value).trim().slice(0, 100);
        else if (property === "grade") {
            value = Number(value);
            if (!SEALED_ARTIFACT_GRADE_OPTIONS.some(option => option.value === value)) return;
        } else if (property === "effectTier") {
            value = String(value);
            if (!SEALED_ARTIFACT_EFFECT_TIER_OPTIONS.some(option => option.value === value)) return;
        } else if (property === "slots") {
            value = Math.max(0, Math.min(100, Math.trunc(Number(value) || 0)));
        } else if (property === "flaw.type") {
            value = String(value);
            if (value && !SEALED_ARTIFACT_FLAW_OPTIONS.some(option => option.value === value)) return;
        }
        else if (typeof value === "string") value = value.slice(0, 4000);
        this._saveScrollPosition();
        try {
            await this.document.update(property === "name" ? {name:value} : {[`system.${property}`]:value});
        } catch (error) {
            console.error("Beyond | Could not save Sealed Artifact", error);
            ui.notifications.error("Could not save this Sealed Artifact.");
        }
    }

    async _onAddActiveEffect() {
        if (!this.isEditable) return;
        const activeEffects = foundry.utils.deepClone(Array.from(this.document.system.activeEffects ?? []));
        activeEffects.push({name:"", poolType:"ability", attribute:"strength", ability:"talents.Initiative", difficulty:6, successEffect:""});
        this._saveScrollPosition();
        try {
            await this.document.update({"system.activeEffects":activeEffects});
        } catch (error) {
            console.error("Beyond | Could not add Sealed Artifact Active Effect", error);
            ui.notifications.error("Could not add this Active Effect.");
        }
    }

    async _onAddFlaw(event) {
        if (!this.isEditable) return;
        const type = String(event.currentTarget.dataset.addSealedArtifactFlaw ?? "");
        if (!SEALED_ARTIFACT_FLAW_OPTIONS.some(option => option.value === type)) return;
        const flaws = foundry.utils.deepClone(Array.from(this.document.system.flaws ?? []));
        flaws.push({type, description:"", markedScene:""});
        this._saveScrollPosition();
        try {
            await this.document.update({"system.flaws":flaws});
        } catch (error) {
            console.error("Beyond | Could not add Sealed Artifact Flaw", error);
            ui.notifications.error("Could not add this Flaw.");
        }
    }

    async _onRemoveFlaw(event) {
        if (!this.isEditable) return;
        const storage = String(event.currentTarget.dataset.flawStorage ?? "list");
        const index = Number(event.currentTarget.dataset.removeSealedArtifactFlaw);
        if (!Number.isInteger(index)) return;
        this._saveScrollPosition();
        try {
            if (storage === "legacy") {
                await this.document.update({"system.flaw.type":"", "system.flaw.description":"", "system.flaw.markedScene":""});
                return;
            }
            const flaws = foundry.utils.deepClone(Array.from(this.document.system.flaws ?? []));
            if (index < 0 || index >= flaws.length) return;
            flaws.splice(index, 1);
            await this.document.update({"system.flaws":flaws});
        } catch (error) {
            console.error("Beyond | Could not remove Sealed Artifact Flaw", error);
            ui.notifications.error("Could not remove this Flaw.");
        }
    }

    async _onFlawDescriptionChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const storage = String(field.dataset.flawStorage ?? "list");
        const index = Number(field.dataset.flawIndex);
        const previousDescription = storage === "legacy"
            ? String(this.document.system.flaw?.description ?? "")
            : String(this.document.system.flaws?.[index]?.description ?? "");
        const description = String(field.value ?? "").slice(0, 4000);
        this._saveScrollPosition();
        try {
            if (storage === "legacy") {
                await this.document.update({"system.flaw.description":description});
                return;
            }
            const flaws = foundry.utils.deepClone(Array.from(this.document.system.flaws ?? []));
            if (!Number.isInteger(index) || index < 0 || !flaws[index]) return;
            flaws[index].description = description;
            await this.document.update({"system.flaws":flaws});
        } catch (error) {
            console.error("Beyond | Could not save Sealed Artifact Flaw", error);
            ui.notifications.error("Could not save this Flaw.");
            field.value = previousDescription;
        }
    }

    async _onRemoveActiveEffect(event) {
        if (!this.isEditable) return;
        const index = Number(event.currentTarget.dataset.removeSealedArtifactActiveEffect);
        if (!Number.isInteger(index)) return;
        const activeEffects = foundry.utils.deepClone(Array.from(this.document.system.activeEffects ?? []));
        if (index < 0 || index >= activeEffects.length) return;
        activeEffects.splice(index, 1);
        this._saveScrollPosition();
        try {
            await this.document.update({"system.activeEffects":activeEffects});
        } catch (error) {
            console.error("Beyond | Could not remove Sealed Artifact Active Effect", error);
            ui.notifications.error("Could not remove this Active Effect.");
        }
    }

    async _onActiveEffectFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const index = Number(field.dataset.sealedArtifactActiveEffectIndex);
        const property = String(field.dataset.sealedArtifactActiveEffectField ?? "");
        const allowed = new Set(["name", "poolType", "attribute", "ability", "customPool", "customPoolLabel", "difficulty", "successEffect"]);
        if (!Number.isInteger(index) || index < 0 || !allowed.has(property)) return;
        const activeEffects = foundry.utils.deepClone(Array.from(this.document.system.activeEffects ?? []));
        if (!activeEffects[index]) return;
        const previousValue = activeEffects[index][property];
        let value = field.value;
        if (property === "name") value = String(value ?? "").trim().slice(0, 100);
        else if (property === "successEffect") value = String(value ?? "").slice(0, 4000);
        else if (property === "poolType") {
            value = String(value ?? "");
            if (!SEALED_ARTIFACT_ACTIVE_POOL_TYPES[value]) {
                field.value = String(previousValue ?? "");
                return;
            }
        } else if (property === "attribute") {
            value = String(value ?? "");
            if (!BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === value)) {
                field.value = String(previousValue ?? "");
                return;
            }
        } else if (property === "ability") {
            value = String(value ?? "");
            if (value !== "none" && !BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === value)) {
                field.value = String(previousValue ?? "");
                return;
            }
        } else if (property === "customPool") {
            value = Number(value);
            if (!Number.isInteger(value) || value < 0 || value > 100) {
                ui.notifications.warn("Custom pool must be a whole number from 0 to 100.");
                field.value = String(previousValue ?? 1);
                return;
            }
        } else if (property === "customPoolLabel") {
            value = String(value ?? "").trim().slice(0, 80);
        } else if (property === "difficulty") {
            value = Number(value);
            if (!Number.isInteger(value) || value < 3 || value > 10) {
                ui.notifications.warn("Active effect difficulty must be a whole number from 3 to 10.");
                field.value = String(activeEffects[index].difficulty ?? 6);
                return;
            }
        }
        activeEffects[index][property] = value;
        this._saveScrollPosition();
        try {
            await this.document.update({"system.activeEffects":activeEffects});
        } catch (error) {
            console.error("Beyond | Could not save Sealed Artifact Active Effect", error);
            ui.notifications.error("Could not save this Active Effect.");
            field.value = String(previousValue ?? "");
        }
    }
}
