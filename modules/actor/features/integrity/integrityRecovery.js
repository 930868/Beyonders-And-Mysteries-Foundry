import {getMythicalCreatureForm, MYTHICAL_CREATURE_FORM_FLAG} from "../mysticism/mythicalCreatureForm.js";
import {normalizeIntegrityRecovery} from "../../../models/beyonderPower.js";
import {withIntegrityUpdateLock} from "./damageApplication.js";
import {safeCount} from "../../../utils.js";

const MAX_RECOVERY_LEVELS = 100;
const RECOVERY_TYPES = Object.freeze(["bashing", "lethal", "aggravated"]);
const RECOVERY_TYPE_LABELS = Object.freeze({bashing:"Bashing", lethal:"Lethal", aggravated:"Aggravated"});

function getIntegrityDamage(actor) {
    const damage = actor?.system?.health?.damage ?? {};
    const form = getMythicalCreatureForm(actor);
    const mythic = form?.mythicIntegrity ?? {};
    return {
        form,
        mythicBashing:safeCount(mythic.bashing),
        mythicLethal:safeCount(mythic.lethal),
        mythicAggravated:safeCount(mythic.aggravated),
        bashing:safeCount(damage.bashing),
        lethal:safeCount(damage.lethal),
        aggravated:safeCount(damage.aggravated)
    };
}

/** Recover the chosen amount of each Integrity type, clearing matching Mythic Integrity first. */
export async function applyIntegrityHealing(actor, amounts) {
    const requestedByType = typeof amounts === "number"
        ? {bashing:safeCount(amounts), lethal:0, aggravated:0}
        : Object.fromEntries(RECOVERY_TYPES.map(type => [type, safeCount(amounts?.[type])]));
    const requested = RECOVERY_TYPES.reduce((total, type) => total + requestedByType[type], 0);
    const emptyResult = {requested, healed:0, mythicHealed:0, healedByType:{bashing:0, lethal:0, aggravated:0}};
    if (!actor || requested <= 0) return emptyResult;

    return withIntegrityUpdateLock(actor, async () => {
    const state = getIntegrityDamage(actor);
    const mythicDamage = {
        bashing:state.mythicBashing,
        lethal:state.mythicLethal,
        aggravated:state.mythicAggravated
    };
    const regularDamage = {
        bashing:state.bashing,
        lethal:state.lethal,
        aggravated:state.aggravated
    };
    const healedByType = {bashing:0, lethal:0, aggravated:0};
    const mythicHealedByType = {bashing:0, lethal:0, aggravated:0};
    for (const type of RECOVERY_TYPES) {
        mythicHealedByType[type] = Math.min(mythicDamage[type], requestedByType[type]);
        const remaining = requestedByType[type] - mythicHealedByType[type];
        healedByType[type] = mythicHealedByType[type] + Math.min(regularDamage[type], remaining);
        mythicDamage[type] -= mythicHealedByType[type];
        regularDamage[type] -= healedByType[type] - mythicHealedByType[type];
    }
    const mythicHealed = RECOVERY_TYPES.reduce((total, type) => total + mythicHealedByType[type], 0);
    const healed = RECOVERY_TYPES.reduce((total, type) => total + healedByType[type], 0);
    if (!healed) return {...emptyResult, mythicHealed:0};

    try {
        if (state.form && mythicHealed > 0) {
            await actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
                ...state.form,
                mythicIntegrity:{
                    bashing:mythicDamage.bashing,
                    lethal:mythicDamage.lethal,
                    aggravated:mythicDamage.aggravated
                }
            });
            const savedForm = getMythicalCreatureForm(actor);
            const savedMythic = savedForm?.mythicIntegrity ?? {};
            if (RECOVERY_TYPES.some(type => safeCount(savedMythic[type]) !== mythicDamage[type])) {
                throw new Error("Mythic Integrity did not update after healing.");
            }
        }
        if (healed > mythicHealed) {
            const update = {
                "system.health.damage.bashing":regularDamage.bashing,
                "system.health.damage.lethal":regularDamage.lethal,
                "system.health.damage.aggravated":regularDamage.aggravated
            };
            await actor.update(update);
            const savedDamage = actor.system?.health?.damage ?? {};
            if (RECOVERY_TYPES.some(type => safeCount(savedDamage[type]) !== regularDamage[type])) {
                await actor.update(update);
                const retryDamage = actor.system?.health?.damage ?? {};
                if (RECOVERY_TYPES.some(type => safeCount(retryDamage[type]) !== regularDamage[type])) {
                    throw new Error("Integrity damage did not update after healing.");
                }
            }
        }
        return {requested, healed, mythicHealed, healedByType};
    } catch (error) {
        console.error("Beyond | Could not recover Integrity", error);
        return {...emptyResult, mythicHealed:0, error};
    }
    });
}

