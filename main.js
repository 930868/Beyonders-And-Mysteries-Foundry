import {BeyonderData} from "./modules/actor/models/beyonder.js";
import {AntagonistData} from "./modules/actor/models/antagonist.js";
import {ShipData} from "./modules/actor/models/ship.js";
import {BeyonderSheet} from "./modules/actor/beyonderSheet.js";
import {AntagonistSheet} from "./modules/actor/antagonistSheet.js";
import {ShipSheet} from "./modules/actor/shipSheet.js";
import {PathwayItemData} from "./modules/models/pathwayItem.js";
import {PathwayItemSheet} from "./modules/item/sheets/pathwayItemSheet.js";
import {BeyonderPowerData, getPathwaySymbolIcon} from "./modules/models/beyonderPower.js";
import {BeyonderPowerSheet} from "./modules/item/sheets/beyonderPowerSheet.js";
import {AdvantageData, TransgressionData, DerangementData, getAdvantageIcon} from "./modules/models/advantage.js";
import {AdvantageSheet} from "./modules/item/sheets/advantageSheet.js";
import {WeaponData, ArmorData, OtherItemData, ContainerData, SealedArtifactData} from "./modules/models/inventoryItems.js";
import {InventoryItemSheet} from "./modules/item/sheets/inventoryItemSheet.js";
import {SealedArtifactSheet} from "./modules/item/sheets/sealedArtifactSheet.js";
import {BeyondCombat} from "./modules/actor/features/combat/beyondCombat.js";
import {BeyondTokenRuler} from "./modules/actor/features/combat/movementRuler.js";
import {initializeCombatTurnStatusHooks} from "./modules/actor/features/combat/combatTurnStatus.js";
import {initializeDamageImmunitySocket} from "./modules/actor/features/integrity/damageImmunities.js";
import {initializeInventoryCombatSocket} from "./modules/actor/features/inventory/inventoryCombat.js";
import {initializeLastingEffectCombatHook} from "./modules/actor/features/integrity/lastingEffects.js";
import {initializeRoundEndCardHook} from "./modules/actor/features/combat/roundEndCards.js";
import {initializeIntegrityConsequences} from "./modules/actor/features/integrity/integrityConsequences.js";
import {initializeExtendedRollChatActions} from "./modules/rolls/extendedRolls.js";
import {initializeDivinationChatActions} from "./modules/actor/features/mysticism/divination.js";
import {applyCombatTokenSize, COMBAT_SIZE_OPTIONS, getCombatPosition} from "./modules/actor/features/combat/combatPosition.js";
import {getWorldSetting, registerWorldSettings} from "./modules/settings/worldSettings.js";

console.log("Beyond | main.js loaded");

