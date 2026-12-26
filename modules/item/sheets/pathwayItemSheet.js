
import {getSequenceTier} from "../../models/pathwayItem.js";
import {BEYONDER_POWER_ABILITY_OPTIONS} from "../../models/beyonderPower.js";
import {captureSheetViewState, preserveSheetViewState} from "../../sheets/sheetViewState.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ItemSheetV2} = foundry.applications.sheets;

const MYTHIC_ATTRIBUTE_GROUPS = [
    {key:"physical", label:"Physical", attributes:[
        {key:"strength", label:"Strength"}, {key:"dexterity", label:"Dexterity"}, {key:"stamina", label:"Stamina"}
    ]},
    {key:"social", label:"Social", attributes:[
        {key:"presence", label:"Presence"}, {key:"manipulation", label:"Manipulation"}, {key:"appearance", label:"Appearance"}
    ]},
    {key:"mental", label:"Mental", attributes:[
        {key:"perception", label:"Perception"}, {key:"intelligence", label:"Intelligence"}, {key:"wisdom", label:"Wisdom"}
    ]}
];

export class PathwayItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

    /* ==========================================
       DEFAULT OPTIONS
    ========================================== */

    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ["beyond", "pathway-item"],
        position: {width: 1000, height: 850},
        editPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
        window: {
            ...super.DEFAULT_OPTIONS.window,
            title: "",
            resizable: true,
            minimizable: true
        },
        form: {
            ...super.DEFAULT_OPTIONS.form,
            submitOnChange: false,
            closeOnSubmit: false
        }
    };


    /* ==========================================
       TEMPLATE
    ========================================== */

    static PARTS = {
        form: {
            template: "systems/Beyond/templates/item/pathway/sheet.hbs"
        }
    };


    /* ==========================================
       TITLE AND EDIT PERMISSIONS
    ========================================== */

    get title() {
        return this.item.name;
    }

    /**
     * The GM can edit the Pathway Item only when:
     * - The user is a GM.
     * - The individual Item is unlocked.
     * - The containing compendium is unlocked, if applicable.
     */
    get canEditPathway() {
        if (!game.user.isGM || this.item.system.locked !== false) {
            return false;
        }

        const pack = this.item.pack
            ? game.packs.get(this.item.pack)
            : null;

        return !pack || !pack.locked;
    }


    /* ==========================================
       PREPARE CONTEXT
    ========================================== */

    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        const itemData = this.item.system.toObject();

        context.item = this.item;
        context.mythicalQuality = itemData.mythicalQuality ?? "";
        context.mythicalBurden = itemData.mythicalBurden ?? "";
        context.isGM = game.user.isGM;
        context.locked = this.item.system.locked !== false;
        context.editable = this.canEditPathway;

        // Pathway Profiles.
        context.profiles = [
            {value: "mystic", label: "Mystic"},
            {value: "mixed", label: "Mixed"},
            {value: "corporeal", label: "Corporeal"}
        ].map(profile => ({
            ...profile,
            selected: profile.value === itemData.profile
        }));
        const mythicPools = itemData.mythicProfile?.pools ?? {};
        context.mythicAttributeGroups = MYTHIC_ATTRIBUTE_GROUPS.map(group => ({
            ...group,
            attributes:group.attributes.map(attribute => {
                const rawOrder = mythicPools[attribute.key]?.order;
                const numericOrder = Number(rawOrder);
                return {
                    ...attribute,
                    dice:Math.max(0, Math.min(5, Math.trunc(Number(mythicPools[attribute.key]?.dice) || 0))),
                    order:rawOrder !== null && rawOrder !== undefined && rawOrder !== "" &&
                        Number.isInteger(numericOrder) && numericOrder >= 1 && numericOrder <= 9
                        ? numericOrder
                        : null
                };
            })
        }));
        context.mythicSignatureAbilities = [
            {key:"first", label:"Signature Ability 1"},
            {key:"second", label:"Signature Ability 2"}
        ].map(entry => ({
            ...entry,
            options:BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({
                ...option,
                selected:option.value === itemData.mythicProfile?.signatureAbilities?.[entry.key]
            }))
        }));

        // Sequence information and automatically calculated tiers.
        context.sequences = (itemData.sequences ?? []).map((sequence, index) => {
            const advancements = sequence.attributeAdvancements ?? {};
            const attributeIncreases = MYTHIC_ATTRIBUTE_GROUPS.flatMap(group =>
                group.attributes.map(attribute => {
                    const advancement = advancements[group.key]?.[attribute.key] ?? {};
                    const levels = Math.max(0, Math.trunc(Number(advancement.levels) || 0));
                    const ceiling = advancement.ceiling === null || advancement.ceiling === undefined || advancement.ceiling === ""
                        ? null
                        : Math.max(1, Math.min(10, Math.trunc(Number(advancement.ceiling) || 1)));
                    if (levels <= 0 && ceiling === null) return null;

                    const text = [
                        levels > 0 ? `${attribute.label} +${levels}` : attribute.label,
                        ceiling !== null ? `Cap ${ceiling}` : ""
                    ].filter(Boolean).join(" · ");
                    return {
                        ...attribute,
                        levels,
                        ceiling,
                        text,
                        description:levels > 0
                            ? `${attribute.label} increases by ${levels}${ceiling !== null ? `, with a ceiling of ${ceiling}` : ""}`
                            : `${attribute.label} ceiling is ${ceiling}`
                    };
                })
            ).filter(Boolean);

            return {
                ...sequence,
                index,
                tier: getSequenceTier(sequence.number),
                attributeIncreases,
                expanded:index === 0
            };
        });

        return context;
    }


    /* ==========================================
       PRESERVE SHEET VIEW STATE
    ========================================== */

    _captureSheetState() {
        captureSheetViewState(this);
    }


    /* ==========================================
       RENDER AND EVENT LISTENERS
    ========================================== */

    async _onRender(context, options) {
        await super._onRender(context, options);
        preserveSheetViewState(this);

        // Individual Item Lock.
        this.element.querySelector("[data-action='toggle-lock']")
            ?.addEventListener("click", event => this._onToggleLock(event));

        // Pathway Image Picker.
        this.element.querySelector("[data-action='pick-image']")
            ?.addEventListener("click", event => this._onPickImage(event));

        // All editable fields.
        this.element.querySelectorAll("[data-pathway-field]").forEach(field => {
            const mythicDescription = field.dataset.mythicProperty === "mythicQuality" ||
                field.dataset.mythicProperty === "mythicBurden";
            if (!mythicDescription) {
                field.addEventListener("change", event => this._onFieldChange(event));
                return;
            }

            field.dataset.pathwaySavedValue = field.value;
            const saveDescription = event => {
                if (field.value === field.dataset.pathwaySavedValue) return;
                field.dataset.pathwaySavedValue = field.value;
                void this._onFieldChange(event);
            };
            field.addEventListener("change", saveDescription);
            field.addEventListener("blur", saveDescription);
        });

        // Prevent accidental form submission.
        this.form?.addEventListener("submit", event => event.preventDefault());

    }


    /* ==========================================
       PATHWAY IMAGE PICKER
    ========================================== */

    async _onPickImage(event) {
        event.preventDefault();

        if (!this.canEditPathway) return;

        const FilePicker = foundry.applications.apps.FilePicker;

        const picker = new FilePicker({
            type: "image",
            current: this.item.img,

            callback: async path => {
                if (!path || !this.canEditPathway) return;

                this._captureSheetState();

                try {
                    await this.item.update({
                        img: path
                    });
                } catch (error) {
                    console.error("Beyond | Could not update Pathway image", error);
                    ui.notifications.error("Could not update Pathway image.");
                }
            }
        });

        await picker.render({force: true});
    }


    /* ==========================================
       INDIVIDUAL ITEM LOCK
    ========================================== */

    async _onToggleLock(event) {
        event.preventDefault();

        if (!game.user.isGM) return;

        this._captureSheetState();

        // Check whether the containing compendium is locked.
        const pack = this.item.pack
            ? game.packs.get(this.item.pack)
            : null;

        if (pack?.locked) {
            ui.notifications.warn(
                "Unlock the Pathways compendium before editing its Items."
            );
            return;
        }

        try {
            const nextLocked = this.item.system.locked !== false;

            await this.item.update({
                "system.locked": !nextLocked
            });

        } catch (error) {
            console.error("Beyond | Could not toggle Pathway lock", error);
            ui.notifications.error("Could not update Pathway lock.");
        }
    }


    /* ==========================================
       FIELD CHANGE HANDLER
    ========================================== */

    async _onFieldChange(event) {
        if (!this.canEditPathway) return;

        this._captureSheetState();

        const field = event.currentTarget;
        const fieldType = field.dataset.pathwayField;

        let value = field.value;

        // Validate sequence-specific advancement values.
        if (fieldType === "sequence") {
            const property = field.dataset.sequenceProperty;

            if (!property) return;

            // Ceiling can be left blank to indicate no override.
            if (property.endsWith(".ceiling")) {
                value = value.trim() === "" ? null : Number(value);

                if (
                    value !== null &&
                    (!Number.isInteger(value) || value < 1 || value > 10)
                ) {
                    ui.notifications.warn(
                        "Attribute ceilings must be between 1 and 10."
                    );
                    return;
                }
            }

            // Levels must be whole numbers between 0 and 10.
            else if (property.endsWith(".levels")) {
                value = Number(value);

                if (!Number.isInteger(value) || value < 0 || value > 10) {
                    ui.notifications.warn(
                        "Attribute advancements must be between 0 and 10."
                    );
                    return;
                }
            }

            // Sequence names remain strings.
        }

        try {

            // Pathway Name.
            if (fieldType === "name") {
                await this.item.update({
                    name: value
                });

                return;
            }

            // Pathway Profile.
            if (fieldType === "profile") {
                await this.item.update({
                    "system.profile": value
                });

                return;
            }

            // Pathway Authorities.
            if (fieldType === "authorities") {
                await this.item.update({
                    "system.authorities": value
                });

                return;
            }

            // Mythical Form profile fields.
            if (fieldType === "mythic") {
                const property = field.dataset.mythicProperty;
                if (!property) return;

                if (property === "mythicQuality" || property === "mythicBurden") {
                    const qualityField = this.element.querySelector('[data-mythic-property="mythicQuality"]');
                    const burdenField = this.element.querySelector('[data-mythic-property="mythicBurden"]');
                    const mythicalQuality = String(qualityField?.value ?? this.item.system.mythicalQuality ?? "");
                    const mythicalBurden = String(burdenField?.value ?? this.item.system.mythicalBurden ?? "");
                    await this.item.update({
                        "system.mythicalQuality":mythicalQuality,
                        "system.mythicalBurden":mythicalBurden
                    });
                    return;
                }

                if (property.endsWith(".dice")) {
                    value = Number(value);
                    if (!Number.isInteger(value) || value < 0 || value > 5) {
                        ui.notifications.warn("Mythic Dice allocations must be between 0 and 5.");
                        return;
                    }
                } else if (property.endsWith(".order")) {
                    value = String(value).trim() === "" ? null : Number(value);
                    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 9)) {
                        ui.notifications.warn("Mythic Dice order must be between 1 and 9.");
                        return;
                    }
                } else if (property === "mythicProfile.signatureAbilities.first" || property === "mythicProfile.signatureAbilities.second") {
                    const otherKey = property.endsWith(".first") ? "second" : "first";
                    const otherAbility = this.item.system.mythicProfile?.signatureAbilities?.[otherKey] ?? "";
                    if (value && value === otherAbility) {
                        ui.notifications.warn("Choose two different Signature Abilities.");
                        return;
                    }
                }

                await this.item.update({[`system.${property}`]:value});
                return;
            }

            // Sequence-specific information.
            if (fieldType === "sequence") {
                const index = Number(field.dataset.sequenceIndex);
                const property = field.dataset.sequenceProperty;

                const sequences = foundry.utils.deepClone(
                    this.item.system.toObject().sequences ?? []
                );

                if (
                    !Number.isInteger(index) ||
                    index < 0 ||
                    !sequences[index] ||
                    !property
                ) {
                    return;
                }

                // Update the requested sequence property.
                foundry.utils.setProperty(
                    sequences[index],
                    property,
                    value
                );

                // Save the updated sequence array.
                await this.item.update({
                    "system.sequences": sequences
                });
            }

        } catch (error) {
            console.error("Beyond | Could not update Pathway Item", error);
            ui.notifications.error("Could not save Pathway Item changes.");
        }
    }
}
