import {
    ADVANTAGE_POLARITIES,
    getAdvantageIcon
} from "../models/advantage.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_MODIFIER_TYPES,
    DAMAGE_TYPE_OPTIONS,
    DAMAGE_IMMUNITY_EFFECTS,
    createDefaultAbilityModifiers,
    createDefaultAttributeModifiers,
    createDefaultDamageImmunities,
    createDefaultAttackModifiers,
    normalizeAttackModifiers,
    normalizeDamageImmunities,
    normalizeIntegrityRecovery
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

function buildGroups(groups, options, settings) {
    return groups.map(group => ({
        key:group.key,
        label:group.label,
        options:options
            .filter(option => group.key === option.category || option.value.startsWith(`${group.key}.`))
            .map(option => {
                const setting = settings?.[option.fieldKey] ?? {};
                return {
                    ...option,
                    selected:setting.enabled === true,
                    activeByDefault:setting.activeByDefault === true,
                    modifier:Number(setting.modifier) || 0,
                    difficultyReduction:Math.max(0, Math.min(9, Math.trunc(Number(setting.difficultyReduction) || 0))),
                    automaticSuccesses:Math.max(0, Math.min(100, Math.trunc(Number(setting.automaticSuccesses) || 0))),
                    doubleDice:setting.doubleDice === true,
                    description:String(setting.description ?? "")
                };
            })
            .filter(option => option.selected)
    })).filter(group => group.options.length > 0);
}

function getModifierTypes(system) {
    const types = new Set(Array.from(system?.modifierTypes ?? []));
    if (system?.modifierTypesConfigured === true) return types;
    if (Object.values(system?.abilityModifiers ?? {}).some(setting => setting?.enabled === true)) types.add("abilities");
    if (Object.values(system?.attributeModifiers ?? {}).some(setting => setting?.enabled === true)) types.add("attributes");
    const attackModifiers = normalizeAttackModifiers(system?.attackModifiers);
    if (system?.attackModifiersConfigured === true || Object.values(attackModifiers).some(setting =>
        setting.modifier || setting.difficultyReduction || setting.automaticSuccesses || setting.description
    )) types.add("attackModifiers");
    if (system?.integrityRecovery?.enabled === true) types.add("integrityRecovery");
    const immunities = normalizeDamageImmunities(system?.damageImmunities);
    if (Object.values(immunities).some(entry => entry.rules.length > 0)) types.add("damageImmunities");
    if (String(system?.endOfRoundCard ?? "").trim()) types.add("endOfRoundCard");
    return types;
}

function makeModifierSectionContext(system) {
    const types = getModifierTypes(system);
    return {
        abilities:types.has("abilities"),
        attributes:types.has("attributes"),
        attackModifiers:types.has("attackModifiers"),
        integrityRecovery:types.has("integrityRecovery"),
        damageImmunities:types.has("damageImmunities"),
        endOfRoundCard:types.has("endOfRoundCard")
    };
}

function makeAvailableOptions(options, settings) {
    return options
        .filter(option => settings?.[option.fieldKey]?.enabled !== true)
        .map(option => ({value:option.fieldKey, label:option.label}));
}

