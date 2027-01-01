import {rollD10Pool} from "../rolls/roll.js";
import {captureSheetViewState, preserveSheetViewState} from "../sheets/sheetViewState.js";
import {SHIP_ROLE_DEFINITIONS} from "./models/ship.js";
import {DAMAGE_TYPE_LABELS} from "../models/damageTypes.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ActorSheetV2} = foundry.applications.sheets;

const ATTRIBUTE_LABELS = Object.freeze({
    strength:"Strength",
    dexterity:"Dexterity",
    stamina:"Stamina",
    presence:"Presence",
    manipulation:"Manipulation",
    appearance:"Appearance",
    perception:"Perception",
    intelligence:"Intelligence",
    wisdom:"Wisdom"
});

const ATTRIBUTE_CATEGORIES = Object.freeze({
    strength:"physical",
    dexterity:"physical",
    stamina:"physical",
    presence:"social",
    manipulation:"social",
    appearance:"social",
    perception:"mental",
    intelligence:"mental",
    wisdom:"mental"
});

const ROLE_BY_KEY = new Map(SHIP_ROLE_DEFINITIONS.map(role => [role.key, role]));
const SHIP_CARGO_ITEM_TYPES = new Set(["Weapon", "Armor", "Other", "SealedArtifact"]);
const SHIP_CONDITION_STATES = Object.freeze([
    {key:"sound", label:"Sound", minimumRatio:0, maneuverPenalty:0, knotsMultiplier:1, description:"No vessel-condition penalty."},
    {key:"battered", label:"Battered", minimumRatio:.25, maneuverPenalty:1, knotsMultiplier:1, description:"−1 die on maneuvers and −2 knots."},
    {key:"damaged", label:"Damaged", minimumRatio:.5, maneuverPenalty:2, knotsMultiplier:1, description:"−2 dice, −4 knots, and no top-speed maneuvers."},
    {key:"doomed", label:"Doomed", minimumRatio:.75, maneuverPenalty:4, knotsMultiplier:.5, description:"−4 dice on maneuvers, half knots, and a Flooding roll each naval round."},
    {key:"sinking", label:"Sinking", minimumRatio:1, maneuverPenalty:4, knotsMultiplier:0, description:"The vessel is sinking."}
]);

function safeInteger(value, minimum = 0, maximum = 100000) {
    const number = Math.trunc(Number(value));
    if (!Number.isFinite(number)) return minimum;
    return Math.max(minimum, Math.min(maximum, number));
}

function getShipCondition(maximumIntegrity, damageTotal) {
    const maximum = Math.max(1, Number(maximumIntegrity) || 1);
    const lost = Math.max(0, Number(damageTotal) || 0);
    const ratio = lost / maximum;
    return SHIP_CONDITION_STATES.slice().reverse().find(state => ratio >= state.minimumRatio) ?? SHIP_CONDITION_STATES[0];
}

