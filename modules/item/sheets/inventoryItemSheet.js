import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    createDefaultAbilityModifiers,
    createDefaultAttributeModifiers
} from "../../models/beyonderPower.js";
import {getWeaponRangeMeters, INVENTORY_DAMAGE_TYPES, WEAPON_PROPERTIES} from "../../models/inventoryItems.js";
import {captureSheetViewState, preserveSheetViewState} from "../../sheets/sheetViewState.js";
import {cloneSheetData as cloneData} from "../modifierSheetHelpers.js";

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

function buildGroups(groups, options, settings) {
    return groups.map(group => ({
        label:group.label,
        options:options
            .filter(option => group.key === option.category || option.value.startsWith(`${group.key}.`))
            .map(option => {
                const setting = settings?.[option.fieldKey] ?? {};
                return {
                    ...option,
                    selected:setting.enabled === true,
                    modifier:Number(setting.modifier) || 0,
                    difficultyReduction:Math.max(-9, Math.min(9, Math.trunc(Number(setting.difficultyReduction) || 0))),
                    automaticSuccesses:Math.max(-100, Math.min(100, Math.trunc(Number(setting.automaticSuccesses) || 0))),
                    doubleDice:setting.doubleDice === true,
                    description:String(setting.description ?? "")
                };
            })
            .filter(option => option.selected)
    })).filter(group => group.options.length > 0);
}

function makeModifierBlock(system, key, label) {
    const section = system?.[key] ?? {};
    const abilityModifiers = section.abilityModifiers ?? createDefaultAbilityModifiers();
    const attributeModifiers = section.attributeModifiers ?? createDefaultAttributeModifiers();
    const available = (options, settings) => options
        .filter(option => settings?.[option.fieldKey]?.enabled !== true)
        .map(option => ({value:option.fieldKey, label:option.label}));

    const addSection = groups => groups.map(group => ({
        ...group,
        options:group.options.map(option => ({...option, modifierSection:key}))
    }));

    return {
        key,
        label,
        description:String(section.description ?? ""),
        abilityGroups:addSection(buildGroups(ABILITY_GROUPS, BEYONDER_POWER_ABILITY_OPTIONS, abilityModifiers)),
        attributeGroups:addSection(buildGroups(ATTRIBUTE_GROUPS, BEYONDER_POWER_ATTRIBUTE_OPTIONS, attributeModifiers)),
        availableAbilities:available(BEYONDER_POWER_ABILITY_OPTIONS, abilityModifiers),
        availableAttributes:available(BEYONDER_POWER_ATTRIBUTE_OPTIONS, attributeModifiers)
    };
}

