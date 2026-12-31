const combatTurnChangeHandlers = new Map();
let combatTurnChangeHookRegistered = false;

/** Register domain handlers behind one Foundry combat-turn hook. */
export function registerCombatTurnChangeHandler(key, handler) {
    if (!key || typeof handler !== "function" || !globalThis.Hooks?.on) return;
    combatTurnChangeHandlers.set(String(key), handler);
    if (combatTurnChangeHookRegistered) return;
    combatTurnChangeHookRegistered = true;
    Hooks.on("combatTurnChange", async (...args) => {
        for (const [handlerKey, callback] of combatTurnChangeHandlers) {
            try {
                await callback(...args);
            } catch (error) {
                console.error(`Beyond | Combat turn handler '${handlerKey}' failed`, error);
            }
        }
    });
}
