import {rollD10Pool} from "../../../rolls/roll.js";
import {requestTargetOwner} from "../combat/targetOwnerRequests.js";
import {getEffectiveDeterminationMax, getIntegrityPenalty, isConditionIgnored} from "../progression/progressionRules.js";
import {getComposureTrack} from "./socialCombatRules.js";
import {BEYONDER_POWER_ABILITY_OPTIONS, BEYONDER_POWER_ATTRIBUTE_OPTIONS} from "../../../models/beyonderPower.js";
import {escapeHTML as escape, safeCount} from "../../../utils.js";
import {getConditionDefinition} from "../combat/conditionCatalog.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

const ATTRIBUTE_LABELS = Object.fromEntries(BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.value, option.label]));
const ABILITY_LABELS = Object.fromEntries(BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.value, option.label]));

export const SOCIAL_ATTACK_VECTORS = [
    {key:"coercion", label:"Coercion / Threat", description:"Manipulation or Presence + Intimidation. Standard defense: Appearance + Etiquette (Control Feelings).", pools:[["manipulation","talents.Intimidation"],["presence","talents.Intimidation"]], defenses:[["appearance","skills.Etiquette"]]},
    {key:"deception", label:"Deception / Bluff", description:"Manipulation + Subterfuge or Performance. Standard defense: Perception + Investigation (Read Behavior).", pools:[["manipulation","talents.Subterfuge"],["manipulation","skills.Performance"]], defenses:[["perception","knowledges.Investigation"]]},
    {key:"seduction", label:"Seduction / Charm", description:"Appearance or Manipulation + Subterfuge. Standard defense: Appearance + Etiquette (Control Feelings).", pools:[["appearance","talents.Subterfuge"],["manipulation","talents.Subterfuge"]], defenses:[["appearance","skills.Etiquette"]]},
    {key:"argument", label:"Argument / Logic", description:"Presence or Intelligence + Subterfuge. Standard defense: Wisdom + Empathy (Philosophy).", pools:[["presence","talents.Subterfuge"],["intelligence","talents.Subterfuge"]], defenses:[["wisdom","talents.Empathy"]]},
    {key:"authority", label:"Authority / Command", description:"Presence + Leadership. Standard defense: Maximum Determination.", pools:[["presence","talents.Leadership"]], defenses:[{kind:"determination"}]},
    {key:"protocol", label:"Protocol / Humiliation", description:"Appearance + Etiquette. Standard defense: Appearance + Etiquette.", pools:[["appearance","skills.Etiquette"]], defenses:[["appearance","skills.Etiquette"]]},
    {key:"exposeContradiction", label:"Exposing Contradiction", description:"Intelligence + Investigation or Law. Standard defense: Wisdom + Academics (Check History). Requires concrete information acquired earlier.", pools:[["intelligence","knowledges.Investigation"],["intelligence","knowledges.Law"]], defenses:[["wisdom","knowledges.Academics"]]},
    {key:"dogma", label:"Appeal to Dogma / Faith", description:"Presence + Mysticism or Academics. Standard defense: Maximum Determination or Wisdom + Empathy. Requires Mysticism or Academics 1.", pools:[["presence","knowledges.Mysticism"],["presence","knowledges.Academics"]], defenses:[{kind:"determination"},["wisdom","talents.Empathy"]]},
    {key:"provocation", label:"Provocation / Insult", description:"Manipulation + Expression. Standard defense: Appearance + Etiquette.", pools:[["manipulation","talents.Expression"]], defenses:[["appearance","skills.Etiquette"]]}
];

