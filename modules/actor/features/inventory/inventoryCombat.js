import {rollD10Pool} from "../../../rolls/roll.js";
import {EFFECT_MAKER_CONDITIONS, rollConditionResistance} from "../powers/effectMaker.js";
import {applyDamage, prepareWeaponDamage} from "../integrity/damageApplication.js";
import {canUserResolveActor, resolveOutgoingDamage} from "../integrity/damageImmunities.js";
import {registerLocalTargetRequestHandler, requestTargetOwner, resolveTargetOwnerResponse, traceCombat} from "../combat/targetOwnerRequests.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS
} from "../../../models/beyonderPower.js";
import {getActorSequencePoints, getConditionActionBlockReason, getEffectiveDeterminationMax, getIntegrityPenalty, isConditionIgnored} from "../progression/progressionRules.js";
import {getActorRollModifiers, getActorTiedResourceRollModifiers} from "../rolls/rollModifiers.js";
import {escapeHTML as escape, safeCount} from "../../../utils.js";
import {handleSocialTargetRequest} from "../social/socialCombat.js";
import {getMythicalCreatureForm} from "../mysticism/mythicalCreatureForm.js";
import {getCombatTurnStatus, updateCombatTurnStatus} from "../combat/combatTurnStatus.js";
import {convertSceneDistanceToMeters} from "../combat/movementRuler.js";
import {getWeaponRangeMeters} from "../../../models/inventoryItems.js";
import {postConditionReminder} from "../combat/conditionReminders.js";
import {DAMAGE_TYPE_LABELS} from "../../../models/damageTypes.js";

const INVENTORY_COMBAT_SOCKET = "system.Beyond";
const priorTokenPositions = new WeakMap();

export const COMBAT_MANEUVER_OPTIONS = Object.freeze([
    {key:"grapple", label:"Grapple", description:"Strength + Athletics opposed by Strength + Athletics or Dexterity + Dodge."},
    {key:"trip", label:"Trip", description:"Strength + Athletics opposed by Strength + Athletics or Dexterity + Dodge; a win makes the target Prone."},
    {key:"shove", label:"Shove", description:"Strength + Athletics opposed by Strength + Athletics or Dexterity + Dodge; 1.5 m plus 1.5 m per extra success."},
    {key:"disarm", label:"Disarm", description:"Dexterity + Athletics or Sleight of Hand opposed by the same roll from the target."},
    {key:"steal", label:"Steal", description:"Dexterity + Sleight of Hand opposed by Perception + Initiative."},
    {key:"feint", label:"Feint", description:"Manipulation + Subterfuge or Dexterity + Sleight of Hand opposed by Perception + Initiative; a win makes the target Off-Guard against the next attack."},
    {key:"taunt", label:"Taunt", description:"Presence + Intimidation opposed by Wisdom + Empathy; a win gives −2 dice on the target's attacks against others until their next turn."},
    {key:"readIntentions", label:"Read Intentions", description:"Perception or Wisdom + Empathy opposed by Manipulation + Subterfuge; a win grants +1 die on defenses against that target."},
    {key:"assist", label:"Assist", description:"Choose an ally and a task. They receive +2 dice on their next roll for that task."},
    {key:"aim", label:"Aim", description:"Choose a target. Gain +2 dice on the next ranged attack against them."},
    {key:"hide", label:"Hide", description:"Dexterity + Stealth opposed by Perception + Initiative."},
    {key:"ready", label:"Ready", description:"Declare a trigger and an action; execute it with your reaction when the trigger occurs."},
    {key:"disengage", label:"Disengage", description:"Do not provoke opportunity attacks until the end of the turn."},
    {key:"castEffect", label:"Cast a Beyonder Effect", description:"Make a Sequence roll for a declared effect."}
]);

function getAttribute(actor, key) {
    const option = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(candidate => candidate.value === key);
    return option ? actor.system?.attributes?.[option.category]?.[key] ?? null : null;
}

function getAbility(actor, key) {
    const [category, name] = String(key ?? "").split(".");
    return actor.system?.abilities?.[category]?.[name] ?? null;
}

function actorsAreAdjacent(first, second) {
    if (!canvas?.scene || canvas.scene.grid.type === CONST.GRID_TYPES.GRIDLESS) return false;
    const tokens = Array.from(canvas.tokens?.placeables ?? []);
    const firstToken = tokens.find(token => token.actor?.uuid === first?.uuid);
    const secondToken = tokens.find(token => token.actor?.uuid === second?.uuid);
    return firstToken && secondToken ? tokenDocumentsAreAdjacent(firstToken.document, secondToken.document) : false;
}

function tokenDocumentsAreAdjacent(first, second, firstPosition = null, secondPosition = null) {
    if (!canvas?.scene || canvas.scene.grid.type === CONST.GRID_TYPES.GRIDLESS) return false;
    const gridSize = Number(canvas.scene.grid.size) || 0;
    if (!first || !second || !gridSize) return false;
    const center = (token, position) => ({
        x:(Number(position?.x ?? token.x) || 0) + (Number(token.width) || 1) * gridSize / 2,
        y:(Number(position?.y ?? token.y) || 0) + (Number(token.height) || 1) * gridSize / 2
    });
    const firstCenter = center(first, firstPosition);
    const secondCenter = center(second, secondPosition);
    const firstWidth = Number(first.width) || 1;
    const firstHeight = Number(first.height) || 1;
    const secondWidth = Number(second.width) || 1;
    const secondHeight = Number(second.height) || 1;
    const gapX = Math.abs(firstCenter.x - secondCenter.x) / gridSize - (firstWidth + secondWidth) / 2;
    const gapY = Math.abs(firstCenter.y - secondCenter.y) / gridSize - (firstHeight + secondHeight) / 2;
    return gapX <= 0.001 && gapY <= 0.001 && (gapX > -0.001 || gapY > -0.001);
}

function measureActorDistance(first, second) {
    const tokens = Array.from(canvas?.tokens?.placeables ?? []);
    const firstToken = tokens.find(token => token.actor?.uuid === first?.uuid);
    const secondToken = tokens.find(token => token.actor?.uuid === second?.uuid);
    if (!firstToken || !secondToken) return null;
    const center = token => ({
        x:(Number(token.document.x) || 0) + (Number(token.document.width) || 1) * (Number(canvas?.scene?.grid?.size) || 1) / 2,
        y:(Number(token.document.y) || 0) + (Number(token.document.height) || 1) * (Number(canvas?.scene?.grid?.size) || 1) / 2
    });
    const start = center(firstToken);
    const end = center(secondToken);
    try {
        const measured = canvas.grid.measurePath([start, end]);
        const distance = Number(measured?.distance);
        if (Number.isFinite(distance)) return distance;
    } catch (error) {
        console.debug("Beyond | Foundry grid distance measurement was unavailable", error);
    }
    const size = Number(canvas?.scene?.grid?.size) || 0;
    const gridDistance = Number(canvas?.scene?.grid?.distance) || 0;
    if (!size || !gridDistance) return null;
    return Math.hypot(end.x - start.x, end.y - start.y) / size * gridDistance;
}

function getRangedWeaponRangeAdjustment(weapon, attacker, target) {
    const range = getWeaponRangeMeters(weapon.system);
    const sceneDistance = measureActorDistance(attacker, target);
    const distance = sceneDistance === null
        ? null
        : convertSceneDistanceToMeters(sceneDistance, canvas?.scene?.grid?.units ?? game.system?.grid?.units);
    if (range && range.maximum !== null && distance !== null && distance > range.maximum * 2) {
        return {penalty:-4, description:`−4 dice: target is beyond twice the ${range.maximum} m maximum range.`};
    }
    if (range && distance !== null && (distance < range.minimum || (range.maximum !== null && distance > range.maximum))) {
        return {penalty:-2, description:`−2 dice: target is outside the ${range.minimum}–${range.maximum ?? "∞"} m range.`};
    }
    return {penalty:0, description:""};
}

async function chooseAttackOptions(weapon) {
    const ranged = weapon.system.weaponType === "ranged";
    const canThrow = !ranged && weapon.system.properties?.throwable === true;
    const isFast = weapon.system.properties?.fast === true;
    const meleeAttributeKey = weapon.system.meleeAttribute === "dexterity" ? "dexterity" : "strength";
    const meleeAttributeLabel = meleeAttributeKey === "dexterity" ? "Dexterity" : "Strength";
    const prompts = [
        ranged ? `
            <label>Ability
                <select name="ability">
                    <option value="skills.Firearms">Firearms</option>
                    <option value="talents.Athletics">Athletics</option>
                </select>
            </label>
        ` : canThrow ? `
            <label>Attack
                <select name="attackMode">
                    <option value="melee">${meleeAttributeLabel} + Melee</option>
                    <option value="throw">Throw: Dexterity + Athletics</option>
                </select>
            </label>
        ` : "",
        isFast ? `
            <label>Attacks
                <select name="attackCount">
                    <option value="1">One attack</option>
                    <option value="2">Two attacks (−2 dice on both)</option>
                </select>
            </label>
        ` : "",
        weapon.system.properties?.entangling ? `
            <label>Effect
                <select name="attackEffect">
                    <option value="damage">Deal damage</option>
                    <option value="grapple">Attempt Grappled (Strength + Athletics)</option>
                </select>
            </label>
        ` : ""
    ].filter(Boolean).join("");

    if (!prompts) {
        return {
            ranged:false,
            throwWeapon:false,
            abilityKey:"skills.Melee",
            attributeKey:meleeAttributeKey,
            attackCount:1,
            attackEffect:"damage"
        };
    }

    const response = await foundry.applications.api.DialogV2.input({
        window:{title:`Use ${weapon.name}`},
        position:{width:460},
        rejectClose:false,
        content:`<div class="inventory-combat-options">${prompts}</div>`
    });
    if (!response) return null;
    const attackMode = String(response.attackMode ?? "");
    const throwWeapon = attackMode === "throw";
    return {
        ranged,
        throwWeapon,
        abilityKey:response.ability || (throwWeapon ? "talents.Athletics" : "skills.Melee"),
        attributeKey:ranged || throwWeapon ? "dexterity" : meleeAttributeKey,
        attackCount:Math.max(1, Math.min(2, safeCount(response.attackCount) || 1)),
        attackEffect:response.attackEffect === "grapple" ? "grapple" : "damage"
    };
}

