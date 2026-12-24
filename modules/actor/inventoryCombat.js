import {rollD10Pool} from "../rolls/roll.js";
import {EFFECT_MAKER_CONDITIONS, rollConditionResistance} from "./effectMaker.js";
import {applyDamage, prepareWeaponDamage} from "./damageApplication.js";
import {registerLocalTargetRequestHandler, requestTargetOwner, resolveTargetOwnerResponse} from "./targetOwnerRequests.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS
} from "../models/beyonderPower.js";
import {getConditionActionBlockReason, getIntegrityPenalty, isConditionIgnored} from "./progressionRules.js";
import {getActorRollModifiers} from "./rollModifiers.js";
import {escapeHTML as escape, safeCount} from "../utils.js";
import {handleSocialTargetRequest} from "./socialCombat.js";

const INVENTORY_COMBAT_SOCKET = "system.Beyond";
const DAMAGE_TYPE_LABELS = {bashing:"Bashing", lethal:"Lethal", aggravated:"Aggravated"};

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
    const gridSize = Number(canvas.scene.grid.size) || 0;
    if (!firstToken || !secondToken || !gridSize) return false;

    const center = token => ({
        x:(Number(token.document.x) || 0) + (Number(token.document.width) || 1) * gridSize / 2,
        y:(Number(token.document.y) || 0) + (Number(token.document.height) || 1) * gridSize / 2
    });
    const firstCenter = center(firstToken);
    const secondCenter = center(secondToken);
    const firstWidth = Number(firstToken.document.width) || 1;
    const firstHeight = Number(firstToken.document.height) || 1;
    const secondWidth = Number(secondToken.document.width) || 1;
    const secondHeight = Number(secondToken.document.height) || 1;
    const gapX = Math.abs(firstCenter.x - secondCenter.x) / gridSize - (firstWidth + secondWidth) / 2;
    const gapY = Math.abs(firstCenter.y - secondCenter.y) / gridSize - (firstHeight + secondHeight) / 2;
    return gapX <= 0.001 && gapY <= 0.001 && (gapX > -0.001 || gapY > -0.001);
}

function weaponRangeDistance(range) {
    const text = String(range ?? "").trim();
    const match = text.match(/(\d+(?:\.\d+)?)\s*(km|kilometers?|m|meters?|ft|feet|mi|miles?)?/i);
    if (!match) return null;
    let distance = Number(match[1]);
    if (!match[2]) return Number.isFinite(distance) && distance >= 0 ? distance : null;
    const unit = String(match[2] ?? "").toLowerCase();
    if (unit.startsWith("km")) distance *= 1000;
    else if (unit.startsWith("mi")) distance *= 1609.344;
    else if (unit === "ft" || unit.startsWith("feet")) distance *= 0.3048;
    const sceneUnit = String(canvas?.scene?.grid?.units ?? "m").toLowerCase();
    if (sceneUnit.startsWith("km")) distance /= 1000;
    else if (sceneUnit.startsWith("mi")) distance /= 1609.344;
    else if (sceneUnit === "ft" || sceneUnit.startsWith("feet")) distance /= 0.3048;
    return Number.isFinite(distance) && distance >= 0 ? distance : null;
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
    const untrainedPenalty = abilityKey.startsWith("skills.") && safeCount(ability.value) === 0 ? -1 : 0;
    const fastPenalty = options.attackCount > 1 ? -2 : 0;
    const improvisedPenalty = weapon.system.properties?.improvised === true ? -2 : 0;
    const attackName = options.attackEffect === "grapple"
        ? `${weapon.name}: Grapple Attempt`
        : `${weapon.name}: Attack${options.attackCount > 1 ? ` ${index + 1}` : ""}`;

    return rollD10Pool({
        basePool:safeCount(ability.value),
        abilityValue:safeCount(ability.value),
        sheetBonus:(Number(ability.bonus) || 0) + conditionPenalty + untrainedPenalty,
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
        targetAdjacent:actorsAreAdjacent(attacker, target),
        untrained:safeCount(ability.value) === 0,
        relevantPowers:getActorRollModifiers(attacker, abilityKey, attributeKey, "attack"),
        attributeSelector:{
            selected:attributeKey,
            options:[{
                value:attributeKey,
                label:BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.label ?? attributeKey,
                attributeValue:safeCount(attribute.value),
                sheetBonus:(Number(ability.bonus) || 0) + conditionPenalty + untrainedPenalty
            }]
        }
    });
}

