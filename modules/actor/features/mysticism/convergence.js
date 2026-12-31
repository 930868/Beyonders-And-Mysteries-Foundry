import {safeCount} from "../../../utils.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

export function getConvergenceSequenceAmount(sequence) {
    if (sequence === null || sequence === undefined || sequence === "") return 0;
    const number = Number(sequence);
    if (!Number.isInteger(number) || number < 0 || number > 9) return 0;
    if (number >= 8) return 0;
    if (number >= 5) return 1;
    if (number >= 2) return 2;
    if (number === 1) return 3;
    return 4;
}

export function getConvergenceState(actor, looseOverride = undefined) {
    const stored = actor?.system?.mysticism?.convergence ?? {};
    const looseCharacteristics = looseOverride === undefined
        ? safeCount(stored.looseCharacteristics)
        : safeCount(looseOverride);
    const carriedHighGradeArtifacts = Array.from(actor?.items ?? []).filter(item =>
        item.type === "SealedArtifact" &&
        item.system?.carried !== false &&
        Number(item.system?.grade) <= 2
    ).length;
    const artifactBonus = Math.max(0, carriedHighGradeArtifacts - 1);
    const bearingUniqueness = stored.bearingUniqueness === true;
    const bearingSefirah = stored.bearingSefirah === true;
    const fromSequence = getConvergenceSequenceAmount(actor?.system?.pathway?.sequence?.number);
    const baseLevel = bearingSefirah ? 6 : fromSequence;
    const uniquenessBonus = bearingUniqueness ? 2 : 0;
    const now = Math.max(1, Math.trunc(Number(globalThis.game?.time?.worldTime) || 0));
    const ritualWindowDays = Math.max(0, Math.trunc(Number(getWorldSetting("convergenceRitualWindowDays")) || 0));
    const ritualWindowSeconds = ritualWindowDays ? ritualWindowDays * 24 * 60 * 60 : Number.POSITIVE_INFINITY;
    const ritualBonusHistory = (Array.isArray(stored.ritualBonusHistory) ? stored.ritualBonusHistory : [])
        .map(Number)
        .filter(timestamp => Number.isFinite(timestamp) && timestamp > 0 && now - timestamp <= ritualWindowSeconds);
    const ritualBonus = ritualBonusHistory.length;
    const currentLevel = baseLevel + looseCharacteristics + artifactBonus + uniquenessBonus + ritualBonus;
    return {
        fromSequence,
        baseLevel,
        looseCharacteristics,
        carriedHighGradeArtifacts,
        artifactBonus,
        bearingUniqueness,
        uniquenessBonus,
        bearingSefirah,
        ritualBonus,
        rollUsed:stored.rollUsed === true,
        canReduceLoose:looseCharacteristics > 0,
        canRoll:currentLevel > 0 && (!getWorldSetting("convergenceOncePerInterlude") || stored.rollUsed !== true),
        currentLevel
    };
}
