import {
    ATTRIBUTE_CAP_TARGET_OPTIONS,
    getEffectiveBeyonderPowerVersion,
    normalizeAttributeCapIncreases
} from "../../../models/beyonderPower.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";

function targetMatches(target, attributeKey) {
    if (target === "all") return true;
    if (target === attributeKey) return true;
    const option = ATTRIBUTE_CAP_TARGET_OPTIONS.find(entry => entry.value === attributeKey);
    return target === `category_${option?.category}`;
}

/** Return permanent attribute-cap increases currently granted by owned items. */
export function getAttributeCapIncreases(actor) {
    const increases = Object.fromEntries(ATTRIBUTE_CAP_TARGET_OPTIONS
        .filter(option => !option.value.startsWith("category_") && option.value !== "all")
        .map(option => [option.value, 0]));
    if (!actor) return increases;
    const addEntries = entries => {
        for (const entry of normalizeAttributeCapIncreases(entries)) {
            for (const attributeKey of Object.keys(increases)) {
                if (targetMatches(entry.target, attributeKey)) increases[attributeKey] += entry.amount;
            }
        }
    };
    const sequence = actor.system?.pathway?.sequence?.number;

    for (const item of Array.from(actor.items ?? [])) {
        if (item.type === "BeyonderPower") {
            addEntries(getEffectiveBeyonderPowerVersion(item.system, sequence).attributeCapIncreases);
        } else if (["Advantage", "Transgression", "Derangement"].includes(item.type)) {
            addEntries(item.system?.attributeCapIncreases);
        } else if (item.type === "SealedArtifact") {
            if (item.system?.carried !== false) {
                addEntries(item.system?.mainEffect?.attributeCapIncreases);
            }
            if (item.system?.carried !== false && item.system?.sealingProtocol?.intact === false) {
                for (const flaw of Array.from(item.system?.flaws ?? [])) {
                    addEntries(flaw?.attributeCapIncreases);
                }
            }
        }
    }

    for (const {tied} of getActiveTiedModifiers(actor)) {
        if (tied?.modifierType === "increaseAttributeCap") {
            const amount = Math.max(0, Math.min(10, Math.trunc(Number(tied.modifier) || 0)));
            for (const attributeKey of Object.keys(increases)) {
                if (targetMatches(tied.attributeKey, attributeKey)) increases[attributeKey] += amount;
            }
        }
    }
    return increases;
}

export function getAttributeCapIncrease(actor, attributeKey) {
    return getAttributeCapIncreases(actor)[attributeKey] ?? 0;
}