export const SOCIAL_MANEUVER_OPTIONS = [
    {key:"press", label:"Press", vector:"coercion", strain:0, description:"Coercion or argument. At 3 or more net successes, the target becomes Pinned."},
    {key:"demoralize", label:"Demoralize", vector:"provocation", strain:-1, description:"Provocation. Reduces strain by 1; each applied level gives the target −1 die on their next defense this round."},
    {key:"bluff", label:"Bluff", vector:"deception", strain:0, description:"On a win, the target acts next round on false information and gets −2 dice on their next defense. If the attacker loses by 2 or more, the attacker becomes Exposed."},
    {key:"exposeContradiction", label:"Expose Contradiction", vector:"exposeContradiction", strain:2, description:"Adds 2 strain. Requires concrete information acquired earlier."},
    {key:"flatter", label:"Flatter", vector:"seduction", strain:0, noStrain:true, description:"At 2 or more net successes, the target becomes Captivated. Your next attack against them has −1 difficulty."},
    {key:"blackmail", label:"Blackmail", vector:"coercion", strain:0, difficulty:-1, backing:true, description:"Coercion at −1 difficulty. Contacts and Influence backing add 1 strain each, up to 3; carrying out the threat spends that leverage permanently."},
    {key:"veiledThreat", label:"Veiled Threat", vector:"coercion", strain:0, ignoreAudienceDefense:true, description:"Coercion. The audience gives the target no defense bonus against this threat."},
    {key:"changeSubject", label:"Change Subject", vector:"deception", pools:[["manipulation","talents.Subterfuge"]], defenses:[["perception","talents.Initiative"]], strain:0, noStrain:true, description:"Manipulation + Subterfuge against the most active opponent’s Perception + Initiative. Success removes opponents’ situational advantages and recovers up to 3 strain."},
    {key:"appealDogma", label:"Appeal to Dogma", vector:"dogma", dogma:true, strain:0, description:"Adds 2 strain against the faithful, normal strain against another orthodoxy, and 2 fewer strain against declared unbelievers."},
    {key:"readIntentions", label:"Read Intentions", vector:"deception", pools:[["perception","talents.Empathy"],["wisdom","talents.Empathy"]], defenses:[["manipulation","talents.Subterfuge"]], strain:0, noStrain:true, description:"Perception or Wisdom + Empathy against Manipulation + Subterfuge. Success reveals the target’s declared vector and gives +1 die on defenses against them until next round ends."},
    {key:"ally", label:"Ally", vector:"authority", pools:[["presence","talents.Leadership"],["appearance","skills.Etiquette"]], defenses:[], strain:0, noStrain:true, description:"Presence + Leadership or Etiquette against difficulty 6; if the third party resists, the roll is opposed. Success gives an ally +2 dice on an attack next round."}
];

export const SOCIAL_CONDITION_OPTIONS = [
    {key:"pinned", label:"Pinned", description:"−2 dice on social attacks; cannot Bluff or Change Subject. End with a defense win by 2+ net successes or spend 1 temporary Determination."},
    {key:"exposed", label:"Exposed", description:"Deception attacks against you have +2 difficulty; opponents get +2 dice on Expose Contradiction. Ends at scene end or when material proof appears."},
    {key:"discredited", label:"Discredited", description:"Loses audience, attire, and Background bonuses; −1 die on social rolls with the same witnesses for 24 hours."},
    {key:"captivated", label:"Captivated", description:"Desires the attacker’s approval; +1 difficulty to attacks against them and cannot use Coercion against them."},
    {key:"subjugated", label:"Subjugated", description:"Obeys orders that do not conflict with their values. Ends with Control Feelings at the start of their turn or Calm Emotions from an ally."},
    {key:"outraged", label:"Outraged", description:"+2 dice on Provocation and Coercion attacks; −3 dice on all defenses and Etiquette; cannot withdraw. Ends at scene end or when the attacker fails publicly / becomes Discredited."}
];

function conditionIsActive(actor, key) {
    return getConditionDefinition(key)?.category === "social" && actor?.system?.conditions?.social?.[key] === true && !isConditionIgnored(actor, `social.${key}`);
}
function backgroundRating(background) {
    const legendary = safeCount(background?.legendary);
    return legendary > 0 ? Math.min(10, 5 + legendary) : safeCount(background?.value);
}

