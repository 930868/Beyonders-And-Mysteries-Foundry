import {DAMAGE_IMMUNITY_EFFECTS, DAMAGE_TYPE_OPTIONS, getEffectiveBeyonderPowerVersion, normalizeDamageImmunities, normalizeDamageLevelConversions} from "../../../models/beyonderPower.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";
import {escapeHTML as escape, safeCount} from "../../../utils.js";

const DAMAGE_IMMUNITY_SOCKET = "system.Beyond";
const pendingDamageImmunityRequests = new Map();
const DAMAGE_TYPE_LABELS = Object.fromEntries(DAMAGE_TYPE_OPTIONS.map(option => [option.value, option.label]));

function readActorDamageImmunities(actor, damageType) {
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
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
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
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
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

    for (const entry of getActiveTiedModifiers(actor)) {
        const {item, resource, tied, index:tiedIndex} = entry;
        if (!["damageImmunities", "damageLevelConversion"].includes(tied.modifierType)) continue;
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
                changeTo:DAMAGE_TYPE_OPTIONS.some(option => option.value === rule.changeTo) ? rule.changeTo : "bashing",
                description:String(rule.description ?? "").trim()
            });
        });
    }

    return candidates;
}

function describeRule(rule) {
    if (rule.effect === "convertLevel") return `Convert up to ${rule.amount} ${DAMAGE_TYPE_LABELS[rule.damageType]} level${rule.amount === 1 ? "" : "s"} to ${DAMAGE_TYPE_LABELS[rule.changeTo] ?? "Aggravated"}`;
    if (rule.effect === "reduce") return `Reduce damage by ${rule.amount} level${rule.amount === 1 ? "" : "s"}`;
    if (rule.effect === "change") return `Change damage to ${DAMAGE_TYPE_LABELS[rule.changeTo] ?? "Bashing"}`;
    return "Ignore this damage completely";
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
                <p>Select each applicable immunity or damage conversion. Unselected conversions leave the damage unchanged.</p>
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

export function getActiveTargetOwner(actor) {
    const owners = Array.from(game.users ?? [])
        .filter(user => user.active && actor.testUserPermission?.(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER));
    return owners.find(user => !user.isGM && user.character?.uuid === actor.uuid) ??
        owners.find(user => !user.isGM) ??
        owners.find(user => user.isGM) ??
        null;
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
                if (actor?.testUserPermission?.(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER) || game.user.isGM) {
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
        if (rules.every(rule => rule.effect === "convertLevel")) {
            return {levels:originalLevels, damageType, segments:[{levels:originalLevels, damageType}], selected:[], cancelled:false};
        }
        return {levels:originalLevels, damageType, selected:[], cancelled:true};
    }

    const selected = rules.filter(rule => selectedIds.includes(rule.id));
    let adjustedLevels = originalLevels;
    let adjustedType = damageType;
    for (const rule of selected) {
        if (rule.effect === "ignore") adjustedLevels = 0;
        else if (rule.effect === "reduce") adjustedLevels = Math.max(0, adjustedLevels - rule.amount);
    }
    const segments = adjustedLevels > 0 ? [{levels:adjustedLevels, damageType}] : [];
    for (const rule of selected.filter(entry => entry.effect === "convertLevel")) {
        const source = segments.find(segment => segment.damageType === damageType && segment.levels > 0);
        if (!source) continue;
        const converted = Math.min(source.levels, rule.amount);
        source.levels -= converted;
        const destination = segments.find(segment => segment.damageType === rule.changeTo);
        if (destination) destination.levels += converted;
        else segments.push({levels:converted, damageType:rule.changeTo});
    }
    const changeRule = selected.find(rule => rule.effect === "change");
    if (changeRule) for (const segment of segments) segment.damageType = changeRule.changeTo;
    const filteredSegments = segments.filter(segment => segment.levels > 0);
    const totalLevels = filteredSegments.reduce((total, segment) => total + segment.levels, 0);
    return {levels:totalLevels, damageType:filteredSegments[0]?.damageType ?? damageType, segments:filteredSegments, selected, cancelled:false};
}
