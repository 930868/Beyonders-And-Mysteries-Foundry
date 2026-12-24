import {
    BEYONDER_MODIFIER_TYPES,
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    normalizeAttackModifiers,
    normalizeDamagePenaltyReduction,
    normalizeIgnoreConditions,
    normalizeIntegrityRecovery,
    normalizeNewResource,
    normalizeOnTheBrinkModifier,
    normalizeRollModifierSettings,
    normalizeSanityPenaltyReduction,
    normalizeUnspecifiedRollModifier
} from "../models/beyonderPower.js";
import {AdvantageSheet, getModifierTypes} from "./advantageSheet.js";
import {
    ABILITY_GROUPS,
    ATTRIBUTE_GROUPS,
    buildDamageImmunityOptions,
    buildIgnoreConditionOptions,
    buildModifierGroups,
    makeAvailableModifierOptions,
    makeModifierSectionContext,
    makeNewResourceContext
} from "./modifierSheetHelpers.js";
import {captureSheetViewState, preserveSheetViewState} from "../sheets/sheetViewState.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ItemSheetV2} = foundry.applications.sheets;

function makeModifierContext(system, editable) {
    const modifierSections = makeModifierSectionContext(getModifierTypes(system));
    const ignoreConditionContext = buildIgnoreConditionOptions(system.ignoreConditions);
    return {
        item:{name:"Artifact Modifier", type:"Advantage", img:""},
        system,
        isModifierMark:false,
        editable,
        integrityRecovery:normalizeIntegrityRecovery(system.integrityRecovery),
        attackModifiers:normalizeAttackModifiers(system.attackModifiers),
        unspecifiedRoll:normalizeUnspecifiedRollModifier(system.unspecifiedRoll),
        stabilityRollModifier:normalizeRollModifierSettings(system.stabilityRollModifier),
        determinationRollModifier:normalizeRollModifierSettings(system.determinationRollModifier),
        sequenceRollModifier:normalizeRollModifierSettings(system.sequenceRollModifier),
        damagePenaltyReduction:normalizeDamagePenaltyReduction(system.damagePenaltyReduction),
        sanityPenaltyReduction:normalizeSanityPenaltyReduction(system.sanityPenaltyReduction),
        onTheBrinkModifier:normalizeOnTheBrinkModifier(system.onTheBrinkModifier),
        newResource:makeNewResourceContext(system.newResource),
        abilityGroups:buildModifierGroups(ABILITY_GROUPS, BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers, {allLabel:"All Abilities"}),
        attributeGroups:buildModifierGroups(ATTRIBUTE_GROUPS, BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers, {allLabel:"All Attributes"}),
        modifierSections,
        availableModifierTypes:Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => !modifierSections[type])
            .map(([value, label]) => ({value, label})),
        availableAbilities:makeAvailableModifierOptions(BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers, "All Abilities"),
        availableAttributes:makeAvailableModifierOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers, "All Attributes"),
        damageImmunities:buildDamageImmunityOptions(system.damageImmunities),
        ignoreConditions:ignoreConditionContext.selected,
        availableIgnoreConditions:ignoreConditionContext.available
    };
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
        form:{template:"systems/Beyond/templates/item/sealed-artifact-sheet.hbs"}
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

        for (const [key, label] of [["mainEffect", "Main Effect"], ["flaw", "Flaw"]]) {
            const effect = this.document.system?.[key] ?? {};
            const rendered = await renderTemplate("systems/Beyond/templates/item/advantage-sheet.hbs", makeModifierContext(effect, this.isEditable));
            const parsed = new DOMParser().parseFromString(rendered, "text/html");
            const modifierEditor = parsed.querySelector(".beyonder-power-version");
            modifierEditor?.querySelectorAll("[data-view-state-key]").forEach(element => {
                element.dataset.viewStateKey = `sealed-artifact-${key}-${element.dataset.viewStateKey}`;
            });
            context.modifierBlocks.push({
                key,
                label,
                description:String(effect.description ?? ""),
                modifierEditor:modifierEditor
                    ? `<div data-sealed-artifact-modifier-section="${key}">${modifierEditor.outerHTML}</div>`
                    : ""
            });
        }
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
        const form = this.element.querySelector(".inventory-item-editor");
        if (form && Number.isFinite(this._savedScrollTop)) form.scrollTop = this._savedScrollTop;
        this.element.querySelectorAll("[data-sealed-artifact-field]").forEach(field => {
            field.addEventListener("change", event => void this._onFieldChange(event));
        });

        const changeHandlers = [
            ["[data-advantage-modifier]", "_onModifierChange"],
            ["[data-advantage-attack-modifier]", "_onAttackModifierChange"],
            ["[data-advantage-unspecified-roll]", "_onUnspecifiedRollModifierChange"],
            ["[data-advantage-unspecified-roll-rule]", "_onUnspecifiedRollRuleFieldChange"],
            ["[data-advantage-special-roll]", "_onSpecialRollModifierChange"],
            ["[data-advantage-damage-penalty-reduction]", "_onDamagePenaltyReductionChange"],
            ["[data-advantage-sanity-penalty-reduction]", "_onSanityPenaltyReductionChange"],
            ["[data-advantage-digestion-target-reduction]", "_onDigestionTargetReductionChange"],
            ["[data-advantage-on-the-brink]", "_onOnTheBrinkModifierChange"],
            ["[data-advantage-new-resource-field]", "_onNewResourceFieldChange"],
            ["[data-advantage-add-modifier-target]", "_onModifierTargetChange"],
            ["[data-advantage-immunity]", "_onDamageImmunityChange"],
            ["[data-advantage-ignore-condition-levels]", "_onIgnoreConditionLevelChange"]
        ];
        for (const [selector, method] of changeHandlers) {
            this.element.querySelectorAll(`[data-sealed-artifact-modifier-section] ${selector}`).forEach(field => {
                field.addEventListener("change", event => void this._runModifierHandler(event, method));
            });
        }

        const clickHandlers = [
            ["[data-advantage-unspecified-roll-action]", "_onUnspecifiedRollRuleAction"],
            ["[data-advantage-new-resource-tied-action]", "_onNewResourceTiedAction"],
            ["[data-advantage-modifier-section-action]", "_onModifierSectionAction"],
            ["[data-advantage-damage-immunity-action]", "_onDamageImmunityAction"],
            ["[data-advantage-ignore-condition-action]", "_onIgnoreConditionAction"]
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
        if (!["mainEffect", "flaw"].includes(section)) return;
        const document = this.document;
        const existingItemDescriptor = Object.getOwnPropertyDescriptor(this, "item");
        const scopedItem = new Proxy(document, {
            get:(target, property) => {
                if (property === "system") return target.system?.[section] ?? {};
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

    async _onFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = String(field.dataset.sealedArtifactField ?? "");
        if (!property) return;
        let value = field.type === "checkbox" ? field.checked : String(field.value ?? "");
        if (property === "name") value = String(value).trim().slice(0, 100);
        else if (typeof value === "string") value = value.slice(0, 4000);
        this._saveScrollPosition();
        try {
            await this.document.update(property === "name" ? {name:value} : {[`system.${property}`]:value});
        } catch (error) {
            console.error("Beyond | Could not save Sealed Artifact", error);
            ui.notifications.error("Could not save this Sealed Artifact.");
        }
    }
}