/** Apply one or more configured recovery sources to their selected recipients. */
export async function applyConfiguredIntegrityRecovery(actor, sources, {targetActor = null, rollIndex = null} = {}) {
    const recipientSources = new Map();
    for (const [sourceIndex, source] of Array.from(sources ?? []).entries()) {
        if (source?.integrityRecovery?.enabled !== true) continue;
        const recovery = normalizeIntegrityRecovery(source.integrityRecovery);
        const entries = recovery.entries.filter(entry => !entry.rollIndex || entry.rollIndex === String(rollIndex ?? ""));
        for (const [entryIndex, entry] of entries.entries()) {
            let recipients = [];
            if (entry.target === "target") recipients = targetActor ? [targetActor] : [];
            else if (entry.target === "both") recipients = targetActor ? [actor, targetActor] : [actor];
            else recipients = [actor];
            for (const recipient of recipients.filter(Boolean)) {
                const recipientId = String(recipient.id ?? recipient.uuid ?? "actor");
                if (!recipientSources.has(recipientId)) recipientSources.set(recipientId, {actor:recipient, sources:[]});
                recipientSources.get(recipientId).sources.push({
                    id:`${source.id ?? source.name ?? sourceIndex}:${entryIndex}`,
                    name:String(source.name ?? "Integrity Recovery"),
                    integrityRecovery:{enabled:true, ...entry, entries:[entry]}
                });
            }
        }
    }
    if (!recipientSources.size) return null;
    const results = [];
    for (const {actor:recipient, sources:recipientRecoverySources} of recipientSources.values()) {
        results.push({actor:recipient, ...await applyIntegrityRecoveryForActor(recipient, recipientRecoverySources)});
    }
    const healedByType = Object.fromEntries(RECOVERY_TYPES.map(type => [
        type,
        results.reduce((total, result) => total + (result.healedByType?.[type] ?? 0), 0)
    ]));
    const healedDetails = RECOVERY_TYPES.filter(type => healedByType[type] > 0)
        .map(type => `${healedByType[type]} ${RECOVERY_TYPE_LABELS[type]}`).join(", ");
    const healed = results.reduce((total, result) => total + (result.healed ?? 0), 0);
    const mythicHealed = results.reduce((total, result) => total + (result.mythicHealed ?? 0), 0);
    const names = [...new Set(results.flatMap(result => result.sourceNames ? result.sourceNames.split(", ") : []))].join(", ");
    return {
        requested:results.reduce((total, result) => total + (result.requested ?? 0), 0),
        healed,
        mythicHealed,
        healedByType,
        results,
        sourceNames:names,
        message:healed
            ? `Healed ${healedDetails}${mythicHealed ? `, including ${mythicHealed} Mythic Integrity` : ""}${names ? ` with ${names}` : ""}.`
            : results.map(result => result.message).filter(Boolean).join(" ") || "There is no matching Integrity damage to recover."
    };
}