async function rollAttack(attacker, weapon, target, options, index) {
    const abilityKey = options.attackEffect === "grapple" ? "talents.Athletics" : options.abilityKey;
    const attributeKey = options.attackEffect === "grapple" ? "strength" : options.attributeKey;
    const ability = getAbility(attacker, abilityKey);
    const attribute = getAttribute(attacker, attributeKey);
    if (!ability || !attribute) {
        ui.notifications.warn(`${attacker.name} is missing the selected Attribute or Ability.`);
        return null;
    }

    const conditionPenalty = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.category === "physical"
        ? getIntegrityPenalty(attacker)
        : 0;
    const fastPenalty = options.attackCount > 1 ? -2 : 0;
    const improvisedPenalty = weapon.system.properties?.improvised === true ? -2 : 0;
    const rangeAdjustment = options.ranged && !options.throwWeapon
        ? getRangedWeaponRangeAdjustment(weapon, attacker, target)
        : {penalty:0, description:""};
    const attackName = options.attackEffect === "grapple"
        ? `${weapon.name}: Grapple Attempt`
        : `${weapon.name}: Attack${options.attackCount > 1 ? ` ${index + 1}` : ""}`;

    return rollD10Pool({
        basePool:safeCount(ability.value),
        abilityValue:safeCount(ability.value),
        sheetBonus:(Number(ability.bonus) || 0) + conditionPenalty,
        situational:fastPenalty + improvisedPenalty,
        difficulty:6,
        label:`${attackName} vs. ${target?.name ?? "Target"}`,
        baseLabel:"Ability Rating",
        bonusLabel:"Ability Bonus",
        actor:attacker,
        maxPool:100,
        allowDifficultyEdit:false,
        attributeKey,
        abilityKey,
        rollContext:options.ranged || options.throwWeapon ? "rangedAttack" : "meleeAttack",
        targetActor:target,
        sequenceOpponent:target,
        targetAdjacent:options.ranged && actorsAreAdjacent(attacker, target),
        rangePenalty:rangeAdjustment.penalty,
        rangePenaltyDescription:rangeAdjustment.description,
        relevantPowers:getActorRollModifiers(attacker, abilityKey, attributeKey, "attack"),
        attributeSelector:{
            selected:attributeKey,
            options:[{
                value:attributeKey,
                label:BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.label ?? attributeKey,
                attributeValue:safeCount(attribute.value),
                sheetBonus:(Number(ability.bonus) || 0) + conditionPenalty
            }]
        }
    });
}

