import {getEffectiveBeyonderPowerVersion} from "../models/beyonderPower.js";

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

    return reminders;
}

function renderRoundReminderCard(round, actorEntries) {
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
    return `<div class="beyond-round-reminder-card"><h3>End of Round ${safeRound(round)}</h3>${actors}</div>`;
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
            for (const actor of actors.values()) {
                const reminders = getActorRoundReminders(actor);
                if (reminders.length) entries.push({actorName:actor.name, reminders});
            }
            if (entries.length) {
                try {
                    await ChatMessage.create({
                        speaker:{alias:"End of Round Reminders"},
                        content:renderRoundReminderCard(completedRound, entries)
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
