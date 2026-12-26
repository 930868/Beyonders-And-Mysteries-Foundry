import {getPathwayProfileScaling} from "../../../models/pathwayProfiles.js";
import {grantEligibleBeyonderPowers} from "../powers/beyonderPowerProgression.js";

function collectionContents(collection) {
    if (!collection) return [];
    if (Array.isArray(collection.contents)) return collection.contents;
    return Array.from(collection.values?.() ?? collection);
}

function normalizeName(value) {
    return String(value ?? "").trim().toLocaleLowerCase();
}

function sequenceAdvancementLevels(sequence, category, attribute) {
    return Math.max(0, Math.trunc(Number(sequence?.attributeAdvancements?.[category]?.[attribute]?.levels) || 0));
}

/** Return the latest non-empty absolute Attribute ceiling reached by a Sequence. */
export function getPathwayAttributeCeiling(pathwayItem, targetSequence, category, attribute) {
    const reachedSequences = Array.from(pathwayItem?.system?.sequences ?? [])
        .filter(sequence => Number(sequence.number) >= Number(targetSequence))
        .sort((left, right) => Number(left.number) - Number(right.number));

    for (const sequence of reachedSequences) {
        const ceiling = sequence.attributeAdvancements?.[category]?.[attribute]?.ceiling;
        if (ceiling !== null && ceiling !== undefined && ceiling !== "") {
            return Math.min(10, Math.max(1, Math.trunc(Number(ceiling) || 1)));
        }
    }

    return null;
}

/** Build the score increases that have become available by the chosen Sequence. */
export function getPathwayAttributeScoreOptions(actor, pathwayItem, targetSequence, {resetProgress = false} = {}) {
    if (!actor || pathwayItem?.type !== "Pathway") return [];

    const sequences = Array.from(pathwayItem.system.sequences ?? []);
    const sequenceData = sequences.find(sequence => Number(sequence.number) === Number(targetSequence));
    if (!sequenceData) return [];

    const options = [];
    const labels = {
        strength:"Strength", dexterity:"Dexterity", stamina:"Stamina",
        presence:"Presence", manipulation:"Manipulation", appearance:"Appearance",
        perception:"Perception", intelligence:"Intelligence", wisdom:"Wisdom"
    };

    for (const category of ["physical", "social", "mental"]) {
        for (const [attribute, record] of Object.entries(actor.system.attributes?.[category] ?? {})) {
            if (attribute === "importance" || !record) continue;

            const pathwayLevelsEarned = sequences
                .filter(sequence => Number(sequence.number) >= Number(targetSequence))
                .reduce((total, sequence) => total + sequenceAdvancementLevels(sequence, category, attribute), 0);
            const pathwayCeiling = getPathwayAttributeCeiling(pathwayItem, targetSequence, category, attribute);
            const normalLevels = record.advancements?.active ? Number(record.advancements.levelsGained) || 0 : 0;
            const resultingCap = pathwayCeiling !== null
                ? pathwayCeiling
                : Math.min(10, (Number(record.baseCap) || 0) + normalLevels);

            const currentScore = Math.min(Number(record.value) || 0, resultingCap);
            const previousScoreLevels = resetProgress
                ? 0
                : Math.max(0, Math.trunc(Number(record.advancements?.pathwayScoreLevels) || 0));
            const remainingEarned = Math.max(0, pathwayLevelsEarned - previousScoreLevels);
            const maxIncrease = Math.min(
                remainingEarned,
                Math.max(0, 10 - previousScoreLevels),
                Math.max(0, resultingCap - currentScore)
            );
            if (!maxIncrease) continue;

            options.push({
                category,
                attribute,
                key:`${category}.${attribute}`,
                label:labels[attribute] ?? attribute,
                currentScore,
                resultingCap,
                maxIncrease,
                previousScoreLevels
            });
        }
    }

    return options;
}