async function chooseDefense(actor, payload) {
    const attacker = payload.attackerUuid ? await fromUuid(payload.attackerUuid) : null;
    traceCombat("defense.enter", {
        targetName:actor.name,
        targetUuid:actor.uuid,
        attackerName:payload.attackerName,
        attackerUuid:payload.attackerUuid,
        weaponName:payload.weaponName,
        attackSuccesses:safeCount(payload.attackSuccesses),
        targetTokenUuid:payload.targetTokenUuid,
        currentUserId:game.user?.id,
        currentUserIsGM:game.user?.isGM === true
    });
    const actionBlock = getConditionActionBlockReason(actor, "reaction");
    if (actionBlock) {
        traceCombat("defense.skipped.action-blocked", {targetName:actor.name, actionBlock});
        return {cancelled:false, successes:0, description:actionBlock};
    }
    const combat = game.combat?.started ? game.combat : null;
    const combatant = combat?.combatants?.find(entry => entry.actorId === actor.id);
    const reactionKey = "inventoryReactionUse";
    const previousReaction = actor.getFlag("Beyond", reactionKey);
    if (combatant && previousReaction?.combatId === combat.id && Number(previousReaction.round) === Number(combat.round)) {
        traceCombat("defense.skipped.reaction-already-used", {targetName:actor.name, combatId:combat.id, round:combat.round});
        return {cancelled:false, successes:0, description:"Reaction already spent this round"};
    }
    const isGrapple = payload.kind === "grapple";
    const spiritualCombat = actor.system?.combatRules?.spiritualCombat === true || payload.damageType === "spiritual";
    const mythicalForm = getMythicalCreatureForm(actor);
    const formRule = mythicalForm ? ({
        4:"Sequence 4: ordinary weapons can harm the form; ordinary Lethal damage becomes Bashing.",
        3:"Sequence 3: only mystical weapons or sources of Sequence 5 or higher can harm the form.",
        2:"Sequence 2: only Aggravated damage from a Sequence 4 or more advanced source, or an Authority, can harm the form.",
        1:"Sequence 1: only an Authority, Uniqueness, or Grade 1/0 artifact can harm the form.",
        0:"Sequence 0: only an equivalent or superior Authority or Sefirah can harm the form."
    })[Number(mythicalForm.sequence)] : "";
    const offGuard = actor.system?.conditions?.physical?.offGuard === true && !isConditionIgnored(actor, "physical.offGuard");
    const strength = safeCount(getAttribute(actor, "strength")?.value);
    const eligibleShields = !isGrapple && !spiritualCombat ? Array.from(actor.items ?? []).filter(item =>
        item.type === "Armor" && item.system?.armorType === "shield" && item.system?.carried !== false &&
        item.system?.equipped === true && strength >= safeCount(item.system?.minimumStrength)
    ) : [];
    const shieldOptions = eligibleShields.map((shield, index) =>
        `<option value="${escape(shield.id)}" ${index === 0 ? "selected" : ""}>Block with ${escape(shield.name)} (+${safeCount(shield.system.defenseDice)} dice)</option>`
    ).join("");
    const choices = isGrapple
        ? `
            ${offGuard ? "" : '<option value="dodge">Dexterity + Dodge</option>'}
            <option value="athletics">Strength + Athletics</option>
        `
        : `
            ${offGuard ? "" : `<option value="dodge">Dodge: ${spiritualCombat ? "Wisdom" : "Dexterity"} + Dodge</option>`}
            ${eligibleShields.length ? `<option value="shield">Shield Block: Strength + Athletics</option>` : ""}
        `;
    if (offGuard && !eligibleShields.length && !isGrapple) {
        traceCombat("defense.skipped.off-guard", {targetName:actor.name, targetTokenUuid:payload.targetTokenUuid});
        await actor.update({"system.conditions.physical.offGuard":false});
        return {cancelled:false, successes:0, description:"Off-Guard (Dodge unavailable)"};
    }
    traceCombat("defense.dialog-opening", {
        targetName:actor.name,
        choices:isGrapple ? ["dodge", "athletics"] : ["dodge", ...(eligibleShields.length ? ["shield"] : [])],
        targetTokenUuid:payload.targetTokenUuid
    });
    const response = await foundry.applications.api.DialogV2.input({
        window:{title:`Defend ${actor.name}`},
        position:{width:480},
        rejectClose:false,
        content:`
            <div class="inventory-defense-dialog">
                <p><strong>${escape(payload.attackerName)}</strong> attacks with <strong>${escape(payload.weaponName)}</strong> and rolled ${safeCount(payload.attackSuccesses)} success${safeCount(payload.attackSuccesses) === 1 ? "" : "es"}.</p>
                ${spiritualCombat ? "<p>Spiritual Combat: defend with Wisdom + Dodge; shields do not apply. This spends your reaction.</p>" : isGrapple ? "<p>Choose an opposed defense against the Grapple attempt. This spends your reaction.</p>" : "<p>Choose Dodge or block with an equipped Shield. This spends your reaction. Closing this prompt leaves the attack undefended.</p>"}
                ${mythicalForm ? `<p><strong>Mythical form defense:</strong> ${escape(formRule ?? "Check whether this attack can affect the form.")}</p><label><input type="checkbox" name="formAffected" ${Number(mythicalForm.sequence) === 4 ? "checked" : ""}> This source meets the form's vulnerability rule</label>${Number(mythicalForm.sequence) === 4 ? '<label><input type="checkbox" name="ordinaryWeapon" checked> The source is an ordinary weapon</label>' : ""}` : ""}
                <label>Defense
                    <select name="defense">${choices}</select>
                </label>
                ${eligibleShields.length ? `<label>Shield<select name="shieldId">${shieldOptions}</select></label>` : ""}
            </div>
        `
    });
    traceCombat("defense.dialog-resolved", {
        targetName:actor.name,
        cancelled:!response,
        selectedDefense:response?.defense ?? null,
        selectedShield:response?.shieldId ?? null
    });
    if (offGuard) await actor.update({"system.conditions.physical.offGuard":false});
    if (!response) return {cancelled:false, successes:0, description:"No defense"};
    if (mythicalForm && !(response.formAffected === true || response.formAffected === "true" || response.formAffected === "on")) {
        return {cancelled:false, immune:true, successes:0, description:"Mythical Form immunity"};
    }

    const defense = String(response.defense ?? "dodge");
    const abilityKey = defense === "athletics" || defense === "shield" ? "talents.Athletics" : "talents.Dodge";
    const attributeKey = defense === "athletics" || defense === "shield" ? "strength" : spiritualCombat ? "wisdom" : "dexterity";
    const ability = getAbility(actor, abilityKey);
    const attribute = getAttribute(actor, attributeKey);
    if (!ability || !attribute) return {cancelled:true};

    const shield = defense === "shield" ? actor.items.get(String(response.shieldId ?? "")) : null;
    if (defense === "shield" && (!shield || !eligibleShields.some(candidate => candidate.id === shield.id))) {
        return {cancelled:true};
    }
    if (combatant) {
        await actor.setFlag("Beyond", reactionKey, {combatId:combat.id, round:Number(combat.round) || 0});
        await updateCombatTurnStatus(actor, {reactionUsed:true});
    }
    const shieldDice = shield ? safeCount(shield.system.defenseDice) : 0;
    const abilityBonus = Number(ability.bonus) || 0;
    const integrityPenalty = getIntegrityPenalty(actor);
    const result = await rollD10Pool({
        basePool:safeCount(ability.value),
        abilityValue:safeCount(ability.value),
        sheetBonus:abilityBonus + integrityPenalty + shieldDice,
        difficulty:6,
        label:shield ? `${shield.name} Block` : `${BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey)?.label ?? "Defense"} Defense`,
        baseLabel:"Ability Rating",
        bonusLabel:shield ? `Ability Bonus + Shield (${shieldDice}d)` : "Ability Bonus",
        actor,
        maxPool:100,
        allowDifficultyEdit:false,
        attributeKey,
        abilityKey,
        rollContext:abilityKey === "talents.Dodge" ? "dodge" : defense === "shield" ? "shieldBlock" : "defense",
        sequenceOpponent:attacker,
        untrained:safeCount(ability.value) === 0,
        relevantPowers:getActorRollModifiers(actor, abilityKey, attributeKey),
        attributeSelector:{
            selected:attributeKey,
            options:[{
                value:attributeKey,
                label:BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.label ?? attributeKey,
                attributeValue:safeCount(attribute.value),
                sheetBonus:abilityBonus + integrityPenalty + shieldDice
            }]
        }
    });
    if (!result) return {cancelled:true};
    traceCombat("defense.roll-complete", {
        targetName:actor.name,
        successes:safeCount(result.successes),
        defense,
        attributeKey,
        abilityKey
    });
    return {
        cancelled:false,
        successes:safeCount(result.successes),
        description:shield ? `${shield.name} Block` : defense === "athletics" ? "Strength + Athletics" : `${spiritualCombat ? "Wisdom" : "Dexterity"} + Dodge`,
        damageType:mythicalForm && Number(mythicalForm.sequence) === 4 &&
            (response.ordinaryWeapon === true || response.ordinaryWeapon === "true" || response.ordinaryWeapon === "on") &&
            payload.damageType === "lethal" ? "bashing" : payload.damageType
    };
}

async function resolveDefense(actor, payload) {
    return requestTargetOwner(actor, "inventory-defense-request", payload);
}

async function rollStaminaResistance(actor, damageAfterArmor, source) {
    if (!damageAfterArmor) return {successes:0, summary:"Armor stopped all damage."};
    const stamina = getAttribute(actor, "stamina");
    if (!stamina) return {successes:0, summary:"No Stamina value was found; damage was not resisted."};
    const result = await rollD10Pool({
        basePool:safeCount(stamina.value),
        sheetBonus:(Number(stamina.bonus) || 0) + getIntegrityPenalty(actor),
        difficulty:6,
        label:`Stamina Resistance (${source})`,
        baseLabel:"Stamina",
        bonusLabel:"Stamina Bonus",
        actor,
        maxPool:100,
        allowDifficultyEdit:false,
        allowWhenActionBlocked:true,
        attributeKey:"stamina",
        relevantPowers:getActorRollModifiers(actor, null, "stamina")
    });
    if (!result) return {cancelled:true};
    return {successes:safeCount(result.successes), summary:`Stamina resistance: ${safeCount(result.successes)} success${safeCount(result.successes) === 1 ? "" : "es"}.`};
}

async function rollDamageResistance(actor, damageAfterArmor, source, damageType) {
    if (damageType === "bashing" || damageType === "lethal" || damageType === "aggravated") {
        return rollStaminaResistance(actor, damageAfterArmor, source);
    }
    if (!damageAfterArmor) return {successes:0, summary:"Armor stopped all damage."};
    const mental = damageType === "mental";
    const pool = mental
        ? getEffectiveDeterminationMax(actor)
        : getActorSequencePoints(actor);
    const result = await rollD10Pool({
        basePool:pool,
        difficulty:6,
        label:`${mental ? "Determination" : "Sequence"} Resistance (${source})`,
        baseLabel:mental ? "Effective Determination" : "Sequence Points",
        actor,
        maxPool:100,
        allowDifficultyEdit:false,
        allowWhenActionBlocked:true,
        isDeterminationRoll:mental,
        isSequenceRoll:!mental,
        rollContext:mental ? "mentalDamageResistance" : "spiritualDamageResistance"
    });
    if (!result) return {cancelled:true};
    return {successes:safeCount(result.successes), summary:`${mental ? "Determination" : "Sequence"} resistance: ${safeCount(result.successes)} success${safeCount(result.successes) === 1 ? "" : "es"}.`};
}

async function resolveDamageAtTarget(actor, payload) {
    const rawInputSegments = Array.isArray(payload.damageSegments)
        ? payload.damageSegments
        : [{levels:payload.damageSuccesses, damageType:payload.damageType}];
    const inputByType = new Map();
    for (const segment of rawInputSegments) {
        const damageType = Object.hasOwn(DAMAGE_TYPE_LABELS, segment?.damageType) ? segment.damageType : "bashing";
        const levels = safeCount(segment?.levels);
        if (levels > 0) inputByType.set(damageType, (inputByType.get(damageType) ?? 0) + levels);
    }
    const inputSegments = [...inputByType].map(([damageType, levels]) => ({damageType, levels}));
    traceCombat("damage.enter", {
        targetName:actor.name,
        targetUuid:actor.uuid,
        attackerName:payload.attackerName,
        weaponName:payload.weaponName,
        targetTokenUuid:payload.targetTokenUuid,
        damageSegments:inputSegments
    });
    const rawLevels = inputSegments.reduce((total, segment) => total + segment.levels, 0);
    const originalType = Object.hasOwn(DAMAGE_TYPE_LABELS, payload.damageType) ? payload.damageType : inputSegments[0]?.damageType ?? "bashing";
    const source = `${payload.attackerName} (${payload.weaponName})`;
    const preparedParts = [];
    for (const segment of inputSegments) {
        const prepared = await prepareWeaponDamage(actor, segment.levels, segment.damageType, source);
        if (prepared.cancelled) return {cancelled:true};
        preparedParts.push(prepared);
    }
    const selectedImmunities = preparedParts.flatMap(prepared => prepared.selected ?? []);
    const preparedSegments = preparedParts.flatMap(prepared =>
        Array.isArray(prepared.segments) && prepared.segments.length
            ? prepared.segments
            : [{levels:safeCount(prepared.levels), damageType:prepared.damageType}]
    ).filter(segment => safeCount(segment.levels) > 0);
    const damageType = preparedSegments[0]?.damageType ?? originalType;
    const preparedDamage = {
        damageType,
        levels:preparedSegments.reduce((total, segment) => total + safeCount(segment.levels), 0),
        segments:preparedSegments,
        selected:selectedImmunities
    };
    const immunitySummary = selectedImmunities.length
        ? `Damage Immunities: ${selectedImmunities.map(rule => `${rule.name}: ${rule.effectLabel}`).join(", ")}. `
        : "";
    const adjustedLevels = preparedSegments.reduce((total, segment) => total + safeCount(segment.levels), 0);
    if (!adjustedLevels) {
        return {
            cancelled:false,
            rawLevels,
            armorApplied:0,
            resistanceSuccesses:0,
            finalLevels:0,
            summary:`${immunitySummary}No damage reached Armor or Integrity.`
        };
    }
    const armor = Array.from(actor.items ?? []).filter(item =>
        item.type === "Armor" && item.system?.armorType === "armor" && item.system?.carried !== false && item.system?.equipped === true
    );
    const armorPiercing = payload.piercing === true ? 1 : 0;
    let armorApplied = 0;
    let resistanceSuccesses = 0;
    const resistanceSummaries = [];
    const finalSegments = [];
    for (const segment of preparedSegments) {
        const segmentType = Object.hasOwn(DAMAGE_TYPE_LABELS, segment.damageType) ? segment.damageType : damageType;
        const segmentLevels = safeCount(segment.levels);
        const armorValue = armor.reduce((total, item) => total + safeCount(item.system?.protection?.[segmentType]), 0);
        const segmentArmorApplied = Math.max(0, Math.min(3, armorValue) - armorPiercing);
        armorApplied += Math.min(segmentLevels, segmentArmorApplied);
        const afterArmor = Math.max(0, segmentLevels - segmentArmorApplied);
        const resistance = await rollDamageResistance(actor, afterArmor, payload.weaponName, segmentType);
        if (resistance.cancelled) return {cancelled:true};
        resistanceSuccesses += resistance.successes;
        resistanceSummaries.push(`${DAMAGE_TYPE_LABELS[segmentType]}: ${resistance.summary}`);
        const finalForType = Math.max(0, afterArmor - resistance.successes);
        if (finalForType > 0) finalSegments.push({levels:finalForType, damageType:segmentType});
    }
    const finalLevels = finalSegments.reduce((total, segment) => total + segment.levels, 0);
    let damageResult = null;
    if (finalLevels > 0) {
        try {
            const summary = await applyDamage(actor, finalLevels, originalType, source, {resolvedDamage:{...preparedDamage, levels:finalLevels, segments:finalSegments}});
            damageResult = summary === null ? {cancelled:true} : {cancelled:false, summary};
        } catch (error) {
            console.error("Beyond | Could not apply weapon damage", error);
            ui.notifications.error(`Could not apply damage to ${actor.name}.`);
            return {cancelled:true, error:error.message};
        }
        if (damageResult?.cancelled) return damageResult;
        if (damageResult === null) {
            return {cancelled:true, error:"Damage application was canceled."};
        }
    }
    const armorSummary = armorApplied
        ? `${armorApplied} damage success${armorApplied === 1 ? "" : "es"} canceled by Armor${armorPiercing ? " after Piercing" : ""}.`
        : armorPiercing ? "Piercing ignored 1 point of Armor." : "No matching Armor protection.";
    return {
        cancelled:false,
        rawLevels,
        armorApplied,
        resistanceSuccesses,
        finalLevels,
        summary:`${immunitySummary}${armorSummary} ${resistanceSummaries.join(" ")} ${damageResult?.summary ?? (finalLevels ? "Damage was canceled." : "No damage reached Integrity.")}`
    };
}

async function applyGrappledCondition(actor) {
    await actor.update({"system.conditions.physical.grappled":true});
    await postConditionReminder(actor, "physical.grappled", {source:"Grapple effect"});
    return `${actor.name} is Grappled.`;
}

async function checkMythicalFormDamageSource(actor, payload = {}) {
    const form = getMythicalCreatureForm(actor);
    if (!form) return {cancelled:false, affected:true};
    const stage = Math.trunc(Number(form.sequence));
    const sourceSequence = Number(payload.sourceSequence);
    const damageType = Object.hasOwn(DAMAGE_TYPE_LABELS, payload.damageType) ? payload.damageType : "bashing";
    const defaults = {
        4:{allowed:true, rule:"Sequence 4: ordinary and mystical attacks can harm the form."},
        3:{allowed:Number.isInteger(sourceSequence) && sourceSequence <= 5, rule:"Sequence 3: only mystical weapons or sources of Sequence 5 or higher can harm the form."},
        2:{allowed:damageType === "aggravated" && Number.isInteger(sourceSequence) && sourceSequence <= 4, rule:"Sequence 2: only Aggravated damage from a Sequence 4 or more advanced source, or an Authority, can harm the form."},
        1:{allowed:false, rule:"Sequence 1: only an Authority, Uniqueness, or Grade 1/0 artifact can harm the form."},
        0:{allowed:false, rule:"Sequence 0: only an equivalent or superior Authority or Sefirah can harm the form."}
    }[stage];
    if (!defaults) return {cancelled:false, affected:true};
    const response = await foundry.applications.api.DialogV2.input({
        window:{title:`Mythical Form Defense: ${actor.name}`},
        rejectClose:false,
        content:`<div class="inventory-defense-dialog"><p><strong>${escape(payload.sourceName ?? "Beyonder Effect")}</strong> would deal ${safeCount(payload.levels)} ${escape(DAMAGE_TYPE_LABELS[damageType])} damage.</p><p>${escape(defaults.rule)}</p><label><input type="checkbox" name="sourceAffectsForm" ${defaults.allowed ? "checked" : ""}> This source meets the form's vulnerability rule (including an Authority or artifact exception, if applicable)</label></div>`
    });
    if (!response) return {cancelled:true};
    return {cancelled:false, affected:response.sourceAffectsForm === true || response.sourceAffectsForm === "true" || response.sourceAffectsForm === "on"};
}

