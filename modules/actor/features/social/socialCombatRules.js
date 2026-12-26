import {BEYONDER_POWER_ATTRIBUTE_OPTIONS} from "../../../models/beyonderPower.js";

export function getComposureTrack(actor) {
    const appearance = Math.max(0, Math.trunc(Number(actor?.system?.attributes?.social?.appearance?.value) || 0));
    const maximumDetermination = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0));
    const minimum = actor?.type === "Antagonist" ? 0 : 4;
    const maximum = Math.max(minimum, Math.min(20, appearance + maximumDetermination));
    const strain = Math.max(0, Math.min(maximum, Math.trunc(Number(actor?.system?.socialCombat?.strain) || 0)));
    const bandSize = Math.max(1, Math.floor(maximum / 5));
    const labels = ["Rattled", "Shaken", "Faltering", "Cornered", "Broken", "Yielded"];
    const activeIndex = strain >= maximum && maximum > 0
        ? 5
        : strain <= 0 ? -1
            : Math.min(4, Math.ceil(strain / bandSize) - 1);
    const penalties = [
        "−1d on social attacks",
        "−1d on all social and mental rolls",
        "−2d social and −1d mental",
        "−3d social and −2d mental; no aggressive maneuvers",
        "−4d social and −3d mental; can only defend, change subject, or leave",
        "Yielded: loses the confrontation"
    ];
    return {
        appearance,
        maximumDetermination,
        maximum,
        strain,
        bandSize,
        activeIndex,
        condition:activeIndex >= 0 ? labels[activeIndex] : "Composed",
        penalty:activeIndex >= 0 ? penalties[activeIndex] : "No composure penalty",
        yielded:activeIndex === 5
    };
}

export function getComposurePenalty(actor, rollContext, attributeKey, abilityKey, targetActor = null, ignoredLevels = new Map()) {
    const track = getComposureTrack(actor);
    const category = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey)?.category;
    const isSocial = String(rollContext ?? "").startsWith("social") || category === "social";
    const isMental = category === "mental";
    const index = track.activeIndex;
    let penalty = index < 0 || index >= 5 ? 0 : index === 0
        ? (String(rollContext ?? "").startsWith("socialAttack") ? -1 : 0)
        : index === 1
            ? (isSocial || isMental ? -1 : 0)
            : index === 2
                ? (isSocial ? -2 : 0) + (isMental ? -1 : 0)
                : index === 3
                    ? (isSocial ? -3 : 0) + (isMental ? -2 : 0)
                    : (isSocial ? -4 : 0) + (isMental ? -3 : 0);
    const conditions = actor?.system?.conditions?.social ?? {};
    const vectorKey = String(rollContext ?? "").split(":")[1] ?? actor?.system?.socialCombat?.attackVector ?? "";
    const active = key => conditions[key] === true && (ignoredLevels.get(`social.${key}`) ?? 0) < 1;
    const effects = [];
    if (index >= 0 && index < 5 && penalty) effects.push({source:`Composure: ${track.condition}`, description:track.penalty});
    if (active("pinned") && String(rollContext ?? "").startsWith("socialAttack")) {
        penalty -= 2;
        effects.push({source:"Pinned", description:"−2 dice on social attacks."});
    }
    if (active("discredited") && isSocial) {
        penalty -= 1;
        effects.push({source:"Discredited", description:"−1 die on social rolls with these witnesses; audience bonuses are suppressed."});
    }
    if (active("outraged") && String(rollContext ?? "").startsWith("socialDefense")) {
        penalty -= 3;
        effects.push({source:"Outraged", description:"−3 dice on social defenses."});
    }
    if (active("outraged") && String(rollContext ?? "").startsWith("socialAttack") && ["coercion", "provocation"].includes(vectorKey)) {
        penalty += 2;
        effects.push({source:"Outraged", description:"+2 dice on Coercion and Provocation attacks."});
    }
    if (active("captivated") && actor?.system?.socialCombat?.captivatedBy && targetActor?.uuid === actor.system.socialCombat.captivatedBy && String(rollContext ?? "").startsWith("socialAttack")) {
        return {dice:penalty, difficultyPenalty:1, effects:[...effects, {source:"Captivated", description:vectorKey === "coercion" ? "Cannot use Coercion against the person who captivated you; attacks against them have +1 difficulty." : "Attacks against the person who captivated you have +1 difficulty."}]};
    }
    if (active("exposed") && String(rollContext ?? "").startsWith("socialAttack") && vectorKey === "deception") {
        return {dice:penalty, difficultyPenalty:2, effects:[...effects, {source:"Exposed", description:"Deception attacks have +2 difficulty."}]};
    }
    if (active("exposed") && String(rollContext ?? "").startsWith("socialAttack") && vectorKey === "exposeContradiction") {
        return {dice:penalty + 2, effects:[...effects, {source:"Exposed", description:"Opponents get +2 dice on Expose Contradiction."}]};
    }
    if (active("outraged") && abilityKey === "skills.Etiquette" && !String(rollContext ?? "").startsWith("socialDefense")) {
        penalty -= 3;
        effects.push({source:"Outraged", description:"−3 dice on Etiquette rolls."});
    }
    return {dice:penalty, effects};
}

export function getSocialConditionEffects(actor, {rollContext = "", abilityKey = null, attributeKey = null, targetActor = null, ignoredLevels = new Map()} = {}) {
    return getComposurePenalty(actor, rollContext, attributeKey, abilityKey, targetActor, ignoredLevels);
}
