import {resolveIncomingDamage} from "./damageImmunities.js";
import {
    getMythicalCreatureForm,
    getMythicalFormIntegrity,
    MYTHICAL_CREATURE_FORM_FLAG
} from "../mysticism/mythicalCreatureForm.js";
import {safeCount} from "../../../utils.js";
import {DAMAGE_TYPE_OPTIONS, INTEGRITY_DAMAGE_TYPES, NON_INTEGRITY_DAMAGE_TYPES} from "../../../models/damageTypes.js";
import {getBaseSpiritualityMaximum, getSpiritualityMaximum} from "../progression/spiritualityRules.js";
import {getMentalDamageBufferMaximum} from "./mentalDamageBuffer.js";
import {getMentalDamageCondition} from "../progression/progressionRules.js";
import {ACTOR_FLAG_KEYS} from "../actorStateKeys.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

const ALL_DAMAGE_TYPES = DAMAGE_TYPE_OPTIONS.map(option => option.value);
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

export function getSpiritualDamageSceneKey(actor) {
    const sceneId = String(globalThis.canvas?.scene?.id ?? globalThis.game?.scenes?.current?.id ?? "world");
    const sceneCount = safeCount(actor?.getFlag?.("Beyond", ACTOR_FLAG_KEYS.narrativeSceneCount));
    return `${sceneId}:${sceneCount}`;
}

export function isSpiritualDamageBacklashActive(actor) {
    const backlash = actor?.getFlag?.("Beyond", ACTOR_FLAG_KEYS.spiritualDamageBacklash);
    return Boolean(backlash && backlash.sceneKey === getSpiritualDamageSceneKey(actor));
}