Hooks.once("init", () => {
    console.log("Beyond | Initializing system");
    registerWorldSettings();

    Hooks.on("preCreateScene", (scene, data) => {
        if (!data || typeof data !== "object") return;
        const tokenVision = getWorldSetting("newSceneTokenVision") === true;
        const gridUnits = String(getWorldSetting("newSceneGridUnits") || "M");
        const gridDistance = Math.max(0.01, Number(getWorldSetting("newSceneGridDistance")) || 1.5);
        data.tokenVision = tokenVision;
        data.grid ??= {};
        data.grid.units = gridUnits;
        data.grid.distance = gridDistance;
        scene.updateSource({tokenVision, grid:{...data.grid, units:gridUnits, distance:gridDistance}});
    });

    Hooks.on("renderTokenHUD", (app, html) => {
        const root = html?.[0] ?? html;
        const token = app?.object;
        const actor = token?.actor;
        if (!(root instanceof HTMLElement) || !actor || (!game.user.isGM && !actor.isOwner)) return;
        if (root.querySelector("[data-beyond-token-size]")) return;
        const position = getCombatPosition(actor);
        const control = document.createElement("label");
        control.className = "beyond-token-size-control";
        control.title = "Change size; token dimensions and size modifiers update with it.";
        control.innerHTML = `<span>Size</span><select data-beyond-token-size aria-label="Token size">${Object.entries(COMBAT_SIZE_OPTIONS).map(([value, label]) => `<option value="${value}" ${value === position.size ? "selected" : ""}>${label}</option>`).join("")}</select>`;
        const host = root.querySelector(".col.right") ?? root.querySelector(".col") ?? root;
        host.append(control);
        control.querySelector("select")?.addEventListener("change", async event => {
            try {
                await applyCombatTokenSize(actor, event.currentTarget.value, token);
            } catch (error) {
                console.error("Beyond | Could not change token size", error);
                ui.notifications.error("Could not change the token size.");
            }
        });
    });

    Hooks.on("renderChatMessageHTML", (_message, html) => {
        if (!html?.querySelectorAll) return;
        html.querySelectorAll(".beyond-roll-card, .scene-end-rule-reminder, .lasting-effects-round-summary, .beyond-round-reminder-card")
            .forEach(card => card.classList.toggle("beyond-world-compact-chat", getWorldSetting("compactChatCards") === true));
    });

    // Keep each Beyonder Power's item image matched to its assigned Pathway.
    Hooks.on("preCreateItem", (item, data) => {
        if (item.type === "Advantage") {
            const polarity = foundry.utils.getProperty(data ?? {}, "system.polarity")
                ?? item.system?.polarity
                ?? "advantage";
            const icon = getAdvantageIcon(polarity);
            if (data && typeof data === "object") data.img = icon;
            item.updateSource({img:icon});
            return;
        }
        if (item.type !== "BeyonderPower") return;

        const pathwayName = foundry.utils.getProperty(data ?? {}, "system.pathwayName")
            ?? item.system?.pathwayName;
        const icon = getPathwaySymbolIcon(pathwayName);
        if (!icon) return;

        if (data && typeof data === "object") data.img = icon;
        item.updateSource({img:icon});
    });

    Hooks.on("preUpdateItem", (item, changes) => {
        if (item.type === "Advantage") {
            const polarity = changes["system.polarity"]
                ?? changes.system?.polarity
                ?? item.system?.polarity;
            changes.img = getAdvantageIcon(polarity);
            return;
        }
        if (item.type !== "BeyonderPower") return;

        const pathwayName = changes["system.pathwayName"]
            ?? changes.system?.pathwayName
            ?? item.system?.pathwayName;
        const icon = getPathwaySymbolIcon(pathwayName);
        if (icon) changes.img = icon;
    });

    // Bring existing World and Actor Power Items in line with the same rule.
    Hooks.once("ready", async () => {
        initializeDamageImmunitySocket();
        initializeInventoryCombatSocket();
        await initializeCombatTurnStatusHooks();
        initializeLastingEffectCombatHook();
        initializeRoundEndCardHook();
        initializeIntegrityConsequences();
        initializeExtendedRollChatActions();
        initializeDivinationChatActions();
        if (!game.user.isGM) return;

        const actorItems = Array.from(game.actors ?? [])
            .flatMap(actor => Array.from(actor.items ?? []));
        const allItems = [...Array.from(game.items ?? []), ...actorItems];
        const powerItems = allItems
            .filter(item => item.type === "BeyonderPower");

        for (const item of powerItems) {
            const icon = getPathwaySymbolIcon(item.system?.pathwayName);
            if (!icon || item.img === icon) continue;

            try {
                await item.update({img:icon});
            } catch (error) {
                console.warn(`Beyond | Could not update the pathway icon for ${item.name}`, error);
            }
        }

        const advantageItems = allItems.filter(item => item.type === "Advantage");
        for (const item of advantageItems) {
            const icon = getAdvantageIcon(item.system?.polarity);
            if (item.img === icon) continue;

            try {
                await item.update({img:icon});
            } catch (error) {
                console.warn(`Beyond | Could not update the Advantage icon for ${item.name}`, error);
            }
        }
    });

    CONFIG.Actor.dataModels = {
        ...CONFIG.Actor.dataModels,
        Beyonder: BeyonderData,
        Antagonist: AntagonistData,
        Ship: ShipData
    };
    CONFIG.Actor.typeLabels = {
        ...CONFIG.Actor.typeLabels,
        Beyonder:"Beyonder",
        Antagonist:"Antagonist",
        Ship:"Ship"
    };
    CONFIG.Actor.typeIcons = {
        ...CONFIG.Actor.typeIcons,
        Ship:"fa-solid fa-ship"
    };
    CONFIG.Combat.documentClass = BeyondCombat;
    CONFIG.Token.rulerClass = BeyondTokenRuler;
    CONFIG.Item.dataModels = {
        ...CONFIG.Item.dataModels,
        Pathway: PathwayItemData,
        BeyonderPower: BeyonderPowerData,
        Advantage: AdvantageData,
        Transgression: TransgressionData,
        Derangement: DerangementData,
        Weapon: WeaponData,
        Armor: ArmorData,
        Other: OtherItemData,
        Container: ContainerData,
        SealedArtifact: SealedArtifactData
    };
    CONFIG.Item.typeLabels = {
        ...CONFIG.Item.typeLabels,
        Pathway:"Pathway",
        BeyonderPower:"Beyonder Power",
        Advantage:"Advantage",
        Transgression:"Transgression",
        Derangement:"Derangement",
        Weapon:"Weapon",
        Armor:"Armor / Shield",
        Other:"Other Inventory Item",
        Container:"Container",
        SealedArtifact:"Sealed Artifact"
    };
    CONFIG.Item.typeIcons = {
        ...CONFIG.Item.typeIcons,
        Pathway:"fa-solid fa-route",
        BeyonderPower:"fa-solid fa-bolt",
        Advantage:"fa-solid fa-arrow-up",
        Transgression:"fa-solid fa-burst",
        Derangement:"fa-solid fa-brain",
        Weapon:"fa-solid fa-khanda",
        Armor:"fa-solid fa-shield-halved",
        Other:"fa-solid fa-box-open",
        Container:"fa-solid fa-boxes-stacked",
        SealedArtifact:"fa-solid fa-lock"
    };

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Actor,
        game.system.id,
        BeyonderSheet,
        {
            types: ["Beyonder"],
            makeDefault: true
        }
    );
    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Actor,
        game.system.id,
        AntagonistSheet,
        {
            types:["Antagonist"],
            makeDefault:true
        }
    );
    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Actor,
        game.system.id,
        ShipSheet,
        {
            types:["Ship"],
            makeDefault:true
        }
    );
    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        PathwayItemSheet,
        {
            types: ["Pathway"],
            makeDefault: true
        }
    );

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        BeyonderPowerSheet,
        {
            types: ["BeyonderPower"],
            makeDefault: true
        }
    );

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        AdvantageSheet,
        {
            types:["Advantage", "Transgression", "Derangement"],
            makeDefault:true
        }
    );

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        InventoryItemSheet,
        {
            types:["Weapon", "Armor", "Other", "Container"],
            makeDefault:true
        }
    );

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        foundry.documents.Item,
        game.system.id,
        SealedArtifactSheet,
        {
            types:["SealedArtifact"],
            makeDefault:true
        }
    );

    console.log("Beyond | BeyonderSheet registered", BeyonderSheet);
    console.log("Beyond | AntagonistSheet registered", AntagonistSheet);
    console.log("Beyond | ShipSheet registered", ShipSheet);
    console.log("Beyond | BeyonderPowerSheet registered", BeyonderPowerSheet);
    console.log("Beyond | AdvantageSheet registered", AdvantageSheet);
});