async function chooseDefense(actor, payload) {
    const attacker = payload.attackerUuid ? await fromUuid(payload.attackerUuid) : null;
    const actionBlock = getConditionActionBlockReason(actor, "reaction");
    if (actionBlock) return {cancelled:false, successes:0, description:actionBlock};
    const combat = game.combat?.started ? game.combat : null;
    const combatant = combat?.combatants?.find(entry => entry.actorId === actor.id);
    const reactionKey = "inventoryReactionUse";
    const previousReaction = actor.getFlag("Beyond", reactionKey);
    if (combatant && previousReaction?.combatId === combat.id && Number(previousReaction.round) === Number(combat.round)) {
        return {cancelled:false, successes:0, description:"Reaction already spent this round"};
    }
    const isGrapple = payload.kind === "grapple";
    const offGuard = actor.system?.conditions?.physical?.offGuard === true && !isConditionIgnored(actor, "physical.offGuard");
    const strength = safeCount(getAttribute(actor, "strength")?.value);
    const eligibleShields = !isGrapple ? Array.from(actor.items ?? []).filter(item =>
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
            ${offGuard ? "" : '<option value="dodge">Dodge: Dexterity + Dodge</option>'}
            ${eligibleShields.length ? `<option value="shield">Shield Block: Strength + Athletics</option>` : ""}
        `;
    if (offGuard && !eligibleShields.length && !isGrapple) {
        await actor.update({"system.conditions.physical.offGuard":false});
        return {cancelled:false, successes:0, description:"Off-Guard (Dodge unavailable)"};
    }
    const response = await foundry.applications.api.DialogV2.input({
        window:{title:`Defend ${actor.name}`},
        position:{width:480},
        rejectClose:false,
        content:`
            <div class="inventory-defense-dialog">
                <p><strong>${escape(payload.attackerName)}</strong> attacks with <strong>${escape(payload.weaponName)}</strong> and rolled ${safeCount(payload.attackSuccesses)} success${safeCount(payload.attackSuccesses) === 1 ? "" : "es"}.</p>
                ${isGrapple ? "<p>Choose an opposed defense against the Grapple attempt. This spends your reaction.</p>" : "<p>Choose Dodge or block with an equipped Shield. This spends your reaction. Closing this prompt leaves the attack undefended.</p>"}
                <label>Defense
                    <select name="defense">${choices}</select>
                </label>
                ${eligibleShields.length ? `<label>Shield<select name="shieldId">${shieldOptions}</select></label>` : ""}
            </div>
        `
    });
    if (offGuard) await actor.update({"system.conditions.physical.offGuard":false});
    if (!response) return {cancelled:false, successes:0, description:"No defense"};

    const defense = String(response.defense ?? "dodge");
    const abilityKey = defense === "athletics" || defense === "shield" ? "talents.Athletics" : "talents.Dodge";
    const attributeKey = defense === "athletics" || defense === "shield" ? "strength" : "dexterity";
    const ability = getAbility(actor, abilityKey);
    const attribute = getAttribute(actor, attributeKey);
    if (!ability || !attribute) return {cancelled:true};

    const shield = defense === "shield" ? actor.items.get(String(response.shieldId ?? "")) : null;
    if (defense === "shield" && (!shield || !eligibleShields.some(candidate => candidate.id === shield.id))) {
        return {cancelled:true};
    }
    if (combatant) await actor.setFlag("Beyond", reactionKey, {combatId:combat.id, round:Number(combat.round) || 0});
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
    return {
        cancelled:false,
        successes:safeCount(result.successes),
        description:shield ? `${shield.name} Block` : defense === "athletics" ? "Strength + Athletics" : "Dexterity + Dodge"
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

async function resolveDamageAtTarget(actor, payload) {
    const rawLevels = safeCount(payload.damageSuccesses);
    const originalType = Object.hasOwn(DAMAGE_TYPE_LABELS, payload.damageType) ? payload.damageType : "bashing";
    const source = `${payload.attackerName} (${payload.weaponName})`;
    const preparedDamage = await prepareWeaponDamage(actor, rawLevels, originalType, source);
    if (preparedDamage.cancelled) return {cancelled:true};
    const damageType = preparedDamage.damageType;
    const immunitySummary = preparedDamage.selected?.length
        ? `Damage Immunities: ${preparedDamage.selected.map(rule => `${rule.name}: ${rule.effectLabel}`).join(", ")}. `
        : "";
    const adjustedLevels = safeCount(preparedDamage.levels);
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
    const armorValue = armor.reduce((total, item) => total + safeCount(item.system?.protection?.[damageType]), 0);
    const armorPiercing = payload.piercing === true ? 1 : 0;
    const armorApplied = Math.max(0, Math.min(3, armorValue) - armorPiercing);
    const afterArmor = Math.max(0, adjustedLevels - armorApplied);
    const resistance = await rollStaminaResistance(actor, afterArmor, payload.weaponName);
    if (resistance.cancelled) return {cancelled:true};
    const finalLevels = Math.max(0, afterArmor - resistance.successes);
    let damageResult = null;
    if (finalLevels > 0) {
        try {
            const summary = await applyDamage(actor, finalLevels, damageType, source, {resolvedDamage:preparedDamage});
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
        ? `${armorApplied} ${DAMAGE_TYPE_LABELS[damageType]} damage success${armorApplied === 1 ? "" : "es"} canceled by armor${armorPiercing ? " after Piercing" : ""}.`
        : armorPiercing ? "Piercing ignored 1 point of Armor." : "No matching Armor protection.";
    return {
        cancelled:false,
        rawLevels,
        armorApplied,
        resistanceSuccesses:resistance.successes,
        finalLevels,
        summary:`${immunitySummary}${armorSummary} ${resistance.summary} ${damageResult?.summary ?? (finalLevels ? "Damage was canceled." : "No damage reached Integrity.")}`
    };
}

async function applyGrappledCondition(actor) {
    await actor.update({"system.conditions.physical.grappled":true});
    return `${actor.name} is Grappled.`;
}

async function handleTargetRequest(actor, requestType, payload) {
    if (requestType === "social-defense-request") return handleSocialTargetRequest(actor, requestType, payload);
    if (requestType === "inventory-defense-request") return chooseDefense(actor, payload);
    if (requestType === "inventory-damage-request") return resolveDamageAtTarget(actor, payload);
    if (requestType === "inventory-grapple-request") return applyGrappledCondition(actor);
    if (requestType === "inventory-condition-defense-request") {
        const condition = EFFECT_MAKER_CONDITIONS[String(payload.conditionKey ?? "")];
        const caster = payload.casterUuid ? await fromUuid(payload.casterUuid) : null;
        if (!condition || !caster) return {cancelled:true};
        return rollConditionResistance(actor, condition, safeCount(payload.difficulty), caster);
    }
    return {cancelled:true};
}

registerLocalTargetRequestHandler(handleTargetRequest);

async function runSingleAttack(attacker, weapon, target, options, index) {
    if (options.ranged && !options.throwWeapon) {
        const maximumRange = weaponRangeDistance(weapon.system.range);
        const actualRange = measureActorDistance(attacker, target);
        if (maximumRange !== null && actualRange !== null && actualRange > maximumRange) {
            return {cancelled:false, attempted:false, summary:`${weapon.name}: target is beyond its ${weapon.system.range} range.`};
        }
    }
    const attack = await rollAttack(attacker, weapon, target, options, index);
    if (!attack) return {cancelled:true, attempted:false};
    const attackSuccesses = safeCount(attack.successes);
    if (!attackSuccesses) {
        const catastrophicFirearmFailure = options.ranged && options.abilityKey === "skills.Firearms" && safeCount(attack.ones) > 0;
        if (catastrophicFirearmFailure && weapon.system.jammed !== true) {
            await weapon.update({"system.jammed":true});
            return {cancelled:false, attempted:true, summary:`${weapon.name}: no attack successes; the firearm jammed after a catastrophic failure.`};
        }
        return {cancelled:false, attempted:true, summary:`${weapon.name}: no attack successes; the attack misses.`};
    }

    const defense = await resolveDefense(target, {
        attackerUuid:attacker.uuid,
        attackerName:attacker.name,
        weaponName:weapon.name,
        attackSuccesses,
        kind:options.attackEffect
    });
    if (defense?.cancelled) return {cancelled:true, attempted:true};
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
    if (Math.max(0, damageBasePool + damageModifier) <= 0) {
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
    if (!damageSuccesses) return {cancelled:false, attempted:true, summary:`${weapon.name}: hit, but the damage roll caused no damage successes.`};

    const damage = await requestTargetOwner(target, "inventory-damage-request", {
        attackerName:attacker.name,
        weaponName:weapon.name,
        damageSuccesses,
        damageType:weapon.system.damageType,
        piercing:weapon.system.properties?.piercing === true
    });
    if (damage?.cancelled) {
        const detail = damage.error ? ` (${escape(damage.error)})` : "";
        return {cancelled:false, attempted:true, summary:`${weapon.name}: damage was not applied${detail}.`};
    }
    return {cancelled:false, attempted:true, summary:`${weapon.name}: ${netSuccesses} net attack success${netSuccesses === 1 ? "" : "es"}; ${damage.summary}`};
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
    const targets = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
    if (targets.length !== 1) {
        ui.notifications.warn("Target exactly one character before using a weapon.");
        return;
    }
    const target = targets[0];
    const options = await chooseAttackOptions(weapon);
    if (!options) return;

    const attackOptions = {
        ...options,
        ranged:options.ranged && !options.throwWeapon,
        abilityKey:options.throwWeapon ? "talents.Athletics" : options.abilityKey,
        attributeKey:options.throwWeapon ? "dexterity" : options.attributeKey
    };
    const results = [];
    let weaponWasUsed = false;
    for (let index = 0; index < attackOptions.attackCount; index++) {
        if (trackAmmunition && attackOptions.ranged && getWeaponShotsRemaining(weapon) <= 0) {
            results.push(`${weapon.name}: out of shots; reload before firing again.`);
            break;
        }
        const result = await runSingleAttack(attacker, weapon, target, attackOptions, index);
        weaponWasUsed ||= result.attempted === true;
        if (trackAmmunition && attackOptions.ranged && result.attempted) await consumeWeaponShot(weapon);
        if (result.cancelled) break;
        results.push(result.summary);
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
    game.socket.on(INVENTORY_COMBAT_SOCKET, async message => {
        if (message?.targetUserId === game.user.id && [
            "inventory-defense-request", "inventory-damage-request", "inventory-grapple-request",
            "inventory-condition-defense-request", "social-defense-request"
        ].includes(message.type)) {
            const requester = game.users.get(message.requesterUserId);
            let result = {cancelled:true};
            try {
                const actor = await fromUuid(message.actorUuid);
                if (actor && (game.user.isGM || actor.testUserPermission?.(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER))) {
                    result = await handleTargetRequest(actor, message.type, message.payload ?? {});
                }
            } catch (error) {
                console.error("Beyond | Could not resolve inventory combat request", error);
                ui.notifications.error(message.type === "social-defense-request"
                    ? "Could not finish the Social Attack against this target."
                    : "Could not finish the weapon attack against this target.");
                result = {cancelled:true, error:String(error?.message ?? error)};
            }
            if (requester?.active) {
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
}
