import {BeyonderData} from "./modules/actor/beyonder.js";
import {AntagonistData} from "./modules/actor/antagonist.js";
import {BeyonderSheet} from "./modules/actor/beyonderSheet.js";
import {AntagonistSheet} from "./modules/actor/antagonistSheet.js";
import {PathwayItemData} from "./modules/models/pathwayItem.js";
import {PathwayItemSheet} from "./modules/item/pathwayItemSheet.js";
import {BeyonderPowerData, getPathwaySymbolIcon} from "./modules/models/beyonderPower.js";
import {BeyonderPowerSheet} from "./modules/item/beyonderPowerSheet.js";
import {AdvantageData, TransgressionData, DerangementData, getAdvantageIcon} from "./modules/models/advantage.js";
import {AdvantageSheet} from "./modules/item/advantageSheet.js";
import {WeaponData, ArmorData, OtherItemData, ContainerData, SealedArtifactData} from "./modules/models/inventoryItems.js";
import {InventoryItemSheet} from "./modules/item/inventoryItemSheet.js";
import {SealedArtifactSheet} from "./modules/item/sealedArtifactSheet.js";
import {BeyondCombat} from "./modules/actor/beyondCombat.js";
import {BeyondTokenRuler} from "./modules/actor/movementRuler.js";
import {initializeCombatTurnStatusHooks} from "./modules/actor/combatTurnStatus.js";
import {initializeDamageImmunitySocket} from "./modules/actor/damageImmunities.js";
import {initializeInventoryCombatSocket} from "./modules/actor/inventoryCombat.js";
import {initializeLastingEffectCombatHook} from "./modules/actor/lastingEffects.js";
import {initializeRoundEndCardHook} from "./modules/actor/roundEndCards.js";
import {initializeIntegrityConsequences} from "./modules/actor/integrityConsequences.js";
import {initializeExtendedRollChatActions} from "./modules/rolls/extendedRolls.js";

console.log("Beyond | main.js loaded");

Hooks.once("init", () => {
    console.log("Beyond | Initializing system");

    Hooks.on("preCreateScene", (scene, data) => {
        if (typeof data?.tokenVision === "boolean") return;
        if (data && typeof data === "object") data.tokenVision = false;
        scene.updateSource({tokenVision:false});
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
        Antagonist: AntagonistData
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
    console.log("Beyond | BeyonderPowerSheet registered", BeyonderPowerSheet);
    console.log("Beyond | AdvantageSheet registered", AdvantageSheet);
});
