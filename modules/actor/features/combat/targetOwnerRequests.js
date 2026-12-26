import {getActiveTargetOwner} from "../integrity/damageImmunities.js";

const TARGET_OWNER_SOCKET = "system.Beyond";
const pendingTargetOwnerRequests = new Map();
let localTargetRequestHandler = null;

export function registerLocalTargetRequestHandler(handler) {
    localTargetRequestHandler = typeof handler === "function" ? handler : null;
}

/** Ask the active owner of an Actor to resolve a defense or other target-side choice. */
export function requestTargetOwner(actor, requestType, payload) {
    const owner = getActiveTargetOwner(actor);
    if (!owner) {
        ui.notifications.warn(`No active owner can resolve ${actor.name}'s defense or damage; the action was stopped.`);
        return Promise.resolve({cancelled:true});
    }
    if (owner.id === game.user.id) {
        return localTargetRequestHandler
            ? localTargetRequestHandler(actor, requestType, payload)
            : Promise.resolve({cancelled:true});
    }
    if (!game.socket) {
        ui.notifications.warn(`Foundry could not contact ${owner.name}; the action was stopped.`);
        return Promise.resolve({cancelled:true});
    }

    const requestId = foundry.utils.randomID();
    return new Promise(resolve => {
        const timeout = setTimeout(() => {
            pendingTargetOwnerRequests.delete(requestId);
            ui.notifications.warn(`No response was received from ${owner.name}; the action was stopped.`);
            resolve({cancelled:true});
        }, 120000);

        pendingTargetOwnerRequests.set(requestId, {ownerId:owner.id, timeout, resolve});
        game.socket.emit(TARGET_OWNER_SOCKET, {
            type:requestType,
            requestId,
            requesterUserId:game.user.id,
            targetUserId:owner.id,
            actorUuid:actor.uuid,
            payload
        });
    });
}

/** Resolve a response emitted by the target owner's client. */
export function resolveTargetOwnerResponse(message) {
    if (message?.type !== "inventory-combat-response" || message.requesterUserId !== game.user.id) return false;
    const pending = pendingTargetOwnerRequests.get(message.requestId);
    if (!pending || pending.ownerId !== message.targetUserId) return false;
    clearTimeout(pending.timeout);
    pendingTargetOwnerRequests.delete(message.requestId);
    pending.resolve(message.result ?? {cancelled:true});
    return true;
}
