import {evaluateSuccesses} from "../../../rolls/rollMath.js";
import {getWorldSetting} from "../../../settings/worldSettings.js";

export const DIVINATION_PENDING_FLAG = "divinationResolution";

export const DIVINATION_METHODS = Object.freeze([
    {value:"medium", label:"Divination Medium", poolLabel:"Wisdom + Occult"},
    {value:"dream", label:"Dream Divination", poolLabel:"Wisdom + Mysticism"}
]);

export const DIVINATION_QUESTIONS = Object.freeze([
    {
        value:"touched",
        label:"An object, place, or person touched in the last 24 hours",
        shortLabel:"Touched in the last 24 hours",
        difficulty:4,
        medium:"None, by the Law of Contagion"
    },
    {
        value:"personalTrace",
        label:"A person whose hair, blood, personal object, or portrait you have",
        shortLabel:"Hair, blood, personal object, or portrait",
        difficulty:6,
        medium:"The medium in hand"
    },
    {
        value:"trueName",
        label:"A person of whom you have only the true name",
        shortLabel:"True name only",
        difficulty:6,
        medium:"The true name, spoken aloud"
    },
    {
        value:"codeName",
        label:"A person of whom you have only the code name or a description",
        shortLabel:"Code name or description only",
        difficulty:8,
        medium:"None; the answer comes out vague by nature"
    },
    {
        value:"futureEvent",
        label:"A future event, within one week of fiction",
        shortLabel:"Future event within one week",
        difficulty:8,
        medium:"None"
    },
    {
        value:"distantOrProtected",
        label:"A Sequence 4 or higher Beyonder, Grade 1 or 0 Sealed Artifact, or an event more than a month away",
        shortLabel:"Sequence 4+, Grade 1/0 Artifact, or event over a month away",
        difficulty:10,
        medium:"None; consult the Blocking and Counterstrike table"
    }
]);

export function getDivinationSuccessDescription(successes) {
    const count = Math.trunc(Number(successes) || 0);
    if (count <= 0) return "No answer. You cannot tell whether there was no answer or the divination failed; that doubt is part of the game.";
    if (count === 1) return "A single isolated image, without context.";
    if (count === 2) return "An image and a word.";
    if (count === 3) return "A two-line couplet, in symbolic language.";
    if (count === 4) return "The couplet and a direction, a distance, or a time frame.";
    return "A direct sentence, still without proper names.";
}

export function getDivinationPageContext(actor, editable = true) {
    const stored = actor?.system?.mysticism?.divination ?? {};
    const method = DIVINATION_METHODS.some(option => option.value === stored.method) ? stored.method : "medium";
    const question = DIVINATION_QUESTIONS.find(option => option.value === stored.question) ?? DIVINATION_QUESTIONS[0];
    const lawOfSimilarity = stored.lawOfSimilarity === true;
    const baseDifficulty = Math.max(3, question.difficulty - (lawOfSimilarity ? 1 : 0));

    return {
        editable,
        method,
        methodOptions:DIVINATION_METHODS.map(option => ({...option, selected:option.value === method})),
        methodDetails:(DIVINATION_METHODS.find(option => option.value === method) ?? DIVINATION_METHODS[0]).poolLabel,
        question:question.value,
        questionOptions:DIVINATION_QUESTIONS.map(option => ({...option, selected:option.value === question.value})),
        questionDetails:`Difficulty ${baseDifficulty} · Medium: ${question.medium}`,
        lawOfSimilarity,
        baseDifficulty,
        resultAvailable:stored.resultAvailable === true,
        resultSuccesses:Math.trunc(Number(stored.resultSuccesses) || 0),
        resultDescription:String(stored.resultDescription ?? ""),
        resultQuestion:String(stored.resultQuestion ?? ""),
        resultMethod:String(stored.resultMethod ?? ""),
        historyCount:Array.from(stored.history ?? []).length,
        resultTimestamp:Number.isFinite(Number(stored.resultTimestamp)) && Number(stored.resultTimestamp) > 0
            ? new Date(Number(stored.resultTimestamp)).toLocaleString()
            : ""
    };
}

function escapeHTML(value) {
    return foundry.utils.escapeHTML(String(value ?? ""));
}

function getStoredDiceTerms(roll) {
    return Array.from(roll?.dice ?? []).map(term => ({
        results:Array.from(term?.results ?? []).map(result => ({
            result:Number(result?.result) || 0,
            active:result?.active !== false,
            discarded:result?.discarded === true
        }))
    }));
}