function attr(actor, key) {
    const option = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(entry => entry.value === key);
    return option ? actor.system?.attributes?.[option.category]?.[key] ?? null : null;
}
function ability(actor, key) {
    const [category, name] = String(key ?? "").split(".");
    return actor.system?.abilities?.[category]?.[name] ?? null;
}
function audienceDice(audience, vectorKey, discredited = false) {
    if (discredited) return 0;
    if (audience === "favorable") return 1;
    if (audience === "hostile") return -1;
    if (audience === "numerous" && vectorKey === "protocol") return 2;
    return 0;
}

function getSocialBackgroundModifiers(actor, vectorKey = "", maneuverKey = "") {
    const settings = actor?.system?.socialCombat?.backgroundModifiers ?? {};
    const backgrounds = actor?.system?.backgrounds ?? {};
    const activeRating = key => settings[key] === true ? backgroundRating(backgrounds[key]) : 0;
    const contacts = settings.contacts === true ? backgroundRating(backgrounds.contacts) : 0;
    const influence = activeRating("influence");
    const resources = activeRating("resources");
    const organization = activeRating("beyonderOrganization");
    const isBlackmail = maneuverKey === "blackmail";
    const dice = resources + organization;
    return {
        dice,
        difficultyReduction:Math.min(3, influence),
        blackmailBacking:isBlackmail ? Math.min(3, contacts + influence) : 0
    };
}
function vector(key) { return SOCIAL_ATTACK_VECTORS.find(entry => entry.key === key) ?? SOCIAL_ATTACK_VECTORS[0]; }
function maneuver(key) { return SOCIAL_MANEUVER_OPTIONS.find(entry => entry.key === key) ?? null; }
function poolOption(actor, attributeKey, abilityKey) {
    const attribute = attr(actor, attributeKey);
    const skill = ability(actor, abilityKey);
    if (!attribute || !skill) return null;
    const sheetBonus = (Number(skill.bonus) || 0) + (BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(entry => entry.value === attributeKey)?.category === "physical" ? getIntegrityPenalty(actor) : 0);
    return {
        basePool:safeCount(skill.value),
        abilityValue:safeCount(skill.value),
        sheetBonus,
        attributeKey,
        abilityKey,
        untrained:safeCount(skill.value) === 0,
        attributeSelector:{selected:attributeKey, options:[{value:attributeKey, label:ATTRIBUTE_LABELS[attributeKey] ?? attributeKey, attributeValue:safeCount(attribute.value), sheetBonus}]}
    };
}

function buildAbilityOptions(actor, poolChoices) {
    const abilityKeys = [...new Set(poolChoices.map(([, abilityKey]) => abilityKey))];
    return abilityKeys.map(key => {
        const value = ability(actor, key);
        if (!value) return null;
        const validAttributeKeys = [...new Set(
            poolChoices.filter(([, abilityKey]) => abilityKey === key).map(([attributeKey]) => attributeKey)
        )];
        return {
            value:key,
            label:ABILITY_LABELS[key] ?? key,
            abilityValue:safeCount(value.value),
            untrained:key.startsWith("skills.") && safeCount(value.value) === 0,
            attributeOptions:validAttributeKeys.map(attributeKey => {
                const optionPool = poolOption(actor, attributeKey, key);
                return optionPool?.attributeSelector?.options?.[0] ?? null;
            }).filter(Boolean)
        };
    }).filter(Boolean);
}

