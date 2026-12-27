import {
    getEffectiveBeyonderPowerVersion,
    NEW_RESOURCE_VALUES_FLAG,
    POWER_TOGGLE_STATES_FLAG,
    normalizeNewResource,
    normalizePowerToggles
} from "../../../models/beyonderPower.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";

/** Return all New Resource tied modifiers whose threshold is currently met. */
export function getActiveNewResourceTiedModifiers(actor) {
    if (!actor) return [];
    const sequence = actor.system?.pathway?.sequence?.number;
    const amounts = actor.getFlag?.("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {};
    const active = [];

    for (const item of Array.from(actor.items ?? [])) {
        const resource = item.type === "BeyonderPower"
            ? getEffectiveBeyonderPowerVersion(item.system, sequence).newResource
            : ["Advantage", "Transgression", "Derangement"].includes(item.type) ? normalizeNewResource(item.system?.newResource) : null;
        if (!String(resource?.name ?? "").trim()) continue;

        const resourceId = String(item.id);
        const rawAmount = Object.hasOwn(amounts, resourceId) ? Number(amounts[resourceId]) : resource.minimum;
        const current = Math.min(resource.maximum, Math.max(resource.minimum,
            Math.trunc(Number.isFinite(rawAmount) ? rawAmount : resource.minimum)));
        for (const [index, tied] of Array.from(resource.tiedModifiers ?? []).entries()) {
            if (current <= tied.threshold) continue;
            active.push({item, resource, tied, index, current, resourceId, sourceName:item.name, sourceCategory:item.type});
        }
    }

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        const resource = normalizeNewResource(source.system?.newResource);
        if (!String(resource?.name ?? "").trim()) continue;
        const rawAmount = Object.hasOwn(amounts, source.id) ? Number(amounts[source.id]) : resource.minimum;
        const current = Math.min(resource.maximum, Math.max(resource.minimum,
            Math.trunc(Number.isFinite(rawAmount) ? rawAmount : resource.minimum)));
        for (const [index, tied] of Array.from(resource.tiedModifiers ?? []).entries()) {
            if (current <= tied.threshold) continue;
            active.push({
                item:source.item,
                resource,
                tied,
                index,
                current,
                resourceId:source.id,
                sourceName:source.name,
                sourceCategory:"SealedArtifact"
            });
        }
    }
    return active;
}

/** Return tied modifiers for any active Toggle on a Power or Advantage. */
export function getActiveToggleTiedModifiers(actor) {
    if (!actor) return [];
    const sequence = actor.system?.pathway?.sequence?.number;
    const states = actor.getFlag?.("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {};
    const active = [];

    for (const item of Array.from(actor.items ?? [])) {
        const toggles = item.type === "BeyonderPower"
            ? getEffectiveBeyonderPowerVersion(item.system, sequence).toggles
            : normalizePowerToggles(item.system?.toggles);
        for (const [toggleIndex, toggle] of toggles.entries()) {
            if (states[`${item.id}:${toggle.id}`] !== true) continue;
            for (const [index, tied] of Array.from(toggle.tiedModifiers ?? []).entries()) {
                active.push({
                    item,
                    resource:{name:toggle.name || `Toggle ${toggleIndex + 1}`},
                    tied,
                    index,
                    current:1,
                    resourceId:`${item.id}:${toggle.id}`,
                    sourceName:item.name,
                    sourceCategory:item.type,
                    isToggle:true,
                    toggle
                });
            }
        }
    }
    return active;
}

/** Return all active conditional modifiers, whether gated by a resource or Toggle. */
export function getActiveTiedModifiers(actor) {
    return [
        ...getActiveNewResourceTiedModifiers(actor),
        ...getActiveToggleTiedModifiers(actor)
    ];
}
