import {getEffectiveBeyonderPowerVersion, NEW_RESOURCE_VALUES_FLAG} from "../models/beyonderPower.js";

/** Return all New Resource tied modifiers whose threshold is currently met. */
export function getActiveNewResourceTiedModifiers(actor) {
    if (!actor) return [];
    const sequence = actor.system?.pathway?.sequence?.number;
    const amounts = actor.getFlag?.("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {};
    const active = [];

    for (const item of Array.from(actor.items ?? [])) {
        if (item.type !== "BeyonderPower") continue;
        const resource = getEffectiveBeyonderPowerVersion(item.system, sequence).newResource;
        if (!String(resource?.name ?? "").trim()) continue;

        const rawAmount = Object.hasOwn(amounts, item.id) ? Number(amounts[item.id]) : resource.minimum;
        const current = Math.min(resource.maximum, Math.max(resource.minimum,
            Math.trunc(Number.isFinite(rawAmount) ? rawAmount : resource.minimum)));
        for (const [index, tied] of Array.from(resource.tiedModifiers ?? []).entries()) {
            if (current <= tied.threshold) continue;
            active.push({item, resource, tied, index, current});
        }
    }
    return active;
}