async function handleTargetRequest(actor, requestType, payload) {
    if (requestType === "opportunity-attack-request") return resolveOpportunityAttack(actor, payload);
    if (requestType === "mythical-form-damage-check-request") return checkMythicalFormDamageSource(actor, payload);
    if (requestType === "social-defense-request") return handleSocialTargetRequest(actor, requestType, payload);
    if (requestType === "inventory-defense-request") return chooseDefense(actor, payload);
    if (requestType === "mythical-form-witness-request") {
        const sequence = Number(actor.system?.pathway?.sequence?.number);
        if (!Number.isInteger(sequence)) {
            try {
                await applyDamage(actor, 2, "mental", "Witnessing a Mythical Creature Form");
            } catch (error) {
                console.error("Beyond | Could not apply mental damage from an ordinary witness seeing a Mythical Creature Form", error);
                ui.notifications.error(`Could not apply the witnessing consequences to ${actor.name}.`);
            }
            return {automaticFailure:true, catastrophic:false, description:"An ordinary witness automatically fails and takes 2 Mental damage; madness or death is a Narrator decision."};
        }
        const result = await rollD10Pool({
            basePool:getEffectiveDeterminationMax(actor),
            difficulty:8,
            label:"Witness a Mythical Creature Form",
            baseLabel:"Effective Determination",
            actor,
            maxPool:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            isDeterminationRoll:true,
            rollContext:"mythicalWitness",
            successDescription:"Two successes are needed to withstand witnessing the form. Ordinary humans automatically fail and go mad or die. A failed Beyonder check causes 2 mental damage and the Pathway characteristic condition; a Catastrophic Failure makes the condition permanent and starts a transformation. A survivor with Occult 3+ gains −2 difficulty and +3 dice on a later extended roll to deduce this Sequence's potion formula."
        });
        if (!result) return {cancelled:true};
        const survived = safeCount(result.successes) >= 2;
        if (!survived) {
            try {
                await applyDamage(actor, 2, "mental", "Witnessing a Mythical Creature Form");
            } catch (error) {
                console.error("Beyond | Could not apply mental damage from witnessing a Mythical Creature Form", error);
                ui.notifications.error(`Could not apply the witnessing consequences to ${actor.name}.`);
            }
        }
        return {
            automaticFailure:false,
            successes:safeCount(result.successes),
            catastrophic:safeCount(result.successes) === 0 && safeCount(result.ones) > 0,
            description:survived ? "Withstood the sight; Occult 3+ grants −2 difficulty and +3 dice on a later extended potion-formula deduction roll" : safeCount(result.successes) === 0 && safeCount(result.ones) > 0 ? "Catastrophic failure: 2 Mental damage was applied; the permanent Pathway condition and transformation are a Narrator decision" : "Failed: 2 Mental damage was applied; the Pathway characteristic condition is a Narrator decision"
        };
    }
    if (requestType === "inventory-damage-request") return resolveDamageAtTarget(actor, payload);
    if (requestType === "inventory-grapple-request") return applyGrappledCondition(actor);
    if (requestType === "inventory-condition-defense-request") {
        const condition = EFFECT_MAKER_CONDITIONS[String(payload.conditionKey ?? "")];
        const caster = payload.casterUuid ? await fromUuid(payload.casterUuid) : null;
        if (!condition || !caster) return {cancelled:true};
        return rollConditionResistance(actor, condition, safeCount(payload.difficulty), caster);
    }
    if (requestType === "combat-maneuver-defense-request") {
        const options = Array.from(payload.defenseOptions ?? []).filter(option => getAttribute(actor, option.attributeKey) && getAbility(actor, option.abilityKey));
        if (!options.length) return {cancelled:true};
        const input = await foundry.applications.api.DialogV2.input({
            window:{title:`Resist ${payload.maneuverLabel}`},
            rejectClose:false,
            content:`<p>${escape(payload.attackerName)} uses ${escape(payload.maneuverLabel)} against you. Choose your opposed roll.</p><label>Defense<select name="defenseKey">${options.map((option, index) => `<option value="${index}">${escape(option.label)}</option>`).join("")}</select></label>`
        });
        if (!input) return {cancelled:true};
        const selected = options[Math.max(0, Math.min(options.length - 1, safeCount(input.defenseKey)))];
        const result = await rollManeuverPool(actor, selected.attributeKey, selected.abilityKey, `${payload.maneuverLabel} Defense`, await fromUuid(payload.attackerUuid));
        return result ? {cancelled:false, successes:safeCount(result.successes), description:selected.label} : {cancelled:true};
    }
    if (requestType === "combat-maneuver-condition-request") {
        const conditionPath = ({grapple:"system.conditions.physical.grappled", prone:"system.conditions.physical.prone", offGuard:"system.conditions.physical.offGuard"})[payload.conditionKey];
        if (!conditionPath) return {cancelled:true};
        await actor.update({[conditionPath]:true});
        await postConditionReminder(actor, `physical.${payload.conditionKey}`, {source:"Combat maneuver"});
        return {cancelled:false, description:`${actor.name} is ${payload.conditionKey}.`};
    }
    if (requestType === "combat-maneuver-flag-request") {
        const allowed = new Set(["combatAssistPending", "combatTauntPenalty"]);
        const key = String(payload.flagKey ?? "");
        if (!allowed.has(key) || !payload.value || typeof payload.value !== "object") return {cancelled:true};
        await actor.setFlag("Beyond", key, payload.value);
        return {cancelled:false};
    }
    return {cancelled:true};
}

