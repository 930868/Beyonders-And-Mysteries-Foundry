const POSITION_FLAG = "combatPosition";

export const COMBAT_COVER_OPTIONS = Object.freeze({
    none:"None",
    partial:"Partial Cover",
    significant:"Significant Cover",
    total:"Total Cover"
});

export const COMBAT_CONCEALMENT_OPTIONS = Object.freeze({
    none:"None",
    light:"Light Concealment",
    total:"Total Concealment"
});

export const COMBAT_SIZE_OPTIONS = Object.freeze({
    tiny:"Tiny",
    small:"Small",
    medium:"Medium",
    large:"Large",
    huge:"Huge",
    colossal:"Colossal"
});

const SIZE_MODIFIERS = Object.freeze({
    tiny:{stealth:2, maneuver:-2},
    small:{stealth:1, maneuver:-1},
    medium:{stealth:0, maneuver:0},
    large:{stealth:-1, maneuver:1},
    huge:{stealth:-2, maneuver:2},
    colossal:{stealth:-4, maneuver:4}
});

function normalizedKey(value, choices, fallback) {
    const key = String(value ?? "").toLowerCase();
    return Object.hasOwn(choices, key) ? key : fallback;
}

export function getCombatPosition(actor) {
    const stored = actor?.getFlag?.("Beyond", POSITION_FLAG) ?? {};
    return {
        cover:normalizedKey(stored.cover, COMBAT_COVER_OPTIONS, "none"),
        concealment:normalizedKey(stored.concealment, COMBAT_CONCEALMENT_OPTIONS, "none"),
        size:normalizedKey(stored.size, COMBAT_SIZE_OPTIONS, "medium")
    };
}

export async function updateCombatPosition(actor, updates = {}) {
    if (!actor) return false;
    const current = getCombatPosition(actor);
    const next = {
        cover:normalizedKey(updates.cover ?? current.cover, COMBAT_COVER_OPTIONS, "none"),
        concealment:normalizedKey(updates.concealment ?? current.concealment, COMBAT_CONCEALMENT_OPTIONS, "none"),
        size:normalizedKey(updates.size ?? current.size, COMBAT_SIZE_OPTIONS, "medium")
    };
    await actor.setFlag("Beyond", POSITION_FLAG, next);
    return next;
}

export function getTargetCoverDifficulty(actor) {
    const cover = getCombatPosition(actor).cover;
    return cover === "partial" ? 1 : cover === "significant" ? 2 : 0;
}

export function getTargetConcealmentFailureThreshold(actor) {
    const concealment = getCombatPosition(actor).concealment;
    return concealment === "light" ? 2 : concealment === "total" ? 5 : 0;
}

export function isTargetCompletelyCovered(actor) {
    return getCombatPosition(actor).cover === "total";
}

export function getCombatSizeRollModifier(actor, rollContext) {
    const context = String(rollContext ?? "");
    const kind = context === "stealth" ? "stealth" : context === "combatManeuver" ? "maneuver" : null;
    if (!kind) return 0;
    const size = getCombatPosition(actor).size;
    return SIZE_MODIFIERS[size]?.[kind] ?? 0;
}

export function getTokenSizeSquares(size) {
    return ({tiny:1, small:1, medium:1, large:2, huge:3, colossal:6})[normalizedKey(size, COMBAT_SIZE_OPTIONS, "medium")];
}

export async function applyCombatTokenSize(actor, size, token = null) {
    if (!actor) return false;
    const key = normalizedKey(size, COMBAT_SIZE_OPTIONS, "medium");
    const dimension = getTokenSizeSquares(key);
    await updateCombatPosition(actor, {size:key});
    const updates = {width:dimension, height:dimension};
    const tokens = token ? [token] : Array.from(canvas?.tokens?.placeables ?? []).filter(entry => entry.actor?.id === actor.id);
    for (const placed of tokens) {
        try {
            await placed.document.update(updates);
        } catch (error) {
            console.warn(`Beyond | Could not resize ${actor.name}'s token`, error);
        }
    }
    if (game.user.isGM) {
        try {
            await actor.update({"prototypeToken.width":dimension, "prototypeToken.height":dimension});
        } catch (error) {
            console.warn(`Beyond | Could not update ${actor.name}'s prototype token size`, error);
        }
    }
    return true;
}