function buildDamageImmunityOptions(settings) {
    const source = normalizeDamageImmunities(settings);
    return DAMAGE_TYPE_OPTIONS.map(option => {
        const typeSettings = source[option.value];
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

function cloneData(value) {
    return foundry.utils.deepClone(value ?? {});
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
        form:{template:"systems/Beyond/templates/item/advantage-sheet.hbs"}
    };

    get title() {
        return this.item.name || "Advantage / Disadvantage";
    }

    _saveScrollPosition() {
        captureSheetViewState(this);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const system = this.item.system;

        context.item = this.item;
        context.system = system;
        context.integrityRecovery = normalizeIntegrityRecovery(system.integrityRecovery);
        context.attackModifiers = normalizeAttackModifiers(system.attackModifiers);
        context.editable = this.isEditable;
        context.polarityOptions = Object.entries(ADVANTAGE_POLARITIES).map(([value, label]) => ({
            value,
            label,
            selected:system.polarity === value
        }));
        context.abilityGroups = buildGroups(
            ABILITY_GROUPS,
            BEYONDER_POWER_ABILITY_OPTIONS,
            system.abilityModifiers
        );
        context.attributeGroups = buildGroups(
            ATTRIBUTE_GROUPS,
            BEYONDER_POWER_ATTRIBUTE_OPTIONS,
            system.attributeModifiers
        );
        context.modifierSections = makeModifierSectionContext(system);
        context.availableModifierTypes = Object.entries(BEYONDER_MODIFIER_TYPES)
            .filter(([type]) => type !== "newResource" && !context.modifierSections[type])
            .map(([value, label]) => ({value, label}));
        context.availableAbilities = makeAvailableOptions(BEYONDER_POWER_ABILITY_OPTIONS, system.abilityModifiers);
        context.availableAttributes = makeAvailableOptions(BEYONDER_POWER_ATTRIBUTE_OPTIONS, system.attributeModifiers);
        context.damageImmunities = buildDamageImmunityOptions(system.damageImmunities);

        return context;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);

        this.element.querySelectorAll("[data-advantage-field]").forEach(field => {
            field.addEventListener("change", event => void this._onFieldChange(event));
        });
        this.element.querySelectorAll("[data-advantage-modifier]").forEach(field => {
            field.addEventListener("change", event => void this._onModifierChange(event));
        });
        this.element.querySelectorAll("[data-advantage-attack-modifier]").forEach(field => {
            field.addEventListener("change", event => void this._onAttackModifierChange(event));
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

            if (property === "applicableDuringRoll") {
                await this.item.update({"system.applicableDuringRoll":field.checked});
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
        const isAttribute = property.startsWith("attribute");
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!options.some(option => option.fieldKey === settingKey)) return;

        const settingsKey = isAttribute ? "attributeModifiers" : "abilityModifiers";
        const configuredKey = isAttribute ? "attributeModifiersConfigured" : "abilityModifiersConfigured";
        const defaults = isAttribute ? createDefaultAttributeModifiers : createDefaultAbilityModifiers;
        const settings = cloneData(this.item.system[settingsKey] ?? defaults());
        settings[settingKey] ??= {enabled:false, activeByDefault:false, modifier:0, difficultyReduction:0, automaticSuccesses:0, doubleDice:false, description:""};
        const modifierType = isAttribute ? "attributes" : "abilities";

        let value;
        if (property.endsWith("Enabled")) {
            value = field.checked;
            settings[settingKey].enabled = value;
        } else if (property.endsWith("ActiveByDefault")) {
            value = field.checked;
            settings[settingKey].activeByDefault = value;
        } else if (property.endsWith("Modifier")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < -100 || value > 100) {
                ui.notifications.warn("Roll modifiers must be whole numbers between -100 and 100.");
                field.value = String(settings[settingKey].modifier ?? 0);
                return;
            }
            settings[settingKey].modifier = value;
        } else if (property.endsWith("DifficultyReduction")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 0 || value > 9) {
                ui.notifications.warn("Difficulty reduction must be a whole number from 0 to 9.");
                field.value = String(settings[settingKey].difficultyReduction ?? 0);
                return;
            }
            settings[settingKey].difficultyReduction = value;
        } else if (property.endsWith("AutomaticSuccesses")) {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 0 || value > 100) {
                ui.notifications.warn("Automatic successes must be whole numbers from 0 to 100.");
                field.value = String(settings[settingKey].automaticSuccesses ?? 0);
                return;
            }
            settings[settingKey].automaticSuccesses = value;
        } else if (property.endsWith("DoubleDice")) {
            value = field.checked;
            settings[settingKey].doubleDice = value;
        } else if (property.endsWith("Description")) {
            settings[settingKey].description = String(field.value ?? "").slice(0, 200);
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

    async _onModifierTargetChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const type = field.dataset.advantageAddModifierTarget;
        const settingKey = String(field.value ?? "");
        if (!settingKey) return;
        field.value = "";
        const isAttribute = type === "attribute";
        const options = isAttribute ? BEYONDER_POWER_ATTRIBUTE_OPTIONS : BEYONDER_POWER_ABILITY_OPTIONS;
        if (!options.some(option => option.fieldKey === settingKey)) return;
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

    async _onModifierSectionAction(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const action = button.dataset.advantageModifierSectionAction;
        const type = button.dataset.advantageModifierType;
        if (!Object.hasOwn(BEYONDER_MODIFIER_TYPES, type) || type === "newResource" || !["add", "remove"].includes(action)) return;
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
        } else if (type === "integrityRecovery") {
            const integrityRecovery = normalizeIntegrityRecovery(this.item.system.integrityRecovery);
            integrityRecovery.enabled = action === "add";
            integrityRecovery.levels = null;
            update["system.integrityRecovery"] = integrityRecovery;
            update["system.integrityRecoveryConfigured"] = true;
        } else if (type === "damageImmunities") {
            if (action === "remove") update["system.damageImmunities"] = createDefaultDamageImmunities();
            update["system.damageImmunitiesConfigured"] = true;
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
        const property = field.dataset.advantageAttackModifier;
        if (!Object.hasOwn({attack:1, damage:1}, track) ||
            !Object.hasOwn({modifier:1, difficultyReduction:1, automaticSuccesses:1, activeByDefault:1, description:1}, property)) return;
        let value;
        if (property === "activeByDefault") value = field.checked;
        else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else {
            value = Number(field.value);
            const [minimum, maximum] = property === "modifier" ? [-100, 100] : property === "difficultyReduction" ? [0, 9] : [0, 100];
            if (!Number.isInteger(value) || value < minimum || value > maximum) {
                ui.notifications.warn(`Attack modifier must be a whole number from ${minimum} to ${maximum}.`);
                field.value = String(normalizeAttackModifiers(this.item.system.attackModifiers)[track][property] ?? 0);
                return;
            }
        }
        const settings = normalizeAttackModifiers(this.item.system.attackModifiers);
        settings[track][property] = value;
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

    async _onDamageImmunityChange(event) {
        if (!this.isEditable) return;
        this._saveScrollPosition();

        const field = event.currentTarget;
        const property = field.dataset.advantageImmunity;
        const damageType = field.dataset.advantageDamageType;
        const ruleIndex = Number(field.dataset.advantageDamageRuleIndex);
        if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;
        if (!Number.isInteger(ruleIndex) || ruleIndex < 0) return;

        let value;
        if (property === "effect") {
            if (!Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, field.value)) return;
            value = field.value;
        } else if (property === "amount") {
            value = Number(field.value);
            if (!Number.isInteger(value) || value < 1 || value > 100) {
                ui.notifications.warn("Damage reduction must be a whole number from 1 to 100.");
                const settings = normalizeDamageImmunities(this.item.system.damageImmunities);
                field.value = String(settings[damageType]?.rules?.[ruleIndex]?.amount ?? 1);
                return;
            }
        } else if (property === "changeTo") {
            if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === field.value)) return;
            value = field.value;
        } else if (property === "description") value = String(field.value ?? "").slice(0, 200);
        else return;

        const settings = normalizeDamageImmunities(this.item.system.damageImmunities);
        const rule = settings[damageType]?.rules?.[ruleIndex];
        if (!rule) return;
        rule[property] = value;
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
        if (!DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return;

        const settings = normalizeDamageImmunities(this.item.system.damageImmunities);
        const rules = settings[damageType].rules;
        if (action === "add") rules.push({effect:"reduce", amount:1, changeTo:"bashing", description:""});
        else if (action === "remove" && Number.isInteger(ruleIndex) && rules[ruleIndex]) rules.splice(ruleIndex, 1);
        else return;

        try {
            await this.item.update({"system.damageImmunities":settings});
        } catch (error) {
            console.error("Beyond | Could not update Advantage / Disadvantage damage immunity", error);
            ui.notifications.error("Could not save this Damage Immunity.");
        }
    }
}
