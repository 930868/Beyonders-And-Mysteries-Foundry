import {getEffectiveBeyonderPowerVersion} from "../../../models/beyonderPower.js";
import {getSealedArtifactModifierSources} from "../../../models/advantage.js";
import {
    advanceMythicalFormRound,
    getMythicalCreatureForm,
    getMythicalFormLockedSpirituality
} from "../mysticism/mythicalCreatureForm.js";
import {getSpiritualityRegenerationPerRound} from "../progression/spiritualityRecovery.js";
import {getSpiritualityMaximum} from "../progression/progressionRules.js";
import {getActiveTiedModifiers} from "../rolls/resourceModifiers.js";
import {EFFECT_MAKER_ACTIVE_FLAG} from "../powers/effectMaker.js";
import {escapeHTML as escape, safeCount as safeRound} from "../../../utils.js";
import {registerCombatTurnChangeHandler} from "./combatTurnDispatcher.js";

const processedCombatRounds = new Map();

function getActorRoundReminders(actor) {
    const currentSequence = actor.system?.pathway?.sequence?.number;
    const reminders = [];

    for (const item of actor.items ?? []) {
        let content = "";
        if (item.type === "BeyonderPower") {
            content = getEffectiveBeyonderPowerVersion(item.system, currentSequence).endOfRoundCard;
        } else if (item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement") {
            content = item.system?.endOfRoundCard;
        }
        content = String(content ?? "").trim();
        if (!content) continue;
        reminders.push({itemName:item.name, content});
    }

    for (const source of getSealedArtifactModifierSources(actor.items)) {
        const content = String(source.system?.endOfRoundCard ?? "").trim();
        if (content) reminders.push({itemName:source.name, content});
    }

    for (const entry of getActiveTiedModifiers(actor)) {
        const {item, resource, tied, index} = entry;
        if (tied.modifierType !== "endOfRoundCard") continue;
        const content = String(tied.endOfRoundCard ?? "").trim();
        if (!content) continue;
        reminders.push({itemName:String(entry.sourceName ?? item.name) + " · " + resource.name + " · Tied " + (index + 1), content});
    }

    return reminders;
}

function getActorEffectDurationReminders(actor) {
    return Array.from(actor?.getFlag?.("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? [])
        .filter(effect => effect && effect.persistent === true && Math.max(0, safeRound(effect.duration)) > 0)
        .map(effect => ({
            name:String(effect.name ?? "Unnamed Beyonder Effect"),
            duration:String(effect.durationLabel ?? "Ongoing")
        }));
}

function renderEffectDurationSection(title, entries) {
    if (!entries.length) return "";
    return `<section class="beyond-round-effect-durations"><h4>${escape(title)}</h4><ul>${entries.map(entry => `
        <li><strong>${escape(entry.actorName)}</strong><span>${escape(entry.name)} · ${escape(entry.duration)}</span></li>
    `).join("")}</ul><small>Check each listed duration with the table and remove effects when they end.</small></section>`;
}

function renderRoundReminderCard(round, actorEntries, spiritualityEntries, effectEntries) {
    const actors = actorEntries.map(entry => `
        <section class="beyond-round-reminder-actor">
            <h4>${escape(entry.actorName)}</h4>
            <ul>${entry.reminders.map(reminder => `
                <li>
                    <strong>${escape(reminder.itemName)}</strong>
                    <p>${escape(reminder.content)}</p>
                </li>
            `).join("")}</ul>
        </section>
    `).join("");
    const spirituality = spiritualityEntries.length ? `
        <section class="beyond-round-spirituality">
            <h4>Spirituality Regeneration</h4>
            <ul>${spiritualityEntries.map(entry => `
                <li><strong>${escape(entry.actorName)}</strong><span>+${entry.amount} (${entry.total} / ${entry.maximum})</span></li>
            `).join("")}</ul>
        </section>
    ` : "";
    return `<div class="beyond-round-reminder-card"><h3>End of Round ${safeRound(round)}</h3>${actors}${spirituality}${renderEffectDurationSection("Effect Durations", effectEntries)}</div>`;
}

/** Post a scene-boundary reminder for Effect Maker durations on one Actor. */
export async function postEffectDurationSceneReminder(actor) {
    const effects = getActorEffectDurationReminders(actor);
    if (!effects.length) return false;
    const entries = effects.map(effect => ({actorName:actor.name, ...effect}));
    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor}),
        content:`<div class="beyond-round-reminder-card"><h3>Scene End · Effect Durations</h3>${renderEffectDurationSection("Review Active Effects", entries)}</div>`
    });
    return true;
}

