import {rollD10Pool} from "../../../rolls/roll.js";
import {
    getAvailableDeterminationMaximum,
    getIntegrityPenalty,
    INTEGRITY_STATE_FLAG
} from "../progression/progressionRules.js";
import {getApplicableAdvantageRollModifiers} from "../../../models/advantage.js";
import {getActorOnTheBrinkRollModifiers} from "../rolls/rollModifiers.js";
import {
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion
} from "../../../models/beyonderPower.js";
import {safeCount} from "../../../utils.js";
import {postConditionReminder} from "../combat/conditionReminders.js";
import {registerCombatTurnChangeHandler} from "../combat/combatTurnDispatcher.js";

const pendingBrinkRolls = new Set();
const pendingHealthUpdates = new Map();

export function getIntegrityState(actor) {
    const stored = actor?.getFlag?.("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    return {
        suppressionUsed:stored.suppressionUsed === true,
        suppressedDice:safeCount(stored.suppressedDice),
        relievedThisScene:stored.relievedThisScene === true,
        onTheBrink:stored.onTheBrink === true,
        awakeAfterBashing:stored.awakeAfterBashing === true,
        incapacitated:stored.incapacitated === true,
        brinkRollFailed:stored.brinkRollFailed === true,
        brinkRollsThisScene:safeCount(stored.brinkRollsThisScene),
        brinkDamageTotal:safeCount(stored.brinkDamageTotal)
    };
}

/** Player characters and named Antagonists use the On the Brink rule. */
export function usesOnTheBrinkRules(actor) {
    return actor?.type !== "Antagonist" || actor.system?.antagonist?.namedThreat !== false;
}

function getDamage(actor) {
    const damage = actor?.system?.health?.damage ?? {};
    return {
        bashing:safeCount(damage.bashing),
        lethal:safeCount(damage.lethal),
        aggravated:safeCount(damage.aggravated)
    };
}

function getIntegrityMaximum(actor) {
    return safeCount(actor?.system?.health?.integrity?.max);
}

function countDamage(damage) {
    return safeCount(damage.bashing) + safeCount(damage.lethal) + safeCount(damage.aggravated);
}

function getFreeIntegrity(actor, damage = getDamage(actor), maximum = getIntegrityMaximum(actor)) {
    return Math.max(0, maximum - countDamage(damage));
}

function isResponsibleOwner(actor) {
    const activeOwners = Array.from(game.users ?? []).filter(user => user.active &&
        actor.testUserPermission?.(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER));
    const owner = activeOwners.find(user => !user.isGM && user.character?.uuid === actor.uuid) ??
        activeOwners.find(user => !user.isGM) ??
        activeOwners.find(user => user.isGM) ??
        game.users.activeGM;
    return owner?.id === game.user.id;
}

function getStayConsciousBaseDifficulty(actor) {
    const damage = getDamage(actor);
    if (damage.aggravated > 0) return null;
    return damage.lethal > damage.bashing ? 8 : 6;
}

export function getStayConsciousRollInfo(actor) {
    const state = getIntegrityState(actor);
    const damage = getDamage(actor);
    const maximum = getIntegrityMaximum(actor);
    const available = usesOnTheBrinkRules(actor) && maximum > 0 && getFreeIntegrity(actor, damage, maximum) === 0 &&
        damage.aggravated === 0 && !state.brinkRollFailed;
    const baseDifficulty = getStayConsciousBaseDifficulty(actor);
    return {
        available,
        difficulty:baseDifficulty === null ? null : Math.min(10, baseDifficulty + state.brinkRollsThisScene),
        successfulRolls:state.brinkRollsThisScene
    };
}

function getCurrentInjuryDifficulty(actor) {
    const free = getFreeIntegrity(actor);
    if (free <= 1) return 8;
    if (free === 2) return 7;
    if (free === 3 || free === 4) return 6;
    return null;
}

