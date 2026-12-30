import {
    getEffectiveBeyonderPowerVersion,
    NEW_RESOURCE_VALUES_FLAG,
    POWER_TOGGLE_STATES_FLAG,
    normalizeNewResource,
    getNewResourceEntries,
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
        if (!resource) continue;
        for (const [resourceIndex, entry] of getNewResourceEntries(resource).entries()) {
            if (!String(entry.name ?? "").trim()) continue;
            const resourceId = resourceIndex === 0 ? String(item.id) : `${item.id}#${entry.id}`;
            const rawAmount = Object.hasOwn(amounts, resourceId) ? Number(amounts[resourceId]) : entry.minimum;
            const current = Math.min(entry.maximum, Math.max(entry.minimum,
                Math.trunc(Number.isFinite(rawAmount) ? rawAmount : entry.minimum)));
            for (const [index, tied] of Array.from(entry.tiedModifiers ?? []).entries()) {
                if (current <= tied.threshold) continue;
                active.push({item, resource:entry, tied, index, current, resourceId, sourceName:item.name, sourceCategory:item.type});
            }
        }
    }

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        const resource = normalizeNewResource(source.system?.newResource);
        for (const [resourceIndex, entry] of getNewResourceEntries(resource).entries()) {
            if (!String(entry.name ?? "").trim()) continue;
            const resourceId = resourceIndex === 0 ? source.id : `${source.id}#${entry.id}`;
            const rawAmount = Object.hasOwn(amounts, resourceId) ? Number(amounts[resourceId]) : entry.minimum;
            const current = Math.min(entry.maximum, Math.max(entry.minimum,
                Math.trunc(Number.isFinite(rawAmount) ? rawAmount : entry.minimum)));
            for (const [index, tied] of Array.from(entry.tiedModifiers ?? []).entries()) {
                if (current <= tied.threshold) continue;
                active.push({item:source.item, resource:entry, tied, index, current, resourceId, sourceName:source.name, sourceCategory:"SealedArtifact"});
            }
        }
    }
    return active;
}

/** Return tied modifiers for any active Toggle on a Power, Advantage, or carried Sealed Artifact effect. */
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

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        for (const [toggleIndex, toggle] of normalizePowerToggles(source.system?.toggles).entries()) {
            const toggleStateKey = `${source.id}:${toggle.id}`;
            if (states[toggleStateKey] !== true) continue;
            for (const [index, tied] of Array.from(toggle.tiedModifiers ?? []).entries()) {
                active.push({
                    item:source.item,
                    resource:{name:toggle.name || `Toggle ${toggleIndex + 1}`},
                    tied,
                    index,
                    current:1,
                    resourceId:toggleStateKey,
                    sourceName:source.name,
                    sourceCategory:"SealedArtifact",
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