export async function createDivinationGMRequest(actor, {method, question, baseDifficulty, rollResult}) {
    const gms = Array.from(game.users ?? []).filter(user => user.isGM).map(user => user.id);
    if (!rollResult?.roll || !Array.isArray(rollResult.roll.dice)) throw new Error("The divination roll did not return usable dice results.");

    const selectedMethod = DIVINATION_METHODS.find(option => option.value === method) ?? DIVINATION_METHODS[0];
    const selectedQuestion = DIVINATION_QUESTIONS.find(option => option.value === question) ?? DIVINATION_QUESTIONS[0];
    const diceTerms = getStoredDiceTerms(rollResult.roll);
    const mythicExplodingTermIndex = Number(rollResult.mythicExplodingDice) > 0
        ? (Number(rollResult.pool) - Number(rollResult.mythicExplodingDice) > 0 ? 1 : 0)
        : null;
    const baseResult = evaluateSuccesses({dice:diceTerms}, baseDifficulty, {mythicExplodingTermIndex});
    const automaticSuccesses = Math.trunc(Number(rollResult.successes) || 0) - baseResult.successes;
    if (!getWorldSetting("antiDivination")) {
        const successes = Math.max(0, baseResult.successes + automaticSuccesses);
        const timestamp = Date.now();
        const description = getDivinationSuccessDescription(successes);
        const history = Array.from(actor.system.mysticism?.divination?.history ?? []).map(entry => ({
            id:String(entry.id ?? ""),
            method:String(entry.method ?? ""),
            question:String(entry.question ?? ""),
            successes:Math.trunc(Number(entry.successes) || 0),
            description:String(entry.description ?? ""),
            timestamp:Math.max(0, Math.trunc(Number(entry.timestamp) || 0))
        }));
        history.push({id:foundry.utils.randomID(), method:selectedMethod.label, question:selectedQuestion.label, successes, description, timestamp});
        await actor.update({
            "system.mysticism.divination.resultAvailable":true,
            "system.mysticism.divination.resultSuccesses":successes,
            "system.mysticism.divination.resultDescription":description,
            "system.mysticism.divination.resultQuestion":selectedQuestion.label,
            "system.mysticism.divination.resultMethod":selectedMethod.label,
            "system.mysticism.divination.resultTimestamp":timestamp,
            "system.mysticism.divination.history":history
        });
        return ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor}),
            content:`<section class="beyond-divination-result-card"><h3>Divination resolved</h3><p>${escapeHTML(selectedMethod.label)} · ${escapeHTML(selectedQuestion.label)}</p><p>${successes} success${successes === 1 ? "" : "es"}: ${escapeHTML(description)}</p></section>`
        });
    }
    if (!gms.length) throw new Error("No GM account is available to resolve the hidden anti-divination adjustment.");
    const request = {
        id:foundry.utils.randomID(),
        actorUuid:actor.uuid,
        actorName:String(actor.name ?? "Character"),
        method:selectedMethod.value,
        methodLabel:selectedMethod.label,
        question:selectedQuestion.value,
        questionLabel:selectedQuestion.label,
        baseDifficulty,
        diceTerms,
        mythicExplodingTermIndex,
        automaticSuccesses,
        createdBy:game.user.id,
        createdAt:Date.now(),
        resolved:false
    };

    const content = `
        <section class="beyond-divination-gm-prompt">
            <h3>Resolve Divination</h3>
            <p><strong>${escapeHTML(request.actorName)}</strong> asked about: ${escapeHTML(request.questionLabel)}</p>
            <p>${escapeHTML(request.methodLabel)} · Base difficulty ${baseDifficulty}</p>
            <label>Anti-divination adjustment
                <select data-divination-adjustment>
                    <option value="0">No increase</option>
                    <option value="1">+1 difficulty</option>
                    <option value="2">+2 difficulty</option>
                    <option value="3">+3 difficulty</option>
                    <option value="forceFailure">Force failure</option>
                </select>
            </label>
            <p class="notes">Use Table 6.26; its direct failure, detection, and other protection results remain available for Narrator adjudication.</p>
            <button type="button" data-resolve-divination>Apply and reveal result</button>
        </section>
    `;

    return ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor}),
        whisper:gms,
        blind:true,
        content,
        flags:{Beyond:{[DIVINATION_PENDING_FLAG]:request}}
    });
}