/** Post configured Power and Advantage reminders after each completed combat round. */
export function initializeRoundEndCardHook() {
    registerCombatTurnChangeHandler("round-end-reminders", async (combat, prior, current) => {
        if (!game.user.isGM) return;
        const activeGM = game.users.activeGM ?? Array.from(game.users ?? []).find(user => user.active && user.isGM);
        if (activeGM && activeGM.id !== game.user.id) return;

        const currentRound = safeRound(current?.round ?? combat.round);
        const priorRound = safeRound(prior?.round ?? Math.max(0, currentRound - 1));
        if (currentRound <= priorRound || priorRound < 1) return;

        const combatKey = String(combat.uuid ?? combat.id ?? "");
        if (!combatKey) return;
        const lastProcessedRound = processedCombatRounds.get(combatKey);
        const firstRoundToProcess = Math.max(priorRound, (lastProcessedRound ?? 0) + 1);
        if (firstRoundToProcess >= currentRound) return;
        // Reserve these rounds before awaiting chat creation so a duplicate hook
        // event cannot post the same reminder card twice.
        processedCombatRounds.set(combatKey, currentRound - 1);

        const actors = new Map();
        for (const combatant of combat.combatants ?? []) {
            const actor = combatant.actor;
            if (actor?.uuid) actors.set(actor.uuid, actor);
        }

        for (let completedRound = firstRoundToProcess; completedRound < currentRound; completedRound++) {
            const entries = [];
            const spiritualityEntries = [];
            const effectEntries = [];
            for (const actor of actors.values()) {
                if (getMythicalCreatureForm(actor)) {
                    try {
                        await advanceMythicalFormRound(actor, completedRound);
                    } catch (error) {
                        console.error(`Beyond | Could not advance Mythical Form for ${actor.name} after round ${completedRound}`, error);
                    }
                }
                const reminders = getActorRoundReminders(actor);
                if (reminders.length) entries.push({actorName:actor.name, reminders});
                effectEntries.push(...getActorEffectDurationReminders(actor).map(effect => ({actorName:actor.name, ...effect})));

                const regeneration = getSpiritualityRegenerationPerRound(actor);
                if (regeneration <= 0) continue;
                const maximum = getSpiritualityMaximum(actor);
                const locked = getMythicalFormLockedSpirituality(actor);
                const availableMaximum = Math.max(0, maximum - locked);
                const current = Math.min(
                    availableMaximum,
                    Math.max(0, Math.trunc(Number(actor.system?.pathway?.spirituality?.value) || 0))
                );
                const amount = Math.min(regeneration, availableMaximum - current);
                if (amount <= 0) continue;

                try {
                    const total = current + amount;
                    await actor.update({"system.pathway.spirituality.value":total});
                    spiritualityEntries.push({actorName:actor.name, amount, total, maximum:availableMaximum});
                } catch (error) {
                    console.error(`Beyond | Could not regenerate Spirituality for ${actor.name} after round ${completedRound}`, error);
                }
            }
            if (entries.length || spiritualityEntries.length || effectEntries.length) {
                try {
                    await ChatMessage.create({
                        speaker:{alias:"End of Round Reminders"},
                        content:renderRoundReminderCard(completedRound, entries, spiritualityEntries, effectEntries)
                    });
                } catch (error) {
                    console.error(`Beyond | Could not create End of Round Card for round ${completedRound}`, error);
                }
            }
        }
    });

    Hooks.on("deleteCombat", combat => {
        processedCombatRounds.delete(String(combat.uuid ?? combat.id ?? ""));
    });
}
