export function safeCount(value) {
    const count = Math.trunc(Number(value) || 0);
    return Number.isFinite(count) ? Math.max(0, count) : 0;
}

export function escapeHTML(value) {
    return foundry.utils.escapeHTML(String(value ?? ""));
}
