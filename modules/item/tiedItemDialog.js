import {DAMAGE_TYPE_OPTIONS} from "../models/damageTypes.js";
import {normalizeTiedItem, TIED_ITEM_TYPE_OPTIONS} from "../models/beyonderPower.js";

const escape = value => foundry.utils.escapeHTML(String(value ?? ""));

/** Open the shared editor used by direct, resource-tied, and Toggle-tied item modifiers. */
export async function promptTiedItemConfiguration(current = null, title = "Configure Tied Item") {
    const item = normalizeTiedItem(current);
    const itemTypeOptions = Object.entries(TIED_ITEM_TYPE_OPTIONS).map(([value, label]) =>
        `<option value="${value}" ${item.itemType === value ? "selected" : ""}>${escape(label)}</option>`
    ).join("");
    const damageTypeOptions = DAMAGE_TYPE_OPTIONS.map(option =>
        `<option value="${option.value}" ${item.damageType === option.value ? "selected" : ""}>${escape(option.label)}</option>`
    ).join("");
    const protectionFields = DAMAGE_TYPE_OPTIONS.map(option => `
        <label>${escape(option.label)} levels
            <input type="number" name="protection_${option.value}" min="0" max="100" step="1" value="${item.protection[option.value]}">
        </label>
    `).join("");
    const propertyFields = Object.entries({
        fast:"Fast", piercing:"Piercing", concealable:"Concealable", throwable:"Throwable",
        nonlethal:"Nonlethal", entangling:"Entangling", twoHanded:"Two-handed", improvised:"Improvised"
    }).map(([key, label]) => `
        <label class="checkbox-label"><input type="checkbox" name="property_${key}" ${item.properties[key] ? "checked" : ""}> ${label}</label>
    `).join("");

    const result = await foundry.applications.api.DialogV2.input({
        window:{title},
        position:{width:560},
        rejectClose:false,
        content:`
            <div class="tied-item-editor">
                <div class="form-group"><label>Item type</label><select name="itemType">${itemTypeOptions}</select></div>
                <div class="form-group"><label>Name</label><input type="text" name="name" maxlength="100" value="${escape(item.name)}"></div>
                <div class="form-group"><label>Slots</label><input type="number" name="slots" min="0" max="100" step="1" value="${item.slots}"></div>
                <div class="form-group"><label>Description</label><textarea name="description" rows="3">${escape(item.description)}</textarea></div>
                <details><summary>Weapon details</summary>
                    <div class="form-group"><label>Weapon type</label><select name="weaponType"><option value="melee" ${item.weaponType === "melee" ? "selected" : ""}>Melee</option><option value="ranged" ${item.weaponType === "ranged" ? "selected" : ""}>Ranged</option></select></div>
                    <div class="form-group"><label>Melee attribute</label><select name="meleeAttribute"><option value="strength" ${item.meleeAttribute === "strength" ? "selected" : ""}>Strength</option><option value="dexterity" ${item.meleeAttribute === "dexterity" ? "selected" : ""}>Dexterity</option></select></div>
                    <div class="form-group"><label>Minimum range (m)</label><input type="number" name="minimumRange" min="0" step="0.1" value="${item.minimumRange}"></div>
                    <div class="form-group"><label>Maximum range (m)</label><input type="number" name="maximumRange" min="0" step="0.1" value="${item.maximumRange ?? ""}" placeholder="No maximum"></div>
                    <div class="form-group"><label>Damage modifier</label><input type="number" name="damageModifier" min="-100" max="100" step="1" value="${item.damageModifier}"></div>
                    <div class="form-group"><label>Damage type</label><select name="damageType">${damageTypeOptions}</select></div>
                    <div class="form-group"><label>Shots</label><input type="number" name="shots" min="1" max="100" step="1" value="${item.shots}"></div>
                    <div class="form-group tied-item-property-list">${propertyFields}</div>
                </details>
                <details><summary>Armor and shield details</summary>
                    <div class="form-group"><label>Armor layer</label><select name="armorLayer"><option value="inner" ${item.armorLayer === "inner" ? "selected" : ""}>Inner</option><option value="middle" ${item.armorLayer === "middle" ? "selected" : ""}>Middle</option><option value="outer" ${item.armorLayer === "outer" ? "selected" : ""}>Outer</option></select></div>
                    <div class="form-group tied-item-protection-list">${protectionFields}</div>
                    <div class="form-group"><label>Shield defense dice</label><input type="number" name="defenseDice" min="0" max="100" step="1" value="${item.defenseDice}"></div>
                    <div class="form-group"><label>Minimum Strength</label><input type="number" name="minimumStrength" min="0" max="10" step="1" value="${item.minimumStrength}"></div>
                </details>
            </div>
        `,
        ok:{label:"Save Item"},
        reject:{label:"Cancel"}
    });
    if (!result) return null;
    const protection = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [
        option.value,
        Number(result[`protection_${option.value}`]) || 0
    ]));
    const properties = Object.fromEntries(Object.keys(item.properties).map(key => {
        const value = result[`property_${key}`];
        return [key, value === true || ["on", "true", "1"].includes(String(value ?? "").toLowerCase())];
    }));
    return normalizeTiedItem({
        ...item,
        itemType:result.itemType,
        name:result.name,
        slots:result.slots,
        description:result.description,
        weaponType:result.weaponType,
        meleeAttribute:result.meleeAttribute,
        minimumRange:result.minimumRange,
        maximumRange:result.maximumRange === "" ? null : result.maximumRange,
        damageModifier:result.damageModifier,
        damageType:result.damageType,
        shots:result.shots,
        armorLayer:result.armorLayer,
        defenseDice:result.defenseDice,
        minimumStrength:result.minimumStrength,
        protection,
        properties
    });
}
