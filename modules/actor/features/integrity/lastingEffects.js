import {getEffectiveConditionLevel, isConditionIgnored} from "../progression/progressionRules.js";
import {escapeHTML as escape, safeCount} from "../../../utils.js";
import {DAMAGE_TYPE_LABELS} from "../../../models/damageTypes.js";
import {registerCombatTurnChangeHandler} from "../combat/combatTurnDispatcher.js";
import {applyDamage} from "./damageApplication.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

const processedCombatRounds = new Map();
const LASTING_DAMAGE_FLAG = "lastingEffectDamage";
function renderLastingDamageCard(round, entries) {
    const rows = entries.map(entry => {
        const damage = Object.entries(entry.damage)
            .filter(([, levels]) => safeCount(levels) > 0)
            .map(([type, levels]) => `${safeCount(levels)} ${DAMAGE_TYPE_LABELS[type] ?? type}`)
            .join(", ");
        const status = entry.applied ? " · applied" : "";
        return `<li><strong>${escape(entry.actorName)}</strong><span>R${safeCount(entry.round)} | ${escape(damage)}${status}</span></li>`;
    }).join("");
    return `<div class="lasting-effects-round-summary"><h3>End of Round ${safeCount(round)}</h3><ul>${rows}</ul></div>`;
}

/** Prepare one combat-round tick of damage from active Lasting Effects. */
export function prepareLastingEffectRoundDamage(actor) {
    const effects = actor?.system?.conditions?.lastingEffects;
    if (!effects || !actor?.system?.health?.damage) return null;

    const bleeding = Math.max(0, Math.min(4, getEffectiveConditionLevel(actor, "lastingEffects.bleeding", effects.bleedingLevel)));
    const burningDamage = effects.burning === true && !isConditionIgnored(actor, "lastingEffects.burning") ? 2 : 0;
    const poisonedDamage = effects.poisoned === true && !isConditionIgnored(actor, "lastingEffects.poisoned") ? 1 : 0;
    const incoming = {
        aggravated:burningDamage && effects.burningMystical === true ? burningDamage : 0,
        lethal:bleeding + poisonedDamage + (burningDamage && effects.burningMystical !== true ? burningDamage : 0)
    };
    if (!incoming.aggravated && !incoming.lethal) return null;
    return incoming;
}

/** Post a compact damage summary when combat advances into a new round. */
export function initializeLastingEffectCombatHook() {
    Hooks.on("renderChatMessageHTML", (message, html) => {
        const oldData = message.getFlag("Beyond", LASTING_DAMAGE_FLAG);
        const oldSummary = html.querySelector(".lasting-effects-round-summary");
        if (!oldData?.entries?.length || !oldSummary) return;
        oldSummary.outerHTML = renderLastingDamageCard(oldData.round, oldData.entries);
    });

    registerCombatTurnChangeHandler("lasting-effects-round-card", async (combat, prior, current) => {
        if (!game.user.isGM) return;

        const activeGM = game.users.activeGM ?? Array.from(game.users ?? []).find(user => user.active && user.isGM);
        if (activeGM && activeGM.id !== game.user.id) return;

        const round = Math.max(0, Math.trunc(Number(current?.round ?? combat.round) || 0));
        const priorRound = Math.max(0, Math.trunc(Number(prior?.round ?? Math.max(0, round - 1)) || 0));
        if (round <= priorRound) return;
        const combatKey = String(combat.uuid ?? combat.id ?? "");
        if (!combatKey) return;
        const lastProcessedRound = processedCombatRounds.get(combatKey);
        if (lastProcessedRound !== undefined && round <= lastProcessedRound) return;
        processedCombatRounds.set(combatKey, round);

        const actors = new Map();
        for (const combatant of combat.combatants ?? []) {
            const actor = combatant.actor;
            if (actor?.system?.conditions?.lastingEffects) actors.set(actor.uuid, actor);
        }

        const entries = [];
        const firstRoundToProcess = Math.max(
            2,
            priorRound + 1,
            lastProcessedRound === undefined ? 0 : lastProcessedRound + 1
        );
        for (let tickRound = firstRoundToProcess; tickRound <= round; tickRound++) {
            for (const actor of actors.values()) {
                const damage = prepareLastingEffectRoundDamage(actor);
                if (!damage) continue;
                const entry = {actorName:actor.name, round:tickRound, damage, applied:false};
                if (getWorldSetting("automaticLastingDamage")) {
                    for (const [type, levels] of Object.entries(damage)) {
                        if (safeCount(levels) > 0) {
                            await applyDamage(actor, levels, type, "Lasting Effect", {forceApply:true});
                        }
                    }
                    entry.applied = true;
                }
                entries.push(entry);
            }
        }

        if (entries.length) {
            await ChatMessage.create({
                speaker:{alias:"Lasting Effects"},
                content:renderLastingDamageCard(round, entries)
            });
        }
    });

    Hooks.on("deleteCombat", combat => {
        processedCombatRounds.delete(String(combat.uuid ?? combat.id ?? ""));
    });
}
