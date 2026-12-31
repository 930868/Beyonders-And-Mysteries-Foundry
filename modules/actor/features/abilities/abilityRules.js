export const ABILITY_CATEGORY_LABELS = Object.freeze({
    talents:"Talent",
    skills:"Skill",
    knowledges:"Knowledge"
});

export function getAbilityCategory(abilityKey) {
    const category = String(abilityKey ?? "").split(".")[0];
    return Object.hasOwn(ABILITY_CATEGORY_LABELS, category) ? category : null;
}

/** Rules for an ability with no invested points, after any category-changing effects. */
export function getUntrainedAbilityRule(category, value, {
    ignoreUntrainedSkillPenalty = false,
    commonKnowledge = false
} = {}) {
    if (ignoreUntrainedSkillPenalty || Math.max(0, Math.trunc(Number(value) || 0)) > 0) {
        return {kind:"none", difficultyPenalty:0, automaticFailure:"", label:""};
    }

    if (category === "skills") {
        return {
            kind:"skill",
            difficultyPenalty:1,
            automaticFailure:"",
            label:"Untrained Skill",
            description:"+1 difficulty because this Skill has no points."
        };
    }

    if (category === "knowledges" && !commonKnowledge) {
        return {
            kind:"knowledge",
            difficultyPenalty:0,
            automaticFailure:"No points in this Knowledge; the task is not common knowledge.",
            label:"Untrained Knowledge",
            description:"An untrained Knowledge automatically fails unless the task is common knowledge."
        };
    }

    return {kind:"none", difficultyPenalty:0, automaticFailure:"", label:""};
}