/** Find the Pathway Item an Actor was assigned, including older assignments without a saved UUID. */
export async function getPathwayItemForActor(actor) {
    if (!actor) return null;

    const sourceUuid = actor.getFlag?.("Beyond", "pathwaySourceUuid");
    if (sourceUuid) {
        try {
            const source = await fromUuid(sourceUuid);
            if (source?.type === "Pathway") return source;
        } catch (error) {
            console.warn(`Beyond | Could not load assigned Pathway ${sourceUuid}`, error);
        }
    }

    const pathway = actor.system?.pathway?.pathway ?? {};
    const wantedName = normalizeName(pathway.name);
    if (!wantedName) return null;

    const wantedProfile = normalizeName(pathway.profile);
    const candidates = collectionContents(game.items).filter(item =>
        item.type === "Pathway" && normalizeName(item.name) === wantedName
    );

    for (const pack of collectionContents(game.packs)) {
        if (pack.documentName !== "Item") continue;
        try {
            const documents = await pack.getDocuments({type:"Pathway"});
            for (const item of documents) {
                if (item.type === "Pathway" && normalizeName(item.name) === wantedName) {
                    candidates.push(item);
                }
            }
        } catch (error) {
            console.warn(`Beyond | Could not read Pathways from ${pack.collection}`, error);
        }
    }

    const uniqueCandidates = [...new Map(candidates.map(item => [item.uuid, item])).values()];
    const matchingProfile = uniqueCandidates.find(item =>
        normalizeName(item.system.profile) === wantedProfile
    );
    const source = matchingProfile ?? uniqueCandidates[0] ?? null;
    if (source && sourceUuid !== source.uuid) {
        await actor.setFlag?.("Beyond", "pathwaySourceUuid", source.uuid);
    }
    return source;
}

