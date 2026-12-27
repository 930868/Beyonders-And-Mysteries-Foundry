import {assignPathwayToActor, getPathwayAttributeCeiling} from "../progression/pathwayProgression.js";
import {getPathwayProfileScaling} from "../../../models/pathwayProfiles.js";

export const CHARACTER_CREATION_ANSWERED_FLAG = "characterCreationPromptAnswered";
export const CHARACTER_CREATION_DRAFT_FLAG = "characterCreationDraft";

export const CHARACTER_CREATION_TIERS = Object.freeze({
    Mundane:{label:"Mundane", sequencePoints:0, startingSequence:null, sequenceCap:null, customization:10, backgroundPoints:7, actorTier:"Mundane"},
    Low:{label:"Low Sequence", sequencePoints:1, startingSequence:9, sequenceCap:8, customization:15, backgroundPoints:7, actorTier:"Low"},
    Mid:{label:"Mid Sequence", sequencePoints:3, startingSequence:7, sequenceCap:5, customization:20, backgroundPoints:7, actorTier:"Mid"},
    High:{label:"High Sequence", sequencePoints:6, startingSequence:4, sequenceCap:2, customization:25, backgroundPoints:7, actorTier:"High"},
    TrueGod:{label:"True God", sequencePoints:10, startingSequence:0, sequenceCap:0, customization:30, backgroundPoints:10, actorTier:"Above"}
});

export const CHARACTER_CREATION_BACKGROUND_OPTIONS = Object.freeze([
    {key:"allies", label:"Allies", levels:["No ally with meaningful influence.", "One person risks something real for you.", "Two allies provide help and shelter.", "Three allies can offer meaningful support.", "Four allies can take risks for you.", "Five allies, or one especially powerful ally." ]},
    {key:"contacts", label:"Contacts", levels:["No useful network; finding information is difficult.", "One contact.", "A small network of informants.", "A broad network for an ordinary citizen.", "You rarely visit a place without recognizing someone.", "Contacts across most social layers." ]},
    {key:"spirituality", label:"Spirituality", levels:["No supernatural recovery background.", "The reservoir refills after an 8-hour rest.", "The reservoir refills after a 6-hour rest.", "The reservoir refills after a 4-hour rest.", "Once per session, declare an action to draw 2 Spirituality.", "Once per session, declare an action to draw 5 Spirituality." ]},
    {key:"inheritance", label:"Inheritance", levels:["Nothing meaningful inherited.", "A modest charm, ingredient, money, or similar resource.", "A useful inheritance by ordinary privileged standards.", "A rare resource, such as a Grade 3 Sealed Artifact.", "A valuable resource, such as a Grade 2 Sealed Artifact.", "An exceptional relic or Sefirah link, with Narrator approval." ]},
    {key:"beyonderOrganization", label:"Beyonder Organization", levels:["No rank or support in a Beyonder organization.", "Recent recruit with shelter, basic salary, and surface information.", "Trusted agent with standard equipment and confidential basics.", "Local squad leader who can request funds and Grade 3 artifacts.", "District supervisor with subordinates and Grade 2 artifact access.", "Regional commander with agents and Grade 1 artifact access." ]},
    {key:"influence", label:"Influence", levels:["No meaningful social reach.", "Your name is known.", "Your name prompts curiosity and murmurs.", "Notorious locally; one public figure among many elsewhere.", "People in your circle discuss you often.", "People in your circle may name children after you." ]},
    {key:"mentor", label:"Mentor", levels:["No mentor or useful instruction.", "A Low Sequence mentor teaches mysticism and ritual basics.", "A Mid Sequence mentor teaches advanced concepts and history.", "A Mid Sequence mentor is also respected in a social circle.", "A High Sequence mentor teaches acting and divine laws.", "A powerful High Sequence mentor is known and feared." ]},
    {key:"resources", label:"Resources", levels:["Extreme poverty; no guaranteed meal or shelter. Starting money: none; weekly income: none.", "Unstable means: day-to-day housing and food. Starting money: 40 Soli; weekly income: 15 Soli.", "Lower middle class, at the edge of stability. Starting money: 15 Pounds; weekly income: 60 Soli.", "Upper middle class with a modest surplus. Starting money: 150 Pounds; weekly income: 12 Pounds.", "Upper class with a prestigious name. Starting money: 1,000 Pounds; weekly income: 60 Pounds.", "A monumental fortune among the world’s wealthiest. Starting money: 10,000 Pounds; weekly income: 500 Pounds." ]}
]);