/** Apply configured recovery entries to one actor, prompting for blank amounts. */
async function applyIntegrityRecoveryForActor(actor, sources, {canEdit = actor?.isOwner === true || globalThis.game?.user?.isGM === true} = {}) {
    const configuredSources = Array.from(sources ?? [])
        .filter(source => source?.integrityRecovery?.enabled === true)
        .map((source, index) => ({
            id:String(source.id ?? source.name ?? `recovery-${index}`),
            name:String(source.name ?? "Integrity Recovery"),
            amounts:normalizeIntegrityRecovery(source.integrityRecovery)
        }));
    if (!configuredSources.length) return null;

    if (!canEdit) {
        ui.notifications.warn("You need permission to recover this character's Integrity.");
        return {requested:0, healed:0, mythicHealed:0, message:"Integrity recovery needs permission to edit this character."};
    }

    const state = getIntegrityDamage(actor);
    const currentDamageByType = {
        bashing:state.mythicBashing + state.bashing,
        lethal:state.mythicLethal + state.lethal,
        aggravated:state.mythicAggravated + state.aggravated
    };
    const currentDamage = RECOVERY_TYPES.reduce((total, type) => total + currentDamageByType[type], 0);
    if (!currentDamage) {
        return {requested:0, healed:0, mythicHealed:0, message:"There is no Integrity damage to recover."};
    }

    const variableSources = configuredSources.flatMap((source, sourceIndex) => RECOVERY_TYPES
        .filter(type => source.amounts[type] === null && currentDamageByType[type] > 0)
        .map(type => ({source, sourceIndex, type})));
    let variableRecoveryCancelled = false;
    if (variableSources.length) {
        const fields = variableSources.map(({source, sourceIndex, type}) => `
            <label class="integrity-recovery-choice">
                <span>${foundry.utils.escapeHTML(source.name)} · ${RECOVERY_TYPE_LABELS[type]}</span>
                <input type="number" name="integrityRecovery${sourceIndex}_${type}" min="0" max="${MAX_RECOVERY_LEVELS}" step="1" value="1">
            </label>
        `).join("");
        const response = await foundry.applications.api.DialogV2.input({
            classes:["beyond-integrity-recovery-dialog"],
            window:{title:`${actor.name}: Integrity Recovery`},
            position:{width:420},
            rejectClose:false,
            content:`
                <div class="integrity-recovery-dialog">
                <p>Choose the recovery amount for each damage type with an unspecified amount.</p>
                    ${fields}
                </div>
            `
        });
        if (response) {
            for (const {source, sourceIndex, type} of variableSources) {
                const amount = Math.trunc(Number(response[`integrityRecovery${sourceIndex}_${type}`]) || 0);
                source.amounts[type] = Math.max(0, Math.min(MAX_RECOVERY_LEVELS, amount));
            }
        } else variableRecoveryCancelled = true;
    }

    const requestedByType = Object.fromEntries(RECOVERY_TYPES.map(type => [type,
        configuredSources.reduce((total, source) => total + (source.amounts[type] ?? 0), 0)
    ]));
    const fixedTotal = RECOVERY_TYPES.reduce((total, type) => total + requestedByType[type], 0);
    if (variableRecoveryCancelled && fixedTotal === 0) {
        return {requested:0, healed:0, mythicHealed:0, healedByType:{bashing:0, lethal:0, aggravated:0}, cancelled:true, message:"Integrity recovery was cancelled."};
    }
    const recovery = await applyIntegrityHealing(actor, requestedByType);
    const names = configuredSources.map(source => source.name).join(", ");
    const healedDetails = RECOVERY_TYPES
        .filter(type => recovery.healedByType?.[type] > 0)
        .map(type => `${recovery.healedByType[type]} ${RECOVERY_TYPE_LABELS[type]}`)
        .join(", ");
    const message = recovery.healed
        ? `Healed ${healedDetails}${recovery.mythicHealed ? `, including ${recovery.mythicHealed} Mythic Integrity` : ""}${names ? ` with ${names}` : ""}.`
        : variableRecoveryCancelled
            ? "The chosen Integrity recovery was cancelled."
            : "There is no matching Integrity damage to recover.";
    return {...recovery, message, sourceNames:names};
}