export class ShipSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes:["beyond", "beyonder", "ship-sheet"],
        position:{width:920, height:820},
        window:{title:"", resizable:true, minimizable:true},
        form:{...super.DEFAULT_OPTIONS.form, submitOnChange:false, closeOnSubmit:false}
    };

    static PARTS = {
        form:{
            template:"systems/Beyond/templates/actor/ship/sheet.hbs",
            templates:[
                "systems/Beyond/templates/actor/ship/sections/vessel.hbs",
                "systems/Beyond/templates/actor/ship/sections/state.hbs",
                "systems/Beyond/templates/actor/ship/sections/crew.hbs",
                "systems/Beyond/templates/actor/ship/sections/cargo.hbs"
            ]
        }
    };

    get title() {
        return this.actor.name;
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const ship = this.actor.system.ship ?? {};
        const damage = ship.damage ?? {};
        const maximumIntegrity = Math.max(1, Number(ship.maximumIntegrity) || 1);
        const damageTotal = [damage.bashing, damage.lethal, damage.aggravated]
            .reduce((total, amount) => total + Math.max(0, Number(amount) || 0), 0);
        const condition = getShipCondition(maximumIntegrity, damageTotal);
        const linkedActors = Array.from(game.actors ?? [])
            .filter(actor => actor.id !== this.actor.id && ["Beyonder", "Antagonist"].includes(actor.type))
            .sort((left, right) => String(left.name).localeCompare(String(right.name)))
            .map(actor => ({id:actor.id, name:actor.name, typeLabel:actor.type === "Antagonist" ? "NPC" : "Character"}));
        const crew = ship.crew ?? {};
        const roleCounts = new Map();
        for (const role of SHIP_ROLE_DEFINITIONS) {
            const settings = crew[role.key] ?? {};
            if (settings.source !== "linked" || !settings.actorId) continue;
            roleCounts.set(settings.actorId, (roleCounts.get(settings.actorId) ?? 0) + 1);
        }
        context.actor = this.actor;
        context.system = this.actor.system;
        context.editable = this.isEditable;
        context.ship = ship;
        context.shipEditable = this.isEditable;
        context.shipCondition = condition;
        context.shipConditionOptions = SHIP_CONDITION_STATES.map(state => ({
            ...state,
            active:state.key === condition.key,
            markerClass:state.minimumRatio >= .75 ? "severe" : "normal"
        }));
        context.shipDamageTotal = damageTotal;
        context.shipCurrentIntegrity = Math.max(0, maximumIntegrity - damageTotal);
        context.shipEffectiveKnots = Math.max(0, Number(ship.speedKnots || 0) * condition.knotsMultiplier - (condition.key === "battered" ? 2 : condition.key === "damaged" ? 4 : 0));
        context.shipSpeedOverLimit = Math.max(0, Number(ship.currentKnots) || 0) > context.shipEffectiveKnots;
        const integrityDots = Array.from({length:maximumIntegrity}, (_, index) => {
            const type = index < (Number(damage.aggravated) || 0) ? "aggravated"
                : index < (Number(damage.aggravated) || 0) + (Number(damage.lethal) || 0) ? "lethal"
                    : index < damageTotal ? "bashing" : "empty";
            return {index, number:index + 1, type, label:type.charAt(0).toUpperCase() + type.slice(1)};
        });
        context.shipIntegrityRows = Array.from({length:Math.ceil(maximumIntegrity / 10)}, (_, rowIndex) => ({
            label:rowIndex * 10,
            dots:integrityDots.slice(rowIndex * 10, rowIndex * 10 + 10)
        }));
        context.shipCargoItems = Array.from(this.actor.items ?? [])
            .filter(item => SHIP_CARGO_ITEM_TYPES.has(item.type))
            .sort((left, right) => String(left.name).localeCompare(String(right.name)))
            .map(item => {
                const itemSystem = item.system ?? {};
                const isWeapon = item.type === "Weapon";
                const isArmor = item.type === "Armor";
                const isArtifact = item.type === "SealedArtifact";
                const damageType = itemSystem.damageType ?? "";
                const damageTypeLabel = DAMAGE_TYPE_LABELS[damageType] ?? damageType;
                return {
                    id:item.id,
                    name:item.name,
                    img:item.img,
                    type:item.type,
                    typeLabel:isWeapon ? "Weapon" : isArmor ? (itemSystem.armorType === "shield" ? "Shield" : "Armor") : isArtifact ? "Sealed Artifact" : "Other",
                    slots:Math.max(0, Math.trunc(Number(itemSystem.slots) || 0)),
                    description:String(itemSystem.description ?? itemSystem.mainEffect?.description ?? ""),
                    isWeapon,
                    isArmor,
                    isArtifact,
                    weaponTypeLabel:itemSystem.weaponType === "ranged" ? "Ranged" : "Melee",
                    damageTypeLabel,
                    damageModifier:Number(itemSystem.damageModifier) || 0,
                    shotsRemaining:Number(itemSystem.shotsRemaining) || 0,
                    shots:Number(itemSystem.shots) || 0,
                    rangeLabel:itemSystem.weaponType === "ranged"
                        ? `${Number(itemSystem.minimumRange) || 0}–${itemSystem.maximumRange === null || itemSystem.maximumRange === undefined ? "∞" : Number(itemSystem.maximumRange) || 0} m`
                        : ""
                };
            });
        context.shipCargoCapacity = Math.max(0, Math.trunc(Number(ship.cargoSlots) || 0));
        context.shipCargoUsed = context.shipCargoItems.reduce((total, item) => total + item.slots, 0);
        context.shipCargoRemaining = Math.max(0, context.shipCargoCapacity - context.shipCargoUsed);
        context.shipCargoOverage = Math.max(0, context.shipCargoUsed - context.shipCargoCapacity);
        context.shipCargoOverloaded = context.shipCargoOverage > 0;
        const navigatorBonuses = this.actor.getFlag("Beyond", "shipNavigatorBonuses") ?? {};
        context.shipNavigatorBonuses = {
            dice:Math.max(0, Math.trunc(Number(navigatorBonuses.dice) || 0)),
            difficulty:Math.max(0, Math.trunc(Number(navigatorBonuses.difficulty) || 0)),
            difficultyDeferred:game.combat?.started === true &&
                Math.max(0, Math.trunc(Number(navigatorBonuses.difficulty) || 0)) > 0 &&
                Number(game.combat.round) < Number(navigatorBonuses.difficultyRound)
        };
        context.shipCrewRoles = SHIP_ROLE_DEFINITIONS.map(role => {
            const settings = crew[role.key] ?? {};
            const linkedActor = settings.source === "linked"
                ? Array.from(game.actors ?? []).find(actor => actor.id === settings.actorId) ?? null
                : null;
            const assignedCount = settings.actorId ? (roleCounts.get(settings.actorId) ?? 0) : 0;
            const rolePenalty = settings.source === "linked" && assignedCount > 1 ? -2 * (assignedCount - 1) : 0;
            const attributes = role.attributes.map(key => ({
                key,
                label:ATTRIBUTE_LABELS[key],
                selected:(settings.attributeKey ?? role.defaultAttribute) === key
            }));
            return {
                ...role,
                rollAttributeLabel:attributes.find(attribute => attribute.selected)?.label ?? attributes[0]?.label ?? "Attribute",
                source:settings.source ?? "narrator",
                actorId:String(settings.actorId ?? ""),
                linkedActorName:linkedActor?.name ?? "",
                linkedActorImg:linkedActor?.img ?? "",
                actorOptions:linkedActors.map(actor => ({...actor, selected:actor.id === settings.actorId})),
                manualPool:Math.max(0, Number(settings.manualPool ?? 2) || 0),
                veteranCrew:settings.veteranCrew === true,
                rolePenalty,
                attributeOptions:attributes,
                hasAttributeChoice:attributes.length > 1
            };
        });
        return context;
    }

    _saveScrollPosition() {
        captureSheetViewState(this);
    }

    _showPage(page) {
        if (!["vessel", "crew", "cargo"].includes(page)) return;
        this._activePage = page;
        this.element.querySelectorAll(".ship-tab").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.shipPage === page);
        });
        this.element.querySelectorAll(".ship-page").forEach(section => {
            section.hidden = section.dataset.shipPage !== page;
        });
        preserveSheetViewState(this);
    }

    async _onShipFieldChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const path = String(field.dataset.shipField ?? "");
        if (!path.startsWith("system.ship.")) return;

        let value;
        if (field.type === "checkbox") value = field.checked;
        else if (field.type === "number") {
            const minimum = Number.isFinite(Number(field.min)) ? Number(field.min) : 0;
            const maximum = Number.isFinite(Number(field.max)) ? Number(field.max) : 100000;
            const number = Number(field.value);
            value = Number.isInteger(number)
                ? safeInteger(number, minimum, maximum)
                : Math.max(minimum, Math.min(maximum, Number.isFinite(number) ? number : minimum));
            field.value = String(value);
        } else value = String(field.value ?? "");

        this._saveScrollPosition();
        try {
            await this.actor.update({[path]:value});
        } catch (error) {
            console.error("Beyond | Could not update Ship field", error);
            ui.notifications.error("Could not save this Ship field.");
        }
    }

    async _onShipNameChange(event) {
        if (!this.isEditable) return;
        const name = String(event.currentTarget.value ?? "").trim();
        if (!name) {
            event.currentTarget.value = this.actor.name;
            return;
        }
        this._saveScrollPosition();
        await this.actor.update({name});
    }

    async _onCrewRoll(event) {
        event.preventDefault();
        const requestedKey = String(event.currentTarget.dataset.shipRoll ?? "");
        const isManeuver = requestedKey.endsWith("-maneuver");
        const roleKey = isManeuver ? requestedKey.slice(0, -"-maneuver".length) : requestedKey;
        const role = ROLE_BY_KEY.get(roleKey);
        if (!role) return;

        const settings = this.actor.system.ship?.crew?.[roleKey] ?? {};
        const labelSuffix = isManeuver ? "Maneuver" : roleKey === "helmsman" ? "Naval Initiative" : role.label;
        let actor = null;
        let basePool = 0;
        let sheetBonus = 0;
        let attributeKey = null;
        let abilityKey = null;
        let abilityValue = null;
        let attributeSelector = null;
        let situationalDifficulty = 0;
        let baseLabel = "Crew Pool";
        let bonusLabel = "Crew Modifiers";
        const navigatorBonuses = this.actor.getFlag("Beyond", "shipNavigatorBonuses") ?? {};
        const navigatorDice = isManeuver ? Math.max(0, Math.trunc(Number(navigatorBonuses.dice) || 0)) : 0;
        const pendingNavigatorDifficulty = Math.max(0, Math.trunc(Number(navigatorBonuses.difficulty) || 0));
        const currentNavalRound = game.combat?.started ? Math.max(0, Math.trunc(Number(game.combat.round) || 0)) : null;
        const navigatorDifficulty = isManeuver && pendingNavigatorDifficulty > 0 &&
            (currentNavalRound === null || currentNavalRound >= Number(navigatorBonuses.difficultyRound ?? currentNavalRound))
            ? pendingNavigatorDifficulty : 0;

        if (settings.source === "linked") {
            actor = Array.from(game.actors ?? []).find(entry => entry.id === settings.actorId) ?? null;
            if (!actor) {
                ui.notifications.warn(`Choose a linked actor for the ${role.label} role.`);
                return;
            }
            const selectedAttribute = role.attributes.includes(settings.attributeKey)
                ? settings.attributeKey
                : role.defaultAttribute;
            const attributeCategory = ATTRIBUTE_CATEGORIES[selectedAttribute];
            const attribute = actor.system?.attributes?.[attributeCategory]?.[selectedAttribute];
            const [abilityCategory, abilityName] = role.abilityKey.split(".");
            const ability = actor.system?.abilities?.[abilityCategory]?.[abilityName];
            if (!attribute || !ability) {
                ui.notifications.warn(`${actor.name} is missing the Attribute or Ability needed for ${role.label}.`);
                return;
            }
            attributeKey = selectedAttribute;
            abilityKey = role.abilityKey;
            abilityValue = Number(ability.value) || 0;
            basePool = (Number(attribute.value) || 0) + abilityValue;
            const linkedRoleCount = SHIP_ROLE_DEFINITIONS
                .filter(entry => {
                    const entrySettings = this.actor.system.ship?.crew?.[entry.key];
                    return entrySettings?.source === "linked" && entrySettings.actorId === actor.id;
                }).length;
            const multipleRolePenalty = -2 * Math.max(0, linkedRoleCount - 1);
            sheetBonus = (Number(ability.bonus) || 0) + multipleRolePenalty;
            baseLabel = `${ATTRIBUTE_LABELS[selectedAttribute]} + ${role.abilityLabel}`;
            bonusLabel = "Ability Bonus / Multiple Roles";
            attributeSelector = {
                selected:selectedAttribute,
                options:[{
                    value:selectedAttribute,
                    label:ATTRIBUTE_LABELS[selectedAttribute],
                    attributeValue:Number(attribute.value) || 0,
                    sheetBonus
                }]
            };
        } else if (settings.source === "manual") {
            basePool = Math.max(0, Math.trunc(Number(settings.manualPool) || 0));
        } else {
            basePool = settings.veteranCrew === true ? 4 : 2;
            baseLabel = settings.veteranCrew === true ? "Veteran Narrator Crew" : "Narrator Crew";
        }

        if (isManeuver) {
            const ship = this.actor.system.ship ?? {};
            const damage = ship.damage ?? {};
            const totalDamage = [damage.bashing, damage.lethal, damage.aggravated]
                .reduce((total, amount) => total + Math.max(0, Number(amount) || 0), 0);
            const condition = getShipCondition(ship.maximumIntegrity, totalDamage);
            const requiredCrew = Math.max(0, Math.trunc(Number(ship.minimumCrew) || 0));
            const currentCrew = Math.max(0, Math.trunc(Number(ship.currentCrew) || 0));
            const missingCrewPenalty = requiredCrew > 0 && currentCrew < requiredCrew
                ? Math.min(5, Math.floor(((requiredCrew - currentCrew) / requiredCrew) * 10))
                : 0;
            sheetBonus -= condition.maneuverPenalty + missingCrewPenalty;
            sheetBonus += navigatorDice;
            situationalDifficulty = (ship.seaCondition === "storm" ? 2 : ship.seaCondition === "rough" ? 1 : 0) - navigatorDifficulty;
            bonusLabel = settings.source === "linked"
                ? "Ability Bonus / Navigator / Vessel / Crew"
                : "Navigator / Vessel / Crew Penalties";
        }

        const result = await rollD10Pool({
            basePool,
            sheetBonus,
            situationalDifficulty,
            difficulty:6,
            label:`${this.actor.name} · ${labelSuffix}`,
            actor,
            maxPool:100,
            allowDifficultyEdit:true,
            baseLabel,
            bonusLabel,
            attributeSelector,
            attributeKey,
            abilityKey,
            abilityValue
        });
        if (!result) return;

        if (roleKey === "navigator" && !isManeuver) {
            const successes = Math.max(0, Math.trunc(Number(result.successes) || 0));
            const bonuses = {
                dice:successes >= 1 ? 1 : 0,
                difficulty:successes >= 3 ? 1 : 0,
                difficultyRound:game.combat?.started
                    ? Math.max(0, Math.trunc(Number(game.combat.round) || 0)) + 1
                    : null
            };
            await this.actor.setFlag("Beyond", "shipNavigatorBonuses", bonuses);
            ui.notifications.info(successes >= 1
                ? `Navigator success: the next maneuver gets +1 die${successes >= 3 ? " and −1 difficulty next naval round" : ""}.`
                : "The Navigator's roll did not grant a maneuver bonus.");
        }

        if (isManeuver && (navigatorDice > 0 || navigatorDifficulty > 0)) {
            await this.actor.setFlag("Beyond", "shipNavigatorBonuses", {
                dice:Math.max(0, Math.trunc(Number(navigatorBonuses.dice) || 0) - navigatorDice),
                difficulty:Math.max(0, pendingNavigatorDifficulty - navigatorDifficulty),
                difficultyRound:navigatorBonuses.difficultyRound ?? null
            });
        }

        if (roleKey === "helmsman" && !isManeuver && game.combat?.started) {
            const combatant = Array.from(game.combat.combatants ?? []).find(entry => entry.actorId === this.actor.id);
            if (combatant) {
                try {
                    await combatant.update({initiative:Math.max(0, Number(result.successes) || 0)});
                } catch (error) {
                    console.warn("Beyond | Could not set the ship's naval initiative", error);
                    ui.notifications.warn("The roll succeeded, but Foundry could not update the ship's combat initiative.");
                }
            }
        }
    }

    async _onCrewActorDrop(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const roleKey = String(event.currentTarget.dataset.shipRoleDrop ?? "");
        if (!ROLE_BY_KEY.has(roleKey)) return;

        let dragData;
        try {
            dragData = JSON.parse(event.dataTransfer?.getData("text/plain") ?? "{}");
        } catch (_error) {
            return;
        }
        const uuid = String(dragData.uuid ?? (dragData.id ? `Actor.${dragData.id}` : ""));
        if (dragData.type && dragData.type !== "Actor") return;
        if (!uuid.startsWith("Actor.")) return;
        const linkedActor = Array.from(game.actors ?? []).find(actor => actor.uuid === uuid) ?? await fromUuid(uuid);
        if (!linkedActor || game.actors.get(linkedActor.id) !== linkedActor || linkedActor.id === this.actor.id || !["Beyonder", "Antagonist"].includes(linkedActor.type)) {
            ui.notifications.warn("Crew roles can link to Beyonder or Antagonist actors.");
            return;
        }
        this._saveScrollPosition();
        try {
            await this.actor.update({
                [`system.ship.crew.${roleKey}.source`]:"linked",
                [`system.ship.crew.${roleKey}.actorId`]:linkedActor.id
            });
            ui.notifications.info(`${linkedActor.name} linked to the ${ROLE_BY_KEY.get(roleKey).label} role.`);
        } catch (error) {
            console.error("Beyond | Could not link actor to Ship crew role", error);
            ui.notifications.error("Could not link that actor to this crew role.");
        }
    }

    async _onSeaConditionSelect(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const condition = String(event.currentTarget.dataset.shipSeaCondition ?? "");
        if (!["calm", "rough", "storm"].includes(condition)) return;
        this._saveScrollPosition();
        await this.actor.update({"system.ship.seaCondition":condition});
    }

    async _onShipConditionToggle(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const key = String(event.currentTarget.dataset.shipConditionToggle ?? "");
        if (!["fog", "night", "fire"].includes(key)) return;
        const path = `system.ship.${key}`;
        const current = this.actor.system.ship?.[key] === true;
        this._saveScrollPosition();
        await this.actor.update({[path]:!current});
    }

    async _onDropItem(event, item) {
        const dropZone = event.target?.closest?.("[data-ship-cargo-drop]");
        if (!dropZone) return super._onDropItem(event, item);
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return null;
        if (!SHIP_CARGO_ITEM_TYPES.has(item.type)) {
            ui.notifications.warn("Ship cargo accepts Weapon, Armor, Other, or Sealed Artifact items.");
            return null;
        }
        if (item.parent?.uuid === this.actor.uuid) return item;
        this._saveScrollPosition();
        try {
            const addedItem = await super._onDropItem(event, item);
            if (addedItem) ui.notifications.info(`${item.name} added to ship cargo.`);
            return addedItem;
        } catch (error) {
            console.error("Beyond | Could not add dropped item to ship cargo", error);
            ui.notifications.error(`Could not add ${item.name} to ship cargo.`);
            return null;
        }
    }

    async _onAddCargoItem(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const type = String(event.currentTarget.dataset.shipAddCargo ?? "");
        const names = {Weapon:"New Weapon", Armor:"New Armor", Other:"New Cargo Item", SealedArtifact:"New Sealed Artifact"};
        if (!Object.hasOwn(names, type)) return;
        this._saveScrollPosition();
        try {
            const [item] = await this.actor.createEmbeddedDocuments("Item", [{name:names[type], type, system:{}}]);
            await item?.sheet?.render(true);
        } catch (error) {
            console.error("Beyond | Could not create Ship cargo item", error);
            ui.notifications.error(`Could not create a ${type} item for this ship.`);
        }
    }

    async _onRemoveCargoItem(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const item = this.actor.items.get(String(event.currentTarget.dataset.shipRemoveCargo ?? ""));
        if (!item) return;
        this._saveScrollPosition();
        try {
            await item.delete();
        } catch (error) {
            console.error("Beyond | Could not remove Ship cargo item", error);
            ui.notifications.error(`Could not remove ${item.name} from ship cargo.`);
        }
    }

    _onEditCargoItem(event) {
        event.preventDefault();
        const item = this.actor.items.get(String(event.currentTarget.dataset.shipEditCargo ?? ""));
        if (item) {
            this._saveScrollPosition();
            void item.sheet?.render(true);
        }
    }

    _onIntegrityDotClick(event, direction) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const targetIndex = Number(event.currentTarget.dataset.shipIntegrityDot);
        if (!Number.isInteger(targetIndex)) return;

        this._shipIntegrityUpdateQueue = (this._shipIntegrityUpdateQueue ?? Promise.resolve())
            .then(async () => {
                const ship = this.actor.system.ship ?? {};
                const maximum = Math.max(1, Math.min(500, Math.trunc(Number(ship.maximumIntegrity) || 1)));
                const damage = ship.damage ?? {};
                const boxes = Array.from({length:maximum}, (_, index) =>
                    index < (Number(damage.aggravated) || 0) ? "aggravated"
                        : index < (Number(damage.aggravated) || 0) + (Number(damage.lethal) || 0) ? "lethal"
                            : index < (Number(damage.aggravated) || 0) + (Number(damage.lethal) || 0) + (Number(damage.bashing) || 0) ? "bashing" : "empty"
                );

                let changedIndex = -1;
                if (direction > 0) {
                    changedIndex = boxes.slice(0, targetIndex + 1).findIndex(type => type === "empty");
                    if (changedIndex === -1) changedIndex = boxes.slice(0, targetIndex + 1).findIndex(type => type === "bashing");
                    if (changedIndex === -1) changedIndex = boxes.slice(0, targetIndex + 1).findIndex(type => type === "lethal");
                    if (changedIndex !== -1) {
                        boxes[changedIndex] = {empty:"bashing", bashing:"lethal", lethal:"aggravated"}[boxes[changedIndex]];
                    }
                } else {
                    for (let index = Math.min(targetIndex, boxes.length - 1); index >= 0; index--) {
                        if (boxes[index] !== "empty") {
                            changedIndex = index;
                            break;
                        }
                    }
                    if (changedIndex !== -1) {
                        boxes[changedIndex] = {aggravated:"lethal", lethal:"bashing", bashing:"empty"}[boxes[changedIndex]];
                    }
                }
                if (changedIndex === -1) return;

                this._saveScrollPosition();
                await this.actor.update({
                    "system.ship.damage.aggravated":boxes.filter(type => type === "aggravated").length,
                    "system.ship.damage.lethal":boxes.filter(type => type === "lethal").length,
                    "system.ship.damage.bashing":boxes.filter(type => type === "bashing").length
                });
            })
            .catch(error => {
                console.error("Beyond | Could not update Ship Integrity", error);
                ui.notifications.error("Could not save this Integrity change.");
            });
    }

    _onRender(context, options) {
        super._onRender(context, options);
        preserveSheetViewState(this);
        this._activePage ??= this.element.querySelector(".ship-tab.active")?.dataset.shipPage ?? "vessel";
        this.element.querySelectorAll(".ship-tab").forEach(tab => {
            tab.addEventListener("click", event => {
                event.preventDefault();
                this._showPage(event.currentTarget.dataset.shipPage);
            });
        });
        this.element.querySelectorAll(".ship-page").forEach(section => {
            section.hidden = section.dataset.shipPage !== this._activePage;
        });
        this.element.querySelectorAll(".ship-tab").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.shipPage === this._activePage);
        });
        this.element.querySelectorAll("[data-ship-field]").forEach(field => {
            field.addEventListener("change", event => void this._onShipFieldChange(event));
        });
        this.element.querySelectorAll("[data-ship-sea-condition]").forEach(button => {
            button.addEventListener("click", event => void this._onSeaConditionSelect(event));
        });
        this.element.querySelectorAll("[data-ship-condition-toggle]").forEach(button => {
            button.addEventListener("click", event => void this._onShipConditionToggle(event));
        });
        this.element.querySelector("[data-ship-name]")?.addEventListener("change", event => {
            void this._onShipNameChange(event);
        });
        this.element.querySelectorAll("[data-ship-roll]").forEach(button => {
            button.addEventListener("click", event => void this._onCrewRoll(event));
        });
        this.element.querySelectorAll("[data-ship-integrity-dot]").forEach(dot => {
            dot.addEventListener("click", event => this._onIntegrityDotClick(event, 1));
            dot.addEventListener("contextmenu", event => this._onIntegrityDotClick(event, -1));
        });
        this.element.querySelectorAll("[data-ship-role-drop]").forEach(card => {
            card.addEventListener("dragover", event => {
                event.preventDefault();
                card.classList.add("ship-role-drop-active");
            });
            card.addEventListener("dragleave", () => card.classList.remove("ship-role-drop-active"));
            card.addEventListener("drop", event => {
                card.classList.remove("ship-role-drop-active");
                void this._onCrewActorDrop(event);
            });
        });
        this.element.querySelectorAll("[data-ship-add-cargo]").forEach(button => {
            button.addEventListener("click", event => void this._onAddCargoItem(event));
        });
        this.element.querySelectorAll("[data-ship-remove-cargo]").forEach(button => {
            button.addEventListener("click", event => void this._onRemoveCargoItem(event));
        });
        this.element.querySelectorAll("[data-ship-edit-cargo]").forEach(button => {
            button.addEventListener("click", event => this._onEditCargoItem(event));
        });
        this.element.querySelectorAll("[data-ship-cargo-drop]").forEach(section => {
            section.addEventListener("dragover", event => {
                if (!this.isEditable) return;
                event.preventDefault();
                section.classList.add("ship-cargo-drop-active");
            });
            section.addEventListener("dragleave", event => {
                if (!section.contains(event.relatedTarget)) section.classList.remove("ship-cargo-drop-active");
            });
            section.addEventListener("drop", () => section.classList.remove("ship-cargo-drop-active"));
        });
        this.element.querySelectorAll("[data-ship-open-crew]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                const actorId = this.actor.system.ship?.crew?.[event.currentTarget.dataset.shipOpenCrew]?.actorId;
                const linkedActor = Array.from(game.actors ?? []).find(actor => actor.id === actorId);
                if (linkedActor) void linkedActor.sheet?.render(true);
            });
        });
    }
}
