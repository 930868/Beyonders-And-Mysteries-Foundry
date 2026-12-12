/** Add the completed-extended-roll action to rendered roll chat cards. */
export function initializeExtendedRollChatActions() {
    Hooks.on("renderChatMessageHTML", (message, html) => {
        const button = html.querySelector("[data-remove-completed-extended-roll]");
        if (!button) return;

        const extendedRoll = message.getFlag("Beyond", "extendedRoll");
        if (!extendedRoll?.completed || !extendedRoll.entryId || !extendedRoll.actorUuid) {
            button.remove();
            return;
        }

        button.disabled = true;
        let removalPending = false;
        button.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            if (removalPending) return;
            removalPending = true;
            button.disabled = true;

            try {
                const actor = await fromUuid(extendedRoll.actorUuid);
                if (!actor) {
                    ui.notifications.warn("Could not find the character for this extended roll.");
                    return;
                }
                if (!game.user.isGM && !actor.isOwner) {
                    ui.notifications.warn("You need owner permission to remove this extended roll from its character's history.");
                    button.hidden = true;
                    return;
                }

                const storedHistory = actor.getFlag("Beyond", "extendedRollHistory");
                const currentHistory = Array.isArray(storedHistory) ? storedHistory : [];
                const nextHistory = currentHistory.filter(entry => String(entry?.id ?? "") !== String(extendedRoll.entryId));
                if (nextHistory.length === currentHistory.length) {
                    button.textContent = "Already Removed";
                    ui.notifications.info("This extended roll is already removed from history.");
                    return;
                }

                if (nextHistory.length) await actor.setFlag("Beyond", "extendedRollHistory", nextHistory);
                else await actor.unsetFlag("Beyond", "extendedRollHistory");

                button.textContent = "Removed from History";
                ui.notifications.info("Completed extended roll removed from history.");
            } catch (error) {
                console.error("Beyond | Could not remove completed extended roll:", error);
                ui.notifications.error("Could not remove this extended roll from history.");
            } finally {
                removalPending = false;
                button.disabled = button.textContent === "Removed from History" || button.textContent === "Already Removed";
            }
        });

        void fromUuid(extendedRoll.actorUuid).then(actor => {
            if (!actor || (!game.user.isGM && !actor.isOwner)) {
                button.hidden = true;
                return;
            }
            button.disabled = false;
        }).catch(error => {
            console.warn("Beyond | Could not check access for completed extended roll:", error);
            button.hidden = true;
        });
    });
}
