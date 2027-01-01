import {DAMAGE_IMMUNITY_EFFECTS, getEffectiveBeyonderPowerVersion, normalizeDamageImmunities, normalizeDamageLevelConversions} from "../../../models/beyonderPower.js";
import {DAMAGE_TYPE_LABELS, DAMAGE_TYPE_OPTIONS} from "../../../models/damageTypes.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";
import {escapeHTML as escape, safeCount} from "../../../utils.js";

const DAMAGE_IMMUNITY_SOCKET = "system.Beyond";
const pendingDamageImmunityRequests = new Map();
function readActorDamageImmunities(actor, damageType, {includeConversions = false} = {}) {
    if (!actor || !DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) return [];
    const currentSequence = actor.system?.pathway?.sequence?.number;
    const candidates = [];

    for (const item of actor.items ?? []) {
        let settings;
        if (item.type === "BeyonderPower") {
            settings = getEffectiveBeyonderPowerVersion(item.system, currentSequence).damageImmunities;
        } else if (item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") {
            settings = item.system?.damageImmunities;
        } else continue;

        const rules = normalizeDamageImmunities(settings)[damageType]?.rules ?? [];
        rules.forEach((rule, index) => {
            const effect = Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, rule.effect) ? rule.effect : "reduce";
            candidates.push({
                id:`${item.id}:${damageType}:${index}`,
                index:index + 1,
                name:String(item.name ?? "Damage Immunity"),
                sourceType:item.type === "BeyonderPower" ? "Power" : item.type === "Transgression"
                    ? "Transgression"
                    : item.type === "Derangement" ? "Derangement"
                        : (item.system?.polarity === "disadvantage" ? "Disadvantage" : "Advantage"),
                damageType,
                effect,
                effectLabel:DAMAGE_IMMUNITY_EFFECTS[effect],
                amount:Math.max(1, Math.min(100, safeCount(rule.amount) || 1)),
                limit:rule.limit,
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
        if (includeConversions) {
            const conversions = normalizeDamageLevelConversions(item.type === "BeyonderPower"
                ? getEffectiveBeyonderPowerVersion(item.system, currentSequence).damageLevelConversions
                : item.system?.damageLevelConversions)[damageType] ?? [];
            conversions.forEach((rule, index) => candidates.push({
                id:`${item.id}:${damageType}:conversion:${index}`,
                index:index + 1,
                name:String(item.name ?? "Damage Conversion"),
                sourceType:item.type === "BeyonderPower" ? "Power" : item.type === "Transgression"
                    ? "Transgression"
                    : item.type === "Derangement" ? "Derangement"
                        : (item.system?.polarity === "disadvantage" ? "Disadvantage" : "Advantage"),
                damageType,
                effect:"convertLevel",
                effectLabel:"Convert damage levels",
                amount:rule.amount,
                changeTo:rule.changeTo,
                description:rule.description
            }));
        }
    }

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        const rules = normalizeDamageImmunities(source.system?.damageImmunities)[damageType]?.rules ?? [];
        rules.forEach((rule, index) => {
            const effect = Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, rule.effect) ? rule.effect : "reduce";
            candidates.push({
                id:`${source.id}:${damageType}:${index}`,
                index:index + 1,
                name:source.name,
                sourceType:"Sealed Artifact",
                damageType,
                effect,
                effectLabel:DAMAGE_IMMUNITY_EFFECTS[effect],
                amount:Math.max(1, Math.min(100, safeCount(rule.amount) || 1)),
                limit:rule.limit,
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
        if (includeConversions) {
            const conversions = normalizeDamageLevelConversions(source.system?.damageLevelConversions)[damageType] ?? [];
            conversions.forEach((rule, index) => candidates.push({
                id:`${source.id}:${damageType}:conversion:${index}`,
                index:index + 1,
                name:source.name,
                sourceType:"Sealed Artifact",
                damageType,
                effect:"convertLevel",
                effectLabel:"Convert damage levels",
                amount:rule.amount,
                changeTo:rule.changeTo,
                description:rule.description
            }));
        }
    }

    for (const entry of getActiveTiedModifiers(actor)) {
        const {item, resource, tied, index:tiedIndex} = entry;
        if (tied.modifierType !== "damageImmunities" && !(includeConversions && tied.modifierType === "damageLevelConversion")) continue;
        const isConversion = tied.modifierType === "damageLevelConversion";
        const rules = isConversion
            ? normalizeDamageLevelConversions(tied.damageLevelConversions)[damageType] ?? []
            : normalizeDamageImmunities(tied.damageImmunities)[damageType]?.rules ?? [];
        rules.forEach((rule, index) => {
            const effect = isConversion ? "convertLevel" : Object.hasOwn(DAMAGE_IMMUNITY_EFFECTS, rule.effect) ? rule.effect : "reduce";
            candidates.push({
                id:`${entry.resourceId ?? item.id}:${entry.isToggle ? "toggle" : "new-resource"}-tied:${tiedIndex}:${damageType}:${index}`,
                index:index + 1,
                name:`${entry.sourceName ?? item.name} · ${resource.name}`,
                sourceType:entry.isToggle
                    ? "Toggle"
                    : entry.sourceCategory === "SealedArtifact"
                    ? "Sealed Artifact Resource"
                    : item.type === "Transgression"
                    ? "Transgression Resource"
                    : item.type === "Derangement"
                        ? "Derangement Resource"
                    : item.type === "Advantage"
                        ? (item.system?.polarity === "disadvantage" ? "Disadvantage Resource" : "Advantage Resource")
                    : "Power Resource",
                damageType,
                effect,
                effectLabel:isConversion ? "Convert damage levels" : DAMAGE_IMMUNITY_EFFECTS[effect],
                amount:Math.max(1, Math.min(100, safeCount(rule.amount) || 1)),
                limit:isConversion ? null : rule.limit,
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
    }

    return candidates;
}

function describeRule(rule) {
    let description;
    if (rule.effect === "reduce") description = `Reduce damage by ${rule.amount} level${rule.amount === 1 ? "" : "s"}`;
    else if (rule.effect === "halve") description = "Split damage in half, rounding down to a whole level";
    else if (rule.effect === "change") description = `Change damage to ${DAMAGE_TYPE_LABELS[rule.changeTo] ?? "Bashing"}`;
    else description = "Ignore this damage completely";
    return rule.limit === null || rule.limit === undefined
        ? description
        : `${description} (up to ${rule.limit} level${rule.limit === 1 ? "" : "s"})`;
}

async function promptForDamageImmunities(actor, levels, damageType, source, rules) {
    const options = rules.map((rule, index) => `
        <label class="damage-immunity-choice">
            <input type="checkbox" name="damageImmunity${index}">
            <span class="damage-immunity-choice-copy">
                <strong>${escape(rule.name)} <small>${escape(rule.sourceType)} · ${escape(DAMAGE_TYPE_LABELS[damageType])} rule ${rule.index}</small></strong>
                <span>${escape(describeRule(rule))}</span>
                ${rule.description ? `<em>Applies when: ${escape(rule.description)}</em>` : `<em>No applicability description configured.</em>`}
            </span>
        </label>
    `).join("");
    const response = await foundry.applications.api.DialogV2.input({
        classes:["beyond-damage-immunity-dialog"],
        window:{title:`${actor.name}: Incoming ${DAMAGE_TYPE_LABELS[damageType]} Damage`},
        position:{width:560},
        rejectClose:false,
        content:`
            <div class="damage-immunity-dialog">
                <p><strong>${levels} ${DAMAGE_TYPE_LABELS[damageType]}</strong> damage${source ? ` from ${escape(source)}` : ""} is about to be applied.</p>
                <p>Select each applicable damage immunity. Unselected rules leave the damage unchanged.</p>
                <div class="damage-immunity-choice-list">${options}</div>
            </div>
        `
    });
    if (!response) return null;

    return rules.filter((rule, index) => {
        const value = response[`damageImmunity${index}`];
        return value === true || value === "true" || value === "on";
    }).map(rule => rule.id);
}

async function promptForOutgoingDamageConversions(actor, segments, rules, source, target) {
    const options = rules.map((rule, index) => `
        <label class="damage-immunity-choice">
            <input type="checkbox" name="outgoingDamageConversion${index}">
            <span class="damage-immunity-choice-copy">
                <strong>${escape(rule.name)} <small>${escape(rule.sourceType)} Â· ${escape(DAMAGE_TYPE_LABELS[rule.damageType])} rule ${rule.index}</small></strong>
                <span>Convert up to ${rule.amount} ${escape(DAMAGE_TYPE_LABELS[rule.damageType])} level${rule.amount === 1 ? "" : "s"} to ${escape(DAMAGE_TYPE_LABELS[rule.changeTo] ?? rule.changeTo)}.</span>
                ${rule.description ? `<em>Applies when: ${escape(rule.description)}</em>` : `<em>No applicability description configured.</em>`}
            </span>
        </label>
    `).join("");
    const damageList = segments
        .map(segment => `${safeCount(segment.levels)} ${DAMAGE_TYPE_LABELS[segment.damageType]}`)
        .join(", ");
    const response = await foundry.applications.api.DialogV2.input({
        classes:["beyond-damage-immunity-dialog", "beyond-outgoing-damage-conversion-dialog"],
        window:{title:`${actor.name}: Damage You Deal`},
        position:{width:560},
        rejectClose:false,
        content:`
            <div class="damage-immunity-dialog">
                <p>You are dealing <strong>${escape(damageList)}</strong>${source ? ` with ${escape(source)}` : ""}${target ? ` to <strong>${escape(target)}</strong>` : ""}.</p>
                <p>Select any conversions you want to apply to this damage. Closing this window leaves it unchanged.</p>
                <div class="damage-immunity-choice-list">${options}</div>
            </div>
        `
    });
    if (!response) return [];
    return rules.filter((rule, index) => {
        const value = response[`outgoingDamageConversion${index}`];
        return value === true || value === "true" || value === "on";
    }).map(rule => rule.id);
}

/** Let the source of damage choose which of their configured conversions apply. */
export async function resolveOutgoingDamage(actor, {segments = [], source = "", target = ""} = {}) {
    const normalizedSegments = [];
    for (const segment of Array.isArray(segments) ? segments : []) {
        const damageType = segment?.damageType;
        const levels = safeCount(segment?.levels);
        if (!levels || !DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) continue;
        const existing = normalizedSegments.find(entry => entry.damageType === damageType);
        if (existing) existing.levels += levels;
        else normalizedSegments.push({levels, damageType});
    }
    if (!actor || !normalizedSegments.length) return {segments:normalizedSegments, selected:[], summary:""};

    const rules = normalizedSegments.flatMap(segment =>
        readActorDamageImmunities(actor, segment.damageType, {includeConversions:true})
            .filter(rule => rule.effect === "convertLevel")
    );
    if (!rules.length) return {segments:normalizedSegments, selected:[], summary:""};

    const selectedIds = await promptForOutgoingDamageConversions(actor, normalizedSegments, rules, source, target);
    if (!selectedIds.length) return {segments:normalizedSegments, selected:[], summary:""};

    const convertedSegments = normalizedSegments.map(segment => ({...segment}));
    const appliedRules = [];
    for (const rule of rules.filter(candidate => selectedIds.includes(candidate.id))) {
        if (rule.changeTo === rule.damageType) continue;
        const sourceSegment = convertedSegments.find(segment => segment.damageType === rule.damageType && segment.levels > 0);
        if (!sourceSegment) continue;
        const amount = Math.min(sourceSegment.levels, safeCount(rule.amount));
        if (!amount) continue;
        sourceSegment.levels -= amount;
        const destination = convertedSegments.find(segment => segment.damageType === rule.changeTo);
        if (destination) destination.levels += amount;
        else convertedSegments.push({levels:amount, damageType:rule.changeTo});
        appliedRules.push({
            ...rule,
            convertedAmount:amount
        });
    }
    const finalSegments = convertedSegments.filter(segment => segment.levels > 0);
    const summary = appliedRules.map(rule =>
        `${rule.name}: converted ${rule.convertedAmount} ${DAMAGE_TYPE_LABELS[rule.damageType]} level${rule.convertedAmount === 1 ? "" : "s"} to ${DAMAGE_TYPE_LABELS[rule.changeTo] ?? rule.changeTo}`
    ).join("; ");
    return {segments:finalSegments, selected:appliedRules, summary};
}

export function getActiveTargetOwner(actor) {
    if (!actor) return null;
    const activeUsers = Array.from(game.users ?? []).filter(user => user.active);
    const activeGM = game.users?.activeGM;
    const playerOwners = activeUsers.filter(user => {
        const isAssignedCharacter = user.character?.uuid === actor.uuid;
        const explicitPermission = Number(actor.ownership?.[user.id]) >= CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
        if (user.isGM) return false;
        if (isAssignedCharacter) return true;
        return explicitPermission && actor.testUserPermission?.(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER);
    });
    return playerOwners.find(user => user.character?.uuid === actor.uuid) ??
        playerOwners[0] ??
        (game.user?.isGM && game.user.active ? game.user : null) ??
        (activeGM?.active ? activeGM : null) ??
        activeUsers.find(user => user.isGM) ??
        null;
}

export function canUserResolveActor(actor, user) {
    return Boolean(actor && user && (
        user.isGM ||
        user.character?.uuid === actor.uuid ||
        actor.testUserPermission?.(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)
    ));
}

function promptOnActiveOwner(actor, levels, damageType, source, owner) {
    const requestId = foundry.utils.randomID();
    return new Promise(resolve => {
        const timeout = setTimeout(() => {
            pendingDamageImmunityRequests.delete(requestId);
            ui.notifications.warn(`No Damage Immunity response was received from ${owner.name}; the damage was not applied.`);
            resolve(null);
        }, 60000);

        pendingDamageImmunityRequests.set(requestId, {
            ownerId:owner.id,
            timeout,
            resolve
        });
        game.socket.emit(DAMAGE_IMMUNITY_SOCKET, {
            type:"damage-immunity-request",
            requestId,
            requesterUserId:game.user.id,
            targetUserId:owner.id,
            actorUuid:actor.uuid,
            levels,
            damageType,
            source:String(source ?? "")
        });
    });
}

/** Register the target-owner confirmation channel. Called once during system ready. */
export function initializeDamageImmunitySocket() {
    if (!game.socket) return;
    game.socket.on(DAMAGE_IMMUNITY_SOCKET, async message => {
        if (message?.type === "damage-immunity-request" && message.targetUserId === game.user.id) {
            const requester = game.users.get(message.requesterUserId);
            let result = {cancelled:true, selectedIds:[]};
            try {
                const actor = await fromUuid(message.actorUuid);
                if (canUserResolveActor(actor, game.user)) {
                    const levels = safeCount(message.levels);
                    const damageType = DAMAGE_TYPE_OPTIONS.some(option => option.value === message.damageType) ? message.damageType : "bashing";
                    const rules = readActorDamageImmunities(actor, damageType);
                    const selectedIds = await promptForDamageImmunities(actor, levels, damageType, message.source, rules);
                    result = {cancelled:selectedIds === null, selectedIds:selectedIds ?? []};
                }
            } catch (error) {
                console.error("Beyond | Could not resolve target Damage Immunity choices", error);
            }
            if (requester?.active) {
                game.socket.emit(DAMAGE_IMMUNITY_SOCKET, {
                    type:"damage-immunity-response",
                    requestId:message.requestId,
                    requesterUserId:requester.id,
                    targetUserId:game.user.id,
                    result
                });
            }
            return;
        }

        if (message?.type !== "damage-immunity-response" || message.requesterUserId !== game.user.id) return;
        const pending = pendingDamageImmunityRequests.get(message.requestId);
        if (!pending || pending.ownerId !== message.targetUserId) return;
        clearTimeout(pending.timeout);
        pendingDamageImmunityRequests.delete(message.requestId);
        pending.resolve(message.result?.cancelled === true ? null : message.result?.selectedIds ?? []);
    });
}

/** Ask the target owner which configured Damage Immunities apply, then return the adjusted damage. */
export async function resolveIncomingDamage(actor, {levels, damageType, source = ""} = {}) {
    const originalLevels = safeCount(levels);
    if (!originalLevels || !DAMAGE_TYPE_OPTIONS.some(option => option.value === damageType)) {
        return {levels:originalLevels, damageType, selected:[], cancelled:false};
    }

    const rules = readActorDamageImmunities(actor, damageType);
    if (!rules.length) return {levels:originalLevels, damageType, segments:[{levels:originalLevels, damageType}], selected:[], cancelled:false};

    const owner = getActiveTargetOwner(actor);
    const selectedIds = owner && owner.id !== game.user.id && game.socket
        ? await promptOnActiveOwner(actor, originalLevels, damageType, source, owner)
        : await promptForDamageImmunities(actor, originalLevels, damageType, source, rules);
    if (selectedIds === null) {
        return {levels:originalLevels, damageType, selected:[], cancelled:true};
    }

    const selected = rules.filter(rule => selectedIds.includes(rule.id));
    let adjustedLevels = originalLevels;
    for (const rule of selected) {
        const affected = Math.min(adjustedLevels, rule.limit ?? adjustedLevels);
        if (rule.effect === "ignore") adjustedLevels -= affected;
        else if (rule.effect === "reduce") adjustedLevels -= Math.min(affected, rule.amount);
        else if (rule.effect === "halve") adjustedLevels = adjustedLevels - affected + Math.floor(affected / 2);
    }
    const segments = adjustedLevels > 0 ? [{levels:adjustedLevels, damageType}] : [];
    const changeRule = selected.find(rule => rule.effect === "change");
    if (changeRule) {
        let remaining = changeRule.limit ?? Number.POSITIVE_INFINITY;
        const changedSegments = [];
        for (const segment of segments) {
            if (remaining <= 0 || segment.levels <= 0) {
                changedSegments.push(segment);
                continue;
            }
            const changed = Math.min(segment.levels, remaining);
            if (changed < segment.levels) changedSegments.push({levels:segment.levels - changed, damageType:segment.damageType});
            changedSegments.push({levels:changed, damageType:changeRule.changeTo});
            remaining -= changed;
        }
        segments.splice(0, segments.length, ...changedSegments);
    }
    const filteredSegments = segments.filter(segment => segment.levels > 0);
    const totalLevels = filteredSegments.reduce((total, segment) => total + segment.levels, 0);
    return {levels:totalLevels, damageType:filteredSegments[0]?.damageType ?? damageType, segments:filteredSegments, selected, cancelled:false};
}
