import {BeyonderSheet} from "./beyonderSheet.js";
import {rollD10Pool} from "../rolls/roll.js";
import {grantEligibleBeyonderPowers} from "./features/powers/beyonderPowerProgression.js";
import {getPathwayItemForActor} from "./features/progression/pathwayProgression.js";
import {getApplicableAdvantageRollModifiers} from "../models/advantage.js";
import {getWeaponRangeMeters, INVENTORY_DAMAGE_TYPES, WEAPON_PROPERTIES} from "../models/inventoryItems.js";
import {reloadWeapon, runAntagonistWeaponAttack} from "./features/inventory/inventoryCombat.js";
import {getMythicalCreatureForm} from "./features/mysticism/mythicalCreatureForm.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion
} from "../models/beyonderPower.js";
import {escapeHTML} from "../utils.js";
import {getIntegrityPenalty} from "./features/progression/progressionRules.js";

function makeId() {
    return globalThis.foundry?.utils?.randomID?.() ?? `antagonist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const ANTAGONIST_TIERS = Object.freeze(["Mundane", "Low", "Mid", "High", "Above"]);

export class AntagonistSheet extends BeyonderSheet {
    static DEFAULT_OPTIONS = {
        ...BeyonderSheet.DEFAULT_OPTIONS,
        classes:["beyond", "beyonder", "antagonist"],
        position:{width:980, height:820}
    };

    static PARTS = {
        form: {
            template: "systems/Beyond/templates/actor/antagonist/sheet.hbs",
            templates: [
                "systems/Beyond/templates/actor/antagonist/sections/sheet.hbs",
                "systems/Beyond/templates/actor/antagonist/sections/powers.hbs",
                "systems/Beyond/templates/actor/antagonist/sections/social.hbs",
                "systems/Beyond/templates/actor/antagonist/sections/mythicalForm.hbs",
                "systems/Beyond/templates/actor/shared/effect-maker-controls.hbs"
            ]
        }
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.antagonistSequenceOptions = Array.from({length:10}, (_, index) => {
            const number = 9 - index;
            return {number, selected:Number(context.system.pathway.sequence.number) === number};
        });
        context.antagonistAttributeOptions = BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({
            ...option,
            selected:false
        }));
        context.antagonistAbilityOptions = BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({...option, selected:false}));
        context.antagonistHasPathway = Boolean(context.system.pathway?.pathway?.name);
        context.antagonistGrantSaved = this.actor.getFlag("Beyond", "antagonistAutoGrantPathwayPowers") === true;
        context.tierLabel = ANTAGONIST_TIERS.includes(context.system.pathway?.tier)
            ? context.system.pathway.tier
            : "Mundane";
        context.antagonistTierOptions = ANTAGONIST_TIERS.map(value => ({
            value,
            label:value,
            selected:value === context.tierLabel
        }));

        // Antagonist attributes have a fixed ceiling of 10, with no pathway advancement rules.
        context.attributeLocked = false;
        for (const category of Object.values(context.attributeDots ?? {})) {
            for (const [key, attribute] of Object.entries(category)) {
                if (["importance", "categories", "totalPoints"].includes(key)) continue;
                attribute.max = 10;
                attribute.cap = 10;
                for (const dot of attribute.dots ?? []) {
                    dot.locked = false;
                    dot.editable = context.editable;
                }
            }
        }
        const attributeCategoryLabels = {physical:"Physical", social:"Social", mental:"Mental"};
        context.antagonistAttributeGroups = Object.entries(context.system.attributes ?? {})
            .filter(([category]) => Object.hasOwn(attributeCategoryLabels, category))
            .map(([category, attributes]) => {
                const entries = Object.entries(attributes)
                    .filter(([key]) => !["importance", "locked"].includes(key))
                    .map(([key, attribute]) => ({
                        key,
                        label:key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, letter => letter.toLocaleUpperCase()),
                        value:Math.max(0, Math.min(10, Math.trunc(Number(attribute.value) || 0)))
                    }));
                return {
                    key:category,
                    label:attributeCategoryLabels[category],
                    totalPoints:entries.reduce((total, attribute) => total + Math.max(0, attribute.value - 1), 0),
                    attributes:entries
                };
            });
        context.abilityLocked = false;
        for (const group of Object.values(context.abilityGroups ?? {})) {
            for (const ability of group.abilities ?? []) {
                for (const dot of ability.dots ?? []) {
                    dot.locked = false;
                    dot.editable = context.editable;
                }
            }
        }

        const assignedPathway = context.antagonistHasPathway
            ? await getPathwayItemForActor(this.actor).catch(() => null)
            : null;
        const sequences = Array.from(assignedPathway?.system?.sequences ?? [])
            .slice()
            .sort((a, b) => Number(b.number) - Number(a.number));
        context.antagonistSequenceOptions = (sequences.length ? sequences : context.antagonistSequenceOptions)
            .map(sequence => ({
                number:Number(sequence.number),
                name:String(sequence.name ?? ""),
                label:`${sequence.number}${sequence.name ? ` · ${sequence.name}` : ""}`,
                selected:Number(context.system.pathway.sequence.number) === Number(sequence.number)
            }));

        const optionRows = list => list.map(option => ({
            ...option,
            selected:false
        }));
        const blockDefenseDice = Math.max(0, Math.min(100, Math.trunc(Number(context.system.antagonist?.blockDefenseDice) || 0)));
        context.antagonistDefenseRolls = [
            {key:"dodge", name:"Dodge", attributeKey:"dexterity", abilityKey:"talents.Dodge", attributeLabel:"Dexterity", abilityLabel:"Dodge", expandable:false},
            {key:"block", name:"Block", attributeKey:"strength", abilityKey:"talents.Athletics", attributeLabel:"Strength", abilityLabel:"Athletics", expandable:true, defenseDice:blockDefenseDice}
        ].map(roll => ({...roll, poolLabel:this._formatPool(roll.attributeKey, roll.abilityKey)}));

        await this._migrateLegacyAntagonistWeapons();
        context.antagonistWeapons = Array.from(this.actor.items ?? [])
            .filter(item => item.type === "Weapon")
            .sort((left, right) => String(left.name).localeCompare(String(right.name)))
            .map(item => {
                const system = item.system ?? {};
                const ranged = system.weaponType === "ranged";
                const range = getWeaponRangeMeters(system);
                const shots = Math.max(1, Math.min(100, Math.trunc(Number(system.shots) || 1)));
                const shotsRemaining = Math.max(0, Math.min(shots, Math.trunc(Number(system.shotsRemaining ?? shots) || 0)));
                const damageModifier = Number(system.damageModifier) || 0;
                return {
                    id:item.id,
                    name:item.name,
                    isRanged:ranged,
                    isMelee:!ranged,
                    weaponTypeLabel:ranged ? "Ranged" : "Melee",
                    meleeAttributeLabel:system.meleeAttribute === "dexterity" ? "Dexterity" : "Strength",
                    damageTypeLabel:INVENTORY_DAMAGE_TYPES[system.damageType] ?? "Bashing",
                    damageModifier,
                    damageModifierLabel:`${damageModifier >= 0 ? "+" : ""}${damageModifier}`,
                    rangeLabel:range ? `${range.minimum} to ${range.maximum ?? "unlimited"} m` : "",
                    shots,
                    shotsRemaining,
                    jammed:system.jammed === true,
                    outOfShots:ranged && system.jammed !== true && shotsRemaining <= 0,
                    canReload:ranged && system.reloadSingleUse !== true && shotsRemaining < shots,
                    reloadTurns:Math.max(1, Math.trunc(Number(system.reloadTurns) || 1)),
                    reloadActionType:system.reloadActionType === "move" ? "Move" : "Main",
                    reloadActions:Math.max(1, Math.trunc(Number(system.reloadActions) || 1)),
                    reloadPeople:system.reloadPeople,
                    reloadSingleUse:system.reloadSingleUse === true,
                    description:String(system.description ?? ""),
                    weaponProperties:Object.entries(WEAPON_PROPERTIES)
                        .filter(([key]) => system.properties?.[key] === true)
                        .map(([key, description]) => ({label:key === "twoHanded" ? "Two-handed" : key.charAt(0).toUpperCase() + key.slice(1), description}))
                };
            });
        context.antagonistRolls = Array.from(context.system.antagonist?.rolls ?? []).map((roll, index) => ({
            ...roll,
            index,
            abilityOptions:optionRows(context.antagonistAbilityOptions).map(option => ({...option, selected:option.value === roll.abilityKey})),
            attributeOptions:optionRows(context.antagonistAttributeOptions).map(option => ({...option, selected:option.value === roll.attributeKey}))
        }));
        return context;
    }

    async _migrateLegacyAntagonistWeapons() {
        const legacyAttacks = Array.from(this.actor.system.antagonist?.attacks ?? []);
        if (!legacyAttacks.length || !this.isEditable) return;
        if (!this._legacyWeaponMigrationPromise) {
            this._legacyWeaponMigrationPromise = (async () => {
                const migratedIds = new Set(Array.from(this.actor.items ?? [])
                    .filter(item => item.type === "Weapon")
                    .map(item => item.flags?.Beyond?.legacyAntagonistWeaponId)
                    .filter(Boolean));
                const weaponData = legacyAttacks.flatMap((attack, index) => {
                    const legacyId = String(attack.id || `legacy-${index}`);
                    if (migratedIds.has(legacyId)) return [];
                    const weaponType = attack.weaponType === "ranged" ? "ranged" : "melee";
                    return [{
                        name:String(attack.name || "New Weapon").slice(0, 100),
                        type:"Weapon",
                        system:{
                            carried:true,
                            slots:0,
                            description:String(attack.description ?? ""),
                            weaponType,
                            meleeAttribute:attack.meleeAttribute === "dexterity" ? "dexterity" : "strength",
                            range:String(attack.range ?? ""),
                            minimumRange:0,
                            maximumRange:null,
                            damageModifier:Number(attack.damageModifier) || 0,
                            damageType:Object.hasOwn(INVENTORY_DAMAGE_TYPES, attack.damageType) ? attack.damageType : "bashing",
                            shots:Math.max(1, Math.min(100, Math.trunc(Number(attack.shots) || 1))),
                            shotsRemaining:Math.max(0, Math.min(100, Math.trunc(Number(attack.shotsRemaining ?? attack.shots) || 0))),
                            jammed:false,
                            reloadTurns:Math.max(1, Math.min(100, Math.trunc(Number(attack.reloadTurns) || 1))),
                            reloadActionType:attack.reloadActionType === "move" ? "move" : "main",
                            reloadActions:Math.max(1, Math.min(100, Math.trunc(Number(attack.reloadActions) || 1))),
                            reloadPeople:attack.reloadPeople === null || attack.reloadPeople === undefined
                                ? null
                                : Math.max(1, Math.min(100, Math.trunc(Number(attack.reloadPeople) || 1))),
                            reloadSingleUse:attack.reloadSingleUse === true,
                            properties:Object.fromEntries(Object.keys(WEAPON_PROPERTIES).map(key => [key, attack.properties?.[key] === true]))
                        },
                        flags:{Beyond:{legacyAntagonistWeaponId:legacyId}}
                    }];
                });
                if (weaponData.length) await this.actor.createEmbeddedDocuments("Item", weaponData);
                await this.actor.update({"system.antagonist.attacks":[]});
            })();
        }
        try {
            await this._legacyWeaponMigrationPromise;
        } catch (error) {
            console.error("Beyond | Could not migrate Antagonist weapon entries to Weapon items", error);
            ui.notifications.error("Could not convert the NPC's existing weapons to Weapon items.");
        } finally {
            this._legacyWeaponMigrationPromise = null;
        }
    }

    _formatPool(attributeKey, abilityKey) {
        const [category, name] = String(abilityKey ?? "").split(".");
        const attribute = this.actor.system.attributes?.[
            BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.category
        ]?.[attributeKey];
        const ability = this.actor.system.abilities?.[category]?.[name];
        return `${Number(attribute?.value) || 0} + ${Number(ability?.value) || 0}`;
    }

    async _rollAntagonistPool({label, attributeKey="", abilityKey="", pool=null, difficulty=6, additionalDice=0, bonusLabel="Ability Bonus"}) {
        const [abilityCategory, abilityName] = String(abilityKey).split(".");
        const ability = abilityKey ? this.actor.system.abilities?.[abilityCategory]?.[abilityName] : null;
        if (abilityKey && !ability) {
            ui.notifications.warn("That Ability is not available on this actor.");
            return;
        }
        if (abilityKey && abilityCategory === "knowledges" && Number(ability.value) === 0) {
            this._saveScrollPosition();
            await ChatMessage.create({
                speaker:ChatMessage.getSpeaker({actor:this.actor}),
                content:`<div class="beyond-roll-card beyond-auto-failure"><div class="beyond-roll-header"><h2>${escapeHTML(label)}</h2></div><div class="beyond-roll-successes automatic-failure"><span>RESULT</span><strong>Automatic Failure</strong><span>No points in this Knowledge</span></div></div>`
            });
            return;
        }

        if (!abilityKey) {
            await rollD10Pool({
                basePool:Math.max(0, Math.trunc(Number(pool) || 0)),
                difficulty:Math.max(3, Math.min(10, Math.trunc(Number(difficulty) || 6))),
                label,
                actor:this.actor,
                maxPool:100,
                allowDifficultyEdit:true,
                baseLabel:"Other Pool"
            });
            return;
        }

        const attributeOption = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey);
        const attribute = this.actor.system.attributes?.[attributeOption?.category]?.[attributeKey];
        if (!attributeOption || !attribute) {
            ui.notifications.warn("Choose a valid Attribute for this roll.");
            return;
        }
        const physicalPenalty = attributeOption.category === "physical" ? getIntegrityPenalty(this.actor) : 0;
        const attributeBonus = Number(ability.bonus) || 0;
        const untrained = Number(ability.value) === 0;
        const untrainedPenalty = abilityCategory === "skills" && untrained ? -1 : 0;
        const extraDice = Math.trunc(Number(additionalDice) || 0);
        const rollSheetBonus = attributeBonus + physicalPenalty + untrainedPenalty + extraDice;
        const relevantPowers = this.actor.items
            .filter(item => item.type === "BeyonderPower")
            .map(item => {
                const currentSequence = this.actor.system.pathway?.sequence?.number;
                const effectiveVersion = getEffectiveBeyonderPowerVersion(item.system, currentSequence);
                const abilitySetting = getBeyonderPowerAbilityModifiers(item.system, currentSequence)
                    .find(modifier => modifier.key === abilityKey);
                const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, currentSequence);
                return {
                    id:item.id,
                    name:item.name,
                    sourceCategory:"power",
                    abilityModifier:abilitySetting?.modifier ?? 0,
                    abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                    abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                    abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                    abilityDescription:abilitySetting?.description ?? "",
                    abilityCategoryChange:effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === abilityKey) ?? null,
                    attributeModifiers,
                    integrityRecovery:effectiveVersion.integrityRecovery
                };
            })
            .filter(item => item.abilityModifier || item.abilityDifficultyReduction || item.abilityAutomaticSuccesses || item.abilityCategoryChange || item.attributeModifiers.some(modifier => modifier.modifier || modifier.difficultyReduction || modifier.automaticSuccesses || modifier.doubleDice));
        relevantPowers.push(...getApplicableAdvantageRollModifiers(this.actor.items, {abilityKey, attributeKey}));

        await rollD10Pool({
            basePool:Number(ability.value) || 0,
            sheetBonus:rollSheetBonus,
            difficulty:Math.max(3, Math.min(10, Math.trunc(Number(difficulty) || 6))),
            label,
            actor:this.actor,
            maxPool:100,
            allowDifficultyEdit:true,
            baseLabel:"Base Pool",
            bonusLabel,
            abilityValue:Number(ability.value) || 0,
            abilityKey,
            attributeKey,
            untrained,
            attributeSelector:{
                selected:attributeKey,
                options:[{
                    value:attributeKey,
                    label:attributeOption.label,
                    attributeValue:Number(attribute.value) || 0,
                    sheetBonus:rollSheetBonus
                }]
            },
            relevantPowers
        });
    }

    async _onDropItem(event, item) {
        if (item.type === "Weapon" && event.target?.closest?.("[data-antagonist-weapon-drop]")) {
            if (!this.isEditable) return null;
            this._saveScrollPosition();
            try {
                return await super._onDropItem(event, item);
            } catch (error) {
                console.error("Beyond | Could not add dropped Weapon to Antagonist", error);
                ui.notifications.error(`Could not add ${item.name} to this NPC's Weapons.`);
                return null;
            }
        }
        if (item.type !== "Pathway") return super._onDropItem(event, item);
        event.preventDefault();
        if (!this.isEditable) return null;

        const sequences = Array.from(item.system.sequences ?? [])
            .slice()
            .sort((a, b) => Number(b.number) - Number(a.number));
        const options = (sequences.length ? sequences : Array.from({length:10}, (_, index) => ({number:9 - index, name:""})))
            .map(sequence => `<option value="${Number(sequence.number)}"${Number(sequence.number) === 9 ? " selected" : ""}>Sequence ${Number(sequence.number)}${sequence.name ? ` · ${escapeHTML(sequence.name)}` : ""}</option>`)
            .join("");

        const choice = await foundry.applications.api.DialogV2.input({
            window:{title:`Assign ${item.name}`},
            position:{width:420},
            rejectClose:false,
            content:`<label class="antagonist-pathway-sequence">Sequence<select name="sequence">${options}</select></label><label class="antagonist-pathway-grant"><input type="checkbox" name="grantPowers" checked><span>Grant eligible Pathway powers</span></label>`,
            ok:{label:"Assign Pathway"},
            reject:{label:"Cancel"}
        });
        if (!choice) return null;
        const selectedNumber = Number(choice.sequence);
        const selectedSequence = sequences.find(sequence => Number(sequence.number) === selectedNumber) ?? {number:selectedNumber, name:""};
        if (!Number.isInteger(selectedNumber) || selectedNumber < 0 || selectedNumber > 9) return null;

        const profile = item.system.profile ?? "mystic";
        const grantPowers = choice.grantPowers === true || ["on", "true", "1"].includes(String(choice.grantPowers));
        const previousPathwayName = String(this.actor.system.pathway?.pathway?.name ?? "").trim().toLocaleLowerCase();
        const previousSequence = Number(this.actor.system.pathway?.sequence?.number);
        this._saveScrollPosition();
        try {
            await this.actor.update({
                "system.pathway.pathway.name":item.name,
                "system.pathway.pathway.profile":profile,
                "system.pathway.pathway.authority":item.system.authorities ?? "",
                "system.pathway.pathway.group":item.system.group ?? "",
                "system.pathway.sequence.number":selectedNumber,
                "system.pathway.sequence.name":selectedSequence.name ?? "",
                "system.pathway.sequence.sequencePoints":10 - selectedNumber,
            });
            await this.actor.setFlag("Beyond", "pathwaySourceUuid", item.uuid);
            if (item.img) await this.actor.setFlag("Beyond", "pathwayIcon", item.img);
            await this.actor.setFlag("Beyond", "antagonistAutoGrantPathwayPowers", grantPowers);
            if (grantPowers) {
                if (previousPathwayName === String(item.name ?? "").trim().toLocaleLowerCase() && Number.isInteger(previousSequence) && selectedNumber > previousSequence) {
                    await this._removeHigherSequencePathwayPowers(selectedNumber);
                }
                await grantEligibleBeyonderPowers(this.actor, {includeCurrentSequence:true, restoreRemoved:true});
            }
            ui.notifications.info(`${item.name} assigned at Sequence ${selectedNumber}.`);
            return item;
        } catch (error) {
            console.error("Beyond | Could not assign a Pathway to Antagonist", error);
            ui.notifications.error("Could not assign this Pathway.");
            return null;
        }
    }

    async _onAntagonistSequenceChange(event) {
        if (!this.isEditable) return;
        const number = Number(event.currentTarget.value);
        if (!Number.isInteger(number) || number < 0 || number > 9) return;
        const previousNumber = Number(this.actor.system.pathway?.sequence?.number);
        const pathway = await getPathwayItemForActor(this.actor);
        const sequence = Array.from(pathway?.system?.sequences ?? []).find(entry => Number(entry.number) === number);
        this._saveScrollPosition();
        await this.actor.update({
            "system.pathway.sequence.number":number,
            "system.pathway.sequence.name":sequence?.name ?? "",
            "system.pathway.sequence.sequencePoints":10 - number
        });
        if (this.actor.getFlag("Beyond", "antagonistAutoGrantPathwayPowers") === true) {
            if (Number.isInteger(previousNumber) && number > previousNumber) {
                await this._removeHigherSequencePathwayPowers(number);
            }
            await grantEligibleBeyonderPowers(this.actor, {includeCurrentSequence:true});
        }
    }

    async _onAntagonistTierChange(event) {
        if (!this.isEditable) return;
        const tier = String(event.currentTarget.value ?? "");
        if (!ANTAGONIST_TIERS.includes(tier)) return;
        this._saveScrollPosition();
        await this.actor.update({"system.pathway.tier":tier});
    }

    async _onMythicalFormToggle(event) {
        const wasActive = Boolean(getMythicalCreatureForm(this.actor));
        await super._onMythicalFormToggle(event);
        const isActive = Boolean(getMythicalCreatureForm(this.actor));
        if (isActive) this._activePage = "mythicalForm";
        else if (wasActive) this._activePage = "powers";
        if (wasActive !== isActive) await this.render({force:true});
    }

    async _removeHigherSequencePathwayPowers(currentSequence) {
        const pathwayName = String(this.actor.system.pathway?.pathway?.name ?? "").trim().toLocaleLowerCase();
        if (!pathwayName) return;
        const removeIds = this.actor.items
            .filter(item => {
                if (item.type !== "BeyonderPower") return false;
                const grant = item.flags?.Beyond?.pathwayPowerGrant;
                if (!grant) return false;
                const grantPathway = String(grant.pathwayName ?? item.system.pathwayName ?? "").trim().toLocaleLowerCase();
                const grantedSequence = Number(grant.sequence ?? item.system.sequence);
                return grantPathway === pathwayName && Number.isInteger(grantedSequence) && grantedSequence < currentSequence;
            })
            .map(item => item.id);
        if (!removeIds.length) return;

        await this.actor.deleteEmbeddedDocuments("Item", removeIds);
        const favorites = new Set(this.actor.getFlag("Beyond", "favoriteBeyonderPowers") ?? []);
        let favoritesChanged = false;
        for (const id of removeIds) favoritesChanged = favorites.delete(id) || favoritesChanged;
        if (favoritesChanged) {
            if (favorites.size) await this.actor.setFlag("Beyond", "favoriteBeyonderPowers", [...favorites]);
            else await this.actor.unsetFlag("Beyond", "favoriteBeyonderPowers");
        }
    }

    async _onAntagonistEntryChange(event) {
        if (!this.isEditable) return;
        const input = event.currentTarget;
        const group = input.dataset.antagonistEntryGroup;
        const index = Number(input.dataset.antagonistEntryIndex);
        const field = input.dataset.antagonistEntryField;
        if (group !== "rolls" || !Number.isInteger(index) || !field) return;
        const entries = foundry.utils.deepClone(Array.from(this.actor.system.antagonist?.[group] ?? []));
        const entry = entries[index];
        if (!entry || !(field.includes(".")
            ? foundry.utils.hasProperty(entry, field)
            : Object.hasOwn(entry, field))) return;
        let value = input.value;
        if (input.type === "checkbox") value = input.checked;
        else if (input.type === "number") {
            value = field === "reloadPeople" && input.value.trim() === "" ? null : Number(value) || 0;
        }
        else if (field === "description") value = String(value ?? "").slice(0, 2000);
        this._saveScrollPosition();
        const updatedEntries = entries.map((candidate, candidateIndex) => {
            if (candidateIndex !== index) return candidate;
            foundry.utils.setProperty(candidate, field, value);
            return candidate;
        });
        await this.actor.update({[`system.antagonist.${group}`]:updatedEntries});
    }

    async _onAntagonistAddEntry(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const group = event.currentTarget.dataset.antagonistAddEntry;
        if (group !== "rolls") return;
        const entries = foundry.utils.deepClone(Array.from(this.actor.system.antagonist?.[group] ?? []));
        entries.push({id:makeId(), name:"New Roll", kind:"ability", abilityKey:"talents.Initiative", attributeKey:"strength", pool:0, difficulty:6});
        this._saveScrollPosition();
        await this.actor.update({[`system.antagonist.${group}`]:entries});
    }

    async _onAntagonistRemoveEntry(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const group = event.currentTarget.dataset.antagonistRemoveEntry;
        const index = Number(event.currentTarget.dataset.index);
        if (group !== "rolls" || !Number.isInteger(index)) return;
        const entries = Array.from(this.actor.system.antagonist?.[group] ?? []).filter((_, itemIndex) => itemIndex !== index);
        this._saveScrollPosition();
        await this.actor.update({[`system.antagonist.${group}`]:entries});
    }

    async _onAntagonistAddWeapon(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        try {
            const [weapon] = await this.actor.createEmbeddedDocuments("Item", [{name:"New Weapon", type:"Weapon", system:{}}]);
            if (weapon?.sheet) await weapon.sheet.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not create an Antagonist Weapon item", error);
            ui.notifications.error("Could not add a Weapon item to this NPC.");
        }
    }

    async _onAntagonistWeaponUse(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._weaponAttackPending) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.antagonistUseWeapon);
        if (weapon?.type !== "Weapon") return;
        this._weaponAttackPending = true;
        this._saveScrollPosition();
        try {
            await runAntagonistWeaponAttack({attacker:this.actor, weapon});
        } catch (error) {
            console.error("Beyond | Antagonist weapon attack failed", error);
            ui.notifications.error("Could not complete this weapon attack.");
        } finally {
            this._weaponAttackPending = false;
        }
    }

    async _onAntagonistWeaponReload(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._weaponReloadPending) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.antagonistReloadWeapon);
        if (weapon?.type !== "Weapon") return;
        this._weaponReloadPending = true;
        this._saveScrollPosition();
        try {
            await reloadWeapon(weapon);
        } catch (error) {
            console.error("Beyond | Antagonist weapon reload failed", error);
            ui.notifications.error("Could not reload this weapon.");
        } finally {
            this._weaponReloadPending = false;
        }
    }

    async _onAntagonistWeaponEdit(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.antagonistEditWeapon);
        if (weapon?.type !== "Weapon") return;
        this._saveScrollPosition();
        try {
            if (weapon.sheet) await weapon.sheet.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not open Antagonist Weapon item", error);
            ui.notifications.error("Could not edit this Weapon.");
        }
    }

    async _onAntagonistWeaponRemove(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.antagonistRemoveWeapon);
        if (weapon?.type !== "Weapon") return;
        this._saveScrollPosition();
        try {
            await this.actor.deleteEmbeddedDocuments("Item", [weapon.id]);
        } catch (error) {
            console.error("Beyond | Could not remove Antagonist Weapon item", error);
            ui.notifications.error("Could not remove this Weapon.");
        }
    }

    async _onAntagonistRollClick(event) {
        event.preventDefault();
        event.stopPropagation();
        const button = event.currentTarget;
        const index = Number(button.dataset.index);
        const group = button.dataset.antagonistRoll;
        if (group === "defense") {
            const type = button.dataset.defense;
            const blockDice = type === "block"
                ? Math.max(0, Math.min(100, Math.trunc(Number(this.actor.system.antagonist?.blockDefenseDice) || 0)))
                : 0;
            const config = type === "block"
                ? {
                    name:"Block",
                    attributeKey:"strength",
                    abilityKey:"talents.Athletics",
                    additionalDice:blockDice,
                    bonusLabel:blockDice ? `Ability Bonus + Defense Dice (${blockDice}d)` : "Ability Bonus"
                }
                : {name:"Dodge", attributeKey:"dexterity", abilityKey:"talents.Dodge"};
            await this._rollAntagonistPool({...config, label:`${config.name} Roll`});
            return;
        }
        if (!Number.isInteger(index)) return;
        if (group === "rolls") {
            const roll = this.actor.system.antagonist?.rolls?.[index];
            if (!roll) return;
            if (roll.kind === "other") {
                await this._rollAntagonistPool({label:roll.name, pool:roll.pool, difficulty:roll.difficulty});
            } else {
                await this._rollAntagonistPool({...roll, label:roll.name});
            }
        }
    }

    _onRender(context, options) {
        super._onRender(context, options);
        this.element.querySelectorAll(".antagonist-roll-foldout").forEach(details => {
            const nameInput = details.querySelector('summary input[data-antagonist-entry-field="name"]');
            if (!nameInput) return;
            const updateNameLock = () => {
                nameInput.readOnly = !details.open;
            };
            updateNameLock();
            details.addEventListener("toggle", updateNameLock);
        });
        this.element.querySelectorAll("[data-antagonist-attribute]").forEach(input => {
            input.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const [category, attribute] = String(event.currentTarget.dataset.antagonistAttribute ?? "").split(".");
                if (!attribute || !["physical", "social", "mental"].includes(category)) return;
                const value = Math.max(0, Math.min(10, Math.trunc(Number(event.currentTarget.value) || 0)));
                const path = `system.attributes.${category}.${attribute}.value`;
                const actorPath = `attributes.${category}.${attribute}.value`;
                event.currentTarget.value = String(value);
                this._saveScrollPosition();
                try {
                    await this._updateActorWithoutSheetRender({[path]:value});
                    const categoryElement = event.currentTarget.closest(".antagonist-attribute-category");
                    const total = [...categoryElement.querySelectorAll("[data-antagonist-attribute]")]
                        .reduce((sum, scoreInput) => sum + Math.max(0, (Number(scoreInput.value) || 0) - 1), 0);
                    const totalElement = categoryElement.querySelector("[data-antagonist-attribute-total]");
                    if (totalElement) totalElement.textContent = `- ${total}`;
                } catch (error) {
                    event.currentTarget.value = String(Number(foundry.utils.getProperty(this.actor.system, actorPath)) || 0);
                    console.error("Beyond | Could not update Antagonist Attribute", error);
                    ui.notifications.error("Could not save this Attribute score.");
                }
            });
        });
        this.element.querySelectorAll("[data-antagonist-sequence]").forEach(select => {
            select.addEventListener("change", event => void this._onAntagonistSequenceChange(event));
        });
        this.element.querySelectorAll("[data-antagonist-tier]").forEach(select => {
            select.addEventListener("change", event => void this._onAntagonistTierChange(event));
        });
        this.element.querySelectorAll("[data-antagonist-entry-group]").forEach(input => {
            input.addEventListener("change", event => void this._onAntagonistEntryChange(event));
        });
        this.element.querySelectorAll("[data-antagonist-add-entry]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistAddEntry(event));
        });
        this.element.querySelectorAll("[data-antagonist-remove-entry]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistRemoveEntry(event));
        });
        this.element.querySelectorAll("[data-antagonist-roll]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistRollClick(event));
        });
        this.element.querySelectorAll("[data-antagonist-add-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistAddWeapon(event));
        });
        this.element.querySelectorAll("[data-antagonist-use-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistWeaponUse(event));
        });
        this.element.querySelectorAll("[data-antagonist-reload-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistWeaponReload(event));
        });
        this.element.querySelectorAll("[data-antagonist-edit-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistWeaponEdit(event));
        });
        this.element.querySelectorAll("[data-antagonist-remove-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onAntagonistWeaponRemove(event));
        });
        this.element.querySelectorAll("[data-antagonist-resource-max]").forEach(input => {
            input.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const resource = event.currentTarget.dataset.antagonistResourceMax;
                const path = resource === "spirituality" ? "system.pathway.spirituality" : "system.determination.determination";
                const maximum = Math.max(0, Math.min(resource === "spirituality" ? 20 : 10, Math.trunc(Number(event.currentTarget.value) || 0)));
                const currentKey = resource === "spirituality" ? "value" : "temp";
                const current = Math.min(maximum, Math.max(0, Number(foundry.utils.getProperty(this.actor.system, `${path.replace(/^system\./, "")}.${currentKey}`)) || 0));
                this._saveScrollPosition();
                await this.actor.update({[`${path}.max`]:maximum, [`${path}.${currentKey}`]:current});
            });
        });
        this.element.querySelectorAll("[data-antagonist-resource-current]").forEach(input => {
            input.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const resource = event.currentTarget.dataset.antagonistResourceCurrent;
                const path = resource === "spirituality" ? "system.pathway.spirituality" : "system.determination.determination";
                const maximum = Math.max(0, Number(foundry.utils.getProperty(this.actor.system, `${path.replace(/^system\./, "")}.max`)) || 0);
                const current = Math.max(0, Math.min(maximum, Math.trunc(Number(event.currentTarget.value) || 0)));
                this._saveScrollPosition();
                await this.actor.update({[`${path}.${resource === "spirituality" ? "value" : "temp"}`]:current});
            });
        });
        this.element.querySelector("[data-antagonist-block-defense-dice]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const value = Math.max(0, Math.min(100, Math.trunc(Number(event.currentTarget.value) || 0)));
            event.currentTarget.value = String(value);
            this._saveScrollPosition();
            await this._updateActorWithoutSheetRender({"system.antagonist.blockDefenseDice":value});
        });
        this.element.querySelector("[data-antagonist-named-threat]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const namedThreat = event.currentTarget.checked;
            const damage = this.actor.system.health?.damage ?? {};
            const maximum = Math.max(0, Math.trunc(Number(this.actor.system.health?.integrity?.max) || 0));
            const filled = [damage.bashing, damage.lethal, damage.aggravated]
                .reduce((total, amount) => total + Math.max(0, Math.trunc(Number(amount) || 0)), 0);
            const atZeroIntegrity = maximum > 0 && filled >= maximum;
            const aggravated = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
            const state = this.actor.getFlag("Beyond", "integrityState") ?? {};
            this._saveScrollPosition();
            try {
                await this.actor.update({"system.antagonist.namedThreat":namedThreat});
                if (atZeroIntegrity && aggravated === 0) {
                    await this.actor.setFlag("Beyond", "integrityState", {
                        ...state,
                        onTheBrink:false,
                        awakeAfterBashing:false,
                        incapacitated:!namedThreat
                    });
                }
            } catch (error) {
                console.error("Beyond | Could not update Antagonist threat status", error);
                ui.notifications.error("Could not save the Named Threat setting.");
            }
        });
        const autoGrantToggle = this.element.querySelector("[data-antagonist-auto-grant]");
        autoGrantToggle?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const enabled = event.currentTarget.checked;
            try {
                await this.actor.setFlag("Beyond", "antagonistAutoGrantPathwayPowers", enabled);
                if (enabled && this.actor.system.pathway?.pathway?.name) {
                    await grantEligibleBeyonderPowers(this.actor, {includeCurrentSequence:true});
                }
            } catch (error) {
                console.error("Beyond | Could not update Antagonist Pathway power granting", error);
                ui.notifications.error("Could not update automatic Pathway power granting.");
            }
        });
    }
}