const ATTRIBUTE_CATEGORIES = Object.freeze([
    {key:"physical", label:"Physical", members:["strength", "dexterity", "stamina"]},
    {key:"social", label:"Social", members:["presence", "manipulation", "appearance"]},
    {key:"mental", label:"Mental", members:["perception", "intelligence", "wisdom"]}
]);
const ABILITY_CATEGORIES = Object.freeze([
    {key:"talents", label:"Talents"},
    {key:"skills", label:"Skills"},
    {key:"knowledges", label:"Knowledges"}
]);
const IMPORTANCE_POINTS = Object.freeze({Primary:7, Secondary:5, Tertiary:3});
const ABILITY_IMPORTANCE_POINTS = Object.freeze({Primary:13, Secondary:8, Tertiary:5});
const RESOURCE_ECONOMY = Object.freeze([
    {starting:"Nothing", weekly:"Nothing", pence:0},
    {starting:"40 Soli", weekly:"15 Soli", pence:480},
    {starting:"15 Pounds", weekly:"60 Soli", pence:3600},
    {starting:"150 Pounds", weekly:"12 Pounds", pence:36000},
    {starting:"1,000 Pounds", weekly:"60 Pounds", pence:240000},
    {starting:"10,000 Pounds", weekly:"500 Pounds", pence:2400000}
]);

const ATTRIBUTE_LABELS = Object.freeze({
    strength:"Strength", dexterity:"Dexterity", stamina:"Stamina",
    presence:"Presence", manipulation:"Manipulation", appearance:"Appearance",
    perception:"Perception", intelligence:"Intelligence", wisdom:"Wisdom"
});

