import {resolveIncomingDamage} from "../integrity/damageImmunities.js";

export const MYTHICAL_CREATURE_FORM_FLAG = "mythicalCreatureForm";
export const MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG = "mythicalFormLockedSpirituality";
export const MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG = "mythicalFormLossControlPenalty";
export const MYTHICAL_FORM_RECOVERY_FLAG = "mythicalFormRecovery";
export const MYTHICAL_FORM_WILL_FLAG = "mythicalFormWill";

export const MYTHICAL_FORM_STAGE_LIMITS = Object.freeze({
    4:Object.freeze({mythicDice:2, mythicBoxes:2, overflowAttributes:0, tokenSizes:["Large"], sequenceDice:1}),
    3:Object.freeze({mythicDice:3, mythicBoxes:3, overflowAttributes:1, tokenSizes:["Large", "Huge"], sequenceDice:2}),
    2:Object.freeze({mythicDice:5, mythicBoxes:5, overflowAttributes:Infinity, tokenSizes:["Huge"], sequenceDice:3}),
    1:Object.freeze({mythicDice:5, mythicBoxes:5, overflowAttributes:Infinity, tokenSizes:["Huge", "Colossal"], sequenceDice:4}),
    0:Object.freeze({mythicDice:5, mythicBoxes:5, overflowAttributes:Infinity, tokenSizes:["Colossal"], sequenceDice:5})
});

export const MYTHICAL_FORM_ATTRIBUTES = Object.freeze([
    "strength", "dexterity", "stamina",
    "presence", "manipulation", "appearance",
    "perception", "intelligence", "wisdom"
]);

export function getMythicalFormStageLimit(sequence) {
    const stage = Math.trunc(Number(sequence));
    return MYTHICAL_FORM_STAGE_LIMITS[stage] ?? null;
}

export function allocateMythicDice(profile, sequence, {partial = false} = {}) {
    const stageLimit = getMythicalFormStageLimit(sequence);
    if (!stageLimit) return {byAttribute:{}, overflowAttribute:null, total:0};

    const pools = profile?.pools ?? {};
    const orderedAttributes = MYTHICAL_FORM_ATTRIBUTES
        .map((attribute, index) => {
            const rawOrder = pools[attribute]?.order;
            const numericOrder = Number(rawOrder);
            return {
                attribute,
                index,
                dice:Math.max(0, Math.min(5, Math.trunc(Number(pools[attribute]?.dice) || 0))),
                order:rawOrder !== null && rawOrder !== undefined && rawOrder !== "" &&
                    Number.isInteger(numericOrder) && numericOrder >= 1 && numericOrder <= 9
                    ? numericOrder
                    : null
            };
        })
        .sort((left, right) =>
            (left.order ?? Number.POSITIVE_INFINITY) - (right.order ?? Number.POSITIVE_INFINITY) ||
            left.index - right.index
        );

    let remaining = partial ? Math.floor(stageLimit.mythicDice / 2) : stageLimit.mythicDice;
    let total = 0;
    const byAttribute = {};
    let overflowAttribute = null;
    for (const entry of orderedAttributes) {
        const dice = Math.min(entry.dice, remaining);
        byAttribute[entry.attribute] = dice;
        if (dice > 0 && overflowAttribute === null) overflowAttribute = entry.attribute;
        total += dice;
        remaining -= dice;
    }

    return {byAttribute, overflowAttribute, total};
}

export function getMythicDiceForAttribute(actor, attributeKey, attributeScore = 0) {
    const form = getMythicalCreatureForm(actor);
    if (!form) return {dice:0, explodingDice:0};

    const attribute = String(attributeKey ?? "").split(".").at(-1);
    const allocation = form.mythicDiceAllocation ?? {};
    const dice = Math.max(0, Math.trunc(Number(allocation.byAttribute?.[attribute]) || 0));
    const sequence = Math.trunc(Number(form.sequence));
    const stageLimit = getMythicalFormStageLimit(sequence);
    const canOverflow = form.transformation !== "partial" && stageLimit && (
        stageLimit.overflowAttributes === Infinity ||
        (stageLimit.overflowAttributes > 0 && allocation.overflowAttribute === attribute)
    );
    const explodingDice = canOverflow && Number(attributeScore) >= 10 ? dice : 0;
    return {dice, explodingDice};
}

export function getMythicSequenceDice(actor) {
    const form = getMythicalCreatureForm(actor);
    return form ? (getMythicalFormStageLimit(form.sequence)?.sequenceDice ?? 0) : 0;
}

export function getMythicProficiencyDifficultyReduction(actor, abilityKey) {
    const form = getMythicalCreatureForm(actor);
    if (!form || !abilityKey) return 0;
    if (!(form.mythicProfile?.signatureAbilities ?? []).includes(String(abilityKey))) return 0;
    const sequence = Math.trunc(Number(form.sequence));
    return sequence <= 2 ? 2 : sequence <= 4 ? 1 : 0;
}