registerLocalTargetRequestHandler(handleTargetRequest);

async function resolveOpportunityAttack(attacker, payload = {}) {
    const target = payload.targetUuid ? await fromUuid(payload.targetUuid) : null;
    const combat = game.combat?.started ? game.combat : null;
    if (!target || !combat || !getCombatTurnStatus(attacker, combat).visible) return {cancelled:true};
    if (getConditionActionBlockReason(attacker, "reaction")) return {cancelled:false, summary:`${attacker.name} cannot react.`};
    const round = Math.max(0, Math.trunc(Number(combat.round) || 0));
    const priorReaction = attacker.getFlag("Beyond", "inventoryReactionUse");
    if (getCombatTurnStatus(attacker, combat).reactionUsed ||
        (priorReaction?.combatId === combat.id && Number(priorReaction.round) === round)) {
        return {cancelled:false, summary:`${attacker.name} has already spent their reaction.`};
    }
    const weapons = Array.from(attacker.items ?? []).filter(item =>
        item.type === "Weapon" && item.system?.weaponType === "melee" && item.system?.carried !== false
    );
    const options = [
        `<option value="unarmed">Unarmed · Brawl · Bashing</option>`,
        ...weapons.map(item => `<option value="${escape(item.id)}">${escape(item.name)} · Melee</option>`)
    ].join("");
    const choice = await foundry.applications.api.DialogV2.input({
        window:{title:`Opportunity Attack: ${attacker.name}`},
        rejectClose:false,
        content:`<p>${escape(target.name)} is leaving your melee reach. This spends your reaction.</p><label>Attack<select name="weaponId">${options}</select></label><label>Attribute<select name="attributeKey"><option value="strength">Strength</option><option value="dexterity">Dexterity</option></select></label>`
    });
    if (!choice) return {cancelled:true};
    const selectedWeapon = choice.weaponId === "unarmed" ? null : weapons.find(item => item.id === String(choice.weaponId));
    if (choice.weaponId !== "unarmed" && !selectedWeapon) return {cancelled:true};
    const weapon = selectedWeapon ?? {
        name:"Unarmed Opportunity Attack",
        system:{weaponType:"melee", meleeAttribute:String(choice.attributeKey) === "dexterity" ? "dexterity" : "strength", damageModifier:0, damageType:"bashing", properties:{}}
    };
    const attributeKey = String(choice.attributeKey) === "dexterity" ? "dexterity" : "strength";
    const abilityKey = selectedWeapon ? "skills.Melee" : "talents.Brawl";
    await attacker.setFlag("Beyond", "inventoryReactionUse", {combatId:combat.id, round});
    await updateCombatTurnStatus(attacker, {reactionUsed:true});
    const result = await runSingleAttack(attacker, weapon, target, {
        ranged:false,
        throwWeapon:false,
        abilityKey,
        attributeKey,
        attackCount:1,
        attackEffect:"damage"
    }, 0);
    const summary = result?.summary ?? `${attacker.name}'s opportunity attack was not resolved.`;
    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor:attacker}),
        content:`<div class="inventory-combat-summary"><h3>Opportunity Attack</h3><p>${escape(summary)}</p></div>`
    });
    return {cancelled:false, summary};
}

async function rollManeuverPool(actor, attributeKey, abilityKey, label, targetActor = null, rollContext = "combatManeuver") {
    const attribute = getAttribute(actor, attributeKey);
    const ability = getAbility(actor, abilityKey);
    if (!attribute || !ability) return null;
    const physical = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.category === "physical";
    const sheetBonus = (Number(ability.bonus) || 0) + (physical ? getIntegrityPenalty(actor) : 0);
    return rollD10Pool({
        basePool:safeCount(ability.value),
        abilityValue:safeCount(ability.value),
        sheetBonus,
        difficulty:6,
        label,
        baseLabel:"Ability Rating",
        bonusLabel:"Ability Bonus",
        actor,
        maxPool:100,
        allowDifficultyEdit:false,
        attributeKey,
        abilityKey,
        rollContext,
        targetActor,
        sequenceOpponent:targetActor,
        relevantPowers:getActorRollModifiers(actor, abilityKey, attributeKey),
        attributeSelector:{selected:attributeKey, options:[{
            value:attributeKey,
            label:BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.label ?? attributeKey,
            attributeValue:safeCount(attribute.value),
            sheetBonus
        }]}
    });
}

