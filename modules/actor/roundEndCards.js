import {getEffectiveBeyonderPowerVersion} from "../models/beyonderPower.js";
import {getMythicalFormLockedSpirituality} from "./mythicalCreatureForm.js";
import {getSpiritualityRegenerationPerRound} from "./spiritualityRecovery.js";
import {getActiveNewResourceTiedModifiers} from "./resourceModifiers.js";

const processedCombatRounds = new Map();

function safeRound(value) {
    return Math.max(0, Math.trunc(Number(value) || 0));
}

function escape(value) {
    return foundry.utils.escapeHTML(String(value ?? ""));
}

function getActorRoundReminders(actor) {
    const currentSequence = actor.system?.pathway?.sequence?.number;
    const reminders = [];

    for (const item of actor.items ?? []) {
        let content = "";
        if (item.type === "BeyonderPower") {
            content = getEffectiveBeyonderPowerVersion(item.system, currentSequence).endOfRoundCard;
        } else if (item.type === "Advantage") {
            content = item.system?.endOfRoundCard;
        }
        content = String(content ?? "").trim();
        if (!content) continue;
        reminders.push({itemName:item.name, content});
    }

    for (const {item, resource, tied, index} of getActiveNewResourceTiedModifiers(actor)) {
        if (tied.modifierType !== "endOfRoundCard") continue;
        const content = String(tied.endOfRoundCard ?? "").trim();
        if (!content) continue;
        reminders.push({itemName:item.name + " · " + resource.name + " · Tied " + (index + 1), content});
    }

    return reminders;
}

function renderRoundReminderCard(round, actorEntries, spiritualityEntries) {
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
    return `<div class="beyond-round-reminder-card"><h3>End of Round ${safeRound(round)}</h3>${actors}${spirituality}</div>`;
}

/** Post configured Power and Advantage reminders after each completed combat round. */
export function initializeRoundEndCardHook() {
    Hooks.on("combatTurnChange", async (combat, prior, current) => {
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
            for (const actor of actors.values()) {
                const reminders = getActorRoundReminders(actor);
                if (reminders.length) entries.push({actorName:actor.name, reminders});

                const regeneration = getSpiritualityRegenerationPerRound(actor);
                if (regeneration <= 0) continue;
                const maximum = Math.max(0, Math.trunc(Number(actor.system?.pathway?.spirituality?.max) || 0));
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
            if (entries.length || spiritualityEntries.length) {
                try {
                    await ChatMessage.create({
                        speaker:{alias:"End of Round Reminders"},
                        content:renderRoundReminderCard(completedRound, entries, spiritualityEntries)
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
