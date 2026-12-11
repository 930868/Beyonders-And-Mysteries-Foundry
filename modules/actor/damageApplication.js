import {resolveIncomingDamage} from "./damageImmunities.js";
import {
    getMythicalCreatureForm,
    getMythicalFormIntegrity,
    MYTHICAL_CREATURE_FORM_FLAG
} from "./mythicalCreatureForm.js";

function safeCount(value) {
    return Math.max(0, Math.trunc(Number(value) || 0));
}

const INTEGRITY_DAMAGE_TYPES = ["bashing", "lethal", "aggravated"];
const integrityUpdateQueues = new Map();

/** Serialize Integrity writes per Actor so rapid clicks and damage rolls cannot overwrite each other. */
export function withIntegrityUpdateLock(actor, operation) {
    const key = actor?.uuid ?? actor?.id;
    if (!key) return Promise.resolve().then(operation);

    const previous = integrityUpdateQueues.get(key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    integrityUpdateQueues.set(key, current);
    current.then(
        () => {if (integrityUpdateQueues.get(key) === current) integrityUpdateQueues.delete(key);},
        () => {if (integrityUpdateQueues.get(key) === current) integrityUpdateQueues.delete(key);}
    );
    return current;
}

function buildIntegrityTrack(maximum, damage = {}) {
    const boxes = Array.from({length:safeCount(maximum)}, () => "empty");
    // Keep existing marks where possible. If old data exceeds the track, use the
    // same one-step escalation as new overflow damage to fit it into the boxes.
    for (const type of ["aggravated", "lethal", "bashing"]) {
        for (let level = 0; level < safeCount(damage[type]); level++) {
            if (!addDamageToTrack(boxes, type, true).applied) return boxes;
        }
    }
    return boxes;
}

function addDamageToTrack(boxes, type, allowOverflow = false) {
    const emptyIndex = boxes.indexOf("empty");
    if (emptyIndex !== -1) {
        boxes[emptyIndex] = type;
        return {applied:true, overflow:false, dealtType:type};
    }
    if (!allowOverflow) return {applied:false, overflow:false};

    // Overflow advances the weakest existing mark by exactly one step.
    const bashingIndex = boxes.indexOf("bashing");
    if (bashingIndex !== -1) {
        boxes[bashingIndex] = "lethal";
        return {applied:true, overflow:true, dealtType:"lethal"};
    }
    const lethalIndex = boxes.indexOf("lethal");
    if (lethalIndex !== -1) {
        boxes[lethalIndex] = "aggravated";
        return {applied:true, overflow:true, dealtType:"aggravated"};
    }
    return {applied:false, overflow:false};
}

function countIntegrityTrack(boxes) {
    return Object.fromEntries(INTEGRITY_DAMAGE_TYPES.map(type => [
        type,
        boxes.filter(mark => mark === type).length
    ]));
}

/** Apply damage or healing to Integrity, honoring Damage Immunities and Mythic Integrity. */
export async function applyDamage(target, levels, type, source = "", {resolvedDamage = null} = {}) {
    if (!target) throw new Error("A target Actor is required to apply damage.");
    levels = safeCount(levels);

    if (type === "healing") {
        return withIntegrityUpdateLock(target, async () => {
        let remaining = levels;
        let mythicHealed = 0;
        const form = getMythicalCreatureForm(target);
        if (form && remaining > 0) {
            const mythic = form.mythicIntegrity ?? {};
            let bashing = safeCount(mythic.bashing);
            let lethal = safeCount(mythic.lethal);
            let aggravated = safeCount(mythic.aggravated);
            const healBashing = Math.min(bashing, remaining);
            bashing -= healBashing;
            remaining -= healBashing;
            const healLethal = Math.min(lethal, remaining);
            lethal -= healLethal;
            remaining -= healLethal;
            const healAggravated = Math.min(aggravated, remaining);
            aggravated -= healAggravated;
            remaining -= healAggravated;
            mythicHealed = healBashing + healLethal + healAggravated;
            if (mythicHealed > 0) {
                await target.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
                    ...form,
                    mythicIntegrity:{bashing, lethal, aggravated}
                });
            }
        }

        const damage = target.system?.health?.damage ?? {};
        const bashing = safeCount(damage.bashing);
        const lethal = safeCount(damage.lethal);
        const aggravated = safeCount(damage.aggravated);
        const healedBashing = Math.min(bashing, remaining);
        remaining -= healedBashing;
        const healedLethal = Math.min(lethal, remaining);
        remaining -= healedLethal;
        const healedAggravated = Math.min(aggravated, remaining);
        const nextDamage = {
            bashing:bashing - healedBashing,
            lethal:lethal - healedLethal,
            aggravated:aggravated - healedAggravated
        };
        await target.update({
            "system.health.damage.bashing":nextDamage.bashing,
            "system.health.damage.lethal":nextDamage.lethal,
            "system.health.damage.aggravated":nextDamage.aggravated
        });
        for (const [damageType, next] of Object.entries(nextDamage)) {
            if (safeCount(target.system?.health?.damage?.[damageType]) !== next) {
                throw new Error(`The target's ${damageType} damage did not update after healing.`);
            }
        }
        const totalHealed = mythicHealed + healedBashing + healedLethal + healedAggravated;
        return `Healed ${totalHealed} Integrity level${totalHealed === 1 ? "" : "s"}${mythicHealed ? ` (${mythicHealed} Mythic Integrity first)` : ""}.`;
        });
    }

    if (!["bashing", "lethal", "aggravated"].includes(type)) {
        throw new Error(`Unsupported damage type: ${type}`);
    }
    if (!levels) return "No damage was applied.";

    const originalLevels = levels;
    const originalType = type;
    const immunityResult = resolvedDamage ?? await resolveIncomingDamage(target, {levels, damageType:type, source});
    if (immunityResult.cancelled) return null;
    if (!resolvedDamage) {
        levels = safeCount(immunityResult.levels);
        type = immunityResult.damageType;
    } else {
        type = immunityResult.damageType ?? type;
    }
    const immunityNote = !resolvedDamage && immunityResult.selected?.length
        ? ` after ${immunityResult.selected.map(rule => `${rule.name}: ${rule.effectLabel}`).join(", ")}`
        : "";
    if (levels <= 0) {
        return immunityResult.selected?.length
            ? `${originalLevels} ${originalType} damage was fully prevented${immunityNote}.`
            : "No damage was applied.";
    }

    return withIntegrityUpdateLock(target, async () => {
    const form = getMythicalCreatureForm(target);
    const mythicIntegrity = form?.mythicIntegrity ?? {};
    const mythicMaximum = form ? safeCount(getMythicalFormIntegrity(target)?.maximum) : 0;
    const normalDamage = target.system?.health?.damage ?? {};
    const normalMaximum = safeCount(target.system?.health?.integrity?.max);
    const mythicTrack = buildIntegrityTrack(mythicMaximum, mythicIntegrity);
    const normalTrack = buildIntegrityTrack(normalMaximum, normalDamage);
    let appliedLevels = 0;
    const dealtByType = {bashing:0, lethal:0, aggravated:0};

    for (let level = 0; level < levels; level++) {
        // Mythic boxes absorb damage first; once full, normal Integrity fills.
        let result = addDamageToTrack(mythicTrack, type);
        if (!result.applied) result = addDamageToTrack(normalTrack, type);

        // Only when every box is occupied does damage escalate existing marks.
        if (!result.applied) {
            result = addDamageToTrack(mythicTrack, type, true);
            if (!result.applied) result = addDamageToTrack(normalTrack, type, true);
        }
        if (!result.applied) break;
        appliedLevels++;
        dealtByType[result.dealtType]++;
    }

    const nextMythicDamage = countIntegrityTrack(mythicTrack);
    const nextNormalDamage = countIntegrityTrack(normalTrack);
    if (form && INTEGRITY_DAMAGE_TYPES.some(damageType => safeCount(mythicIntegrity[damageType]) !== nextMythicDamage[damageType])) {
        await target.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
            ...form,
            mythicIntegrity:nextMythicDamage
        });
        const savedForm = getMythicalCreatureForm(target);
        const savedMythic = savedForm?.mythicIntegrity ?? {};
        if (INTEGRITY_DAMAGE_TYPES.some(damageType => safeCount(savedMythic[damageType]) !== nextMythicDamage[damageType])) {
            throw new Error("Mythic Integrity did not update after damage.");
        }
    }
    const normalUpdates = {};
    for (const damageType of INTEGRITY_DAMAGE_TYPES) {
        if (safeCount(normalDamage[damageType]) !== nextNormalDamage[damageType]) {
            normalUpdates[`system.health.damage.${damageType}`] = nextNormalDamage[damageType];
        }
    }
    if (Object.keys(normalUpdates).length) {
        await target.update(normalUpdates);
        if (INTEGRITY_DAMAGE_TYPES.some(damageType => safeCount(target.system?.health?.damage?.[damageType]) !== nextNormalDamage[damageType])) {
            await target.update(normalUpdates);
            if (INTEGRITY_DAMAGE_TYPES.some(damageType => safeCount(target.system?.health?.damage?.[damageType]) !== nextNormalDamage[damageType])) {
                throw new Error("Integrity damage did not update after damage was applied.");
            }
        }
    }

    const adjustmentNote = !resolvedDamage && (levels !== originalLevels || type !== originalType)
        ? `Adjusted from ${originalLevels} ${originalType} by damage rules.`
        : "";
    const allTracks = [...mythicTrack, ...normalTrack];
    const blockedReason = allTracks.length
        ? "all boxes were already Aggravated"
        : "the target has no Integrity boxes available";
    const typeLabels = {bashing:"Bashing", lethal:"Lethal", aggravated:"Aggravated"};
    const breakdown = INTEGRITY_DAMAGE_TYPES
        .filter(damageType => dealtByType[damageType] > 0)
        .map(damageType => `- ${dealtByType[damageType]} ${typeLabels[damageType]}`);
    const notes = [];
    if (appliedLevels < levels) {
        notes.push(`Only ${appliedLevels} of ${levels} levels could be marked because ${blockedReason}.`);
    }
    if (adjustmentNote) notes.push(adjustmentNote);
    if (immunityNote) notes.push(`Damage rules applied${immunityNote}.`);
    if (form) notes.push("Mythic Integrity absorbed damage first.");
    return [`Dealt ${appliedLevels} ${typeLabels[type]} damage.`, ...breakdown, ...notes].join("\n");
    });
}

/**
 * Resolve a weapon hit against the target's damage rules before Armor and Stamina.
 * The returned result can be passed back to applyDamage after those defenses.
 */
export async function prepareWeaponDamage(target, levels, type, source = "") {
    if (!target) throw new Error("A target Actor is required to prepare damage.");
    if (!["bashing", "lethal", "aggravated"].includes(type)) {
        throw new Error(`Unsupported damage type: ${type}`);
    }
    return resolveIncomingDamage(target, {levels:safeCount(levels), damageType:type, source});
}
