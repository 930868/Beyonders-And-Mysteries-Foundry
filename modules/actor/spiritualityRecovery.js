export const SPIRITUALITY_RECOVERY_FLAG = "spiritualityBackgroundDrawUsed";
export const SPIRITUALITY_DRAW_LEGACY_FLAGS = [
    "spiritualityBackgroundDraw2Used",
    "spiritualityBackgroundDraw5Used"
];

export function getSpiritualityDrawFlag(amount) {
    return [2, 5].includes(Number(amount)) ? SPIRITUALITY_RECOVERY_FLAG : null;
}

export function getSpiritualityBackground(actor) {
    const creationRating = Math.max(0, Math.min(5, Math.trunc(Number(actor?.system?.backgrounds?.spirituality?.value) || 0)));
    const rawSequence = actor?.system?.pathway?.sequence?.number;
    const sequenceNumber = rawSequence === null || rawSequence === undefined || rawSequence === ""
        ? null
        : Number(rawSequence);
    const hasSequence = Number.isInteger(sequenceNumber) && sequenceNumber >= 0 && sequenceNumber <= 9;
    const sequencePoints = hasSequence ? 10 - sequenceNumber : 0;

    return {
        creationRating,
        sequencePoints,
        rating:Math.max(creationRating, sequencePoints),
        hasSequence
    };
}

export function getSpiritualityRecovery(actor) {
    const background = getSpiritualityBackground(actor);
    const {rating} = background;
    const restHours = rating >= 3 ? 4 : rating === 2 ? 6 : rating === 1 ? 8 : 0;
    const perRound = rating >= 6 ? rating - 5 : 0;
    const benefits = [];
    const draws = [];
    const drawAmount = rating >= 5 ? 5 : rating >= 4 ? 2 : 0;
    const drawUsed = [SPIRITUALITY_RECOVERY_FLAG, ...SPIRITUALITY_DRAW_LEGACY_FLAGS]
        .some(flag => actor?.getFlag?.("Beyond", flag) === true);

    if (restHours) {
        benefits.push(`The entire Spirituality reservoir returns after a ${restHours}-hour rest.`);
    }
    if (drawAmount) {
        draws.push({
            amount:drawAmount,
            label:`Draw ${drawAmount} Spirituality`,
            flag:SPIRITUALITY_RECOVERY_FLAG,
            used:drawUsed
        });
    }
    if (perRound) {
        benefits.push(`Regains ${perRound} Spirituality at the end of each combat round.`);
    }

    return {
        ...background,
        restHours,
        perRound,
        description:benefits.join(" "),
        draws
    };
}

export function getSpiritualityRegenerationPerRound(actor) {
    const {rating} = getSpiritualityBackground(actor);
    return rating >= 6
        ? rating - 5
        : 0;
}