async function rollSocialPool(actor, {attributeKey, abilityKey, basePool, label, difficulty = 6, situational = 0, targetActor = null, rollContext, allowDifficultyEdit = false, poolChoices = null} = {}) {
    const isDetermination = Number.isFinite(basePool) && !attributeKey && !abilityKey;
    const pool = isDetermination ? {basePool, sheetBonus:0} : poolOption(actor, attributeKey, abilityKey);
    if (!pool) {
        ui.notifications.warn(`${actor.name} is missing the Attribute or Ability needed for this social roll.`);
        return null;
    }
    let abilitySelector = null;
    let attributeSelector = pool.attributeSelector ?? null;
    if (Array.isArray(poolChoices) && poolChoices.length) {
        const abilityOptions = buildAbilityOptions(actor, poolChoices);
        const selectedAbility = abilityOptions.find(option => option.value === abilityKey) ?? abilityOptions[0];
        if (selectedAbility) {
            abilitySelector = {selected:selectedAbility.value, options:abilityOptions};
            attributeSelector = {selected:attributeKey, options:selectedAbility.attributeOptions};
        }
    }
    return rollD10Pool({
        ...pool,
        difficulty,
        situational,
        label,
        baseLabel:isDetermination ? "Maximum Determination" : "Base Pool",
        bonusLabel:"Sheet Bonus",
        actor,
        maxPool:100,
        allowDifficultyEdit,
        ignoreUntrainedSkillPenalty:false,
        untrained:pool.untrained === true,
        abilityKey:abilityKey ?? null,
        rollContext,
        targetActor,
        sequenceOpponent:targetActor,
        abilitySelector,
        attributeSelector
    });
}

export async function rollSocialInitiative(actor) {
    const setting = actor.system?.socialCombat ?? {};
    const attributeKey = "presence";
    const abilityKey = "skills.Etiquette";
    const groundDifficulty = ({home:4, neutral:6, intruder:8})[setting.ground] ?? 6;
    const audience = setting.audience ?? "neutral";
    const audienceModifier = audienceDice(audience, "initiative", conditionIsActive(actor, "discredited"));
    const result = await rollSocialPool(actor, {
        attributeKey,
        abilityKey,
        difficulty:groundDifficulty,
        situational:audienceModifier,
        label:"Social Initiative",
        rollContext:"socialInitiative",
        poolChoices:[
            ["presence", "skills.Etiquette"],
            ["manipulation", "skills.Etiquette"],
            ["presence", "talents.Subterfuge"],
            ["manipulation", "talents.Subterfuge"]
        ]
    });
    if (result && !getWorldSetting("socialCombatTracker")) return result;
    if (result) await actor.update({
        "system.socialCombat.initiativeSuccesses":safeCount(result.successes),
        "system.socialCombat.initiativePresence":safeCount(actor.system?.attributes?.social?.presence?.value),
        "system.socialCombat.active":true,
        "system.socialCombat.round":1,
        "system.socialCombat.mainActionUsed":false,
        "system.socialCombat.reactionUsed":false
    });
    if (result) {
        const ownSuccesses = safeCount(result.successes);
        const ownPresence = safeCount(actor.system?.attributes?.social?.presence?.value);
        const ties = Array.from(game.actors ?? []).filter(other => other.id !== actor.id &&
            other.system?.socialCombat?.active === true &&
            safeCount(other.system?.socialCombat?.initiativeSuccesses) === ownSuccesses);
        if (ties.length) {
            const results = ties.map(other => {
                const otherPresence = safeCount(other.system?.socialCombat?.initiativePresence ?? other.system?.attributes?.social?.presence?.value);
                if (ownPresence === otherPresence) return `${escape(other.name)}: tied Presence ${ownPresence}; reroll between the tied characters.`;
                return ownPresence > otherPresence
                    ? `${escape(other.name)}: Presence ${otherPresence}; ${escape(actor.name)} wins the tie.`
                    : `${escape(other.name)}: Presence ${otherPresence}; ${escape(other.name)} wins the tie.`;
            });
            await ChatMessage.create({
                speaker:{alias:"Social Initiative"},
                content:`<div class="beyond-roll-card"><div class="beyond-roll-header"><h2>Social Initiative Tie</h2></div><p>Tied at ${ownSuccesses} successes. Presence breaks the tie.</p><ul>${results.map(text => `<li>${text}</li>`).join("")}</ul></div>`
            });
        }
    }
    return result;
}