function getBrinkModifiers(actor) {
    const abilityKey = "skills.Survival";
    const attributeKey = "stamina";
    const sequence = actor.system?.pathway?.sequence?.number;
    const powers = Array.from(actor.items ?? [])
        .filter(item => item.type === "BeyonderPower")
        .map(item => {
            const effectiveVersion = getEffectiveBeyonderPowerVersion(item.system, sequence);
            const abilitySetting = getBeyonderPowerAbilityModifiers(item.system, sequence)
                .find(modifier => modifier.key === abilityKey);
            return {
                id:item.id,
                name:item.name,
                sourceCategory:"power",
                abilityModifier:abilitySetting?.modifier ?? 0,
                abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                abilityDescription:abilitySetting?.description ?? "",
                abilityCategoryChange:effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === abilityKey) ?? null,
                attributeModifiers:getBeyonderPowerAttributeModifiers(item.system, sequence),
                integrityRecovery:effectiveVersion.integrityRecovery,
                versionSequence:effectiveVersion.sequence
            };
        })
        .filter(power => power.abilityModifier !== 0 || power.abilityDifficultyReduction !== 0 || power.abilityAutomaticSuccesses !== 0 || power.abilityCategoryChange ||
            power.attributeModifiers.some(attribute => attribute.key === attributeKey &&
                (attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice)));
    powers.push(...getApplicableAdvantageRollModifiers(actor.items, {abilityKey, attributeKey}));
    for (const modifier of getActorOnTheBrinkRollModifiers(actor)) {
        const existing = powers.find(power => String(power.id) === String(modifier.id));
        if (existing) {
            existing.onTheBrinkModifier = modifier.onTheBrinkModifier;
            existing.modifierActiveByDefault = true;
        } else {
            powers.push(modifier);
        }
    }
    return powers;
}

async function setIntegrityState(actor, patch) {
    const current = actor.getFlag("Beyond", INTEGRITY_STATE_FLAG) ?? {};
    await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {...current, ...patch});
}

export async function rollStayConscious(actor) {
    const actorKey = actor.uuid ?? actor.id;
    if (pendingBrinkRolls.has(actorKey)) return null;
    const rollInfo = getStayConsciousRollInfo(actor);
    if (!rollInfo.available) {
        if (getFreeIntegrity(actor) === 0 && (!usesOnTheBrinkRules(actor) || getDamage(actor).aggravated > 0)) {
            await setIntegrityState(actor, {onTheBrink:false, incapacitated:true});
        }
        return null;
    }

    const state = getIntegrityState(actor);
    const difficulty = rollInfo.difficulty;
    const stamina = actor.system?.attributes?.physical?.stamina;
    const survival = actor.system?.abilities?.skills?.Survival;
    if (!stamina || !survival) {
        ui.notifications.warn(`${actor.name} needs Stamina and Survival data to roll to stay conscious.`);
        return null;
    }

    pendingBrinkRolls.add(actorKey);
    try {
        const staminaValue = safeCount(stamina.value);
        const survivalValue = safeCount(survival.value);
        const survivalBonus = Math.trunc(Number(survival.bonus) || 0);
        const result = await rollD10Pool({
            basePool:survivalValue,
            abilityValue:survivalValue,
            sheetBonus:survivalBonus,
            difficulty,
            label:`${actor.name}: Stay Conscious`,
            actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            ignoreIntegrityPenalty:true,
            baseLabel:"Survival",
            bonusLabel:"Survival Modifier",
            attributeKey:"stamina",
            abilityKey:"skills.Survival",
            rollContext:"onTheBrink",
            // The book's example has Survival 0 and rolls the Stamina pool
            // unchanged; this special roll does not use the untrained Skill penalty.
            ignoreUntrainedSkillPenalty:true,
            attributeSelector:{
                selected:"stamina",
                options:[{
                    value:"stamina",
                    label:"Stamina",
                    attributeValue:safeCount(staminaValue),
                    sheetBonus:survivalBonus
                }]
            },
            relevantPowers:getBrinkModifiers(actor)
        });
        if (!result) return null;

        const successes = safeCount(result.successes);
        const catastrophic = successes === 0 && safeCount(result.ones) > 0;
        const damage = getDamage(actor);
        const nextState = {
            ...getIntegrityState(actor),
            brinkRollsThisScene:state.brinkRollsThisScene + (successes > 0 ? 1 : 0),
            brinkDamageTotal:countDamage(damage),
            onTheBrink:successes > 0,
            awakeAfterBashing:false,
            brinkRollFailed:successes === 0,
            incapacitated:successes === 0
        };

        if (catastrophic) {
            if (damage.lethal > 0) {
                damage.lethal -= 1;
                damage.aggravated += 1;
            } else if (damage.bashing > 0) {
                damage.bashing -= 1;
                damage.aggravated += 1;
            }
            nextState.onTheBrink = false;
            nextState.incapacitated = true;
        }

        await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, nextState);
        if (catastrophic) {
            await actor.update({
                "system.health.damage.bashing":damage.bashing,
                "system.health.damage.lethal":damage.lethal,
                "system.health.damage.aggravated":damage.aggravated
            });
            await setIntegrityState(actor, nextState);
            ui.notifications.warn(`${actor.name} catastrophically failed to stay conscious and suffered an Aggravated level.`);
        } else if (successes > 0) {
            ui.notifications.info(`${actor.name} remains conscious On the Brink.`);
        } else {
            ui.notifications.warn(`${actor.name} failed to stay conscious and is Incapacitated.`);
        }
        return result;
    } finally {
        pendingBrinkRolls.delete(actorKey);
    }
}

