import {BEYONDER_POWER_BASE_POOL_TYPES} from "./beyonderPower.js";

export const SEALED_ARTIFACT_GRADE_OPTIONS = Object.freeze([
    {value:3, label:"Grade 3"},
    {value:2, label:"Grade 2"},
    {value:1, label:"Grade 1"},
    {value:0, label:"Grade 0"}
]);

export const SEALED_ARTIFACT_EFFECT_TIER_OPTIONS = Object.freeze([
    {value:"9-7", label:"Sequences 9–7"},
    {value:"6-5", label:"Sequences 6–5"},
    {value:"4-2", label:"Sequences 4–2"},
    {value:"1-0", label:"Sequences 1–0"}
]);

export const SEALED_ARTIFACT_ACTIVE_POOL_TYPES = Object.freeze({
    ...BEYONDER_POWER_BASE_POOL_TYPES,
    custom:"Custom"
});

export const SEALED_ARTIFACT_FLAW_OPTIONS = Object.freeze([
    {value:"hunger", label:"Hunger"},
    {value:"whispers", label:"Whispers"},
    {value:"mark", label:"Mark"},
    {value:"lure", label:"Lure"},
    {value:"habit", label:"Habit"},
    {value:"chill", label:"Chill"},
    {value:"leak", label:"Leak"},
    {value:"attachment", label:"Attachment"},
    {value:"narratorsChoice", label:"Narrator’s Choice"}
]);

const LOW_GRADE_FLAWS = Object.freeze({
    hunger:"Each use costs 1 extra point of Spirituality.",
    whispers:"The artifact speaks inside the bearer’s head: −1 die on concentration and Perception rolls while carrying it.",
    mark:"While the artifact acts, a sign appears on the bearer for the scene; −2 dice on Stealth and disguise.",
    lure:"Each use draws lesser spirits and creatures of the source Pathway; the Narrator may put one in the scene.",
    habit:"The bearer gains a quirk of the source Beyonder. Going against it in a scene requires a maximum Determination roll at difficulty 6.",
    chill:"At the end of each scene of use, the bearer gains 1 level of Exhaustion.",
    leak:"Divination and mystical tracking against the bearer get −1 difficulty.",
    attachment:"Away from the bearer for more than a day, the artifact imposes −1 die on every action until it returns."
});

const HIGH_GRADE_FLAWS = Object.freeze({
    hunger:"Each use deals 1 level of Lethal damage to the bearer.",
    whispers:"The artifact speaks inside the bearer’s head: −2 dice, and the bearer cannot sleep more than four hours in a row.",
    mark:"The mark becomes permanent, and anyone who sees the spiritual recognizes it.",
    lure:"What comes is a spirit or creature of the Sequence of the artifact’s effects.",
    habit:"Going against the bearer’s quirk requires a maximum Determination roll at difficulty 8; those who know the bearer notice the change.",
    chill:"At the end of each scene of use, the bearer gains 2 levels of Exhaustion.",
    leak:"Divination and mystical tracking against the bearer get −2 difficulty; ordinary containment boxes do not muffle the artifact.",
    attachment:"Away from the bearer for more than an hour, the artifact deals 1 level of Bashing damage per hour."
});

export function getSealedArtifactGradeLabel(grade) {
    const value = Number(grade);
    return SEALED_ARTIFACT_GRADE_OPTIONS.find(option => option.value === value)?.label ?? "Grade 3";
}

export function getSealedArtifactTierLabel(tier) {
    return SEALED_ARTIFACT_EFFECT_TIER_OPTIONS.find(option => option.value === String(tier))?.label ?? "Sequences 9–7";
}

export function getSealedArtifactFlawLabel(type) {
    return SEALED_ARTIFACT_FLAW_OPTIONS.find(option => option.value === type)?.label ?? "No flaw selected";
}

export function getSealedArtifactFlawRule(type, grade) {
    if (!type) return "Choose a Flaw to show its rule.";
    if (type === "narratorsChoice") {
        return `The Narrator chooses one of the listed Flaws at ${Number(grade) <= 1 ? "Grade 1/0" : "Grade 3/2"} intensity.`;
    }
    const table = Number(grade) <= 1 ? HIGH_GRADE_FLAWS : LOW_GRADE_FLAWS;
    return table[type] ?? "Choose a Flaw to show its rule.";
}

/** Read both the legacy single Flaw field and the current list of Flaws. */
export function getSealedArtifactFlaws(system) {
    const entries = [];
    const legacy = system?.flaw;
    if (legacy?.type) entries.push({...legacy, storage:"legacy", index:0});
    Array.from(system?.flaws ?? []).forEach((flaw, index) => {
        if (flaw?.type) entries.push({...flaw, storage:"list", index});
    });
    return entries;
}

function sequenceTierRank(sequence) {
    const value = Number(sequence);
    if (!Number.isInteger(value) || value < 0 || value > 9) return null;
    if (value >= 7) return 3;
    if (value >= 5) return 2;
    if (value >= 2) return 1;
    return 0;
}

function artifactTierRank(tier) {
    return ({"9-7":3, "6-5":2, "4-2":1, "1-0":0})[String(tier)] ?? null;
}

/** Resolve the book's tier comparison and contamination difficulty for a bearer. */
export function getSealedArtifactUseRules(effectTier, bearerSequence) {
    const artifactRank = artifactTierRank(effectTier);
    const bearerRank = sequenceTierRank(bearerSequence);
    if (artifactRank === null || bearerRank === null) return {valid:false, safe:false, difficulty:null};
    if (artifactRank >= bearerRank) return {valid:true, safe:true, difficulty:null};
    return {
        valid:true,
        safe:false,
        difficulty:String(effectTier) === "6-5" && bearerRank === 3 ? 8 : 10
    };
}
