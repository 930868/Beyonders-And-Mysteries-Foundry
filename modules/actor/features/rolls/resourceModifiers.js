import {getEffectiveBeyonderPowerVersion, NEW_RESOURCE_VALUES_FLAG, normalizeNewResource} from "../../../models/beyonderPower.js";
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