async function handleIntegrityHealthUpdate(actor, changed) {
    if (!actor?.system?.health?.integrity || !isResponsibleOwner(actor)) return;
    const hasDamageUpdate = Boolean(changed?.system?.health?.damage || changed?.health?.damage) ||
        Object.keys(changed ?? {}).some(key => key.startsWith("system.health.damage."));
    const hasMaximumUpdate = changed?.system?.health?.integrity?.max !== undefined ||
        changed?.health?.integrity?.max !== undefined ||
        Object.hasOwn(changed ?? {}, "system.health.integrity.max");
    if (!hasDamageUpdate && !hasMaximumUpdate) return;

    const state = getIntegrityState(actor);
    const damage = getDamage(actor);
    const maximum = getIntegrityMaximum(actor);
    const free = getFreeIntegrity(actor, damage, maximum);

    if (free > 0) {
        if (state.onTheBrink || state.awakeAfterBashing || state.incapacitated) {
            await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {
                ...state,
                onTheBrink:false,
                awakeAfterBashing:false,
                brinkRollFailed:false,
                incapacitated:false
            });
        }
        return;
    }

    if (!usesOnTheBrinkRules(actor)) {
        if (!state.incapacitated || state.onTheBrink) {
            await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {
                ...state,
                onTheBrink:false,
                awakeAfterBashing:false,
                incapacitated:true
            });
        }
        return;
    }

    const newDamageLevels = countDamage(damage) - state.brinkDamageTotal;
    if (damage.aggravated === 0 && state.onTheBrink && newDamageLevels > 0) {
        // A multi-level hit calls for one check per level, until a failure drops the character.
        for (let level = 1; level <= newDamageLevels; level++) {
            const currentState = getIntegrityState(actor);
            if (!currentState.onTheBrink || currentState.incapacitated || getDamage(actor).aggravated > 0) break;
            await setIntegrityState(actor, {
                ...currentState,
                brinkDamageTotal:state.brinkDamageTotal + level
            });
            const result = await rollStayConscious(actor);
            if (!result) break;
            const resolvedState = getIntegrityState(actor);
            if (!resolvedState.onTheBrink || resolvedState.incapacitated) break;
        }
        return;
    }

    if (maximum <= 0) return;

    if (damage.aggravated > 0) {
        if (!state.incapacitated || state.onTheBrink) {
            await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {
                ...state,
                onTheBrink:false,
                incapacitated:true
            });
        }
        return;
    }

    // At zero Integrity, the player now chooses when to make the check with
    // the sheet button. Keep the character in the pending state until then.
}

/** Roll the once-per-scene Determination check to suppress wound pain. */
export async function rollWoundPainSuppression(actor) {
    const state = getIntegrityState(actor);
    if (state.suppressionUsed) {
        ui.notifications.warn("Wound pain has already been suppressed this scene.");
        return null;
    }
    const free = getFreeIntegrity(actor);
    if (free === 0 && !state.onTheBrink && !state.awakeAfterBashing) {
        ui.notifications.warn("An Incapacitated character cannot suppress wound pain.");
        return null;
    }
    const basePenalty = Math.abs(getIntegrityPenalty(actor));
    if (!basePenalty) {
        ui.notifications.warn("There is no wound penalty to suppress.");
        return null;
    }
    const pool = getAvailableDeterminationMaximum(actor);
    if (pool <= 0) {
        ui.notifications.warn("Effective maximum Determination is 0, so no wound suppression roll is available.");
        return null;
    }
    const difficulty = getCurrentInjuryDifficulty(actor);
    const result = await rollD10Pool({
        basePool:pool,
        sheetBonus:0,
        difficulty,
        label:"Suppress Wound Pain",
        actor,
        maxPool:10,
        minDifficulty:3,
        maxDifficulty:10,
        allowDifficultyEdit:false,
        allowWhenActionBlocked:true,
        baseLabel:"Maximum Determination",
        bonusLabel:"Determination Modifier",
        isDeterminationRoll:true
    });
    if (!result) return null;

    const successes = safeCount(result.successes);
    const beforePenalty = Math.abs(getIntegrityPenalty(actor));
    const nextState = {
        ...getIntegrityState(actor),
        suppressionUsed:true,
        suppressedDice:state.suppressedDice + successes
    };
    const afterPenalty = Math.abs(getIntegrityPenalty(actor, nextState));
    if (successes > 0 && afterPenalty < beforePenalty) nextState.relievedThisScene = true;
    await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, nextState);

    if (successes === 0 && safeCount(result.ones) > 0) {
        await actor.update({"system.conditions.physical.stunned":true});
        await postConditionReminder(actor, "physical.stunned", {source:"Catastrophic Wound Pain Suppression failure"});
        ui.notifications.warn("Catastrophic failure: the pain wins. The character is Stunned.");
    } else if (successes > 0) {
        const relieved = beforePenalty - afterPenalty;
        ui.notifications.info(relieved > 0
            ? `Wound pain suppressed ${relieved} die${relieved === 1 ? "" : "s"} until the scene ends.`
            : "The roll succeeded, but Aggravated damage holds the remaining wound penalty.");
    } else {
        ui.notifications.info("The suppression roll failed; the wound penalty is unchanged.");
    }
    return result;
}

