import {getEffectiveBeyonderPowerVersion} from "../../../models/beyonderPower.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";
import {safeCount} from "../../../utils.js";

/** Total mental-damage capacity granted by carried items and active tied modifiers. */
export function getMentalDamageBufferMaximum(actor) {
    if (!actor) return 0;
    const sequence = actor.system?.pathway?.sequence?.number;
    let total = 0;
    for (const item of Array.from(actor.items ?? [])) {
        const amount = item.type === "BeyonderPower"
            ? getEffectiveBeyonderPowerVersion(item.system, sequence).mentalDamageBuffer
            : ["Advantage", "Transgression", "Derangement"].includes(item.type)
                ? item.system?.mentalDamageBuffer
                : 0;
        total += safeCount(amount);
    }
    for (const source of getSealedArtifactModifierSources(actor.items)) {
        total += safeCount(source.system?.mentalDamageBuffer);
    }
    for (const entry of getActiveTiedModifiers(actor)) {
        if (entry.tied?.modifierType === "mentalDamageBuffer") total += safeCount(entry.tied.mentalDamageBuffer);
    }
    return total;
}
