import {rollD10Pool} from "../rolls/roll.js";
import {requestTargetOwner} from "./targetOwnerRequests.js";
import {getEffectiveDeterminationMax, getIntegrityPenalty, isConditionIgnored} from "./progressionRules.js";
import {getComposureTrack} from "./socialCombatRules.js";
import {BEYONDER_POWER_ABILITY_OPTIONS, BEYONDER_POWER_ATTRIBUTE_OPTIONS} from "../models/beyonderPower.js";
import {escapeHTML as escape, safeCount} from "../utils.js";

const ATTRIBUTE_LABELS = Object.fromEntries(BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => [option.value, option.label]));
const ABILITY_LABELS = Object.fromEntries(BEYONDER_POWER_ABILITY_OPTIONS.map(option => [option.value, option.label]));

export const SOCIAL_ATTACK_VECTORS = [
    {key:"coercion", label:"Coercion / Threat", description:"Manipulation or Presence + Intimidation. Standard defense: Appearance + Etiquette or Perception + Investigation.", pools:[["manipulation","talents.Intimidation"],["presence","talents.Intimidation"]], defenses:[["appearance","skills.Etiquette"],["perception","knowledges.Investigation"]]},
    {key:"deception", label:"Deception / Bluff", description:"Manipulation + Subterfuge or Performance. Standard defense: Appearance + Etiquette or Wisdom + Empathy.", pools:[["manipulation","talents.Subterfuge"],["manipulation","skills.Performance"]], defenses:[["appearance","skills.Etiquette"],["wisdom","talents.Empathy"]]},
    {key:"seduction", label:"Seduction / Charm", description:"Appearance or Manipulation + Subterfuge. Standard defense: maximum Determination.", pools:[["appearance","talents.Subterfuge"],["manipulation","talents.Subterfuge"]], defenses:[{kind:"determination"}]},
    {key:"argument", label:"Argument / Logic", description:"Presence or Intelligence + Subterfuge. Standard defense: Appearance + Etiquette or Wisdom + Academics.", pools:[["presence","talents.Subterfuge"],["intelligence","talents.Subterfuge"]], defenses:[["appearance","skills.Etiquette"],["wisdom","knowledges.Academics"]]},
    {key:"authority", label:"Authority / Command", description:"Presence + Leadership. Standard defense: maximum Determination or Wisdom + Empathy.", pools:[["presence","talents.Leadership"]], defenses:[{kind:"determination"},["wisdom","talents.Empathy"]]},
    {key:"protocol", label:"Protocol / Humiliation", description:"Appearance + Etiquette. Standard defense: Appearance + Etiquette.", pools:[["appearance","skills.Etiquette"]], defenses:[["appearance","skills.Etiquette"]]},
    {key:"exposeContradiction", label:"Exposing Contradiction", description:"Intelligence + Investigation or Law. Requires concrete information acquired earlier. The book lists no standard defense.", pools:[["intelligence","knowledges.Investigation"],["intelligence","knowledges.Law"]], defenses:[]},
    {key:"dogma", label:"Appeal to Dogma / Faith", description:"Presence + Mysticism or Academics. Requires Mysticism or Academics 1. The book lists no standard defense.", pools:[["presence","knowledges.Mysticism"],["presence","knowledges.Academics"]], defenses:[]},
    {key:"provocation", label:"Provocation / Insult", description:"Manipulation + Expression. The book lists no standard defense.", pools:[["manipulation","talents.Expression"]], defenses:[]}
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

const SOCIAL_CONDITION_KEYS = new Set(SOCIAL_CONDITION_OPTIONS.map(option => option.key));

function conditionIsActive(actor, key) {
    return SOCIAL_CONDITION_KEYS.has(key) && actor?.system?.conditions?.social?.[key] === true && !isConditionIgnored(actor, `social.${key}`);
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
function vector(key) { return SOCIAL_ATTACK_VECTORS.find(entry => entry.key === key) ?? SOCIAL_ATTACK_VECTORS[0]; }
function maneuver(key) { return SOCIAL_MANEUVER_OPTIONS.find(entry => entry.key === key) ?? null; }
function poolOption(actor, attributeKey, abilityKey) {
    const attribute = attr(actor, attributeKey);
    const skill = ability(actor, abilityKey);
    if (!attribute || !skill) return null;
    const untrainedPenalty = abilityKey.startsWith("skills.") && safeCount(skill.value) === 0 ? -1 : 0;
    const sheetBonus = (Number(skill.bonus) || 0) + untrainedPenalty + (BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(entry => entry.value === attributeKey)?.category === "physical" ? getIntegrityPenalty(actor) : 0);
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
    if (result) await actor.update({"system.socialCombat.initiativeSuccesses":safeCount(result.successes)});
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
    const pendingPenalty = Math.max(0, safeCount(actor.system?.socialCombat?.nextDefensePenalty));
    const situational = (ignoreAudience ? 0 : audienceDice(audience, vectorKey, conditionIsActive(actor, "discredited"))) - pendingPenalty;
    const result = await rollSocialPool(actor, {
        ...(def ?? {basePool:getEffectiveDeterminationMax(actor)}),
        difficulty:6,
        situational,
        label:`Social Defense vs. ${attacker?.name ?? "Social Attack"}`,
        rollContext:`socialDefense:${vectorKey}`,
        targetActor:attacker
    });
    if (pendingPenalty > 0) await actor.update({"system.socialCombat.nextDefensePenalty":0});
    return result ? safeCount(result.successes) : null;
}

async function applySocialCondition(actor, conditionKey, active, sourceUuid = "") {
    const update = {[`system.conditions.social.${conditionKey}`]:active};
    if (conditionKey === "captivated") update["system.socialCombat.captivatedBy"] = active ? sourceUuid : "";
    await actor.update(update);
}

/** Resolve the target-owned defense prompt and apply composure strain on that owner’s client. */
export async function handleSocialTargetRequest(target, requestType, payload = {}) {
    if (requestType !== "social-defense-request") return {cancelled:true};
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
    const before = getComposureTrack(target);
    const nextStrain = Math.min(before.maximum, before.strain + strain);
    if (strain > 0) await target.update({"system.socialCombat.strain":nextStrain});

    const effects = [];
    if (selectedManeuver?.key === "press" && effectiveNet >= 3) {
        await applySocialCondition(target, "pinned", true);
        effects.push("Pinned");
    }
    if (selectedManeuver?.key === "flatter" && effectiveNet >= 2) {
        await applySocialCondition(target, "captivated", true, attacker?.uuid ?? "");
        effects.push("Captivated");
    }
    if (selectedManeuver?.key === "bluff" && effectiveNet > 0) {
        const pending = Math.max(0, safeCount(target.system?.socialCombat?.nextDefensePenalty));
        await target.update({"system.socialCombat.nextDefensePenalty":Math.min(100, pending + 2)});
        effects.push("Bluff succeeds: target acts on false information and takes −2 dice on their next defense");
    }
    if (selectedManeuver?.key === "bluff" && netSuccesses <= -2 && attacker) {
        // The attacking client applies Exposed to its own actor after this response.
        effects.push("Attacker becomes Exposed");
    }
    if (selectedManeuver?.key === "demoralize" && effectiveNet > 0) {
        const pending = Math.max(0, safeCount(target.system?.socialCombat?.nextDefensePenalty));
        await target.update({"system.socialCombat.nextDefensePenalty":Math.min(100, pending + effectiveNet)});
    }
    return {
        cancelled:false,
        defenseSuccesses,
        netSuccesses,
        strain,
        strainBefore:before.strain,
        strainAfter:nextStrain,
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
    const storedFlatterReduction = settings.nextAttackTargetUuid === targetActor.uuid
        ? Math.max(0, Math.min(3, safeCount(settings.nextAttackDifficultyReduction)))
        : 0;
    const difficulty = 6 + (selectedManeuver?.difficulty ?? 0) + (audience === "numerous" && effectiveVectorKey === "coercion" ? 1 : 0) - storedFlatterReduction;
    const situational = audienceModifier;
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
    if (storedFlatterReduction > 0) {
        await actor.update({"system.socialCombat.nextAttackTargetUuid":"", "system.socialCombat.nextAttackDifficultyReduction":0});
    }
    const ownerResult = await requestTargetOwner(targetActor, "social-defense-request", {
        attackerUuid:actor.uuid,
        attackerName:actor.name,
        vectorKey:attackVector.key,
        maneuverKey:selectedManeuver?.key ?? "",
        maneuverStrainAdjustment,
        attackSuccesses:safeCount(result.successes),
        ...(selectedManeuver?.defenses ? {defensePools:selectedManeuver.defenses} : {}),
        ...(selectedManeuver?.backing ? {blackmailBacking:Math.min(3, backgroundRating(actor.system?.backgrounds?.contacts) + backgroundRating(actor.system?.backgrounds?.influence))} : {}),
        audience,
        ignoreAudienceDefense:selectedManeuver?.ignoreAudienceDefense === true,
        audienceLabel:({favorable:"Favorable", hostile:"Hostile", numerous:"Neutral, numerous", neutral:"Neutral"})[audience] ?? "Neutral"
    });
    if (!ownerResult || ownerResult.cancelled) return ownerResult;
    if (selectedManeuver?.key === "bluff" && ownerResult.netSuccesses <= -2) await applySocialCondition(actor, "exposed", true);
    if (selectedManeuver?.key === "changeSubject" && ownerResult.netSuccesses > 0) {
        const recover = Math.min(3, safeCount(ownerResult.netSuccesses), getComposureTrack(actor).strain);
        if (recover) await actor.update({"system.socialCombat.strain":getComposureTrack(actor).strain - recover});
    }
    if (selectedManeuver?.key === "flatter" && ownerResult.netSuccesses >= 2) {
        await actor.update({"system.socialCombat.nextAttackTargetUuid":targetActor.uuid, "system.socialCombat.nextAttackDifficultyReduction":1});
    }
    if (selectedManeuver?.key === "readIntentions" && ownerResult.netSuccesses > 0) {
        ownerResult.condition = "Read Intentions succeeds: the target’s declared vector is revealed; gain +1 die on defenses against them until next round ends.";
    }
    if (selectedManeuver?.key === "ally" && ownerResult.netSuccesses > 0) {
        ownerResult.condition = "Ally succeeds: the chosen ally gets +2 dice on an attack next round.";
    }
    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor}),
        content:`<div class="social-combat-summary"><h3>${escape(selectedManeuver?.label ?? attackVector.label)}: ${escape(actor.name)} vs. ${escape(targetActor.name)}</h3><p>Attack ${safeCount(result.successes)} − defense ${safeCount(ownerResult.defenseSuccesses)} = ${Number(ownerResult.netSuccesses) || 0} net successes.</p><p>Composure strain applied: ${safeCount(ownerResult.strain)} (${safeCount(ownerResult.strainBefore)} → ${safeCount(ownerResult.strainAfter)}); target is ${escape(ownerResult.targetCondition ?? "Composed")}.</p>${ownerResult.condition ? `<p>${escape(ownerResult.condition)}</p>` : ""}</div>`
    });
    return ownerResult;
}