/** Restore wound pain after a successful suppression roll without refreshing its once-per-scene use. */
export async function clearWoundPainSuppression(actor) {
    const state = getIntegrityState(actor);
    if (!state.suppressionUsed || state.suppressedDice <= 0) return false;

    await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {
        ...state,
        suppressedDice:0
    });
    ui.notifications.info("Wound pain suppression ended. The suppression roll remains used for this scene.");
    return true;
}

/** Apply scene-end costs and clear per-scene suppression and escalation. */
export async function finishIntegrityScene(actor) {
    const state = getIntegrityState(actor);
    const damage = getDamage(actor);
    const free = getFreeIntegrity(actor, damage);
    const exhausted = Math.min(3, safeCount(actor.system?.conditions?.physical?.exhausted));
    const gainsExhaustion = state.relievedThisScene && exhausted < 3;
    const wakesFromBashing = free === 0 && !state.onTheBrink && damage.bashing > 0 && damage.lethal === 0 && damage.aggravated === 0;

    await actor.setFlag("Beyond", INTEGRITY_STATE_FLAG, {
        ...state,
        suppressionUsed:false,
        suppressedDice:0,
        relievedThisScene:false,
        brinkRollsThisScene:0,
        ...(wakesFromBashing ? usesOnTheBrinkRules(actor)
            ? {incapacitated:false, onTheBrink:true, awakeAfterBashing:false, brinkRollFailed:false}
            : {incapacitated:false, onTheBrink:false, awakeAfterBashing:true, brinkRollFailed:false}
            : {})
    });
    if (gainsExhaustion) {
        await actor.update({"system.conditions.physical.exhausted":exhausted + 1});
        await postConditionReminder(actor, "physical.exhausted", {source:"Wound-pain suppression at scene end"});
    }
    return {gainsExhaustion, exhaustion: gainsExhaustion ? exhausted + 1 : exhausted, wakesFromBashing};
}

function isIntegrityHealthChange(changed) {
    const hasDamage = Boolean(changed?.system?.health?.damage || changed?.health?.damage) ||
        Object.keys(changed ?? {}).some(key => key.startsWith("system.health.damage."));
    const hasMaximum = changed?.system?.health?.integrity?.max !== undefined ||
        changed?.health?.integrity?.max !== undefined ||
        Object.hasOwn(changed ?? {}, "system.health.integrity.max");
    return hasDamage || hasMaximum;
}

/** Register injury state transitions and the On the Brink turn/damage timing. */
export function initializeIntegrityConsequences() {
    Hooks.on("updateActor", (actor, changed) => {
        if (!isIntegrityHealthChange(changed)) return;
        const key = String(actor.uuid ?? actor.id);
        const previous = pendingHealthUpdates.get(key) ?? Promise.resolve();
        const current = previous.catch(() => {}).then(() => handleIntegrityHealthUpdate(actor, changed)).catch(error => {
            console.error(`Beyond | Could not resolve Integrity consequences for ${actor.name}`, error);
            ui.notifications.error(`Could not resolve Integrity consequences for ${actor.name}.`);
        });
        pendingHealthUpdates.set(key, current);
        void current.finally(() => {
            if (pendingHealthUpdates.get(key) === current) pendingHealthUpdates.delete(key);
        });
    });

    registerCombatTurnChangeHandler("on-the-brink-turn-roll", async (combat, prior, current) => {
        const currentTurn = current?.combatant ? current : current?.turns?.[Number(current?.turn) || 0];
        const combatant = currentTurn?.combatant ??
            (currentTurn?.actor ? currentTurn : null) ??
            combat?.combatant ??
            combat?.combatants?.get?.(currentTurn?.combatantId ?? combat?.combatantId) ??
            combat?.turns?.[Number(combat?.turn) || 0];
        const actor = combatant?.actor;
        if (!actor || !isResponsibleOwner(actor)) return;
        const state = getIntegrityState(actor);
        if (!usesOnTheBrinkRules(actor) || !state.onTheBrink || getFreeIntegrity(actor) !== 0 || getDamage(actor).aggravated > 0) return;
        try {
            await rollStayConscious(actor);
        } catch (error) {
            console.error(`Beyond | Could not make ${actor.name}'s start-of-turn On the Brink roll`, error);
        }
    });

}
