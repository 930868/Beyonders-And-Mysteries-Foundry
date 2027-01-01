import {getActiveTargetOwner} from "../integrity/damageImmunities.js";

const TARGET_OWNER_SOCKET = "system.Beyond";
const TARGET_OWNER_REQUEST_TIMEOUT_MS = 30000;
const pendingTargetOwnerRequests = new Map();
let localTargetRequestHandler = null;

export function traceCombat(stage, details = {}) {
    console.info(`[Beyond Combat Trace] ${stage}`, details);
}

export function registerLocalTargetRequestHandler(handler) {
    localTargetRequestHandler = typeof handler === "function" ? handler : null;
}

/** Ask the active owner of an Actor to resolve a defense or other target-side choice. */
export function requestTargetOwner(actor, requestType, payload) {
    const owner = getActiveTargetOwner(actor);
    const tokenUuid = payload?.targetTokenUuid ?? actor?.token?.document?.uuid ?? actor?.token?.uuid ?? null;
    traceCombat("request.owner-selected", {
        requestType,
        actorName:actor?.name,
        actorUuid:actor?.uuid,
        tokenUuid,
        requesterId:game.user?.id,
        ownerId:owner?.id ?? null,
        ownerName:owner?.name ?? null,
        ownerIsGM:owner?.isGM === true,
        ownerIsCurrentUser:owner?.id === game.user?.id
    });
    if (!owner) {
        traceCombat("request.no-owner", {
            requestType,
            actorName:actor?.name,
            actorUuid:actor?.uuid,
            activeUsers:Array.from(game.users ?? []).filter(user => user.active).map(user => ({id:user.id, name:user.name, isGM:user.isGM})),
            activeGMId:game.users?.activeGM?.id ?? null
        });
        ui.notifications.warn(`No assigned player owner or active GM can resolve ${actor.name}'s defense or damage; the action was stopped.`);
        return Promise.resolve({cancelled:true, error:`No active owner or GM could resolve ${actor.name}.`});
    }
    if (owner.id === game.user.id) {
        traceCombat("request.local-handler-start", {requestType, actorName:actor.name, actorUuid:actor.uuid});
        if (!localTargetRequestHandler) {
            traceCombat("request.local-handler-missing", {requestType, actorName:actor.name, actorUuid:actor.uuid});
            return Promise.resolve({cancelled:true, error:"The local target request handler is not registered."});
        }
        return Promise.resolve(localTargetRequestHandler(actor, requestType, payload)).then(result => {
            traceCombat("request.local-handler-complete", {
                requestType,
                actorName:actor.name,
                cancelled:result?.cancelled === true,
                error:result?.error ?? null
            });
            return result;
        }).catch(error => {
            traceCombat("request.local-handler-error", {requestType, actorName:actor.name, error:String(error?.message ?? error)});
            throw error;
        });
    }
    if (!game.socket) {
        traceCombat("request.socket-unavailable", {requestType, actorName:actor.name, actorUuid:actor.uuid, ownerId:owner.id});
        ui.notifications.warn(`Foundry could not contact ${owner.name}; the action was stopped.`);
        return Promise.resolve({cancelled:true});
    }

    const requestId = foundry.utils.randomID();
    traceCombat("request.socket-send", {
        requestId,
        requestType,
        actorName:actor.name,
        actorUuid:actor.uuid,
        tokenUuid,
        requesterId:game.user.id,
        targetUserId:owner.id
    });
    return new Promise(resolve => {
        const timeout = setTimeout(() => {
            pendingTargetOwnerRequests.delete(requestId);
            traceCombat("request.timeout", {requestId, requestType, ownerId:owner.id, ownerName:owner.name});
            ui.notifications.warn(`No response was received from ${owner.name}; the action was stopped.`);
            resolve({cancelled:true, error:`No response was received from ${owner.name}.`});
        }, TARGET_OWNER_REQUEST_TIMEOUT_MS);

        pendingTargetOwnerRequests.set(requestId, {ownerId:owner.id, timeout, resolve});
        try {
            game.socket.emit(TARGET_OWNER_SOCKET, {
                type:requestType,
                requestId,
                requesterUserId:game.user.id,
                targetUserId:owner.id,
                actorUuid:actor.uuid,
                tokenUuid,
                payload
            });
            traceCombat("request.socket-emitted", {requestId, requestType, targetUserId:owner.id});
        } catch (error) {
            clearTimeout(timeout);
            pendingTargetOwnerRequests.delete(requestId);
            console.error("Beyond | Could not send target-owner request", error);
            ui.notifications.warn(`Foundry could not contact ${owner.name}; the action was stopped.`);
            resolve({cancelled:true, error:`Foundry could not contact ${owner.name}.`});
        }
    });
}

/** Resolve a response emitted by the target owner's client. */
export function resolveTargetOwnerResponse(message) {
    if (message?.type !== "inventory-combat-response" || message.requesterUserId !== game.user.id) return false;
    const pending = pendingTargetOwnerRequests.get(message.requestId);
    traceCombat("response.received", {
        requestId:message.requestId,
        requesterId:message.requesterUserId,
        targetUserId:message.targetUserId,
        pending:!!pending,
        ownerMatches:pending?.ownerId === message.targetUserId,
        cancelled:message.result?.cancelled === true,
        error:message.result?.error ?? null
    });
    if (!pending || pending.ownerId !== message.targetUserId) return false;
    clearTimeout(pending.timeout);
    pendingTargetOwnerRequests.delete(message.requestId);
    pending.resolve(message.result ?? {cancelled:true});
    return true;
}