export async function useCombatManeuver(actor, maneuverKey) {
    const maneuver = COMBAT_MANEUVER_OPTIONS.find(option => option.key === maneuverKey);
    if (!actor || !maneuver || !game.combat?.started) return false;
    const status = getCombatTurnStatus(actor);
    if (!status.visible) return false;
    if (status.mainActionUsed) {
        ui.notifications.warn("The Main Action has already been used this turn.");
        return false;
    }
    const actionBlock = getConditionActionBlockReason(actor, "action");
    if (actionBlock) {
        ui.notifications.warn(`${actor.name} cannot use this maneuver: ${actionBlock}`);
        return false;
    }
    const targets = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
    const needsTarget = ["grapple", "trip", "shove", "disarm", "steal", "feint", "taunt", "readIntentions", "aim", "assist"].includes(maneuverKey);
    if (needsTarget && targets.length !== 1) {
        ui.notifications.warn("Target exactly one character for this combat maneuver.");
        return false;
    }
    const target = targets[0] ?? null;
    if (target && (maneuverKey === "taunt" || maneuverKey === "readIntentions")) {
        const sceneDistance = measureActorDistance(actor, target);
        const distance = sceneDistance === null
            ? null
            : convertSceneDistanceToMeters(sceneDistance, canvas?.scene?.grid?.units ?? game.system?.grid?.units);
        const maximum = maneuverKey === "taunt" ? 9 : 7.5;
        if (distance !== null && distance > maximum) {
            ui.notifications.warn(`${maneuver.label} requires a target within ${maximum} metres.`);
            return false;
        }
    }
    let response = null;
    if (maneuverKey === "aim" || maneuverKey === "assist") {
        response = await foundry.applications.api.DialogV2.input({
            window:{title:maneuver.label},
            rejectClose:false,
            content:`<label>${maneuverKey === "aim" ? "Target" : "Task to assist"}<input name="task" type="text" maxlength="160" value="${maneuverKey === "aim" ? escape(target.name) : ""}"></label><p>${escape(maneuver.description)}</p>`
        });
        if (!response) return false;
        if (maneuverKey === "assist" && !String(response.task ?? "").trim()) {
            ui.notifications.warn("Describe the task being assisted.");
            return false;
        }
    } else if (maneuverKey === "ready") {
        response = await foundry.applications.api.DialogV2.input({
            window:{title:"Ready an Action"},
            rejectClose:false,
            content:"<label>Trigger and readied action<textarea name=\"readyDescription\" rows=\"3\" required></textarea></label>"
        });
        if (!response?.readyDescription?.trim()) return false;
    }

    const round = Math.max(0, Math.trunc(Number(game.combat.round) || 0));
    if (maneuverKey === "aim") {
        await updateCombatTurnStatus(actor, {mainActionUsed:true});
        await actor.setFlag("Beyond", "combatAimPending", {targetUuid:target.uuid, round, dice:2});
        return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}), content:`${escape(actor.name)} aims at ${escape(target.name)}: +2 dice on the next ranged attack against that target.`});
    }
    if (maneuverKey === "assist") {
        await updateCombatTurnStatus(actor, {mainActionUsed:true});
        const applied = await requestTargetOwner(target, "combat-maneuver-flag-request", {
            flagKey:"combatAssistPending",
            value:{sourceUuid:actor.uuid, task:String(response.task).trim(), round, dice:2}
        });
        if (applied?.cancelled) return false;
        return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}), content:`${escape(actor.name)} assists ${escape(target.name)} with ${escape(String(response.task).trim())}: +2 dice on the next roll for that task.`});
    }
    if (maneuverKey === "disengage") {
        await updateCombatTurnStatus(actor, {mainActionUsed:true});
        await actor.setFlag("Beyond", "combatDisengageRound", round);
        return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}), content:`${escape(actor.name)} disengages and does not provoke opportunity attacks until the end of the turn.`});
    }
    if (maneuverKey === "ready") {
        await updateCombatTurnStatus(actor, {mainActionUsed:true});
        await actor.setFlag("Beyond", "combatReadyAction", {round, description:String(response.readyDescription).trim()});
        return ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}), content:`<h3>${escape(actor.name)} Readies an Action</h3><p>${escape(String(response.readyDescription).trim())}</p>`});
    }
    if (maneuverKey === "castEffect") {
        await updateCombatTurnStatus(actor, {mainActionUsed:true});
        ui.notifications.info("The Main Action is spent. Finish the declared effect in the Effect Maker.");
        return true;
    }

    let attributeKey = "strength";
    let abilityKey = "talents.Athletics";
    let attackOptions = [];
    if (maneuverKey === "disarm") attackOptions = [{attributeKey:"dexterity", abilityKey:"talents.Athletics", label:"Dexterity + Athletics"}, {attributeKey:"dexterity", abilityKey:"talents.SleightofHand", label:"Dexterity + Sleight of Hand"}];
    if (maneuverKey === "steal") { attributeKey = "dexterity"; abilityKey = "talents.SleightofHand"; }
    if (maneuverKey === "feint") attackOptions = [{attributeKey:"manipulation", abilityKey:"talents.Subterfuge", label:"Manipulation + Subterfuge"}, {attributeKey:"dexterity", abilityKey:"talents.SleightofHand", label:"Dexterity + Sleight of Hand"}];
    if (maneuverKey === "taunt") { attributeKey = "presence"; abilityKey = "talents.Intimidation"; }
    if (maneuverKey === "readIntentions") attackOptions = [{attributeKey:"perception", abilityKey:"talents.Empathy", label:"Perception + Empathy"}, {attributeKey:"wisdom", abilityKey:"talents.Empathy", label:"Wisdom + Empathy"}];
    if (maneuverKey === "hide") { attributeKey = "dexterity"; abilityKey = "skills.Stealth"; }
    if (attackOptions.length > 1) {
        const choice = await foundry.applications.api.DialogV2.input({
            window:{title:maneuver.label},
            rejectClose:false,
            content:`<label>Roll<select name="rollChoice">${attackOptions.map((option, index) => `<option value="${index}">${escape(option.label)}</option>`).join("")}</select></label>`
        });
        if (!choice) return false;
        ({attributeKey, abilityKey} = attackOptions[Math.max(0, Math.min(attackOptions.length - 1, safeCount(choice.rollChoice)))]);
    }

    await updateCombatTurnStatus(actor, {mainActionUsed:true});
    const attack = await rollManeuverPool(actor, attributeKey, abilityKey, `${maneuver.label}${target ? ` vs. ${target.name}` : ""}`, target, maneuverKey === "hide" ? "stealth" : "combatManeuver");
    if (!attack) return false;
    if (maneuverKey === "hide") {
        const defense = await requestTargetOwner(target, "combat-maneuver-defense-request", {
            attackerUuid:actor.uuid, attackerName:actor.name, maneuverLabel:"Hide",
            defenseOptions:[{attributeKey:"perception", abilityKey:"talents.Initiative", label:"Perception + Initiative"}]
        });
        if (defense && !defense.cancelled && safeCount(attack.successes) > safeCount(defense.successes)) {
            await actor.setFlag("Beyond", "combatHidden", {round, targetUuid:target.uuid});
        } else if (defense && !defense.cancelled) {
            await actor.unsetFlag("Beyond", "combatHidden");
        }
        return true;
    }
    const defenseOptions = maneuverKey === "steal" || maneuverKey === "feint"
        ? [{attributeKey:"perception", abilityKey:"talents.Initiative", label:"Perception + Initiative"}]
        : maneuverKey === "taunt"
            ? [{attributeKey:"wisdom", abilityKey:"talents.Empathy", label:"Wisdom + Empathy"}]
            : maneuverKey === "readIntentions"
                ? [{attributeKey:"manipulation", abilityKey:"talents.Subterfuge", label:"Manipulation + Subterfuge"}]
                : maneuverKey === "disarm"
                    ? attackOptions.map(option => ({...option}))
                    : [{attributeKey:"strength", abilityKey:"talents.Athletics", label:"Strength + Athletics"}, {attributeKey:"dexterity", abilityKey:"talents.Dodge", label:"Dexterity + Dodge"}];
    const defense = await requestTargetOwner(target, "combat-maneuver-defense-request", {
        attackerUuid:actor.uuid,
        attackerName:actor.name,
        maneuverLabel:maneuver.label,
        defenseOptions
    });
    if (!defense || defense.cancelled) return false;
    const net = Math.max(0, safeCount(attack.successes) - safeCount(defense.successes));
    let outcome = net > 0 ? `${net} net success${net === 1 ? "" : "es"}.` : "The target resisted.";
    if (net > 0 && maneuverKey === "grapple") {
        const applied = await requestTargetOwner(target, "combat-maneuver-condition-request", {conditionKey:"grapple"});
        outcome += applied?.cancelled ? " The target owner could not apply Grappled." : ` ${target.name} is Grappled.`;
    } else if (net > 0 && maneuverKey === "trip") {
        const applied = await requestTargetOwner(target, "combat-maneuver-condition-request", {conditionKey:"prone"});
        outcome += applied?.cancelled ? " The target owner could not apply Prone." : ` ${target.name} is Prone.`;
    } else if (net > 0 && maneuverKey === "feint") {
        const applied = await requestTargetOwner(target, "combat-maneuver-condition-request", {conditionKey:"offGuard"});
        outcome += applied?.cancelled ? " The target owner could not apply Off-Guard." : ` ${target.name} is Off-Guard against the next attack.`;
    } else if (net > 0 && maneuverKey === "shove") {
        outcome += ` Push ${target.name} ${1.5 * net} metres; move the token manually.`;
    } else if (net > 0 && maneuverKey === "taunt") {
        const applied = await requestTargetOwner(target, "combat-maneuver-flag-request", {
            flagKey:"combatTauntPenalty",
            value:{sourceUuid:actor.uuid, round, dice:2}
        });
        outcome += applied?.cancelled ? " The target owner could not apply the Taunt penalty." : ` ${target.name} takes −2 dice on attacks against others until their next turn.`;
    } else if (net > 0 && maneuverKey === "readIntentions") {
        await actor.setFlag("Beyond", "combatReadIntentions", {targetUuid:target.uuid, round, dice:1});
        outcome += ` ${actor.name} gains +1 die on defenses against ${target.name}.`;
    } else if (net > 0 && (maneuverKey === "steal" || maneuverKey === "disarm")) {
        outcome += " Resolve the selected item with the Narrator.";
    } else if (net <= 0 && maneuverKey === "steal") {
        outcome += ` ${target.name} notices the attempt.`;
    }
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}), content:`<h3>${escape(actor.name)} · ${escape(maneuver.label)}</h3><p>Against ${escape(target.name)}: ${escape(outcome)}</p>`});
    return true;
}

