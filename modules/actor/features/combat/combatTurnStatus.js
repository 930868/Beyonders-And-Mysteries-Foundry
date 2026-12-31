import {getMaxMovementMetersForActor, measureTokenMovementMeters} from "./movementRuler.js";
import {registerCombatTurnChangeHandler} from "./combatTurnDispatcher.js";
import {ACTOR_FLAG_KEYS} from "../actorStateKeys.js";

const COMBAT_TURN_STATUS_FLAG = ACTOR_FLAG_KEYS.combatTurnStatus;
const priorTokenPositions = new WeakMap();

function getActorCombatant(actor, combat = game.combat) {
    if (!combat || !actor?.id) return null;
    return Array.from(combat.combatants ?? []).find(combatant => combatant.actor?.id === actor.id) ?? null;
}

function getDefaultStatus(combat) {
    return {
        combatId:String(combat?.id ?? ""),
        round:Math.max(0, Math.trunc(Number(combat?.round) || 0)),
        mainActionUsed:false,
        reactionUsed:false,
        movementMeters:0
    };
}

export function getCombatTurnStatus(actor, combat = game.combat) {
    const combatant = getActorCombatant(actor, combat);
    const visible = Boolean(combat?.started && combatant);
    const stored = actor?.getFlag?.("Beyond", COMBAT_TURN_STATUS_FLAG);
    const isCurrent = stored && String(stored.combatId ?? "") === String(combat?.id ?? "") &&
        Number(stored.round) === Number(combat?.round);
    const status = isCurrent ? stored : getDefaultStatus(combat);
    const maxMovementMeters = getMaxMovementMetersForActor(actor);

    return {
        visible,
        initiative:combatant?.initiative ?? null,
        mainActionUsed:status.mainActionUsed === true,
        reactionUsed:status.reactionUsed === true,
        movementMeters:Math.max(0, Number(status.movementMeters) || 0),
        maxMovementMeters:maxMovementMeters === null ? 0 : maxMovementMeters
    };
}

export async function updateCombatTurnStatus(actor, updates) {
    const combat = game.combat;
    if (!combat?.started || !getActorCombatant(actor, combat)) return false;
    const current = getCombatTurnStatus(actor, combat);
    const next = {
        combatId:String(combat.id),
        round:Math.max(0, Math.trunc(Number(combat.round) || 0)),
        mainActionUsed:current.mainActionUsed,
        reactionUsed:current.reactionUsed,
        movementMeters:current.movementMeters,
        ...updates
    };
    await actor.setFlag("Beyond", COMBAT_TURN_STATUS_FLAG, next);
    return true;
}

export async function resetCombatTurnStatusForCombat(combat) {
    const round = Math.max(0, Math.trunc(Number(combat?.round) || 0));
    const actors = new Map();
    for (const combatant of combat?.combatants ?? []) {
        if (combatant.actor?.id) actors.set(combatant.actor.id, combatant.actor);
    }

    for (const actor of actors.values()) {
        try {
            await actor.setFlag("Beyond", COMBAT_TURN_STATUS_FLAG, {
                combatId:String(combat.id),
                round,
                mainActionUsed:false,
                reactionUsed:false,
                movementMeters:0
            });
        } catch (error) {
            console.warn(`Beyond | Could not reset combat turn status for ${actor.name}`, error);
        }
    }
}