export class InventoryItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes:["beyond", "inventory-item-sheet"],
        position:{width:640, height:760},
        window:{...super.DEFAULT_OPTIONS.window, resizable:true, minimizable:true},
        form:{...super.DEFAULT_OPTIONS.form, submitOnChange:true, closeOnSubmit:false}
    };

    static PARTS = {
        form:{template:"systems/Beyond/templates/item/inventory/sheet.hbs"}
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const system = this.item.system;
        const type = this.item.type;
        context.item = this.item;
        context.system = system;
        context.isWeapon = type === "Weapon";
        context.isArmor = type === "Armor";
        context.isOther = type === "Other";
        context.isContainer = type === "Container";
        context.isRanged = system.weaponType === "ranged";
        context.isMelee = system.weaponType !== "ranged";
        context.isShield = system.armorType === "shield";
        context.isArmorType = system.armorType !== "shield";
        const weaponRange = getWeaponRangeMeters(system);
        context.minimumRange = weaponRange?.minimum ?? Math.max(0, Number(system.minimumRange) || 0);
        context.maximumRange = weaponRange?.maximum ?? "";
        context.damageTypes = Object.entries(INVENTORY_DAMAGE_TYPES).map(([value, label]) => ({value, label, selected:system.damageType === value}));
        context.weaponTypes = [{value:"melee", label:"Melee"}, {value:"ranged", label:"Ranged"}]
            .map(option => ({...option, selected:system.weaponType === option.value}));
        context.meleeAttributes = [{value:"strength", label:"Strength"}, {value:"dexterity", label:"Dexterity"}]
            .map(option => ({...option, selected:(system.meleeAttribute ?? "strength") === option.value}));
        context.armorTypes = [{value:"armor", label:"Armor"}, {value:"shield", label:"Shield"}]
            .map(option => ({...option, selected:system.armorType === option.value}));
        context.armorLayers = [{value:"inner", label:"Inner layer"}, {value:"middle", label:"Middle layer"}, {value:"outer", label:"Outer layer"}]
            .map(option => ({...option, selected:(system.armorLayer ?? "middle") === option.value}));
        context.reloadActionTypes = [{value:"main", label:"Main"}, {value:"move", label:"Move"}]
            .map(option => ({...option, selected:system.reloadActionType === option.value}));
        context.weaponProperties = Object.entries(WEAPON_PROPERTIES).map(([key, description]) => ({
            key,
            label:key === "twoHanded" ? "Two-handed" : key.charAt(0).toUpperCase() + key.slice(1),
            description,
            selected:system.properties?.[key] === true
        }));
        context.modifierBlocks = context.isArmor ? [
            makeModifierBlock(system, "restriction", "Restriction"),
            makeModifierBlock(system, "socialImpact", "Social Impact")
        ] : context.isContainer ? [makeModifierBlock(system, "penalty", "Penalty")] : [];
        context.editable = this.isEditable;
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

        this.element.querySelectorAll("[data-inventory-field]").forEach(field => {
            field.addEventListener("change", event => void this._onFieldChange(event));
        });
        this.element.querySelectorAll("[data-inventory-modifier-field]").forEach(field => {
            field.addEventListener("change", event => void this._onModifierChange(event));
        });
        this.element.querySelectorAll("[data-inventory-add-modifier]").forEach(field => {
            field.addEventListener("change", event => void this._onAddModifier(event));
        });
        this.form?.addEventListener("submit", event => event.preventDefault());
    }

    async _onFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const property = String(field.dataset.inventoryField ?? "");
        if (!property) return;
        let value;
        if (field.type === "checkbox") value = field.checked;
        else if (field.type === "number") {
            if (field.value.trim() === "" && field.dataset.nullable === "true") value = null;
            else value = Number(field.value);
            const requiresWholeNumber = property !== "minimumRange" && property !== "maximumRange";
            if (value !== null && (!Number.isFinite(value) || (requiresWholeNumber && !Number.isSafeInteger(value)))) {
                ui.notifications.warn(requiresWholeNumber ? "Enter a whole number for this item field." : "Enter a valid range in metres.");
                field.value = String(foundry.utils.getProperty(this.item.system, property) ?? "");
                return;
            }
        } else value = String(field.value ?? "").trim();

        if (property === "name") value = String(value).slice(0, 100);
        if (property === "slots") value = Math.max(0, Math.min(100, Number(value) || 0));
        if (property === "damageModifier") value = Math.max(-100, Math.min(100, Number(value) || 0));
        if (property === "minimumRange" || property === "maximumRange") {
            if (value !== null) value = Math.max(0, Math.min(1000000, Number(value) || 0));
            const minimum = property === "minimumRange" ? value : Math.max(0, Number(this.item.system.minimumRange) || 0);
            const maximum = property === "maximumRange" ? value : this.item.system.maximumRange;
            if (property === "maximumRange" && maximum !== null && maximum !== undefined && maximum < minimum) value = minimum;
        }
        if (property === "defenseDice") value = Math.max(0, Math.min(100, Number(value) || 0));
        if (property === "minimumStrength") value = Math.max(0, Math.min(10, Number(value) || 0));
        if (property.startsWith("protection.")) value = Math.max(0, Math.min(100, Number(value) || 0));
        if (property === "reloadTurns" || property === "reloadActions") value = Math.max(1, Math.min(100, Number(value) || 1));
        if (property === "shots") value = Math.max(1, Math.min(100, Number(value) || 1));
        if (property === "reloadPeople" && value !== null) value = Math.max(1, Math.min(100, Number(value) || 1));
        if (property === "description" || property.endsWith(".description")) value = String(value ?? "").slice(0, 2000);
        if (property.endsWith(".description") && !property.startsWith("properties.")) value = String(value ?? "").slice(0, 200);

        let update = property === "name"
            ? {name:value}
            : {[`system.${property}`]:value};
        if (property === "minimumRange") {
            const currentRange = getWeaponRangeMeters(this.item.system);
            const maximum = currentRange?.maximum;
            if (maximum !== null && maximum !== undefined) update["system.maximumRange"] = Math.max(maximum, value);
            update["system.range"] = "";
        }
        if (property === "maximumRange") update["system.range"] = "";
        if (property === "shots") {
            const previousCapacity = Math.max(1, Math.trunc(Number(this.item.system.shots) || 1));
            const previousRemaining = Math.max(0, Math.trunc(Number(this.item.system.shotsRemaining ?? previousCapacity) || 0));
            update = {
                "system.shots":value,
                "system.shotsRemaining":previousRemaining >= previousCapacity ? value : Math.min(value, previousRemaining)
            };
        }
        this._saveScrollPosition();
        try {
            await this.item.update(update);
        } catch (error) {
            console.error("Beyond | Could not save inventory item", error);
            ui.notifications.error("Could not save this inventory item.");
        }
    }

    async _onModifierChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const section = field.dataset.inventoryModifierSection;
        const kind = field.dataset.inventoryModifierKind;
        const settingKey = field.dataset.inventoryModifierKey;
        if (!["restriction", "socialImpact", "penalty"].includes(section) || !["ability", "attribute"].includes(kind)) return;
        const options = kind === "attribute" ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!options.some(option => option.fieldKey === settingKey)) return;
        const settingsKey = kind === "attribute" ? "attributeModifiers" : "abilityModifiers";
        const settings = cloneData(this.item.system?.[section]?.[settingsKey] ?? (kind === "attribute" ? createDefaultAttributeModifiers() : createDefaultAbilityModifiers()));
        const setting = settings[settingKey] ??= {enabled:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
        const property = field.dataset.inventoryModifierField;
        let value;
        if (property === "enabled" || property === "doubleDice") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").trim().slice(0, 200);
        else {
            value = Number(field.value);
            const ranges = {modifier:[-100,100], difficultyReduction:[-9,9], automaticSuccesses:[-100,100]};
            const range = ranges[property];
            if (!range || !Number.isSafeInteger(value) || value < range[0] || value > range[1]) {
                ui.notifications.warn("Enter a valid whole number for this roll modifier.");
                field.value = String(setting[property] ?? 0);
                return;
            }
        }
        setting[property] = value;
        this._saveScrollPosition();
        try {
            await this.item.update({[`system.${section}.${settingsKey}`]:settings});
        } catch (error) {
            console.error("Beyond | Could not save inventory roll modifier", error);
            ui.notifications.error("Could not save this roll modifier.");
        }
    }

    async _onAddModifier(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const section = field.dataset.inventoryModifierSection;
        const kind = field.dataset.inventoryModifierKind;
        const key = String(field.value ?? "");
        field.value = "";
        if (!["restriction", "socialImpact", "penalty"].includes(section) || !["ability", "attribute"].includes(kind)) return;
        const options = kind === "attribute" ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!options.some(option => option.fieldKey === key)) return;
        const settingsKey = kind === "attribute" ? "attributeModifiers" : "abilityModifiers";
        const defaults = kind === "attribute" ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        const settings = cloneData(this.item.system?.[section]?.[settingsKey] ?? defaults());
        settings[key] ??= {enabled:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
        settings[key].enabled = true;
        this._saveScrollPosition();
        try {
            await this.item.update({[`system.${section}.${settingsKey}`]:settings});
        } catch (error) {
            console.error("Beyond | Could not add inventory roll modifier", error);
            ui.notifications.error("Could not add this roll modifier.");
        }
    }
}