async function runSingleAttack(attacker, weapon, target, options, index, targetTokenUuid = null) {
    const attack = await rollAttack(attacker, weapon, target, options, index);
    if (!attack) return {cancelled:true, attempted:false};
    const attackSuccesses = safeCount(attack.successes);
    traceCombat("attack.roll-complete", {
        attackerName:attacker.name,
        attackerUuid:attacker.uuid,
        targetName:target.name,
        targetUuid:target.uuid,
        targetTokenUuid,
        weaponName:weapon.name,
        successes:attackSuccesses,
        rawSuccesses:Number(attack.successes) || 0,
        index
    });
    if (!attackSuccesses) {
        const catastrophicFirearmFailure = options.ranged && options.abilityKey === "skills.Firearms" && safeCount(attack.ones) > 0;
        if (catastrophicFirearmFailure && weapon.system.jammed !== true) {
            await weapon.update({"system.jammed":true});
            return {cancelled:false, attempted:true, summary:`${weapon.name}: no attack successes; the firearm jammed after a catastrophic failure.`};
        }
        return {cancelled:false, attempted:true, summary:`${weapon.name}: no attack successes; the attack misses, so no Defense roll was requested.`};
    }

    const attackDamageType = attacker.system?.combatRules?.spiritualCombat === true ? "spiritual" : weapon.system.damageType;
    const defense = await resolveDefense(target, {
        attackerUuid:attacker.uuid,
        attackerName:attacker.name,
        weaponName:weapon.name,
        attackSuccesses,
        kind:options.attackEffect,
        damageType:attackDamageType,
        targetTokenUuid
    });
    traceCombat("attack.defense-response", {
        attackerName:attacker.name,
        targetName:target.name,
        targetTokenUuid,
        cancelled:defense?.cancelled === true,
        error:defense?.error ?? null,
        defenseSuccesses:safeCount(defense?.successes),
        description:defense?.description ?? null
    });
    if (defense?.cancelled) {
        const detail = defense.error ? ` (${escape(defense.error)})` : "";
        return {cancelled:true, attempted:true, summary:`${weapon.name}: ${target.name}'s Defense could not be resolved${detail}.`};
    }
    if (defense?.immune) return {cancelled:false, attempted:true, summary:`${weapon.name}: ${target.name}'s Mythical Creature Form is unaffected by this source.`};
    const netSuccesses = Math.max(0, attackSuccesses - safeCount(defense?.successes));
    if (netSuccesses <= 0) return {cancelled:false, attempted:true, summary:`${weapon.name}: ${defense?.description ?? "Defense"} canceled the attack (${attackSuccesses} attack successes).`};

    if (options.attackEffect === "grapple") {
        const grappleSummary = await requestTargetOwner(target, "inventory-grapple-request", {attackerName:attacker.name, weaponName:weapon.name});
        if (grappleSummary?.cancelled) return {cancelled:true, attempted:true};
        return {cancelled:false, attempted:true, summary:`${weapon.name}: ${netSuccesses} net success${netSuccesses === 1 ? "" : "es"}. ${grappleSummary}`};
    }

    const isRanged = options.ranged || options.throwWeapon;
    const damageAttribute = isRanged ? 0 : safeCount(getAttribute(attacker, "strength")?.value);
    const twoHandedBonus = weapon.system.properties?.twoHanded === true && !isRanged ? 1 : 0;
    const damageModifier = Math.trunc(Number(weapon.system.damageModifier) || 0);
    const damageBasePool = netSuccesses + twoHandedBonus + damageAttribute;
    const possibleDamageModifiers = [
        ...getActorRollModifiers(attacker, null, null, "damage"),
        ...getActorTiedResourceRollModifiers(attacker, null, null, "weaponDamage")
    ];
    const hasPossibleDamageModifier = possibleDamageModifiers.some(modifier =>
        Number(modifier.attackModifier) !== 0 ||
        Object.values(modifier.attackDamageLevels ?? {}).some(levels => Number(levels) > 0)
    );
    if (Math.max(0, damageBasePool + damageModifier) <= 0 && !hasPossibleDamageModifier) {
        return {cancelled:false, attempted:true, summary:`${weapon.name}: the hit had no damage dice after the Weapon Modifier.`};
    }

    const damageRoll = await rollD10Pool({
        basePool:damageBasePool,
        sheetBonus:damageModifier,
        difficulty:6,
        label:`${weapon.name}: Damage vs. ${target.name}`,
        baseLabel:isRanged ? "Net Attack Successes" : `Strength + Net Attack Successes${twoHandedBonus ? " + Two-handed" : ""}`,
        bonusLabel:"Weapon Modifier",
        actor:attacker,
        maxPool:100,
        allowDifficultyEdit:false,
        rollContext:"weaponDamage",
        sequenceOpponent:target,
        relevantPowers:getActorRollModifiers(attacker, null, null, "damage"),
        successDescription:"Each success adds one damage level before Armor and Stamina resistance."
    });
    if (!damageRoll) return {cancelled:true, attempted:true};
    const damageSuccesses = safeCount(damageRoll.successes);
    const baseDamageType = defense?.damageType ?? attackDamageType;
    const damageSegments = [];
    if (damageSuccesses > 0) damageSegments.push({levels:damageSuccesses, damageType:baseDamageType});
    for (const [damageType, levels] of Object.entries(damageRoll.attackDamageLevelBonuses ?? {})) {
        const amount = safeCount(levels);
        if (amount > 0 && Object.hasOwn(DAMAGE_TYPE_LABELS, damageType)) damageSegments.push({levels:amount, damageType});
    }
    if (!damageSegments.length) return {cancelled:false, attempted:true, summary:`${weapon.name}: hit, but the damage roll caused no damage successes.`};

    const outgoingDamage = await resolveOutgoingDamage(attacker, {
        segments:damageSegments,
        source:weapon.name,
        target:target.name
    });
    const dealtDamageSegments = outgoingDamage.segments;

    const damage = await requestTargetOwner(target, "inventory-damage-request", {
        attackerName:attacker.name,
        weaponName:weapon.name,
        damageSuccesses:dealtDamageSegments.reduce((total, segment) => total + segment.levels, 0),
        damageSegments:dealtDamageSegments,
        damageType:dealtDamageSegments[0]?.damageType ?? baseDamageType,
        piercing:weapon.system.properties?.piercing === true,
        targetTokenUuid
    });
    if (damage?.cancelled) {
        const detail = damage.error ? ` (${escape(damage.error)})` : "";
        return {cancelled:false, attempted:true, summary:`${weapon.name}: damage was not applied${detail}.`};
    }
    const conversionSummary = outgoingDamage.summary ? `${outgoingDamage.summary}. ` : "";
    return {cancelled:false, attempted:true, summary:`${weapon.name}: ${netSuccesses} net attack success${netSuccesses === 1 ? "" : "es"}; ${conversionSummary}${damage.summary}`};
}

function getWeaponShotCapacity(weapon) {
    return Math.max(1, Math.min(100, safeCount(weapon?.system?.shots) || 1));
}

function getWeaponShotsRemaining(weapon) {
    const capacity = getWeaponShotCapacity(weapon);
    const configured = weapon?.system?.shotsRemaining;
    return Math.max(0, Math.min(capacity, configured === null || configured === undefined ? capacity : safeCount(configured)));
}

async function consumeWeaponShot(weapon) {
    if (weapon.system.weaponType !== "ranged") return true;
    const remaining = getWeaponShotsRemaining(weapon);
    if (remaining <= 0) return false;
    await weapon.update({"system.shotsRemaining":remaining - 1});
    return true;
}

/** Confirm a reload after the player has spent the configured reload time/actions. */
export async function reloadWeapon(weapon) {
    if (!weapon || weapon.type !== "Weapon" || weapon.system?.weaponType !== "ranged") return false;
    if (weapon.system.reloadSingleUse === true) {
        ui.notifications.info("This single-use weapon cannot be reloaded.");
        return false;
    }
    const capacity = getWeaponShotCapacity(weapon);
    const remaining = getWeaponShotsRemaining(weapon);
    if (remaining >= capacity) return false;

    const turns = Math.max(1, safeCount(weapon.system.reloadTurns) || 1);
    const actions = Math.max(1, safeCount(weapon.system.reloadActions) || 1);
    const actionType = weapon.system.reloadActionType === "move" ? "Move" : "Main";
    const people = safeCount(weapon.system.reloadPeople);
    const peopleText = people ? ` The reload can be performed by up to ${people} people.` : "";
    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window:{title:`Reload ${weapon.name}`},
        position:{width:440},
        rejectClose:false,
        content:`<p>${escape(weapon.name)} has ${remaining} of ${capacity} shots remaining.</p><p>Reloading takes ${turns} turn${turns === 1 ? "" : "s"} and ${actions} ${actionType} action${actions === 1 ? "" : "s"}.${peopleText}</p><p>Confirm that the reload is complete to refill it to ${capacity} shots.</p>`
    });
    if (!confirmed) return false;

    await weapon.update({"system.shotsRemaining":capacity});
    ui.notifications.info(`${weapon.name} reloaded to ${capacity} shots.`);
    return true;
}

async function resolveSingleUse(weapon) {
    if (weapon.system.weaponType !== "ranged" || weapon.system.reloadSingleUse !== true) return;
    try {
        await weapon.parent?.deleteEmbeddedDocuments("Item", [weapon.id]);
    } catch (error) {
        console.error("Beyond | Could not remove a single-use weapon", error);
    }
}

async function resolveWeaponAttackFlow({attacker, weapon, trackAmmunition}) {
    if (!attacker || !weapon || weapon.type !== "Weapon") return;
    const combatStatus = getCombatTurnStatus(attacker);
    if (combatStatus.visible && combatStatus.mainActionUsed) {
        ui.notifications.warn("The Main Action has already been used this turn.");
        return;
    }
    const actionBlock = getConditionActionBlockReason(attacker, "action");
    if (actionBlock) {
        ui.notifications.warn(`${attacker.name} cannot use a weapon: ${actionBlock}`);
        return;
    }
    if (weapon.system.weaponType === "ranged" && weapon.system.jammed === true) {
        const dexterity = getAttribute(attacker, "dexterity");
        const firearms = getAbility(attacker, "skills.Firearms");
        if (!dexterity || !firearms) {
            ui.notifications.warn(`${weapon.name} is jammed. Dexterity + Firearms is required to clear it.`);
            return;
        }
        const clearingRoll = await rollD10Pool({
            basePool:safeCount(firearms.value),
            abilityValue:safeCount(firearms.value),
            sheetBonus:(Number(firearms.bonus) || 0) + getIntegrityPenalty(attacker),
            difficulty:6,
            label:`Clear Jam: ${weapon.name}`,
            baseLabel:"Firearms",
            bonusLabel:"Firearms Bonus",
            actor:attacker,
            maxPool:100,
            allowDifficultyEdit:false,
            attributeKey:"dexterity",
            abilityKey:"skills.Firearms",
            rollContext:"rangedAttack",
            relevantPowers:getActorRollModifiers(attacker, "skills.Firearms", "dexterity", "attack"),
            attributeSelector:{
                selected:"dexterity",
                options:[{
                    value:"dexterity",
                    label:"Dexterity",
                    attributeValue:safeCount(dexterity.value),
                    sheetBonus:(Number(firearms.bonus) || 0) + getIntegrityPenalty(attacker)
                }]
            }
        });
        if (!clearingRoll) return;
        if (safeCount(clearingRoll.successes) < 1) {
            ui.notifications.warn(`${weapon.name} is still jammed.`);
            return;
        }
        await weapon.update({"system.jammed":false});
        ui.notifications.info(`${weapon.name} is unjammed. Use it again to fire.`);
        return;
    }
    if (trackAmmunition && weapon.system.weaponType === "ranged" && getWeaponShotsRemaining(weapon) <= 0) {
        ui.notifications.warn(`${weapon.name} is out of shots and must be reloaded before it can fire.`);
        return;
    }
    const targetTokens = Array.from(game.user.targets ?? []).filter(token => token?.actor);
    if (targetTokens.length !== 1) {
        ui.notifications.warn("Target exactly one character before using a weapon.");
        return;
    }
    const targetToken = targetTokens[0];
    const target = targetToken.actor;
    const targetTokenUuid = targetToken.document?.uuid ?? targetToken.uuid ?? null;
    traceCombat("attack.target-selected", {
        attackerName:attacker.name,
        attackerUuid:attacker.uuid,
        weaponName:weapon.name,
        targetName:target.name,
        targetUuid:target.uuid,
        targetTokenUuid,
        targetCount:targetTokens.length,
        userId:game.user?.id,
        userIsGM:game.user?.isGM === true
    });
    const options = await chooseAttackOptions(weapon);
    if (!options) return;

    const attackOptions = {
        ...options,
        ranged:options.ranged && !options.throwWeapon,
        abilityKey:options.throwWeapon ? "talents.Athletics" : options.abilityKey,
        attributeKey:options.throwWeapon ? "dexterity" : options.attributeKey
    };
    if (combatStatus.visible) await updateCombatTurnStatus(attacker, {mainActionUsed:true});
    const results = [];
    let weaponWasUsed = false;
    for (let index = 0; index < attackOptions.attackCount; index++) {
        if (trackAmmunition && attackOptions.ranged && getWeaponShotsRemaining(weapon) <= 0) {
            results.push(`${weapon.name}: out of shots; reload before firing again.`);
            break;
        }
        const result = await runSingleAttack(attacker, weapon, target, attackOptions, index, targetTokenUuid);
        weaponWasUsed ||= result.attempted === true;
        if (trackAmmunition && attackOptions.ranged && result.attempted) await consumeWeaponShot(weapon);
        if (result.summary) results.push(result.summary);
        if (result.cancelled) break;
    }
    if (trackAmmunition && weaponWasUsed) await resolveSingleUse(weapon);
    if (!results.length) return;

    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor:attacker}),
        content:`<div class="inventory-combat-summary"><h3>${escape(weapon.name)} vs. ${escape(target.name)}</h3><ul>${results.map(result => `<li>${escape(result).replace(/\r?\n/g, "<br>")}</li>`).join("")}</ul></div>`
    });
}