async function resolveDivinationMessage(message, html) {
    if (!game.user.isGM) return;
    const request = message.getFlag("Beyond", DIVINATION_PENDING_FLAG);
    if (!request || request.resolved) return;
    const button = html.querySelector("[data-resolve-divination]");
    const select = html.querySelector("[data-divination-adjustment]");
    if (!button || !select) return;

    button.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        if (button.disabled) return;
        button.disabled = true;

        try {
            const latestRequest = message.getFlag("Beyond", DIVINATION_PENDING_FLAG);
            if (!latestRequest || latestRequest.resolved) {
                button.textContent = "Already resolved";
                return;
            }
            const forceFailure = select.value === "forceFailure";
            const adjustment = forceFailure ? 0 : Math.max(0, Math.min(3, Math.trunc(Number(select.value) || 0)));
            const finalDifficulty = Math.min(10, Math.max(3, Number(latestRequest.baseDifficulty) + adjustment));
            const rolled = evaluateSuccesses(
                {dice:Array.isArray(latestRequest.diceTerms) ? latestRequest.diceTerms : []},
                finalDifficulty,
                {mythicExplodingTermIndex:Number.isInteger(latestRequest.mythicExplodingTermIndex) ? latestRequest.mythicExplodingTermIndex : null}
            );
            const successes = forceFailure ? 0 : rolled.successes + Math.trunc(Number(latestRequest.automaticSuccesses) || 0);
            const actor = await fromUuid(latestRequest.actorUuid);
            if (!actor) throw new Error("The character for this divination could not be found.");
            if (!game.user.isGM && !actor.isOwner) throw new Error("GM permission is required to resolve the divination.");

            const methodLabel = String(latestRequest.methodLabel || "Divination");
            const questionLabel = String(latestRequest.questionLabel || "Divination question");
            const timestamp = Date.now();
            const description = getDivinationSuccessDescription(successes);
            const history = Array.from(actor.system.mysticism?.divination?.history ?? []).map(entry => ({
                id:String(entry.id ?? ""),
                method:String(entry.method ?? ""),
                question:String(entry.question ?? ""),
                successes:Math.trunc(Number(entry.successes) || 0),
                description:String(entry.description ?? ""),
                timestamp:Math.max(0, Math.trunc(Number(entry.timestamp) || 0))
            }));
            history.push({
                id:foundry.utils.randomID(),
                method:methodLabel,
                question:questionLabel,
                successes,
                description,
                timestamp
            });
            const patch = {
                "system.mysticism.divination.resultAvailable":true,
                "system.mysticism.divination.resultSuccesses":successes,
                "system.mysticism.divination.resultDescription":description,
                "system.mysticism.divination.resultQuestion":questionLabel,
                "system.mysticism.divination.resultMethod":methodLabel,
                "system.mysticism.divination.resultTimestamp":timestamp,
                "system.mysticism.divination.history":history
            };
            await actor.update(patch);
            await message.update({
                content:`<section class="beyond-divination-gm-prompt"><h3>Divination resolved</h3><p>${escapeHTML(actor.name)} · ${escapeHTML(questionLabel)}</p><p>${forceFailure ? "The Narrator forced a failure." : `Adjustment applied: +${adjustment} difficulty. Final difficulty: ${finalDifficulty}.`}</p><p>${successes} success${successes === 1 ? "" : "es"}: ${escapeHTML(getDivinationSuccessDescription(successes))}</p></section>`,
                [`flags.Beyond.${DIVINATION_PENDING_FLAG}`]:{...latestRequest, resolved:true, resolvedAt:Date.now(), resolvedBy:game.user.id}
            });
            if (getWorldSetting("revealAntiDivination")) {
                await ChatMessage.create({
                    speaker:{alias:"Divination Resolution"},
                    content:`<section class="beyond-divination-result-card"><h3>Anti-divination adjustment</h3><p>${escapeHTML(actor.name)} · ${escapeHTML(questionLabel)}</p><p>${forceFailure ? "The Narrator forced a failure." : `+${adjustment} difficulty (final difficulty ${finalDifficulty}).`}</p></section>`
                });
            }
            ui.notifications.info(`Divination result saved to ${actor.name}'s sheet.`);
        } catch (error) {
            console.error("Beyond | Could not resolve divination", error);
            ui.notifications.error(error.message || "Could not resolve this divination.");
            button.disabled = false;
        }
    }, {once:true});
}

export function initializeDivinationChatActions() {
    Hooks.on("renderChatMessageHTML", (message, html) => {
        if (!message.getFlag("Beyond", DIVINATION_PENDING_FLAG)) return;
        void resolveDivinationMessage(message, html);
    });
}
