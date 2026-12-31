import {getWorldSetting} from "../../../settings/worldSettings.js";

function collectionContents(collection) {
    if (!collection) return [];
    if (Array.isArray(collection.contents)) return collection.contents;
    return Array.from(collection.values?.() ?? collection);
}

function normalizeName(value) {
    return String(value ?? "").trim().toLocaleLowerCase();
}

/**
 * Loads Beyonder Power source Items from the World and Item compendiums.
 * Owned copies on Actors are deliberately excluded from the source list.
 */
async function getAvailableBeyonderPowers() {
    const sources = new Map();

    for (const item of collectionContents(game.items)) {
        if (item.type === "BeyonderPower") {
            sources.set(item.uuid, item);
        }
    }

    for (const pack of collectionContents(game.packs)) {
        if (pack.documentName !== "Item") continue;

        try {
            // Ask the compendium directly for only this custom Item type.
            const documents = await pack.getDocuments({type:"BeyonderPower"});
            for (const item of documents) {
                if (item.type === "BeyonderPower") {
                    sources.set(item.uuid, item);
                }
            }
        } catch (error) {
            console.warn(`Beyond | Could not read Beyonder Powers from ${pack.collection}`, error);
        }
    }

    return [...sources.values()];
}

/**
 * Grants all unowned powers from the character's Pathway that have been
 * reached. A power assigned to Sequence 9 is gained upon reaching Sequence 8,
 * so the source sequence number must be greater than the character's number.
 *
 * Example: a character at Sequence 5 receives powers assigned to 9, 8, 7 and 6.
 * Granting and cleanup follow the corresponding world settings: auto-granting
 * can be disabled, and generated Powers above a lowered Sequence can be removed.
 */
export async function grantEligibleBeyonderPowers(actor, {
    includeCurrentSequence = false,
    restoreRemoved = false,
    force = false
} = {}) {
    if (!actor || actor.documentName !== "Actor") return [];

    const pathwayName = actor.system.pathway?.pathway?.name;
    const currentSequence = actor.system.pathway?.sequence?.number;
    const normalizedPathway = normalizeName(pathwayName);
    const sequenceNumber = Number(currentSequence);

    if (
        !normalizedPathway ||
        currentSequence === null ||
        currentSequence === undefined ||
        currentSequence === "" ||
        !Number.isInteger(sequenceNumber) ||
        sequenceNumber < 0 ||
        sequenceNumber > 9
    ) {
        return [];
    }

    const removedSourceUuids = new Set(
        actor.getFlag("Beyond", "removedBeyonderPowerSources") ?? []
    );
    const removedPowerKeys = new Set(
        actor.getFlag("Beyond", "removedBeyonderPowerKeys") ?? []
    );

    let ownedPowers = actor.items.filter(item => item.type === "BeyonderPower");
    if (getWorldSetting("removeHigherSequencePowers")) {
        const ineligible = ownedPowers.filter(item => {
            const grant = item.flags?.Beyond?.pathwayPowerGrant;
            return grant?.granted === true &&
                normalizeName(grant.pathwayName ?? item.system?.pathwayName) === normalizedPathway &&
                Number(grant.sequence ?? item.system?.sequence) < sequenceNumber;
        });
        if (ineligible.length) {
            await actor.deleteEmbeddedDocuments("Item", ineligible.map(item => item.id));
            const removedIds = new Set(ineligible.map(item => item.id));
            ownedPowers = ownedPowers.filter(item => !removedIds.has(item.id));
        }
    }
    if (!force && !getWorldSetting("autoGrantPathwayPowers")) return [];
    const ownedSourceUuids = new Set(
        ownedPowers
            .map(item => item.flags?.Beyond?.pathwayPowerGrant?.sourceUuid)
            .filter(Boolean)
    );
    const ownedPowerKeys = new Set(ownedPowers.map(item => [
        normalizeName(item.system.pathwayName),
        Number(item.system.sequence),
        normalizeName(item.name)
    ].join("|")));

    const sourcePowers = await getAvailableBeyonderPowers();

    // Explicitly assigning a Pathway again means the user wants its eligible
    // Powers restored, including copies previously removed from this Actor.
    if (restoreRemoved) {
        const removedSourcesBefore = removedSourceUuids.size;
        const removedKeysBefore = removedPowerKeys.size;
        const pathwayPrefix = `${normalizedPathway}|`;
        const pathwaySourceUuids = new Set(sourcePowers
            .filter(source => normalizeName(source.system.pathwayName) === normalizedPathway)
            .map(source => source.uuid));

        for (const sourceUuid of pathwaySourceUuids) removedSourceUuids.delete(sourceUuid);
        for (const powerKey of removedPowerKeys) {
            if (powerKey.startsWith(pathwayPrefix)) removedPowerKeys.delete(powerKey);
        }

        if (removedSourceUuids.size !== removedSourcesBefore) {
            if (removedSourceUuids.size) {
                await actor.setFlag("Beyond", "removedBeyonderPowerSources", [...removedSourceUuids]);
            } else {
                await actor.unsetFlag("Beyond", "removedBeyonderPowerSources");
            }
        }
        if (removedPowerKeys.size !== removedKeysBefore) {
            if (removedPowerKeys.size) {
                await actor.setFlag("Beyond", "removedBeyonderPowerKeys", [...removedPowerKeys]);
            } else {
                await actor.unsetFlag("Beyond", "removedBeyonderPowerKeys");
            }
        }
    }

    const toCreate = [];
    const matchingPathwayPowers = [];

    for (const source of sourcePowers) {
        const sourcePathway = normalizeName(source.system.pathwayName);
        const sourceSequence = Number(source.system.sequence);

        if (sourcePathway !== normalizedPathway) continue;
        const sequenceIsEligible = includeCurrentSequence
            ? sourceSequence >= sequenceNumber
            : sourceSequence > sequenceNumber;

        const powerKey = [
            sourcePathway,
            sourceSequence,
            normalizeName(source.name)
        ].join("|");
        const reasons = [];
        if (!Number.isInteger(sourceSequence) || sourceSequence > 9) reasons.push("invalid-sequence");
        else if (!sequenceIsEligible) reasons.push("sequence-not-reached");
        if (ownedSourceUuids.has(source.uuid) || ownedPowerKeys.has(powerKey)) reasons.push("already-owned");
        if (removedSourceUuids.has(source.uuid) || removedPowerKeys.has(powerKey)) reasons.push("previously-removed");
        matchingPathwayPowers.push({
            name:source.name,
            sequence:sourceSequence,
            sourceUuid:source.uuid,
            reasons
        });
        if (reasons.length) continue;

        const itemData = source.toObject();
        delete itemData._id;

        itemData.flags ??= {};
        itemData.flags.Beyond = {
            ...(itemData.flags.Beyond ?? {}),
            pathwayPowerGrant: {
                sourceUuid:source.uuid,
                pathwayName,
                sequence:sourceSequence,
                granted:true
            }
        };

        toCreate.push(itemData);
        ownedSourceUuids.add(source.uuid);
        ownedPowerKeys.add(powerKey);
    }

    if (!toCreate.length) {
        console.info("Beyond | No new Pathway Powers granted", {
            actor:actor.name,
            pathway:pathwayName,
            currentSequence:sequenceNumber,
            includeCurrentSequence,
            totalSourcePowers:sourcePowers.length,
            availablePathwayNames:[...new Set(sourcePowers.map(power => power.system.pathwayName).filter(Boolean))],
            matchingPathwayPowers
        });
        return [];
    }

    const created = await actor.createEmbeddedDocuments("Item", toCreate);
    return created;
}