/** Resolve a carried weapon against the user's current Foundry target. */
export async function runWeaponAttack({attacker, weapon} = {}) {
    if (!attacker || !weapon || weapon.type !== "Weapon") return;
    return resolveWeaponAttackFlow({attacker, weapon, trackAmmunition:true});
}

/** Resolve a sheet-only Antagonist weapon using the regular weapon combat pipeline. */
export async function runAntagonistWeaponAttack({attacker, weapon} = {}) {
    if (!attacker || !weapon || weapon.type !== "Weapon") return;
    return resolveWeaponAttackFlow({attacker, weapon, trackAmmunition:true});
}

/** Receive target-owner defense and damage prompts through Foundry's system socket. */
export function initializeInventoryCombatSocket() {
    if (!game.socket) return;
    Hooks.on("preUpdateToken", (tokenDocument, changes) => {
        if (!Object.hasOwn(changes ?? {}, "x") && !Object.hasOwn(changes ?? {}, "y")) return;
        priorTokenPositions.set(tokenDocument, {x:tokenDocument.x, y:tokenDocument.y});
    });
    Hooks.on("updateToken", async (tokenDocument, changes, options, userId) => {
        if (userId !== game.user.id || (!Object.hasOwn(changes ?? {}, "x") && !Object.hasOwn(changes ?? {}, "y"))) return;
        const combat = game.combat?.started ? game.combat : null;
        const mover = tokenDocument.actor;
        const start = priorTokenPositions.get(tokenDocument);
        priorTokenPositions.delete(tokenDocument);
        if (!combat || !mover || !start || !getCombatTurnStatus(mover, combat).visible) return;
        const round = Math.max(0, Math.trunc(Number(combat.round) || 0));
        for (const token of Array.from(canvas.tokens?.placeables ?? [])) {
            const attacker = token.actor;
            if (!attacker || attacker.uuid === mover.uuid ||
                !tokenDocumentsAreAdjacent(token.document, tokenDocument, null, start) ||
                tokenDocumentsAreAdjacent(token.document, tokenDocument)) continue;
            const status = getCombatTurnStatus(attacker, combat);
            const priorReaction = attacker.getFlag("Beyond", "inventoryReactionUse");
            const disengaged = Number(attacker.getFlag("Beyond", "combatDisengageRound")) === round;
            if (!status.visible || status.reactionUsed || disengaged ||
                (priorReaction?.combatId === combat.id && Number(priorReaction.round) === round)) continue;
            try {
                await requestTargetOwner(attacker, "opportunity-attack-request", {
                    targetUuid:mover.uuid,
                    targetName:mover.name
                });
            } catch (error) {
                console.warn(`Beyond | Could not request ${attacker.name}'s opportunity attack`, error);
            }
        }
    });
    game.socket.on(INVENTORY_COMBAT_SOCKET, async message => {
        if (typeof message?.type === "string" && message.type.endsWith("-request")) {
            const supportedTargetRequest = [
                "inventory-defense-request", "inventory-damage-request", "inventory-grapple-request",
                "inventory-condition-defense-request", "social-defense-request", "opportunity-attack-request",
                "mythical-form-damage-check-request", "mythical-form-witness-request",
                "combat-maneuver-defense-request", "combat-maneuver-condition-request",
                "combat-maneuver-flag-request"
            ].includes(message.type);
            traceCombat("socket.request-observed", {
                requestType:message.type,
                requestId:message.requestId ?? null,
                currentUserId:game.user?.id,
                targetUserId:message.targetUserId ?? null,
                addressedToThisClient:message.targetUserId === game.user.id,
                actorUuid:message.actorUuid ?? null,
                tokenUuid:message.tokenUuid ?? null
            });
            if (message.targetUserId !== game.user.id || !supportedTargetRequest) {
                traceCombat("socket.request-ignored", {
                    requestId:message.requestId ?? null,
                    requestType:message.type,
                    reason:message.targetUserId !== game.user.id ? "addressed to another user" : "unsupported request type",
                    currentUserId:game.user?.id,
                    targetUserId:message.targetUserId ?? null
                });
            }
        }
        if (message?.targetUserId === game.user.id && [
            "inventory-defense-request", "inventory-damage-request", "inventory-grapple-request",
            "inventory-condition-defense-request", "social-defense-request", "opportunity-attack-request",
            "mythical-form-damage-check-request", "mythical-form-witness-request",
            "combat-maneuver-defense-request", "combat-maneuver-condition-request",
            "combat-maneuver-flag-request"
        ].includes(message.type)) {
            const requester = game.users.get(message.requesterUserId);
            let result = {cancelled:true};
            try {
                const tokenDocument = message.tokenUuid ? await fromUuid(message.tokenUuid) : null;
                const actor = tokenDocument?.actor ?? await fromUuid(message.actorUuid);
                traceCombat("socket.target-resolved", {
                    requestId:message.requestId,
                    requestType:message.type,
                    tokenFound:!!tokenDocument,
                    actorFound:!!actor,
                    actorName:actor?.name ?? null,
                    actorUuid:actor?.uuid ?? null,
                    currentUserId:game.user?.id,
                    canResolve:canUserResolveActor(actor, game.user)
                });
                if (!actor) {
                    result = {cancelled:true, error:"The target actor or token could not be found on the receiving client."};
                    ui.notifications.warn("The requested combat target could not be found in this scene.");
                } else if (canUserResolveActor(actor, game.user)) {
                    traceCombat("socket.handler-start", {requestId:message.requestId, requestType:message.type, actorName:actor.name});
                    result = await handleTargetRequest(actor, message.type, message.payload ?? {});
                    traceCombat("socket.handler-complete", {
                        requestId:message.requestId,
                        requestType:message.type,
                        actorName:actor.name,
                        cancelled:result?.cancelled === true,
                        error:result?.error ?? null,
                        successes:result?.successes ?? null
                    });
                } else {
                    result = {cancelled:true, error:`${game.user.name} cannot resolve ${actor.name}.`};
                    ui.notifications.warn(`This client does not own ${actor.name} and cannot resolve its combat action.`);
                }
            } catch (error) {
                console.error("Beyond | Could not resolve inventory combat request", error);
                ui.notifications.error(message.type === "social-defense-request"
                    ? "Could not finish the Social Attack against this target."
                    : "Could not finish the weapon attack against this target.");
                result = {cancelled:true, error:String(error?.message ?? error)};
            }
            if (requester?.active) {
                traceCombat("socket.response-send", {
                    requestId:message.requestId,
                    requestType:message.type,
                    targetUserId:game.user.id,
                    requesterId:requester.id,
                    cancelled:result?.cancelled === true,
                    error:result?.error ?? null
                });
                game.socket.emit(INVENTORY_COMBAT_SOCKET, {
                    type:"inventory-combat-response",
                    requestId:message.requestId,
                    requesterUserId:requester.id,
                    targetUserId:game.user.id,
                    result
                });
            }
            return;
        }

        resolveTargetOwnerResponse(message);
    });
    traceCombat("socket.listener-registered", {
        channel:INVENTORY_COMBAT_SOCKET,
        currentUserId:game.user?.id,
        currentUserName:game.user?.name,
        currentUserIsGM:game.user?.isGM === true
    });
}