function buildDefenseChoices(defenses) {
    return defenses.map((entry, index) => {
        if (entry.kind === "determination") return {value:`determination:${index}`, label:"Maximum Determination", kind:"determination"};
        const [attributeKey, abilityKey] = entry;
        return {value:`pool:${index}`, label:`${ATTRIBUTE_LABELS[attributeKey] ?? attributeKey} + ${ABILITY_LABELS[abilityKey] ?? abilityKey}`, kind:"pool", attributeKey, abilityKey};
    });
}

async function rollDefense(actor, choice, attacker, vectorKey, audience, ignoreAudience = false) {
    const def = choice.kind === "pool" ? {attributeKey:choice.attributeKey, abilityKey:choice.abilityKey} : null;
    const background = getSocialBackgroundModifiers(actor, vectorKey);
    const situational = (ignoreAudience ? 0 : audienceDice(audience, vectorKey, conditionIsActive(actor, "discredited"))) + background.dice;
    const result = await rollSocialPool(actor, {
        ...(def ?? {basePool:getEffectiveDeterminationMax(actor)}),
        difficulty:Math.max(3, 6 - background.difficultyReduction),
        situational,
        label:`Social Defense vs. ${attacker?.name ?? "Social Attack"}`,
        rollContext:`socialDefense:${vectorKey}`,
        targetActor:attacker
    });
    return result ? safeCount(result.successes) : null;
}

/** Resolve the target-owned defense prompt and report the result for manual consequence handling. */
export async function handleSocialTargetRequest(target, requestType, payload = {}) {
    if (requestType !== "social-defense-request") return {cancelled:true};
    if (target.system?.socialCombat?.active === true && target.system.socialCombat.reactionUsed === true) {
        return {cancelled:false, defenseSuccesses:0, netSuccesses:safeCount(payload.attackSuccesses), strain:0, strainBefore:getComposureTrack(target).strain, strainAfter:getComposureTrack(target).strain, condition:"", defenseLabel:"Social defense already used this round", targetCondition:getComposureTrack(target).condition};
    }
    const attacker = payload.attackerUuid ? await fromUuid(payload.attackerUuid) : null;
    const attackVector = vector(payload.vectorKey);
    const selectedManeuver = maneuver(payload.maneuverKey);
    const choices = buildDefenseChoices(Array.isArray(payload.defensePools) ? payload.defensePools : attackVector.defenses);
    let response;
    try {
        response = await foundry.applications.api.DialogV2.input({
            window:{title:`Social Defense: ${target.name}`},
            position:{width:520},
            rejectClose:false,
            content:`<div class="social-defense-dialog"><p><strong>${escape(attacker?.name ?? payload.attackerName ?? "Opponent")}</strong> used <strong>${escape(attackVector.label)}</strong> and rolled ${safeCount(payload.attackSuccesses)} success${safeCount(payload.attackSuccesses) === 1 ? "" : "es"}.</p><p>Choose your standard defense. Each defense success cancels one attack success.</p><label>Defense<select name="defense">${choices.length ? choices.map(choice => `<option value="${escape(choice.value)}">${escape(choice.label)}</option>`).join("") : '<option value="none">No standard defense listed</option>'}</select></label><p>Audience: ${escape(payload.audienceLabel ?? "Neutral")}.</p></div>`
        });
    } catch (error) {
        console.error("Beyond | Could not open social defense prompt", error);
        return {cancelled:true};
    }
    if (!response) return {cancelled:true};
    const selected = choices.find(choice => choice.value === response.defense);
    let defenseSuccesses = 0;
    if (selected) {
        defenseSuccesses = await rollDefense(target, selected, attacker, attackVector.key, payload.audience, payload.ignoreAudienceDefense === true);
        if (defenseSuccesses === null) return {cancelled:true};
        if (target.system?.socialCombat?.active === true) await target.update({"system.socialCombat.reactionUsed":true});
    }
    const netSuccesses = safeCount(payload.attackSuccesses) - defenseSuccesses;
    const effectiveNet = Math.max(0, netSuccesses);
    let strain = selectedManeuver?.noStrain || effectiveNet <= 0
        ? 0
        : Math.max(0, effectiveNet + (Number(payload.maneuverStrainAdjustment ?? selectedManeuver?.strain) || 0));
    if (selectedManeuver?.backing) {
        const backing = Math.min(3, safeCount(payload.blackmailBacking));
        strain = effectiveNet > 0 ? effectiveNet + backing : 0;
    }
    const effects = [];
    if (selectedManeuver?.key === "press" && effectiveNet >= 3) {
        effects.push("would impose Pinned");
    }
    if (selectedManeuver?.key === "flatter" && effectiveNet >= 2) {
        effects.push("would impose Captivated");
    }
    if (selectedManeuver?.key === "bluff" && effectiveNet > 0) {
        effects.push("target acts on false information and takes −2 dice on their next defense");
    }
    if (selectedManeuver?.key === "bluff" && netSuccesses <= -2 && attacker) {
        effects.push("attacker would become Exposed");
    }
    if (selectedManeuver?.key === "demoralize" && effectiveNet > 0) {
        effects.push(`target's next defense would take −${effectiveNet} dice this round`);
    }
    const before = getComposureTrack(target);
    return {
        cancelled:false,
        defenseSuccesses,
        netSuccesses,
        strain,
        strainBefore:before.strain,
        strainAfter:before.strain,
        condition:effects.join(", "),
        defenseLabel:selected?.label ?? "No standard defense",
        targetCondition:getComposureTrack(target).condition
    };
}