/** Apply damage or healing to Integrity, honoring Damage Immunities and Mythic Integrity. */
export async function applyDamage(target, levels, type, source = "", {resolvedDamage = null, aggravated = false, manualAction = false, forceApply = false} = {}) {
    if (!target) throw new Error("A target Actor is required to apply damage.");
    levels = safeCount(levels);

    if (!ALL_DAMAGE_TYPES.includes(type)) {
        throw new Error(`Unsupported damage type: ${type}`);
    }
    if (!levels) return "No damage was applied.";
    if (!getWorldSetting("automaticDamage") && !manualAction && !forceApply) {
        return `Automatic damage application is disabled. Apply ${levels} ${type} damage manually.`;
    }

    const originalLevels = levels;
    const originalType = type;
    const immunityResult = resolvedDamage ?? await resolveIncomingDamage(target, {levels, damageType:type, source});
    if (immunityResult.cancelled) return null;
    const segments = (resolvedDamage?.segments ?? immunityResult.segments ?? [{levels:safeCount(resolvedDamage?.levels ?? immunityResult.levels ?? levels), damageType:resolvedDamage?.damageType ?? immunityResult.damageType ?? type}])
        .map(segment => ({levels:safeCount(segment.levels), damageType:segment.damageType, aggravated:segment.aggravated === true || aggravated === true}))
        .filter(segment => segment.levels > 0 && ALL_DAMAGE_TYPES.includes(segment.damageType));
    levels = segments.reduce((total, segment) => total + segment.levels, 0);
    type = segments[0]?.damageType ?? type;
    const immunityNote = !resolvedDamage && immunityResult.selected?.length
        ? ` after ${immunityResult.selected.map(rule => `${rule.name}: ${rule.effectLabel}`).join(", ")}`
        : "";
    if (levels <= 0) {
        return immunityResult.selected?.length
            ? `${originalLevels} ${originalType} damage was fully prevented${immunityNote}.`
            : "No damage was applied.";
    }

    const mentalLevels = segments.filter(segment => segment.damageType === "mental").reduce((total, segment) => total + segment.levels, 0);
    const spiritualLevels = segments.filter(segment => segment.damageType === "spiritual").reduce((total, segment) => total + segment.levels, 0);
    const aggravatedSpiritualLevels = segments.filter(segment => segment.damageType === "spiritual" && segment.aggravated).reduce((total, segment) => total + segment.levels, 0);
    const specialSummaries = [];
    if (mentalLevels > 0) {
        const currentTemporary = safeCount(target.system?.determination?.determination?.temp);
        const bufferMaximum = getMentalDamageBufferMaximum(target);
        const oldBufferDamage = Math.min(bufferMaximum, safeCount(target.system?.determination?.mentalDamageBufferDamage));
        const oldTrack = safeCount(target.system?.determination?.mentalDamage);
        let temporaryRemaining = currentTemporary;
        let bufferRemaining = Math.max(0, bufferMaximum - oldBufferDamage);
        let temporaryAbsorbed = 0;
        let bufferAbsorbed = 0;
        let trackDamageAdded = 0;
        let aggravatedTrackDamageAdded = 0;
        for (const segment of segments.filter(entry => entry.damageType === "mental")) {
            for (let level = 0; level < segment.levels; level++) {
                if (temporaryRemaining > 0) {
                    temporaryRemaining--;
                    temporaryAbsorbed++;
                } else if (bufferRemaining > 0) {
                    bufferRemaining--;
                    bufferAbsorbed++;
                } else if (oldTrack + trackDamageAdded < 6) {
                    trackDamageAdded++;
                    if (segment.aggravated) aggravatedTrackDamageAdded++;
                }
            }
        }
        const mentalDamageBufferDamage = oldBufferDamage + bufferAbsorbed;
        const mentalDamage = Math.min(6, oldTrack + trackDamageAdded);
        const oldAggravated = Math.min(oldTrack, safeCount(target.system?.determination?.mentalDamageAggravated));
        const mentalDamageAggravated = Math.min(mentalDamage, oldAggravated + aggravatedTrackDamageAdded);
        const baseDeterminationMaximum = safeCount(target.system?.determination?.determination?.max);
        const stabilityPenalty = safeCount(target.system?.determination?.stability?.value);
        const effectiveAfterDamage = Math.max(0, baseDeterminationMaximum - stabilityPenalty - mentalDamage);
        await target.update({
            "system.determination.determination.temp":Math.min(currentTemporary - temporaryAbsorbed, effectiveAfterDamage),
            "system.determination.mentalDamageBufferDamage":mentalDamageBufferDamage,
            "system.determination.mentalDamage":mentalDamage,
            "system.determination.mentalDamageAggravated":mentalDamageAggravated
        });
        const mentalCondition = getMentalDamageCondition(mentalDamage);
        const condition = mentalDamage > 0 ? ` Current condition: ${mentalCondition.name} (${mentalCondition.effect}).` : "";
        const bufferSummary = bufferMaximum > 0
            ? `, ${bufferAbsorbed} filled the Mental Damage Buffer (${mentalDamageBufferDamage}/${bufferMaximum})`
            : "";
        specialSummaries.push(`Dealt ${mentalLevels} Mental damage. ${temporaryAbsorbed} level${temporaryAbsorbed === 1 ? "" : "s"} filled Temporary Determination${bufferSummary}; the Mental Damage track is ${mentalDamage}/6 (${mentalDamageAggravated} aggravated).${condition}`);
    }
    if (spiritualLevels > 0) {
        const spirituality = target.system?.pathway?.spirituality ?? {};
        const baseMaximum = getBaseSpiritualityMaximum(target);
        const loweredMaximum = Math.min(baseMaximum, safeCount(spirituality.loweredMaximum));
        const current = Math.min(getSpiritualityMaximum(target), safeCount(spirituality.value));
        const drained = Math.min(current, spiritualLevels);
        const excess = spiritualLevels - drained;
        await target.update({
            "system.pathway.spirituality.value":current - drained
        });
        if (excess > 0) segments.push({levels:excess, damageType:"lethal", aggravated:false});
        if (current - drained === 0) {
            await target.setFlag("Beyond", ACTOR_FLAG_KEYS.spiritualDamageBacklash, {sceneKey:getSpiritualDamageSceneKey(target)});
        }
        let loweredByAggravatedSpiritual = 0;
        if (aggravatedSpiritualLevels > 0) {
            const sceneKey = getSpiritualDamageSceneKey(target);
            const previous = target.getFlag("Beyond", ACTOR_FLAG_KEYS.aggravatedSpiritualDamage) ?? {};
            const previousLevels = previous.sceneKey === sceneKey ? safeCount(previous.levels) : 0;
            const total = previousLevels + aggravatedSpiritualLevels;
            const previousThresholds = Math.floor(previousLevels / 3);
            const nextThresholds = Math.floor(total / 3);
            loweredByAggravatedSpiritual = Math.min(baseMaximum - loweredMaximum, nextThresholds - previousThresholds);
            if (loweredByAggravatedSpiritual > 0) {
                const nextLoweredMaximum = Math.min(baseMaximum, loweredMaximum + loweredByAggravatedSpiritual);
                await target.update({
                    "system.pathway.spirituality.loweredMaximum":nextLoweredMaximum,
                    "system.pathway.spirituality.value":Math.min(current - drained, Math.max(0, baseMaximum - nextLoweredMaximum))
                });
            }
            await target.setFlag("Beyond", ACTOR_FLAG_KEYS.aggravatedSpiritualDamage, {sceneKey, levels:total});
        }
        specialSummaries.push(`Dealt ${spiritualLevels} Spiritual damage. Drained ${drained} Spirituality${excess ? `; ${excess} overflow became Lethal damage` : ""}${loweredByAggravatedSpiritual ? `; ${loweredByAggravatedSpiritual} max Spirituality permanently lost` : ""}.`);
    }
    const integritySegments = segments.filter(segment => INTEGRITY_DAMAGE_TYPES.includes(segment.damageType));
    if (!integritySegments.length) return specialSummaries.join(" ");
    segments.splice(0, segments.length, ...integritySegments);
    levels = integritySegments.reduce((total, segment) => total + segment.levels, 0);
    type = integritySegments[0]?.damageType ?? type;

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

    for (const segment of segments) {
        for (let level = 0; level < segment.levels; level++) {
            // Mythic boxes absorb damage first; once full, normal Integrity fills.
            let result = addDamageToTrack(mythicTrack, segment.damageType);
            if (!result.applied) result = addDamageToTrack(normalTrack, segment.damageType);

            // Only when every box is occupied does damage escalate existing marks.
            if (!result.applied) {
                result = addDamageToTrack(mythicTrack, segment.damageType, true);
                if (!result.applied) result = addDamageToTrack(normalTrack, segment.damageType, true);
            }
            if (!result.applied) break;
            appliedLevels++;
            dealtByType[result.dealtType]++;
        }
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

    const adjustedTypes = new Set(segments.map(segment => segment.damageType));
    const adjustmentNote = !resolvedDamage && (levels !== originalLevels || adjustedTypes.size !== 1 || !adjustedTypes.has(originalType))
        ? `Adjusted from ${originalLevels} ${originalType} by damage rules.`
        : "";
    const allTracks = [...mythicTrack, ...normalTrack];
    const blockedReason = allTracks.length
        ? "all boxes were already Aggravated"
        : "the target has no Integrity boxes available";
    const typeLabels = {bashing:"Bashing", lethal:"Lethal", aggravated:"Aggravated", mental:"Mental", spiritual:"Spiritual"};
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
    return [...specialSummaries, `Dealt ${appliedLevels} ${typeLabels[originalType]} damage.`, ...breakdown, ...notes].filter(Boolean).join("\n");
    });
}

/**
 * Resolve a weapon hit against the target's damage rules before Armor and Stamina.
 * The returned result can be passed back to applyDamage after those defenses.
 */
export async function prepareWeaponDamage(target, levels, type, source = "") {
    if (!target) throw new Error("A target Actor is required to prepare damage.");
    if (![...INTEGRITY_DAMAGE_TYPES, ...NON_INTEGRITY_DAMAGE_TYPES].includes(type)) {
        throw new Error(`Unsupported damage type: ${type}`);
    }
    return resolveIncomingDamage(target, {levels:safeCount(levels), damageType:type, source});
}
