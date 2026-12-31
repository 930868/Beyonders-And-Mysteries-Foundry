import {safeCount} from "../../../utils.js";

export function getMentalDamageRecovery(actor, successes = 1) {
    const current = Math.min(6, safeCount(actor?.system?.determination?.mentalDamage));
    const aggravated = Math.min(current, safeCount(actor?.system?.determination?.mentalDamageAggravated));
    const recoverable = Math.max(0, current - aggravated);
    const recovered = Math.min(recoverable, safeCount(successes));
    return {
        current,
        aggravated,
        recoverable,
        recovered,
        next:current - recovered,
        updates:recovered > 0 ? {
            "system.determination.mentalDamage":current - recovered,
            "system.determination.mentalDamageAggravated":aggravated
        } : {}
    };
}

export async function recoverMentalDamage(actor, successes = 1) {
    const recovery = getMentalDamageRecovery(actor, successes);
    if (recovery.recovered) await actor.update(recovery.updates);
    return recovery;
}

export function getWorldDayIndex() {
    return Math.max(0, Math.floor((Number(globalThis.game?.time?.worldTime) || 0) / 86400));
}
