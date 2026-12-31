import {normalizeTiedItem} from "../../../models/beyonderPower.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";

const TIED_ITEM_FLAG = "tiedItemGrant";
const conditionalSyncQueues = new WeakMap();

function makeItemSystem(settings) {
    const item = normalizeTiedItem(settings);
    const common = {carried:true, slots:item.slots, description:item.description};
    if (item.itemType === "weapon") {
        return {
            ...common,
            weaponType:item.weaponType,
            meleeAttribute:item.meleeAttribute,
            range:"",
            minimumRange:item.minimumRange,
            maximumRange:item.maximumRange,
            damageModifier:item.damageModifier,
            damageType:item.damageType,
            shots:item.shots,
            shotsRemaining:item.shots,
            jammed:false,
            reloadTurns:1,
            reloadActionType:"main",
            reloadActions:1,
            reloadPeople:null,
            reloadSingleUse:false,
            properties:item.properties
        };
    }
    if (item.itemType === "armor" || item.itemType === "shield") {
        return {
            ...common,
            armorType:item.itemType,
            armorLayer:item.armorLayer,
            equipped:true,
            protection:item.protection,
            defenseDice:item.defenseDice,
            minimumStrength:item.minimumStrength
        };
    }
    if (item.itemType === "container") {
        return {carried:true, slots:item.slots, minimumStrength:item.minimumStrength};
    }
    return common;
}

function makeItemData(settings, grantKey, conditional) {
    const item = normalizeTiedItem(settings);
    if (!item.name) return null;
    const type = item.itemType === "weapon"
        ? "Weapon"
        : ["armor", "shield"].includes(item.itemType)
            ? "Armor"
            : item.itemType === "container" ? "Container" : "Other";
    return {
        name:item.name,
        type,
        system:makeItemSystem(item),
        flags:{Beyond:{[TIED_ITEM_FLAG]:{key:grantKey, conditional:conditional === true}}}
    };
}

async function updateGrantedTiedItem(existing, data) {
    const existingSystem = existing.system ?? {};
    const system = {
        ...data.system,
        ...(existingSystem.carried === undefined ? {} : {carried:existingSystem.carried})
    };
    if (data.type === "Weapon") {
        const remainingShots = Number(existingSystem.shotsRemaining);
        system.shotsRemaining = Math.min(
            Math.max(1, Math.trunc(Number(data.system.shots) || 1)),
            Number.isFinite(remainingShots)
                ? Math.max(0, Math.trunc(remainingShots))
                : Math.max(1, Math.trunc(Number(data.system.shots) || 1))
        );
        system.jammed = existingSystem.jammed === true;
    } else if (data.type === "Armor" && existingSystem.equipped !== undefined) {
        system.equipped = existingSystem.equipped;
    }
    await existing.update({name:data.name, system});
    return existing;
}

/** Refresh an already-granted copy without creating one when none exists. */
export async function refreshExistingTiedItem(actor, settings, grantKey, {conditional = false} = {}) {
    if (!actor?.items || !String(grantKey ?? "")) return null;
    const data = makeItemData(settings, String(grantKey), conditional);
    if (!data) return null;
    const existing = Array.from(actor.items).find(item => item.flags?.Beyond?.[TIED_ITEM_FLAG]?.key === String(grantKey));
    if (!existing) return null;
    if (existing.type === data.type) return updateGrantedTiedItem(existing, data);
    await actor.deleteEmbeddedDocuments("Item", [existing.id]);
    const [created] = await actor.createEmbeddedDocuments("Item", [data]);
    return created ?? null;
}

/** Add one configured Tied Item to an actor. A source key prevents duplicate copies. */
export async function grantTiedItem(actor, settings, grantKey, {conditional = false} = {}) {
    if (!actor?.createEmbeddedDocuments || !String(grantKey ?? "")) return null;
    const data = makeItemData(settings, String(grantKey), conditional);
    if (!data) return null;
    const existing = Array.from(actor.items ?? []).find(item => item.flags?.Beyond?.[TIED_ITEM_FLAG]?.key === String(grantKey));
    if (existing) return refreshExistingTiedItem(actor, settings, grantKey, {conditional});
    const [created] = await actor.createEmbeddedDocuments("Item", [data]);
    return created ?? null;
}

function getConditionalGrantKey(entry) {
    const tiedId = String(entry.tied?.id ?? `tied-${entry.index + 1}`);
    return entry.isToggle
        ? `toggle:${entry.sourceCategory === "SealedArtifact" ? entry.resourceId : entry.item.id}:${entry.toggle?.id}:${tiedId}`
        : `resource:${entry.resourceId}:${tiedId}`;
}

async function syncConditionalTiedItemsNow(actor) {
    if (!actor?.createEmbeddedDocuments) return;
    const active = getActiveTiedModifiers(actor)
        .filter(entry => entry.tied?.modifierType === "tiedItem" && String(entry.tied?.tiedItem?.name ?? "").trim());
    const desired = new Map(active.map(entry => [getConditionalGrantKey(entry), entry.tied.tiedItem]));
    const existing = Array.from(actor.items ?? []).filter(item => item.flags?.Beyond?.[TIED_ITEM_FLAG]?.conditional === true);
    const obsolete = existing.filter(item => !desired.has(String(item.flags?.Beyond?.[TIED_ITEM_FLAG]?.key ?? "")));
    if (obsolete.length) await actor.deleteEmbeddedDocuments("Item", obsolete.map(item => item.id));
    for (const [key, settings] of desired) await grantTiedItem(actor, settings, key, {conditional:true});
}

/** Keep resource and Toggle granted items in sync with their current active state. */
export async function syncConditionalTiedItems(actor) {
    if (!actor?.createEmbeddedDocuments) return;

    // Flag updates can rerender the actor sheet while the caller also starts a
    // sync explicitly. Serialize both paths so they cannot create the same
    // conditional item before either createEmbeddedDocuments call completes.
    const previous = conditionalSyncQueues.get(actor) ?? Promise.resolve();
    const pending = previous.catch(() => {}).then(() => syncConditionalTiedItemsNow(actor));
    conditionalSyncQueues.set(actor, pending);
    try {
        await pending;
    } finally {
        if (conditionalSyncQueues.get(actor) === pending) conditionalSyncQueues.delete(actor);
    }
}
