export function getBaseSpiritualityMaximum(actor) {
    return Math.max(0, Math.trunc(Number(actor?.system?.pathway?.spirituality?.max) || 0));
}

export function getSpiritualityMaximum(actor) {
    const spirituality = actor?.system?.pathway?.spirituality ?? {};
    const baseMaximum = getBaseSpiritualityMaximum(actor);
    const loweredMaximum = Math.min(baseMaximum, Math.max(0, Math.trunc(Number(spirituality.loweredMaximum) || 0)));
    return Math.max(0, baseMaximum - loweredMaximum);
}