export async function initializeCombatTurnStatusHooks() {
    registerCombatTurnChangeHandler("combat-turn-status", async (combat, prior, current) => {
        const getTurnActor = turn => {
            if (!turn) return null;
            if (turn.combatant?.actor) return turn.combatant.actor;
            if (turn.actor) return turn.actor;
            const combatants = Array.from(combat?.combatants ?? []);
            const combatantId = turn.combatantId ?? turn.combatant?.id;
            if (combatantId) {
                const byId = combatants.find(combatant => combatant.id === combatantId);
                if (byId?.actor) return byId.actor;
            }
            if (turn.turn === null || turn.turn === undefined) return null;
            const index = Number(turn.turn);
            return Number.isInteger(index) && index >= 0 ? combatants[index]?.actor ?? null : null;
        };
        const actor = getTurnActor(current) ?? combat.combatant?.actor;
        if (actor) {
            for (const key of ["combatTauntPenalty", "combatReadIntentions", "combatHidden"]) {
                if (!actor.getFlag("Beyond", key)) continue;
                try { await actor.unsetFlag("Beyond", key); }
                catch (error) { console.warn(`Beyond | Could not clear ${key} for ${actor.name}`, error); }
            }
        }
        const priorActor = getTurnActor(prior);
        if (priorActor) {
            for (const key of ["combatDisengageRound"]) {
                if (!priorActor.getFlag("Beyond", key)) continue;
                try { await priorActor.unsetFlag("Beyond", key); }
                catch (error) { console.warn(`Beyond | Could not clear ${key} for ${priorActor.name}`, error); }
            }
        }
    });

    Hooks.on("preUpdateCombatant", (combatant, changes) => {
        const initiative = changes?.initiative ?? changes?.["initiative"];
        if (initiative === undefined || !Number.isFinite(Number(initiative))) return;
        changes[`flags.Beyond.${ACTOR_FLAG_KEYS.initiativeTieBreak}`] = Math.random();
    });

    Hooks.on("preUpdateToken", (tokenDocument, changes) => {
        if (!Object.hasOwn(changes ?? {}, "x") && !Object.hasOwn(changes ?? {}, "y")) return;
        priorTokenPositions.set(tokenDocument, {x:tokenDocument.x, y:tokenDocument.y});
    });

    Hooks.on("updateToken", async (tokenDocument, changes, options, userId) => {
        if (userId !== game.user.id) return;
        if (!Object.hasOwn(changes ?? {}, "x") && !Object.hasOwn(changes ?? {}, "y")) return;

        const combat = game.combat;
        const actor = tokenDocument.actor;
        if (!combat?.started || !actor?.id || !getActorCombatant(actor, combat)) return;
        if (!game.user.isGM && !actor.isOwner) return;

        const start = priorTokenPositions.get(tokenDocument);
        priorTokenPositions.delete(tokenDocument);
        if (!start) return;
        const end = {x:Number(changes.x ?? tokenDocument.x), y:Number(changes.y ?? tokenDocument.y)};
        const distanceMeters = measureTokenMovementMeters(tokenDocument, start, end);
        if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return;

        const status = getCombatTurnStatus(actor, combat);
        try {
            await updateCombatTurnStatus(actor, {
                movementMeters:Math.round((status.movementMeters + distanceMeters) * 100) / 100
            });
        } catch (error) {
            console.warn(`Beyond | Could not track combat movement for ${actor.name}`, error);
        }
    });

    Hooks.on("updateCombatant", (combatant, changes) => {
        if (!Object.hasOwn(changes ?? {}, "initiative") && !Object.hasOwn(changes ?? {}, "flags")) return;
        const actorId = combatant.actor?.id;
        if (!actorId) return;
        const value = combatant.initiative === null || combatant.initiative === undefined ? "—" : String(combatant.initiative);
        for (const app of Object.values(ui.windows ?? {})) {
            if (app.actor?.id !== actorId) continue;
            const initiativeValue = app.element?.querySelector?.("[data-combat-initiative-value]");
            if (initiativeValue) initiativeValue.textContent = value;
        }
    });

    if (!game.user.isGM || !game.combat) return;
    for (const combatant of game.combat.combatants ?? []) {
        const initiative = combatant.initiative;
        const tieBreak = Number(combatant.getFlag("Beyond", ACTOR_FLAG_KEYS.initiativeTieBreak));
        if (initiative === null || initiative === undefined || !Number.isFinite(Number(initiative)) || Number.isFinite(tieBreak)) continue;
        try {
            await combatant.setFlag("Beyond", ACTOR_FLAG_KEYS.initiativeTieBreak, Math.random());
        } catch (error) {
            console.warn(`Beyond | Could not initialize initiative tiebreaker for ${combatant.name}`, error);
        }
    }
}