export function getMythicalFormIntegrity(actor) {
    const form = getMythicalCreatureForm(actor);
    if (!form) return null;
    const maximum = form.transformation === "partial" ? 0 :
        getMythicalFormStageLimit(form.sequence)?.mythicBoxes ?? 0;
    const damage = form.mythicIntegrity ?? {};
    const aggravated = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
    const lethal = Math.max(0, Math.trunc(Number(damage.lethal) || 0));
    const bashing = Math.max(0, Math.trunc(Number(damage.bashing) || 0));
    const boxes = Array.from({length:maximum}, (_, index) => {
        const type = index < aggravated ? "aggravated" :
            index < aggravated + lethal ? "lethal" :
            index < aggravated + lethal + bashing ? "bashing" : "empty";
        return {index, type, label:type.charAt(0).toUpperCase() + type.slice(1)};
    });
    return {maximum, boxes, aggravated, lethal, bashing};
}

export function getMythicalFormTokenSizeOptions(sequence) {
    return getMythicalFormStageLimit(sequence)?.tokenSizes ?? [];
}

function tokenSizeInSquares(size) {
    return ({Large:2, Huge:3, Colossal:4})[size] ?? null;
}

/** Resize the actor's prototype and all placed tokens, retaining their old dimensions for reversion. */
export async function applyMythicalFormTokenSize(actor, size) {
    const dimension = tokenSizeInSquares(size);
    if (!dimension) return null;

    const snapshot = {
        size,
        prototype:{
            width:Math.max(0.5, Number(actor.prototypeToken?.width) || 1),
            height:Math.max(0.5, Number(actor.prototypeToken?.height) || 1)
        },
        tokens:[]
    };
    const placedTokens = [];
    for (const scene of Array.from(game.scenes ?? [])) {
        for (const token of Array.from(scene.tokens ?? [])) {
            if (token.actorId !== actor.id) continue;
            snapshot.tokens.push({sceneId:scene.id, tokenId:token.id, width:token.width, height:token.height});
            placedTokens.push(token);
        }
    }

    try {
        await actor.update({"prototypeToken.width":dimension, "prototypeToken.height":dimension});
        await Promise.all(placedTokens.map(token => token.update({width:dimension, height:dimension})));
        return snapshot;
    } catch (error) {
        try {
            await restoreMythicalFormTokenSize(actor, snapshot);
        } catch (restoreError) {
            console.error("Beyond | Could not roll back a partial Mythical Form token resize", restoreError);
        }
        throw error;
    }
}

export async function restoreMythicalFormTokenSize(actor, snapshot) {
    if (!snapshot) return;
    const width = Math.max(0.5, Number(snapshot.prototype?.width) || 1);
    const height = Math.max(0.5, Number(snapshot.prototype?.height) || 1);
    await actor.update({"prototypeToken.width":width, "prototypeToken.height":height});

    const updates = [];
    for (const tokenSnapshot of snapshot.tokens ?? []) {
        const token = game.scenes.get(tokenSnapshot.sceneId)?.tokens.get(tokenSnapshot.tokenId);
        if (token) updates.push(token.update({width:tokenSnapshot.width, height:tokenSnapshot.height}));
    }
    await Promise.all(updates);
}

export function getMythicalCreatureForm(actor) {
    const form = actor?.getFlag?.("Beyond", MYTHICAL_CREATURE_FORM_FLAG);
    return form?.active === true ? form : null;
}