export async function runSocialAttack(actor, {vectorKey, maneuverKey = "", target = null} = {}) {
    const targets = target ? [target] : Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
    if (targets.length !== 1) {
        ui.notifications.warn("Select exactly one target for a Social Attack.");
        return null;
    }
    const targetActor = targets[0];
    if (actor.system?.socialCombat?.active === true && actor.system.socialCombat.mainActionUsed === true) {
        ui.notifications.warn("Your Social Combat maneuver has already been used this round.");
        return null;
    }
    const selectedManeuver = maneuver(maneuverKey);
    let maneuverStrainAdjustment = Number(selectedManeuver?.strain) || 0;
    const effectiveVectorKey = selectedManeuver
        ? (selectedManeuver.key === "press" && vectorKey === "argument" ? "argument" : selectedManeuver.vector)
        : vectorKey;
    const attackVector = vector(effectiveVectorKey);
    const attackPools = selectedManeuver?.pools?.length ? selectedManeuver.pools : attackVector.pools;
    const poolTuple = attackPools[0];
    if (!poolTuple) return null;
    const [attributeKey, abilityKey] = poolTuple;
    const settings = actor.system?.socialCombat ?? {};
    const conditions = Object.fromEntries([...SOCIAL_CONDITION_KEYS].map(key => [key, conditionIsActive(actor, key)]));
    const audience = settings.audience ?? "neutral";
    const discredited = conditions.discredited === true;
    const pinnedBlocks = conditions.pinned === true && ["bluff", "changeSubject"].includes(maneuverKey);
    const composureIndex = getComposureTrack(actor).activeIndex;
    const yielded = composureIndex === 5;
    const brokenComposure = composureIndex === 4 && maneuverKey !== "changeSubject";
    const aggressiveManeuvers = new Set(["press", "demoralize", "bluff", "exposeContradiction", "blackmail", "veiledThreat", "appealDogma"]);
    const corneredBlocks = composureIndex === 3 && aggressiveManeuvers.has(maneuverKey);
    if (pinnedBlocks || yielded || brokenComposure || corneredBlocks || (conditions.captivated && settings.captivatedBy === targetActor.uuid && effectiveVectorKey === "coercion")) {
        ui.notifications.warn(pinnedBlocks ? "Pinned characters cannot Bluff or Change Subject." : yielded ? "Yielded characters have lost this confrontation." : brokenComposure ? "Broken characters can only defend, change subject, or leave." : corneredBlocks ? "Cornered characters cannot use aggressive maneuvers." : "Captivated characters cannot use Coercion against the person who captivated them.");
        return null;
    }
    if (selectedManeuver?.dogma) {
        const relation = await foundry.applications.api.DialogV2.input({
            window:{title:"Appeal to Dogma"},
            position:{width:430},
            rejectClose:false,
            content:`<div class="social-defense-dialog"><p>How does <strong>${escape(targetActor.name)}</strong> relate to this belief?</p><label>Target belief<select name="belief"><option value="other" selected>Another orthodoxy (normal strain)</option><option value="faithful">Faithful to this belief (+2 strain)</option><option value="unbeliever">Declared unbeliever (−2 strain)</option></select></label></div>`
        });
        if (!relation) return null;
        maneuverStrainAdjustment = relation.belief === "faithful" ? 2 : relation.belief === "unbeliever" ? -2 : 0;
    }
    const audienceModifier = audienceDice(audience, attackVector.key, discredited);
    const background = getSocialBackgroundModifiers(actor, effectiveVectorKey, maneuverKey);
    const difficulty = 6 + (selectedManeuver?.difficulty ?? 0) + (audience === "numerous" && effectiveVectorKey === "coercion" ? 1 : 0) - background.difficultyReduction;
    const situational = audienceModifier + background.dice;
    const result = await rollSocialPool(actor, {
        attributeKey,
        abilityKey,
        targetActor,
        difficulty:Math.max(3, Math.min(10, difficulty)),
        situational,
        label:`${selectedManeuver?.label ?? attackVector.label} vs. ${targetActor.name}`,
        rollContext:`socialAttack:${effectiveVectorKey}`,
        poolChoices:attackPools
    });
    if (!result) return null;
    if (result.automaticFailure) return result;
    if (actor.system?.socialCombat?.active === true) await actor.update({"system.socialCombat.mainActionUsed":true});
    const ownerResult = await requestTargetOwner(targetActor, "social-defense-request", {
        attackerUuid:actor.uuid,
        attackerName:actor.name,
        vectorKey:attackVector.key,
        maneuverKey:selectedManeuver?.key ?? "",
        maneuverStrainAdjustment,
        attackSuccesses:safeCount(result.successes),
        ...(selectedManeuver?.defenses ? {defensePools:selectedManeuver.defenses} : {}),
        ...(selectedManeuver?.backing ? {blackmailBacking:background.blackmailBacking} : {}),
        audience,
        ignoreAudienceDefense:selectedManeuver?.ignoreAudienceDefense === true,
        audienceLabel:({favorable:"Favorable", hostile:"Hostile", numerous:"Neutral, numerous", neutral:"Neutral"})[audience] ?? "Neutral"
    });
    if (!ownerResult || ownerResult.cancelled) return ownerResult;
    ownerResult.condition = selectedManeuver?.description ?? "";
    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor}),
        content:`<div class="social-combat-summary"><h3>${escape(selectedManeuver?.label ?? attackVector.label)}: ${escape(actor.name)} vs. ${escape(targetActor.name)}</h3><p>Attack ${safeCount(result.successes)} − defense ${safeCount(ownerResult.defenseSuccesses)} = ${Number(ownerResult.netSuccesses) || 0} net successes.</p><p>Suggested Composure strain: ${safeCount(ownerResult.strain)}. Current strain remains ${safeCount(ownerResult.strainBefore)} / ${safeCount(ownerResult.strainAfter)}; apply consequences manually. Target is currently ${escape(ownerResult.targetCondition ?? "Composed")}.</p>${ownerResult.condition ? `<p>${escape(ownerResult.condition)}</p>` : ""}</div>`
    });
    return ownerResult;
}