function safeInt(value, fallback = 0, minimum = 0, maximum = 999) {
    const number = Math.trunc(Number(value));
    return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

export function createCharacterCreationDraft() {
    return {
        active:true,
        page:1,
        tier:"Mundane",
        archetype:"",
        determination:1,
        backgrounds:Object.fromEntries(CHARACTER_CREATION_BACKGROUND_OPTIONS.map(option => [option.key, 0])),
        attributeImportance:{physical:"Primary", social:"Secondary", mental:"Tertiary"},
        attributeScores:Object.fromEntries(ATTRIBUTE_CATEGORIES.map(category => [category.key,
            Object.fromEntries(category.members.map(key => [key, 1]))
        ])),
        abilityImportance:{talents:"Primary", skills:"Secondary", knowledges:"Tertiary"},
        abilityScores:{talents:{}, skills:{}, knowledges:{}},
        pathwayAttributeScores:{},
        advantages:[],
        pathway:null,
        sequence:null
    };
}

export function normalizeCharacterCreationDraft(source) {
    const draft = createCharacterCreationDraft();
    if (!source || typeof source !== "object") return draft;
    draft.active = source.active !== false;
    draft.page = safeInt(source.page, 1, 1, 8);
    draft.tier = Object.hasOwn(CHARACTER_CREATION_TIERS, source.tier) ? source.tier : "Mundane";
    draft.archetype = String(source.archetype ?? "");
    draft.determination = safeInt(source.determination, 1, 1, 10);
    for (const option of CHARACTER_CREATION_BACKGROUND_OPTIONS) {
        draft.backgrounds[option.key] = safeInt(source.backgrounds?.[option.key], 0, 0, 5);
    }
    for (const category of ATTRIBUTE_CATEGORIES) {
        const importance = source.attributeImportance?.[category.key];
        draft.attributeImportance[category.key] = ["Primary", "Secondary", "Tertiary"].includes(importance)
            ? importance
            : draft.attributeImportance[category.key];
        for (const key of category.members) {
            draft.attributeScores[category.key][key] = safeInt(source.attributeScores?.[category.key]?.[key], 1, 1, 10);
        }
    }
    for (const category of ABILITY_CATEGORIES) {
        const importance = source.abilityImportance?.[category.key];
        draft.abilityImportance[category.key] = ["Primary", "Secondary", "Tertiary"].includes(importance)
            ? importance
            : draft.abilityImportance[category.key];
        if (source.abilityScores?.[category.key] && typeof source.abilityScores[category.key] === "object") {
            for (const [key, value] of Object.entries(source.abilityScores[category.key])) {
                draft.abilityScores[category.key][key] = safeInt(value, 0, 0, 5);
            }
        }
    }
    if (source.pathwayAttributeScores && typeof source.pathwayAttributeScores === "object") {
        for (const [key, value] of Object.entries(source.pathwayAttributeScores)) {
            draft.pathwayAttributeScores[key] = safeInt(value, 0, 0, 10);
        }
    }
    draft.advantages = Array.isArray(source.advantages)
        ? source.advantages.filter(item => item && typeof item.uuid === "string" && ["Advantage", "Disadvantage"].includes(item.type))
            .map(item => ({uuid:item.uuid, name:String(item.name ?? "Item"), type:item.type, polarity:item.polarity === "disadvantage" ? "disadvantage" : "advantage", points:safeInt(item.points, 0, 0, 100)}))
        : [];
    draft.pathway = source.pathway && typeof source.pathway.uuid === "string"
        ? {uuid:source.pathway.uuid, name:String(source.pathway.name ?? "Pathway"), img:String(source.pathway.img ?? "")}
        : null;
    draft.sequence = source.sequence === null || source.sequence === undefined || source.sequence === ""
        ? null
        : safeInt(source.sequence, null, 0, 9);
    return draft;
}

function creationSequenceOptions(draft, pathwayItem) {
    const tier = CHARACTER_CREATION_TIERS[draft.tier];
    if (!pathwayItem || !tier || tier.startingSequence === null) return [];
    const validSequences = new Set(Array.from(pathwayItem.system?.sequences ?? []).map(sequence => Number(sequence.number)));
    const options = [];
    for (let number = tier.startingSequence; number >= tier.sequenceCap; number -= 1) {
        if (validSequences.has(number)) options.push({number, label:`Sequence ${number}`, selected:Number(draft.sequence) === number});
    }
    return options;
}

function dangerousKnowledgeCreationCap(draft, category, key) {
    if (category !== "knowledges" || !["Cosmology", "Mysticism", "Occult"].includes(key)) return 5;
    const tier = CHARACTER_CREATION_TIERS[draft.tier];
    const sequence = draft.sequence ?? tier.startingSequence ?? 9;
    return sequence > 5 ? 3 : 5;
}

function getCreationPathwayAttributeOptions(draft, pathwayItem, attributeCap) {
    const sequence = Number(draft.sequence);
    if (!pathwayItem || !Number.isInteger(sequence)) return [];
    const sequences = Array.from(pathwayItem.system?.sequences ?? []);
    const options = [];
    for (const category of ATTRIBUTE_CATEGORIES) {
        for (const key of category.members) {
            const pathwayLevels = sequences
                .filter(entry => Number(entry.number) >= sequence)
                .reduce((sum, entry) => sum + Math.max(0, Math.trunc(Number(entry.attributeAdvancements?.[category.key]?.[key]?.levels) || 0)), 0);
            const pathwayCeiling = getPathwayAttributeCeiling(pathwayItem, sequence, category.key, key);
            const resultingCap = pathwayCeiling ?? attributeCap;
            const currentScore = draft.attributeScores[category.key][key];
            const maxIncrease = Math.min(pathwayLevels, Math.max(0, 10 - currentScore), Math.max(0, resultingCap - currentScore));
            if (maxIncrease < 1) continue;
            const saved = draft.pathwayAttributeScores[`${category.key}.${key}`];
            options.push({
                key:`${category.key}.${key}`,
                label:ATTRIBUTE_LABELS[key],
                currentScore,
                resultingCap,
                maxIncrease,
                amount:saved === undefined ? maxIncrease : Math.min(maxIncrease, saved)
            });
        }
    }
    return options;
}

export function getCharacterCreationCosts(draftSource, advantageItems = []) {
    const draft = normalizeCharacterCreationDraft(draftSource);
    const tier = CHARACTER_CREATION_TIERS[draft.tier];
    const backgroundTotal = Object.values(draft.backgrounds).reduce((sum, value) => sum + value, 0);
    const backgroundCost = Math.max(0, Math.min(13, backgroundTotal) - tier.backgroundPoints) +
        Math.max(0, backgroundTotal - Math.max(13, tier.backgroundPoints)) * 2;
    const attributeCostByCategory = {};
    let attributeCost = 0;
    for (const category of ATTRIBUTE_CATEGORIES) {
        const points = category.members.reduce((sum, key) => sum + Math.max(0, draft.attributeScores[category.key][key] - 1), 0);
        const extra = Math.max(0, points - IMPORTANCE_POINTS[draft.attributeImportance[category.key]]);
        attributeCostByCategory[category.key] = extra * 5;
        attributeCost += extra * 5;
    }
    const abilityCostByCategory = {};
    let abilityCost = 0;
    for (const category of ABILITY_CATEGORIES) {
        const points = Object.values(draft.abilityScores[category.key] ?? {}).reduce((sum, value) => sum + safeInt(value, 0, 0, 5), 0);
        const freePoints = ABILITY_IMPORTANCE_POINTS[draft.abilityImportance[category.key]];
        const extra = Math.max(0, points - freePoints);
        abilityCostByCategory[category.key] = extra * 2;
        abilityCost += extra * 2;
    }

    const selectedAdvantages = advantageItems.length
        ? advantageItems
        : draft.advantages;
    const advantageCost = selectedAdvantages.filter(item => item.polarity !== "disadvantage")
        .reduce((sum, item) => sum + safeInt(item.points, 0, 0, 100), 0);
    const disadvantageGain = Math.min(7, selectedAdvantages.filter(item => item.polarity === "disadvantage")
        .reduce((sum, item) => sum + safeInt(item.points, 0, 0, 100), 0));
    const sequencePoints = draft.sequence === null ? tier.sequencePoints : 10 - draft.sequence;
    const sequenceCost = tier.startingSequence === null ? 0 : Math.max(0, sequencePoints - tier.sequencePoints) * 10;
    const determinationCost = Math.max(0, draft.determination - 1);
    const totalSpent = determinationCost + backgroundCost + attributeCost + abilityCost + advantageCost + sequenceCost - disadvantageGain;
    return {
        budget:tier.customization,
        determinationCost,
        backgroundTotal,
        backgroundBudget:tier.backgroundPoints,
        backgroundCost,
        attributeCost,
        attributeCostByCategory,
        abilityCost,
        abilityCostByCategory,
        advantageCost,
        disadvantageGain,
        sequenceCost,
        totalSpent,
        remaining:tier.customization - totalSpent,
        sequencePoints
    };
}

export function buildCharacterCreationContext(source, actor, pathwayItem = null) {
    const draft = normalizeCharacterCreationDraft(source);
    const tier = CHARACTER_CREATION_TIERS[draft.tier];
    const advantageItems = Array.from(actor?.items ?? [])
        .filter(item => item.type === "Advantage" || item.type === "Disadvantage");
    const chosenItems = draft.advantages.map(entry => {
        const owned = advantageItems.find(item => item.uuid === entry.uuid || item.getFlag?.("Beyond", "creationSourceUuid") === entry.uuid);
        return {...entry, owned:Boolean(owned), polarity:entry.polarity};
    });
    const costs = getCharacterCreationCosts(draft, chosenItems);
    const attributeCap = chosenItems.some(item => item.polarity !== "disadvantage" && item.name.trim().toLocaleLowerCase() === "supernatural gift") ? 6 : 5;
    const sequenceOptions = draft.pathway ? creationSequenceOptions(draft, pathwayItem) : [];
    const effectiveSequence = draft.sequence ?? tier.startingSequence;
    const pathwayAttributeOptions = getCreationPathwayAttributeOptions(draft, pathwayItem, attributeCap);
    const pathwayAttributeSummary = pathwayAttributeOptions.filter(option => option.amount > 0)
        .map(option => `${option.label} +${option.amount}`).join(", ") || "None";
    const attributeGroups = ATTRIBUTE_CATEGORIES.map(category => {
        const points = category.members.reduce((sum, key) => sum + draft.attributeScores[category.key][key] - 1, 0);
        return {
            ...category,
            importance:draft.attributeImportance[category.key],
            freePoints:IMPORTANCE_POINTS[draft.attributeImportance[category.key]],
            points,
            extraCost:costs.attributeCostByCategory[category.key],
            attributes:category.members.map(key => ({key, label:ATTRIBUTE_LABELS[key], value:draft.attributeScores[category.key][key]}))
        };
    });
    const abilities = ABILITY_CATEGORIES.map(category => {
        const records = actor?.system?.abilities?.[category.key] ?? {};
        const options = Object.keys(records).filter(key => key !== "importance" && key !== "locked");
        const points = options.reduce((sum, key) => sum + safeInt(draft.abilityScores[category.key]?.[key], 0, 0, 5), 0);
        return {
            ...category,
            importance:draft.abilityImportance[category.key],
            points,
            freePoints:ABILITY_IMPORTANCE_POINTS[draft.abilityImportance[category.key]],
            extraCost:costs.abilityCostByCategory[category.key],
            entries:options.map(key => ({
                key,
                label:key === "SleightofHand" ? "Sleight of Hand" : key.charAt(0).toUpperCase() + key.slice(1),
                value:safeInt(draft.abilityScores[category.key]?.[key], 0, 0, 5),
                max:dangerousKnowledgeCreationCap(draft, category.key, key)
            }))
        };
    });
    const backgrounds = CHARACTER_CREATION_BACKGROUND_OPTIONS.map(option => ({
        ...option,
        value:draft.backgrounds[option.key],
        description:option.levels[draft.backgrounds[option.key]] ?? option.levels[0],
        levelOptions:option.levels.map((description, value) => ({value, description, selected:value === draft.backgrounds[option.key]}))
    }));
    const backgroundSummary = backgrounds.filter(background => background.value > 0)
        .map(background => `${background.label} ${background.value}`).join(", ") || "None selected";
    const resourcesEconomy = RESOURCE_ECONOMY[draft.backgrounds.resources] ?? RESOURCE_ECONOMY[0];
    const pathwayAttributeAmounts = new Map(pathwayAttributeOptions.map(option => [option.key, option.amount]));
    const attributeSummary = attributeGroups.flatMap(group => group.attributes.map(attribute => {
        const total = attribute.value + (pathwayAttributeAmounts.get(`${group.key}.${attribute.key}`) ?? 0);
        return `${attribute.label} ${total}`;
    })).join(", ");
    const abilitySummary = abilities.flatMap(group => group.entries
        .filter(entry => entry.value > 0)
        .map(entry => `${entry.label} ${entry.value}`)).join(", ") || "None selected";
    const advantageSummary = chosenItems.map(item => `${item.name} (${item.polarity === "disadvantage" ? `+${item.points}` : `−${item.points}`})`).join(", ") || "None selected";
    const importances = ["Primary", "Secondary", "Tertiary"].map(value => ({value, label:value}));
    const pages = [
        {number:1, label:"Tier"}, {number:2, label:"Archetype & Determination"},
        {number:3, label:"Backgrounds"}, {number:4, label:"Attributes"},
        {number:5, label:"Abilities"}, {number:6, label:"Advantages"},
        {number:7, label:"Pathway & Sequence"}, {number:8, label:"Summary"}
    ].map(page => ({...page, selected:draft.page === page.number, hidden:page.number === 7 && draft.tier === "Mundane"}));
    const validImportance = values => new Set(values).size === values.length;
    const importanceValid = validImportance(Object.values(draft.attributeImportance)) && validImportance(Object.values(draft.abilityImportance));
    const abilitiesWithinCap = abilities.every(group => group.entries.every(entry => entry.value <= entry.max));
    const pathwayRequired = draft.tier !== "Mundane";
    const pathwaySelected = !pathwayRequired || Boolean(draft.pathway && sequenceOptions.some(option => option.number === effectiveSequence));
    const attributeValuesWithinCap = attributeGroups.every(group => group.attributes.every(attribute => attribute.value <= attributeCap));
    return {
        active:draft.active,
        draft,
        pages,
        tierOptions:Object.entries(CHARACTER_CREATION_TIERS).map(([value, entry]) => ({value, label:entry.label, selected:draft.tier === value})),
        tier,
        backgrounds,
        backgroundSummary,
        resourcesEconomy,
        attributeGroups,
        attributeCap,
        attributeSummary,
        abilities,
        abilitySummary,
        advantageSummary,
        importanceOptions:importances,
        advantageItems:chosenItems,
        pathway:draft.pathway,
        sequenceOptions,
        pathwayAttributeOptions,
        pathwayAttributeSummary,
        startingSequenceLabel:tier.startingSequence === null ? "None" : `Sequence ${tier.startingSequence}`,
        sequenceCapLabel:tier.sequenceCap === null ? "Sequence buying forbidden" : `Sequence ${tier.sequenceCap}`,
        effectiveSequence,
        costs,
        hasPreviousPage:draft.page > 1,
        hasNextPage:draft.page < 8,
        previousPage:draft.tier === "Mundane" && draft.page === 8 ? 6 : draft.page - 1,
        nextPage:draft.tier === "Mundane" && draft.page === 6 ? 8 : draft.page + 1,
        canCreate:costs.remaining >= 0 && importanceValid && pathwaySelected && attributeValuesWithinCap && abilitiesWithinCap,
        validationMessage:costs.remaining < 0
            ? `Over budget by ${Math.abs(costs.remaining)} customization point${Math.abs(costs.remaining) === 1 ? "" : "s"}.`
            : !importanceValid ? "Assign Primary, Secondary, and Tertiary once in each category group."
                : !attributeValuesWithinCap ? `Attribute scores must be at or below the creation cap of ${attributeCap}.`
                    : !abilitiesWithinCap ? "Dangerous Knowledge ratings exceed the current Sequence cap. Lower them or choose a more advanced Sequence."
                : !pathwaySelected ? "Drop a Pathway and choose a Sequence allowed by this tier."
                    : ""
    };
}

export async function finishCharacterCreation(actor, source) {
    const draft = normalizeCharacterCreationDraft(source);
    const costs = getCharacterCreationCosts(draft);
    const tier = CHARACTER_CREATION_TIERS[draft.tier];
    if (costs.remaining < 0) throw new Error("Character creation is over budget.");
    if (draft.tier !== "Mundane" && !draft.pathway) throw new Error("A Pathway is required for this tier.");

    const pathwayItem = draft.tier !== "Mundane" && draft.pathway ? await fromUuid(draft.pathway.uuid) : null;
    const sequence = draft.tier === "Mundane" ? null : Number(draft.sequence ?? tier.startingSequence);
    if (draft.tier !== "Mundane" && (pathwayItem?.type !== "Pathway" || !Array.from(pathwayItem.system.sequences ?? []).some(entry => Number(entry.number) === sequence))) {
        throw new Error("The selected Pathway or Sequence is no longer available.");
    }
    if (sequence !== null && sequence > 5 && ["Cosmology", "Mysticism", "Occult"].some(key => safeInt(draft.abilityScores.knowledges[key], 0, 0, 5) > 3)) {
        throw new Error("Dangerous Knowledge ratings are capped at 3 above Sequence 5.");
    }

    const superGift = draft.advantages.some(entry => entry.name.trim().toLocaleLowerCase() === "supernatural gift" && entry.polarity !== "disadvantage");
    const attributeCap = superGift ? 6 : 5;
    const update = {
        "system.details.archetype":draft.archetype.trim(),
        "system.determination.determination.max":draft.determination,
        "system.determination.determination.temp":draft.determination,
        "system.determination.stability.value":0,
        "system.determination.stability.collapseApplied":false,
        "system.determination.stability.history":[],
        "system.determination.control.value":0,
        "system.determination.transgressions.value":null,
        "system.determination.transgressions.residuePending":false,
        "system.determination.transgressions.overflow":0,
        "system.pathway.tier":tier.actorTier,
        "system.pathway.sequence.number":sequence,
        "system.pathway.sequence.sequencePoints":sequence === null ? 1 : 10 - sequence,
        "system.pathway.sequence.digestion":0,
        "system.pathway.sequence.digestionMax":100,
        "system.pathway.sequence.digestionMaxLocked":true,
        "system.pathway.sequence.digestionOverflow":0,
        "system.pathway.sequence.name":"",
        "system.pathway.actingMethod":"",
        "system.pathway.anchors":"",
        "system.pathway.anchorEntries":[],
        "system.pathway.pathway.name":pathwayItem?.name ?? "",
        "system.pathway.pathway.profile":pathwayItem?.system?.profile ?? "",
        "system.pathway.pathway.authority":pathwayItem?.system?.authorities ?? "",
        "system.health.integrity.max":6,
        "system.health.integrity.value":6,
        "system.health.damage.bashing":0,
        "system.health.damage.lethal":0,
        "system.health.damage.aggravated":0,
        "system.health.damage.woundlevel":"",
        "system.health.damage.woundpenalty":0,
        "system.details.totalExperience":0,
        "system.socialCombat.strain":0,
        "system.inventory.wallet.balancePence":0,
        "system.inventory.wallet.ledger":[],
        "system.attributes.locked":false,
        "system.abilities.locked":false
    };

    for (const [conditionGroup, conditions] of Object.entries(actor.system.conditions ?? {})) {
        if (!conditions || typeof conditions !== "object") continue;
        for (const [key, value] of Object.entries(conditions)) {
            if (typeof value === "boolean") update[`system.conditions.${conditionGroup}.${key}`] = false;
            else if (typeof value === "number") update[`system.conditions.${conditionGroup}.${key}`] = 0;
        }
    }

    for (const option of CHARACTER_CREATION_BACKGROUND_OPTIONS) {
        update[`system.backgrounds.${option.key}.value`] = draft.backgrounds[option.key];
        update[`system.backgrounds.${option.key}.legendary`] = 0;
    }
    update["system.backgrounds.locked"] = false;

    for (const category of ATTRIBUTE_CATEGORIES) {
        update[`system.attributes.${category.key}.importance`] = draft.attributeImportance[category.key];
        for (const key of category.members) {
            const path = `system.attributes.${category.key}.${key}`;
            update[`${path}.value`] = Math.min(attributeCap, draft.attributeScores[category.key][key]);
            update[`${path}.bonus`] = 0;
            update[`${path}.max`] = attributeCap;
            update[`${path}.baseCap`] = attributeCap;
            update[`${path}.cap`] = attributeCap;
            update[`${path}.advancements.active`] = false;
            update[`${path}.advancements.levelsGained`] = 0;
            update[`${path}.advancements.pathwayLevels`] = 0;
            update[`${path}.advancements.pathwayScoreLevels`] = 0;
            update[`${path}.advancements.pathwayCeiling`] = null;
        }
    }
    for (const category of ABILITY_CATEGORIES) {
        update[`system.abilities.${category.key}.importance`] = draft.abilityImportance[category.key];
        for (const key of Object.keys(actor.system.abilities?.[category.key] ?? {})) {
            if (key === "importance" || key === "locked") continue;
            update[`system.abilities.${category.key}.${key}.value`] = safeInt(draft.abilityScores[category.key]?.[key], 0, 0, 5);
            update[`system.abilities.${category.key}.${key}.bonus`] = 0;
        }
    }

    update["system.inventory.wallet.balancePence"] = RESOURCE_ECONOMY[draft.backgrounds.resources]?.pence ?? 0;
    await actor.update(update);

    if (pathwayItem) {
        const pathwayAttributeOptions = getCreationPathwayAttributeOptions(draft, pathwayItem, attributeCap);
        const attributeScores = Object.fromEntries(pathwayAttributeOptions.map(option => [option.key, option.amount]));
        await assignPathwayToActor(actor, pathwayItem, {attributeScores});
        const scaling = getPathwayProfileScaling(pathwayItem.system.profile, sequence);
        if (scaling) {
            await actor.update({
                "system.health.integrity.max":scaling.integrity,
                "system.health.integrity.value":scaling.integrity,
                "system.pathway.spirituality.max":scaling.spirituality,
                "system.pathway.spirituality.value":scaling.spirituality,
                "system.backgrounds.spirituality.legendary":Math.max(0, 5 - sequence)
            });
        }
    } else {
        await actor.update({
            "system.pathway.pathway.name":"",
            "system.pathway.pathway.profile":"",
            "system.pathway.pathway.authority":"",
            "system.pathway.spirituality.max":0,
            "system.pathway.spirituality.value":0
        });
        await actor.unsetFlag("Beyond", "pathwaySourceUuid");
    }

    for (const selected of draft.advantages) {
        const item = await fromUuid(selected.uuid);
        if (!item || !["Advantage", "Disadvantage"].includes(item.type)) continue;
        if (item.parent?.uuid === actor.uuid || Array.from(actor.items).some(owned => owned.getFlag?.("Beyond", "creationSourceUuid") === item.uuid)) continue;
        const data = item.toObject();
        delete data._id;
        data.flags ??= {};
        data.flags.Beyond = {...data.flags.Beyond, creationSourceUuid:item.uuid};
        await actor.createEmbeddedDocuments("Item", [data]);
    }

    await actor.setFlag("Beyond", CHARACTER_CREATION_ANSWERED_FLAG, true);
    await actor.unsetFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG);
    return {tier, sequence, costs};
}