export function getMythicalFormLockedSpirituality(actor) {
    const restingLock = Math.max(0, Math.trunc(Number(actor?.getFlag?.("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG)) || 0));
    const activeForm = getMythicalCreatureForm(actor);
    const formSpending = activeForm
        ? Math.max(0, Math.trunc(Number(activeForm.spiritualitySpent) || 0))
        : 0;
    const spirituality = actor?.system?.pathway?.spirituality ?? {};
    const baseMaximum = Math.max(0, Math.trunc(Number(spirituality.max) || 0));
    const maximum = Math.max(0, baseMaximum - Math.min(baseMaximum, Math.max(0, Math.trunc(Number(spirituality.loweredMaximum) || 0))));
    return Math.min(maximum, restingLock + formSpending);
}

/** Remove one point from the Spirituality lock, starting with active form spending. */
export async function reduceMythicalFormLockedSpirituality(actor, amount = 1) {
    if (!actor) return false;
    const reduction = Math.max(0, Math.trunc(Number(amount) || 0));
    if (!reduction) return false;

    const form = getMythicalCreatureForm(actor);
    const formSpending = Math.max(0, Math.trunc(Number(form?.spiritualitySpent) || 0));
    if (form && formSpending > 0) {
        await actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
            ...form,
            spiritualitySpent:Math.max(0, formSpending - reduction)
        });
        return true;
    }

    const restingLock = Math.max(0, Math.trunc(Number(actor.getFlag?.("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG)) || 0));
    if (!restingLock) return false;
    const nextLock = Math.max(0, restingLock - reduction);
    if (nextLock) await actor.setFlag("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG, nextLock);
    else await actor.unsetFlag("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG);
    return true;
}

export async function recordMythicalFormSpiritualitySpend(actor, amount) {
    const form = getMythicalCreatureForm(actor);
    const spent = Math.max(0, Math.trunc(Number(amount) || 0));
    if (!form || !spent) return false;
    await actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
        ...form,
        spiritualitySpent:Math.max(0, Math.trunc(Number(form.spiritualitySpent) || 0)) + spent
    });
    return true;
}

export async function advanceMythicalFormRound(actor, combatRound = null) {
    const form = getMythicalCreatureForm(actor);
    if (!form) return false;

    const roundsElapsed = Math.max(0, Math.trunc(Number(form.roundsElapsed) || 0)) + 1;
    const scenesElapsed = Math.max(0, Math.trunc(Number(form.scenesElapsed) || 0));
    const sequence = Math.trunc(Number(form.sequence));
    const safeRounds = form.safeRounds === null || form.safeRounds === undefined
        ? null
        : Number.isFinite(Number(form.safeRounds)) ? Math.max(0, Math.trunc(Number(form.safeRounds))) : null;
    const safeScenes = form.safeScenes === null || form.safeScenes === undefined
        ? null
        : Number.isFinite(Number(form.safeScenes)) ? Math.max(0, Math.trunc(Number(form.safeScenes))) : null;
    const sceneLimitReached = safeScenes !== null && scenesElapsed >= safeScenes;
    const roundLimitReached = safeRounds !== null && roundsElapsed > safeRounds;
    const withinSafeDuration = sequence === 4
        ? !sceneLimitReached && !roundLimitReached
        : sequence === 3 || sequence === 2
            ? !sceneLimitReached
            : true;

    const nextForm = {
        ...form,
        roundsElapsed,
        ...(combatRound === null ? {} : {lastCombatRound:combatRound})
    };
    if (sequence === 1 && form.transformation !== "partial") {
        const damage = {...(nextForm.mythicIntegrity ?? {})};
        const recoveryType = ["aggravated", "lethal", "bashing"]
            .find(type => Math.max(0, Math.trunc(Number(damage[type]) || 0)) > 0);
        if (recoveryType) damage[recoveryType] = Math.max(0, Math.trunc(Number(damage[recoveryType]) || 0)) - 1;
        nextForm.mythicIntegrity = damage;
    }
    const update = {};
    let nextLossControlPenalty = Math.max(
        0,
        Math.trunc(Number(actor.getFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG)) || 0)
    );

    if (!withinSafeDuration) {
        const spirituality = actor.system?.pathway?.spirituality;
        const currentSpirituality = Math.max(0, Math.trunc(Number(spirituality?.value) || 0));
        nextForm.overstayRounds = Math.max(0, Math.trunc(Number(form.overstayRounds) || 0)) + 1;
        nextLossControlPenalty += 1;

        if (currentSpirituality > 0) {
            nextForm.spiritualitySpent = Math.max(0, Math.trunc(Number(form.spiritualitySpent) || 0)) + 1;
            update["system.pathway.spirituality.value"] = currentSpirituality - 1;
        } else {
            const mythicIntegrity = nextForm.mythicIntegrity ?? form.mythicIntegrity ?? {};
            const mythicDamageTotal = Math.max(0, Math.trunc(Number(mythicIntegrity.bashing) || 0)) +
                Math.max(0, Math.trunc(Number(mythicIntegrity.lethal) || 0)) +
                Math.max(0, Math.trunc(Number(mythicIntegrity.aggravated) || 0));
            const mythicBoxMaximum = form.transformation === "partial" ? 0 :
                getMythicalFormStageLimit(sequence)?.mythicBoxes ?? 0;
            const resolvedDamage = await resolveIncomingDamage(actor, {
                levels:1,
                damageType:"lethal",
                source:"Mythical Form Overstay"
            });
            if (!resolvedDamage.cancelled && resolvedDamage.levels > 0) {
                if (mythicDamageTotal < mythicBoxMaximum) {
                    nextForm.mythicIntegrity = {
                        ...mythicIntegrity,
                        [resolvedDamage.damageType]:Math.max(0, Math.trunc(Number(mythicIntegrity[resolvedDamage.damageType]) || 0)) + resolvedDamage.levels
                    };
                } else {
                    const field = resolvedDamage.damageType;
                    const current = Math.max(0, Math.trunc(Number(actor.system?.health?.damage?.[field]) || 0));
                    update[`system.health.damage.${field}`] = current + resolvedDamage.levels;
                }
            }
        }
    }

    if (Object.keys(update).length) await actor.update(update);
    await actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, nextForm);
    if (!withinSafeDuration) {
        await actor.setFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG, nextLossControlPenalty);
    }
    return true;
}