/** Assign a Pathway Item to a Beyonder actor. */
export async function assignPathwayToActor(actor, pathwayItem, {attributeScores = {}} = {}) {
    if (!actor || pathwayItem?.type !== "Pathway") return null;

    const sequences = Array.from(pathwayItem.system.sequences ?? []);
    if (!sequences.length) return null;

    const currentSequenceValue = actor.system.pathway?.sequence?.number;
    const currentSequence = Number(currentSequenceValue);
    const hasCurrentSequence = currentSequenceValue !== null && currentSequenceValue !== undefined && currentSequenceValue !== "";
    const targetSequence = hasCurrentSequence && Number.isInteger(currentSequence) && sequences.some(sequence => Number(sequence.number) === currentSequence)
        ? currentSequence
        : 9;
    const sequenceData = sequences.find(sequence => Number(sequence.number) === targetSequence)
        ?? [...sequences].sort((a, b) => Number(b.number) - Number(a.number))[0];
    if (!sequenceData) return null;
    const assignedSequence = Number(sequenceData.number);
    const scaling = getPathwayProfileScaling(pathwayItem.system.profile, assignedSequence);
    const previousSourceUuid = actor.getFlag?.("Beyond", "pathwaySourceUuid");
    const previousPathway = actor.system.pathway?.pathway ?? {};
    const samePathway = previousSourceUuid
        ? previousSourceUuid === pathwayItem.uuid
        : normalizeName(previousPathway.name) === normalizeName(pathwayItem.name) &&
            normalizeName(previousPathway.profile) === normalizeName(pathwayItem.system.profile);

    const update = {
        "system.pathway.pathway.name":pathwayItem.name,
        "system.pathway.pathway.profile":pathwayItem.system.profile,
        "system.pathway.pathway.authority":pathwayItem.system.authorities ?? "",
        "system.pathway.sequence.number":assignedSequence,
        "system.pathway.sequence.sequencePoints":10 - assignedSequence,
        "system.backgrounds.spirituality.legendary":Math.max(0, 5 - assignedSequence),
        "system.pathway.sequence.name":sequenceData.name ?? ""
    };

    if (scaling) {
        const spiritualityValue = Math.max(0, Math.trunc(Number(actor.system.pathway?.spirituality?.value) || 0));
        const integrityValue = Math.max(0, Math.trunc(Number(actor.system.health?.integrity?.value) || 0));
        update["system.pathway.spirituality.max"] = scaling.spirituality;
        update["system.pathway.spirituality.value"] = Math.min(spiritualityValue, scaling.spirituality);
        update["system.health.integrity.max"] = scaling.integrity;
        update["system.health.integrity.value"] = Math.min(integrityValue, scaling.integrity);
    }

    // Recalculate pathway bonuses through the assigned Sequence rather than
    // adding onto existing values, so reassigning the Pathway is idempotent.
    for (const category of ["physical", "social", "mental"]) {
        for (const attribute of Object.keys(actor.system.attributes?.[category] ?? {})) {
            if (attribute === "importance") continue;

            const prefix = `system.attributes.${category}.${attribute}.advancements`;
            const record = actor.system.attributes[category][attribute];
            const totalPathwayLevels = sequences
                .filter(sequence => Number(sequence.number) >= assignedSequence)
                .reduce((total, sequence) => {
                    const levels = sequence.attributeAdvancements?.[category]?.[attribute]?.levels;
                    return total + Math.max(0, Math.trunc(Number(levels) || 0));
                }, 0);
            const pathwayLevels = Math.min(10, totalPathwayLevels);
            const pathwayCeiling = getPathwayAttributeCeiling(pathwayItem, assignedSequence, category, attribute);

            update[`${prefix}.pathwayLevels`] = pathwayLevels;
            update[`${prefix}.pathwayCeiling`] = pathwayCeiling;

            const advancement = record.advancements ?? {};
            const normalLevels = advancement.active ? Number(advancement.levelsGained) || 0 : 0;
            const resultingCap = pathwayCeiling !== null
                ? pathwayCeiling
                : Math.min(10, (Number(record.baseCap) || 0) + normalLevels);

            const previousScoreLevels = samePathway
                ? Math.max(0, Math.trunc(Number(record.advancements?.pathwayScoreLevels) || 0))
                : 0;
            const totalScoreLevels = sequences
                .filter(sequence => Number(sequence.number) >= assignedSequence)
                .reduce((total, sequence) => total + sequenceAdvancementLevels(sequence, category, attribute), 0);
            const maxScoreIncrease = Math.min(
                Math.max(0, totalScoreLevels - previousScoreLevels),
                Math.max(0, 10 - previousScoreLevels),
                Math.max(0, resultingCap - Math.min(Number(record.value) || 0, resultingCap))
            );
            const requestedIncrease = Math.trunc(Number(attributeScores[`${category}.${attribute}`]) || 0);
            const scoreIncrease = Math.min(maxScoreIncrease, Math.max(0, requestedIncrease));
            update[`${prefix}.pathwayScoreLevels`] = previousScoreLevels + scoreIncrease;
            if (scoreIncrease > 0 || Number(record.value) > resultingCap) {
                update[`system.attributes.${category}.${attribute}.value`] =
                    Math.min(resultingCap, Number(record.value) || 0) + scoreIncrease;
            }
        }
    }

    await actor.update(update);
    await actor.setFlag("Beyond", "pathwaySourceUuid", pathwayItem.uuid);

    if (pathwayItem.img) {
        await actor.setFlag("Beyond", "pathwayIcon", pathwayItem.img);
    } else {
        await actor.unsetFlag("Beyond", "pathwayIcon");
    }

    try {
        const grantedPowers = await grantEligibleBeyonderPowers(actor, {
            includeCurrentSequence:true,
            restoreRemoved:true
        });
        if (grantedPowers.length) {
            ui.notifications.info(`Granted ${grantedPowers.length} Pathway Power${grantedPowers.length === 1 ? "" : "s"} from ${pathwayItem.name}.`);
        }
    } catch (error) {
        console.error("Beyond | Could not grant Pathway Powers after assignment", error);
        ui.notifications.warn(`${pathwayItem.name} was assigned, but its Pathway Powers could not be granted.`);
    }

    return pathwayItem;
}

