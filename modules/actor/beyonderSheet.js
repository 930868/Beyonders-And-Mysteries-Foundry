
import {rollD10Pool} from "../rolls/roll.js";
import {assignPathwayToActor, getPathwayAttributeCeiling, getPathwayAttributeScoreOptions, getPathwayItemForActor} from "./features/progression/pathwayProgression.js";
import {grantEligibleBeyonderPowers} from "./features/powers/beyonderPowerProgression.js";
import {
    getAvailableDeterminationMaximum,
    getConditionActionBlockReason,
    isConditionIgnored,
    getEffectiveDeterminationMax,
    getMentalDamageCondition,
    getIntegrityPenalty,
    getLossOfControlRollRules,
    getInventoryLoadOverage,
    isSanityCollapse,
    getStabilityValue,
    getSpiritualityInvestmentLimit,
    getSpiritualityMaximum,
    getUsableSpirituality
} from "./features/progression/progressionRules.js";
import {
    getSpiritualityRecovery,
    getSpiritualityDrawFlag,
    SPIRITUALITY_DRAW_LEGACY_FLAGS
} from "./features/progression/spiritualityRecovery.js";
import {getSequenceTier} from "../models/pathwayItem.js";
import {getPathwayProfileScaling} from "../models/pathwayProfiles.js";
import {
    CHARACTER_CREATION_ANSWERED_FLAG,
    CHARACTER_CREATION_DRAFT_FLAG,
    buildCharacterCreationContext,
    createCharacterCreationDraft,
    finishCharacterCreation,
    normalizeCharacterCreationDraft
} from "./features/creation/characterCreation.js";
import {captureSheetViewState, preserveSheetViewState} from "../sheets/sheetViewState.js";
import {
    allocateMythicDice,
    applyMythicalFormTokenSize,
    advanceMythicalFormRound,
    getMythicalCreatureForm,
    getMythicalFormLockedSpirituality,
    reduceMythicalFormLockedSpirituality,
    getMythicalFormIntegrity,
    getMythicalFormStageLimit,
    getMythicalFormTokenSizeOptions,
    getMythicProficiencyDifficultyReduction,
    recordMythicalFormSpiritualitySpend,
    restoreMythicalFormTokenSize,
    MYTHICAL_CREATURE_FORM_FLAG,
    MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG,
    MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG,
    MYTHICAL_FORM_RECOVERY_FLAG,
    MYTHICAL_FORM_WILL_FLAG
} from "./features/mysticism/mythicalCreatureForm.js";
import {
    getRitualMagicPageContext,
    getRitualParameters,
    RITUAL_MAGIC_FLAG,
    RITUAL_OPEN_STABILITY_PENALTY_FLAG,
    RITUAL_HONORIFIC_OPTIONS,
    RITUAL_SACRIFICE_OPTIONS,
    RITUAL_STEPS,
    RITUAL_TARGET_OPTIONS
} from "./features/mysticism/ritualMagic.js";
import {
    createDivinationGMRequest,
    DIVINATION_METHODS,
    DIVINATION_QUESTIONS,
    getDivinationPageContext
} from "./features/mysticism/divination.js";
import {getConvergenceState} from "./features/mysticism/convergence.js";
import {getApplicableAdvantageRollModifiers, getSealedArtifactModifierSources} from "../models/advantage.js";
import {
    getSealedArtifactFlawLabel,
    getSealedArtifactFlawRule,
    getSealedArtifactGradeLabel,
    getSealedArtifactTierLabel,
    getSealedArtifactUseRules,
    getSealedArtifactFlaws,
    SEALED_ARTIFACT_ACTIVE_POOL_TYPES
} from "../models/sealedArtifacts.js";
import {getActorRollModifiers, hasAbilityCategoryChange, getDigestionTarget} from "./features/rolls/rollModifiers.js";
import {applyConfiguredIntegrityRecovery, applyIntegrityHealing} from "./features/integrity/integrityRecovery.js";
import {applyDamage, isSpiritualDamageBacklashActive, withIntegrityUpdateLock} from "./features/integrity/damageApplication.js";
import {getMentalDamageBufferMaximum} from "./features/integrity/mentalDamageBuffer.js";
import {getMentalDamageRecovery, getWorldDayIndex, recoverMentalDamage} from "./features/integrity/mentalDamageRecovery.js";
import {
    finishIntegrityScene,
    getIntegrityState,
    getStayConsciousRollInfo,
    rollStayConscious,
    rollWoundPainSuppression,
    clearWoundPainSuppression,
    usesOnTheBrinkRules
} from "./features/integrity/integrityConsequences.js";
import {resolveIncomingDamage} from "./features/integrity/damageImmunities.js";
import {postEffectDurationSceneReminder} from "./features/combat/roundEndCards.js";
import {postConditionReminder} from "./features/combat/conditionReminders.js";
import {getCombatTurnStatus, updateCombatTurnStatus} from "./features/combat/combatTurnStatus.js";
import {
    COMBAT_CONCEALMENT_OPTIONS,
    COMBAT_COVER_OPTIONS,
    COMBAT_SIZE_OPTIONS,
    applyCombatTokenSize,
    getCombatPosition,
    updateCombatPosition
} from "./features/combat/combatPosition.js";
import {requestTargetOwner} from "./features/combat/targetOwnerRequests.js";
import {PHYSICAL_CONDITIONS, MENTAL_CONDITIONS} from "./features/combat/conditionCatalog.js";
import {ACTOR_FLAG_KEYS} from "./features/actorStateKeys.js";
import {getWorldSetting} from "../settings/worldSettings.js";
import {COMBAT_MANEUVER_OPTIONS, reloadWeapon, runWeaponAttack, useCombatManeuver} from "./features/inventory/inventoryCombat.js";
import {grantTiedItem, syncConditionalTiedItems} from "./features/inventory/tiedItems.js";
import {SOCIAL_ATTACK_VECTORS, SOCIAL_CONDITION_OPTIONS, SOCIAL_MANEUVER_OPTIONS, rollSocialInitiative, runSocialAttack} from "./features/social/socialCombat.js";
import {getComposureTrack} from "./features/social/socialCombatRules.js";
import {getWeaponRangeMeters, INVENTORY_DAMAGE_TYPES, WEAPON_PROPERTIES} from "../models/inventoryItems.js";
import {
    castEffectMaker,
    EFFECT_MAKER_ACTIVE_FLAG,
    EFFECT_MAKER_ATTEMPTS,
    EFFECT_MAKER_DEFAULT_STATE,
    EFFECT_MAKER_PRESETS_FLAG,
    getEffectMakerAttemptDifficulty,
    getEffectMakerBonusDescription,
    getEffectMakerConditionDescription,
    getEffectMakerConditionOptions,
    getEffectMakerDeterminationLimit,
    getEffectMakerDamageDescription,
    getEffectMakerDurationLabel,
    getEffectMakerSpiritualityReductionLimit,
    getEffectMakerTargetDescription,
    prepareEffectMakerSheetContext,
    removeEffectMakerActiveEffect
} from "./features/powers/effectMaker.js";
import {
    BEYONDER_POWER_ABILITY_OPTIONS,
    BEYONDER_POWER_ATTRIBUTE_OPTIONS,
    BEYONDER_POWER_BASE_POOL_TYPES,
    getEffectiveBeyonderPowerSpiritualityCost,
    getBeyonderPowerAbilityModifiers,
    getBeyonderPowerAttributeModifiers,
    getEffectiveBeyonderPowerVersion,
    normalizeBeyonderPowerTags,
    normalizeNewResource,
    getNewResourceEntries,
    normalizePowerToggles,
    NEW_RESOURCE_VALUES_FLAG,
    POWER_TOGGLE_STATES_FLAG
} from "../models/beyonderPower.js";

const {HandlebarsApplicationMixin} = foundry.applications.api;
const {ActorSheetV2} = foundry.applications.sheets;
const INVENTORY_ITEM_TYPES = new Set(["Weapon", "Armor", "Other", "Container"]);
const CHARACTER_JOURNAL_FLAG = "characterJournalEntryUuid";

function getPowerEnhancementsForChat(power) {
    return Array.from(power?.system?.upgrades ?? [])
        .map(upgrade => ({
            sequence:Number(upgrade?.sequence),
            description:String(upgrade?.description ?? "").trim()
        }))
        .filter(enhancement => Number.isInteger(enhancement.sequence) && enhancement.sequence >= 0 && enhancement.description)
        .sort((a, b) => b.sequence - a.sequence);
}

function renderPowerEnhancementsChatHtml(power) {
    const enhancements = getPowerEnhancementsForChat(power);
    if (!enhancements.length) return "";

    return `
        <details class="beyond-roll-power-enhancements">
            <summary>Enhancements</summary>
            <div class="beyond-roll-power-enhancement-list" aria-label="Higher Sequence Enhancements">
                ${enhancements.map(enhancement => `
                    <details>
                        <summary>S.${foundry.utils.escapeHTML(String(enhancement.sequence))}</summary>
                        <p>${foundry.utils.escapeHTML(enhancement.description)}</p>
                    </details>
                `).join("")}
            </div>
        </details>
    `;
}

class InlineCharacterJournalSheet extends foundry.applications.sheets.journal.JournalEntrySheet {
    constructor(document, mount, pageId = null) {
        super({
            document,
            pageId:pageId || undefined,
            window:{positioned:false, resizable:false}
        });
        this._characterJournalMount = mount;
    }

    async _insertElement(element) {
        const mount = this._characterJournalMount;
        if (!mount?.isConnected) throw new Error("The character Journal page is not available.");
        element.classList.add("beyond-inline-journal-sheet");
        Object.assign(element.style, {
            position:"relative",
            inset:"auto",
            left:"auto",
            top:"auto",
            width:"100%",
            height:"100%",
            minWidth:"0",
            minHeight:"0",
            maxWidth:"100%",
            maxHeight:"100%",
            transform:"none"
        });
        mount.replaceChildren(element);
    }

    async _removeElement(element) {
        if (element && this._characterJournalMount?.contains(element)) {
            element.remove();
            return;
        }
        await super._removeElement(element);
    }
}

function getNarrativeSceneKey(actor) {
    const sceneId = String(canvas?.scene?.id ?? game.scenes?.current?.id ?? "world");
    const sceneCount = Math.max(0, Math.trunc(Number(actor?.getFlag?.("Beyond", ACTOR_FLAG_KEYS.narrativeSceneCount)) || 0));
    return `${sceneId}:${sceneCount}`;
}

function getPathwayAnchorEntries(actor) {
    const stored = Array.from(actor?.system?.pathway?.anchorEntries ?? [])
        .map((entry, index) => ({
            id:String(entry?.id ?? `anchor-${index}`),
            name:String(entry?.name ?? "").trim(),
            type:["personalBond", "personalObject", "routine", "believers", "communityFaithOrder"].includes(String(entry?.type ?? ""))
                ? String(entry.type)
                : "personalBond",
            typeLabel:PATHWAY_ANCHOR_TYPES[String(entry?.type ?? "personalBond")] ?? "Personal Bond",
            description:String(entry?.description ?? "")
        }))
        .filter(entry => entry.name);
    if (stored.length) return stored;
    const legacy = String(actor?.system?.pathway?.anchors ?? "").trim();
    if (!legacy) return [];
    return legacy.split(/\r?\n/).map((name, index) => ({id:`legacy-anchor-${index}`, name:name.trim(), type:"personalBond", typeLabel:"Personal Bond", description:""})).filter(entry => entry.name);
}

const PATHWAY_ANCHOR_TYPES = Object.freeze({
    personalBond:"Personal Bond",
    personalObject:"Personal Object",
    routine:"Routine",
    believers:"Believers",
    communityFaithOrder:"Community of Faith and Order"
});

function getActiveAnchorLimit(actor) {
    const maximumDetermination = Math.max(0, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0));
    const humanAnchor = Array.from(actor?.items ?? []).some(item =>
        item.type === "Advantage" && String(item.name ?? "").trim().toLocaleLowerCase() === "human anchor"
    ) ? 1 : 0;
    return Math.ceil(maximumDetermination / 2) + humanAnchor;
}

function renderAnchorChoices(entries, maximum, prefix) {
    if (!entries.length) return `<small>No anchors recorded on the Pathway page.</small>`;
    return `<div class="progression-anchor-choices">${entries.map(entry => `
        <label><input type="checkbox" name="${prefix}${foundry.utils.escapeHTML(entry.id)}" data-anchor-choice="${prefix}" value="1"><span>${foundry.utils.escapeHTML(entry.name)}</span></label>
    `).join("")}</div><small>Choose up to ${maximum} active anchor${maximum === 1 ? "" : "s"}.</small>`;
}

function countSelectedAnchors(formData, entries, maximum, prefix) {
    return Math.min(maximum, entries.filter(entry => {
        const value = formData?.[`${prefix}${entry.id}`];
        return value === true || value === "true" || value === "on" || value === "1";
    }).length);
}

function getBackgroundDotFillRating(actor, name) {
    const background = actor?.system?.backgrounds?.[name] ?? {};
    const baseRating = Math.max(0, Math.min(5, Math.trunc(Number(background.value) || 0)));
    if (name === "spirituality") return baseRating;
    const legendaryLevels = Math.max(0, Math.min(5, Math.trunc(Number(background.legendary) || 0)));
    return legendaryLevels > 0 ? 5 + legendaryLevels : baseRating;
}

const ABILITY_ATTRIBUTE_OPTIONS = [
    {key: "strength", label: "Strength", category: "physical"},
    {key: "dexterity", label: "Dexterity", category: "physical"},
    {key: "stamina", label: "Stamina", category: "physical"},
    {key: "presence", label: "Presence", category: "social"},
    {key: "manipulation", label: "Manipulation", category: "social"},
    {key: "appearance", label: "Appearance", category: "social"},
    {key: "perception", label: "Perception", category: "mental"},
    {key: "intelligence", label: "Intelligence", category: "mental"},
    {key: "wisdom", label: "Wisdom", category: "mental"}
];

const INTERLUDE_XP_HISTORY_FLAG = "interludeXpHistory";
const INTERLUDE_BACKGROUND_LABELS = Object.freeze({
    allies:"Allies",
    contacts:"Contacts",
    spirituality:"Spirituality",
    inheritance:"Inheritance",
    beyonderOrganization:"Beyonder Organization",
    influence:"Influence",
    mentor:"Mentor",
    resources:"Resources"
});

function getInterludeAdvancementOptions(actor) {
    const options = [];
    const sequence = Number(actor?.system?.pathway?.sequence?.number);
    for (const attributeOption of BEYONDER_POWER_ATTRIBUTE_OPTIONS) {
        const attribute = actor?.system?.attributes?.[attributeOption.category]?.[attributeOption.value];
        if (!attribute) continue;
        const current = Math.max(0, Math.trunc(Number(attribute.value) || 0));
        const cap = Math.min(10, Math.max(0, Math.trunc(Number(attribute.cap ?? attribute.max) || 0)));
        if (current >= cap) continue;
        options.push({
            value:`attribute:${attributeOption.category}.${attributeOption.value}`,
            group:"Attributes",
            label:`${attributeOption.label}: ${current} to ${current + 1} (${current * 4} XP)`,
            cost:current * 4,
            current,
            next:current + 1,
            kind:"attribute"
        });
    }

    for (const abilityOption of BEYONDER_POWER_ABILITY_OPTIONS) {
        const [category, name] = String(abilityOption.value).split(".");
        const ability = actor?.system?.abilities?.[category]?.[name];
        if (!ability) continue;
        const current = Math.max(0, Math.trunc(Number(ability.value) || 0));
        const sequenceLimit = ability.dangerous && (!Number.isInteger(sequence) || sequence >= 6) ? 3 : 5;
        const cap = Math.min(5, Math.max(0, Math.trunc(Number(ability.max) || 5)), sequenceLimit);
        if (current >= cap) continue;
        const cost = current === 0 ? 3 : current * 2;
        options.push({
            value:`ability:${category}.${name}`,
            group:"Abilities",
            label:`${abilityOption.label}: ${current} to ${current + 1} (${cost} XP)`,
            cost,
            current,
            next:current + 1,
            kind:"ability"
        });
    }

    const determination = Math.max(0, Math.min(10, Math.trunc(Number(actor?.system?.determination?.determination?.max) || 0)));
    if (determination < 10) {
        const cost = Math.max(1, determination);
        options.push({
            value:"determination",
            group:"Determination",
            label:`Maximum Determination: ${determination} to ${determination + 1} (${cost} XP)`,
            cost,
            current:determination,
            next:determination + 1,
            kind:"determination"
        });
    }

    for (const [name, background] of Object.entries(actor?.system?.backgrounds ?? {})) {
        if (name === "locked" || !background) continue;
        const baseRating = Math.max(0, Math.min(5, Math.trunc(Number(background.value) || 0)));
        const current = name === "spirituality"
            ? baseRating
            : Math.max(baseRating, Math.min(10, Math.trunc(Number(background.legendary) || 0) + (Number(background.legendary) > 0 ? 5 : 0)));
        const cap = name === "spirituality" ? 5 : 10;
        if (current >= cap) continue;
        const cost = Math.max(1, current) * 2;
        options.push({
            value:`background:${name}`,
            group:"Backgrounds",
            label:`${INTERLUDE_BACKGROUND_LABELS[name] ?? name}: ${current} to ${current + 1} (${cost} XP)`,
            cost,
            current,
            next:current + 1,
            kind:"background"
        });
    }

    return options;
}

const EXHAUSTION_DESCRIPTION = "Accumulates levels of Exhaustion from 1 to 3. If checked without a number, it is level 1. Level 1: −2d on physical rolls and −1 to the usable Spirituality pool. Level 2: −3d on physical rolls, −1d on all other rolls, and −2 to the usable pool. Level 3: −4d on physical rolls, −2d on all other rolls, and −3 to the usable pool; cannot run or take a complex action.";


const STABILITY_TRIGGER_RULES = [
    {label:"Witnessing the violent death of a stranger", difficulty:4, effects:[{type:"determinationTemp", amount:1}]},
    {label:"Witnessing the violent death of an ally, family member, or anchor", difficulty:6, effects:[{type:"stability", amount:1}]},
    {label:"Suffering mutilation or reaching Crippled", difficulty:6, effects:[{type:"stability", amount:1}]},
    {label:"Seeing a Beyonder Creature, mystical monster, or undead in action", difficulty:6, effects:[{type:"stability", amount:1}]},
    {label:"Reading forbidden knowledge unfiltered", difficulty:8, effects:[{type:"stability", amount:1}]},
    {label:"Using an above-tier Sealed Artifact or breaking its sealing protocol", difficulty:8, effects:[{type:"stability", amount:2}, {type:"transgression", amount:2, always:true}]},
    {label:"Hearing the Original Creator, a Great Old One, or an unauthorized honorific name", difficulty:8, effects:[{type:"stability", amount:2}]},
    {label:"Looking directly at a Demigod in Mythical Creature Form", difficulty:8, effects:[{type:"stability", amount:2}]},
    {label:"Witnessing an Angel or largely conceptual body manifest", difficulty:10, effects:[{type:"stability", amount:3}]},
    {label:"Projecting into the Cosmos or contemplating an Outer Deity without protection", difficulty:10, effects:[{type:"stability", amount:3}, {type:"determinationMax", amount:1}]},
    {label:"Contemplating a Sefirah or True God exercising full Authority", difficulty:10, effects:[{type:"stability", amount:7}, {type:"determinationMax", amount:1}], collapseBelowSixSequencePoints:true}
];

const WALLET_CURRENCY_PENCE = {
    pounds:240,
    soli:12,
    pence:1
};

const INVENTORY_CRAFTING_SETUP_FLAG = "inventoryCraftingSetup";
const INVENTORY_CRAFTING_TASK_FLAG = "inventoryCraftingTask";
const EXTENDED_ROLL_HISTORY_FLAG = "extendedRollHistory";

const CRAFTING_TEMPLATES = {
    regular:[
        {key:"simple", label:"Simple mundane", examples:"Blades, ordinary ammunition, rope", summary:"Difficulty 4 · Target 3 · 1 hour per roll", difficulty:4, target:3, timePerRollHours:1, timeLabel:"1 hour"},
        {key:"enhanced", label:"Enhanced mundane", examples:"Balanced weapon, lenses, lock", summary:"Difficulty 6 · Target 6 · 4 hours per roll", difficulty:6, target:6, timePerRollHours:4, timeLabel:"4 hours"},
        {key:"masterwork", label:"Masterwork or military", examples:"Precision rifle, tailored armor", summary:"Difficulty 8 · Target 12 · 1 day per roll", difficulty:8, target:12, timePerRollHours:24, timeLabel:"1 day"},
        {key:"custom", label:"Custom template", custom:true}
    ],
    mystical:[
        {key:"talisman", label:"Simple talisman or elixir", summary:"Narrator-led roleplay · Difficulty 6 · Target 8 · 2 hours per roll · 3 Spirituality · 1 use", difficulty:6, target:8, timePerRollHours:2, timeLabel:"2 hours", spiritualityTarget:3, uses:"1", roleplay:true},
        {key:"protective", label:"Protective amulet or mystical tool", summary:"Difficulty 6 · Target 12 · 6 hours per roll · 6 Spirituality · 3 uses", difficulty:6, target:12, timePerRollHours:6, timeLabel:"6 hours", spiritualityTarget:6, uses:"3"},
        {key:"receptacle", label:"Ritual receptacle", summary:"Narrator-led roleplay · 10 Spirituality · Permanent", roleplay:true},
        {key:"prototype", label:"Mid-Sequence prototype", summary:"Difficulty 8 · Target 24 · 3 days per roll · 15 Spirituality · 1 use", difficulty:8, target:24, timePerRollHours:72, timeLabel:"3 days", spiritualityTarget:15, uses:"1"},
        {key:"sealed", label:"Sealing a Characteristic, Grade 3 or 2", summary:"Difficulty 10 · Target 30 · 1 week per roll · 20 Spirituality · Sealed Artifact", difficulty:10, target:30, timePerRollHours:168, timeLabel:"1 week", spiritualityTarget:20, uses:"Creates a Sealed Artifact Item (added later)"},
        {key:"custom", label:"Custom template", custom:true}
    ]
};

function formatCraftingHours(hours) {
    const value = Math.max(0, Number(hours) || 0);
    if (value >= 168 && value % 168 === 0) {
        const weeks = value / 168;
        return `${weeks} week${weeks === 1 ? "" : "s"}`;
    }
    if (value >= 24 && value % 24 === 0) {
        const days = value / 24;
        return `${days} day${days === 1 ? "" : "s"}`;
    }
    return `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} hour${value === 1 ? "" : "s"}`;
}

const WEEKLY_INCOME_BY_RESOURCES = [
    {amount:0, currency:"pence", pence:0, label:"Nothing"},
    {amount:15, currency:"soli", pence:180, label:"15 Soli"},
    {amount:60, currency:"soli", pence:720, label:"60 Soli"},
    {amount:12, currency:"pounds", pence:2880, label:"12 Pounds"},
    {amount:60, currency:"pounds", pence:14400, label:"60 Pounds"},
    {amount:500, currency:"pounds", pence:120000, label:"500 Pounds"}
];

function formatWalletMoney(totalPence) {
    const total = Math.trunc(Number(totalPence) || 0);
    const sign = total < 0 ? "-" : "";
    let remaining = Math.abs(total);
    const pounds = Math.floor(remaining / WALLET_CURRENCY_PENCE.pounds);
    remaining %= WALLET_CURRENCY_PENCE.pounds;
    const soli = Math.floor(remaining / WALLET_CURRENCY_PENCE.soli);
    const pence = remaining % WALLET_CURRENCY_PENCE.soli;
    const parts = [];

    if (pounds) parts.push(`${pounds} Pound${pounds === 1 ? "" : "s"}`);
    if (soli) parts.push(`${soli} Soli`);
    if (pence) parts.push(`${pence} Pence`);
    if (!parts.length) return "0 Pence";
    return `${sign}${parts.join(", ")}`;
}

function formatSignedBonus(value) {
    const number = Math.trunc(Number(value) || 0);
    return `${number >= 0 ? "+" : ""}${number}`;
}

function getInventoryModifierDescriptions(section, options) {
    const descriptions = [];
    for (const option of options) {
        const setting = section?.[option.fieldKey];
        if (setting?.enabled !== true) continue;
        const effects = [];
        const dice = Math.trunc(Number(setting.modifier) || 0);
        const difficulty = Math.max(0, Math.trunc(Number(setting.difficultyReduction) || 0));
        const automatic = Math.max(0, Math.trunc(Number(setting.automaticSuccesses) || 0));
        if (dice) effects.push(`${formatSignedBonus(dice)}d`);
        if (difficulty) effects.push(`-${difficulty} difficulty`);
        if (automatic) effects.push(`+${automatic} automatic successes`);
        if (setting.doubleDice) effects.push("Double the Dice");
        descriptions.push({label:option.label, effects:effects.join(", "), description:String(setting.description ?? "")});
    }
    return descriptions;
}

function getEffectivePowerSequence(powerSystem, currentSequence) {
    return getEffectiveBeyonderPowerVersion(powerSystem, currentSequence).sequence;
}

function getDigestionImagePath(value, maximum = 100) {
    const digestion = Math.max(0, Math.trunc(Number(value) || 0));
    const digestionTarget = Math.max(0, Math.trunc(Number(maximum) || 0));
    const percentage = digestionTarget > 0
        ? digestion / digestionTarget * 100
        : digestion > 0 ? 100 : 0;
    const image = percentage < 10
        ? "Empty"
        : String(percentage >= 100 ? 100 : Math.floor(percentage / 10) * 10);
    return `systems/Beyond/assets/digestion/${image}.svg`;
}

function getMythicalFormDisplayName(sequence) {
    return ({
        4:"Incomplete Mythical Creature Form",
        3:"Stable Incomplete Mythical Creature Form",
        2:"Complete Mythical Creature Form",
        1:"Complete Angelic Mythical Creature Form",
        0:"Divine Form"
    })[Number(sequence)] ?? "Mythical Creature Form";
}

function getMythicalFormButtonName(sequence) {
    return Number(sequence) >= 3
        ? "Incomplete Mythical Creature Form"
        : "Complete Mythical Creature Form";
}

function getPathwayTierValue(sequence) {
    if (sequence === 0) return "Above";
    if (sequence >= 1 && sequence <= 4) return "High";
    if (sequence >= 5 && sequence <= 7) return "Mid";
    return "Low";
}

function getStabilityOutcomeLabel(entry) {
    const labels = {
        stability:amount => `Stability +${amount}`,
        stabilityRecovery:amount => `Stability -${amount}`,
        derangement:amount => amount > 0 ? `Derangement x${amount} (add manually)` : "Derangement (add item manually)",
        transgression:amount => `Transgression +${amount}`,
        determinationMax:amount => `Maximum Determination −${amount}`,
        determinationTemp:amount => `Temporary Determination −${amount}`
    };

    const outcomes = Array.isArray(entry.outcomes)
        ? entry.outcomes
        : entry.outcome && !["none", "pending", "multiple"].includes(String(entry.outcome))
            ? [{type:entry.outcome, amount:entry.outcomeAmount}]
            : [];

    if (outcomes.length) {
        return outcomes.map(outcome => labels[outcome.type]?.(Number(outcome.amount) || 0)).filter(Boolean).join("; ");
    }
    if (entry.outcome === "pending") return "Consequence not selected";
    return "";
}

export class BeyonderSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ["beyond", "beyonder"],
        position: {width: 950, height: 900},
        window: {
            title: "",
            resizable: true,
            minimizable: true
        },
        form: {
            ...super.DEFAULT_OPTIONS.form,
            submitOnChange: true,
            closeOnSubmit: false
        }
    };

    get title() {
        return this.actor.name;
    }

    static PARTS = {
        form: {
            template: "systems/Beyond/templates/actor/beyonder/sheet.hbs",
            templates: [
                "systems/Beyond/templates/actor/beyonder/sections/attributes.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/resources.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/pathway.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/progression.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/beyonder.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/mysticism.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/social.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/inventory.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/journal.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/interlude.hbs",
                "systems/Beyond/templates/actor/beyonder/sections/character-creation.hbs",
                "systems/Beyond/templates/actor/shared/effect-maker-controls.hbs"
            ]
        }
    };

    _saveScrollPosition() {
        captureSheetViewState(this);
    }

    _showPage(page) {
        if (!page) return;
        const enteringInterlude = page === "interlude" && this._activePage !== "interlude";
        this._activePage = page;
        if (enteringInterlude && this.isEditable) void this._onInterludeEntered();
        this.element.querySelectorAll(".field-tab").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.page === page);
        });
        this.element.querySelectorAll(".sheet-page").forEach(section => {
            section.hidden = section.dataset.page !== page;
        });
        const footer = this.element.querySelector("[data-interlude-cat-footer]");
        if (footer) footer.hidden = page !== "interlude";
        preserveSheetViewState(this);
        if (page === "journal") {
            requestAnimationFrame(() => void this._openCharacterJournal());
        } else {
            void this._closeCharacterJournal();
        }
    }

    async _onInterludeEntered() {
        try {
            await this.actor.update({"system.mysticism.convergence.rollUsed":false});
            if (Number(this.actor.system?.determination?.control?.value) === 1) {
                await this._addTransgressionPoint();
            }
        } catch (error) {
            console.error("Beyond | Could not apply Interlude progression rules", error);
            ui.notifications.error("Could not update Interlude progression.");
        }
    }

    async _closeCharacterJournal() {
        const child = this._characterJournalChild;
        this._characterJournalChild = null;
        this._characterJournalChildUuid = "";
        if (!child?.rendered) return;
        try {
            await child.close();
        } catch (error) {
            console.warn("Beyond | Could not close the embedded character Journal", error);
        }
    }

    async _openCharacterJournal() {
        if (!this.rendered || this._activePage !== "journal") return;
        const uuid = String(this.actor.getFlag("Beyond", CHARACTER_JOURNAL_FLAG) ?? "").trim();
        if (!uuid) {
            await this._closeCharacterJournal();
            return;
        }
        if (this._characterJournalOpening) return this._characterJournalOpening;

        this._characterJournalOpening = (async () => {
            let journal;
            try {
                journal = await fromUuid(uuid);
            } catch (error) {
                console.warn("Beyond | Could not load the linked character Journal", error);
            }
            if (!this.rendered || this._activePage !== "journal" ||
                String(this.actor.getFlag("Beyond", CHARACTER_JOURNAL_FLAG) ?? "").trim() !== uuid) return;
            if (!journal || journal.documentName !== "JournalEntry" || !journal.testUserPermission(game.user, "OBSERVER")) {
                if (this._characterJournalChildUuid !== uuid) await this._closeCharacterJournal();
                ui.notifications.warn("The linked Journal Entry is unavailable or you do not have permission to view it.");
                return;
            }

            const host = this.element?.querySelector("[data-character-journal-host]");
            if (!host) return;
            if (this._characterJournalChildUuid === uuid && this._characterJournalChild) {
                if (this._characterJournalChild.rendered && this._characterJournalChild._characterJournalMount === host) return;
            }
            const pageId = this._characterJournalChildUuid === uuid
                ? this._characterJournalChild?.pageId ?? null
                : null;
            if (this._characterJournalChild) await this._closeCharacterJournal();
            if (!this.rendered || this._activePage !== "journal" ||
                String(this.actor.getFlag("Beyond", CHARACTER_JOURNAL_FLAG) ?? "").trim() !== uuid) return;

            const JournalEntrySheet = foundry.applications.sheets.journal.JournalEntrySheet;
            if (!JournalEntrySheet) {
                ui.notifications.error("Foundry's Journal sheet is unavailable.");
                return;
            }
            const child = new InlineCharacterJournalSheet(journal, host, pageId);
            this._characterJournalChild = child;
            this._characterJournalChildUuid = uuid;
            try {
                await this.renderChild(child, pageId ? {pageId} : {});
            } catch (error) {
                this._characterJournalChild = null;
                this._characterJournalChildUuid = "";
                console.error("Beyond | Could not render the character Journal inline", error);
                ui.notifications.error("Could not display the Foundry Journal in the character sheet.");
            }
        })();

        try {
            await this._characterJournalOpening;
        } finally {
            this._characterJournalOpening = null;
        }
    }

    _onClose(options) {
        return super._onClose(options);
    }

    async _onCharacterJournalSelectionChange(event) {
        if (!this.isEditable) return;
        const uuid = String(event.currentTarget?.value ?? "").trim();
        if (uuid) {
            let journal;
            try {
                journal = await fromUuid(uuid);
            } catch (error) {
                console.warn("Beyond | Could not validate the selected character Journal", error);
            }
            if (!journal || journal.documentName !== "JournalEntry" || !journal.testUserPermission(game.user, "OBSERVER")) {
                ui.notifications.warn("Choose a Foundry Journal Entry you can access.");
                event.currentTarget.value = String(this.actor.getFlag("Beyond", CHARACTER_JOURNAL_FLAG) ?? "");
                return;
            }
        }

        this._saveScrollPosition();
        await this._closeCharacterJournal();
        try {
            if (uuid) await this.actor.setFlag("Beyond", CHARACTER_JOURNAL_FLAG, uuid);
            else await this.actor.unsetFlag("Beyond", CHARACTER_JOURNAL_FLAG);
            await this.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not link the character Journal", error);
            ui.notifications.error("Could not save the linked Journal Entry.");
        }
    }

    _updateActorWithoutSheetRender(update) {
        this._sheetContextStale = true;
        const previousUpdate = this._pendingFastActorUpdate ?? Promise.resolve();
        const pendingUpdate = previousUpdate
            .catch(() => {})
            .then(() => this.actor.update(update, {render:false}));
        this._pendingFastActorUpdate = pendingUpdate;
        pendingUpdate.then(
            () => {
                if (this._pendingFastActorUpdate === pendingUpdate) this._pendingFastActorUpdate = null;
            },
            () => {
                if (this._pendingFastActorUpdate === pendingUpdate) this._pendingFastActorUpdate = null;
            }
        );
        return pendingUpdate;
    }

    _updateDotLine(path, score) {
        const value = Math.max(0, Math.trunc(Number(score) || 0));
        const backgroundMatch = path.match(/^system\.backgrounds\.([^.]+)\.(?:value|legendary)$/);
        if (backgroundMatch) {
            const backgroundName = backgroundMatch[1];
            const isSpirituality = backgroundName === "spirituality";
            const sequencePoints = isSpirituality ? getSpiritualityRecovery(this.actor).sequencePoints : 0;
            this.element.querySelectorAll(`.background-dot input[data-path^="system.backgrounds.${backgroundName}."]`).forEach(input => {
                const level = Number(input.value);
                input.checked = isSpirituality
                    ? (level <= 5 ? level <= value : level <= sequencePoints)
                    : level <= value;
                input.closest(".background-dot")?.classList.toggle("sequence-spirituality-level", isSpirituality && level <= sequencePoints);
            });
            return;
        }
        let changedInput = null;
        this.element.querySelectorAll(".attribute-dot input, .ability-dot input, .background-dot input").forEach(input => {
            if (input.dataset.path !== path) return;
            changedInput ??= input;
            input.checked = Number(input.value) <= value;
        });

        const categoryElement = changedInput?.closest(".attribute-cat, .ability-category");
        const totalElement = categoryElement?.querySelector("[data-category-total]");
        if (totalElement) {
            const traitScores = new Map();
            categoryElement.querySelectorAll(".attribute-dot input[data-path], .ability-dot input[data-path]").forEach(input => {
                const dotValue = input.checked ? Number(input.value) || 0 : 0;
                traitScores.set(input.dataset.path, Math.max(traitScores.get(input.dataset.path) ?? 0, dotValue));
            });
            const startingPoints = categoryElement.classList.contains("attribute-cat") ? 1 : 0;
            const total = [...traitScores.values()].reduce(
                (sum, traitScore) => sum + Math.max(0, traitScore - startingPoints),
                0
            );
            totalElement.textContent = `- ${total}`;
        }
    }

    _updateDigestionDisplay(score, maximum = getDigestionTarget(this.actor)) {
        const digestion = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(score) || 0)));
        const digestionTarget = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(maximum) || 0)));
        const section = this.element.querySelector(".progression-digestion-field");
        if (!section) return;
        const image = section.querySelector("[data-digestion-image]");
        const value = section.querySelector("[data-digestion-value]");
        const slider = section.querySelector('[data-progression-field="digestion"]');
        if (image) {
            image.src = getDigestionImagePath(digestion, digestionTarget);
            image.alt = `Digestion: ${digestion} out of ${digestionTarget}`;
        }
        if (value) value.textContent = `${digestion} / ${digestionTarget}`;
        if (slider) {
            slider.max = String(digestionTarget);
            slider.value = String(digestion);
            slider.style.setProperty("--digestion-fill", `${digestionTarget ? Math.min(100, digestion / digestionTarget * 100) : 0}%`);
        }
        section.querySelectorAll('[data-progression-adjust="digestion"]').forEach(button => {
            const delta = Number(button.dataset.delta);
            button.disabled = !this.isEditable || (delta < 0 ? digestion <= 0 : digestion >= digestionTarget);
        });
        const advanceButton = section.querySelector("[data-advance-pathway]");
        const sequenceNumber = Number(this.actor.system.pathway?.sequence?.number);
        const digestionThreshold = Math.max(0, Math.trunc(Number(getWorldSetting("digestionAdvanceThreshold")) || 0));
        const canAdvance = digestion >= digestionThreshold && Boolean(this.actor.system.pathway?.pathway?.name) &&
            Number.isInteger(sequenceNumber) && sequenceNumber > 0;
        if (advanceButton) advanceButton.disabled = !this.isEditable || !canAdvance;
    }

    async _onAdvantageousSequenceSettingChange(event) {
        if (!this.isEditable) return;
        this._saveScrollPosition();

        const toggle = this.element.querySelector("[data-advantageous-sequences-toggle]");
        const averageSequenceInput = this.element.querySelector("[data-advantageous-sequences-average]");
        const currentAverageSequence = this.actor.system.combatRules?.averageEnemySequence;
        const selectedAverageSequence = averageSequenceInput?.value ?? currentAverageSequence;
        const averageEnemySequence = toggle?.checked !== true || selectedAverageSequence === "" || selectedAverageSequence === null || selectedAverageSequence === undefined
            ? null
            : Number(selectedAverageSequence);
        const update = {
            "system.combatRules.advantageousSequences":toggle?.checked === true
        };
        if (toggle?.checked !== true || averageEnemySequence === null || (Number.isInteger(averageEnemySequence) && averageEnemySequence >= 0 && averageEnemySequence <= 9)) {
            update["system.combatRules.averageEnemySequence"] = averageEnemySequence;
        }

        try {
            await this.actor.update(update);
        } catch (error) {
            console.error("Beyond | Could not save Advantageous Sequences settings", error);
            ui.notifications.error("Could not save the Advantageous Sequences setting.");
        }
    }

    async _onCombatTurnStatusToggle(event) {
        if (!this.isEditable) return;
        const checkbox = event.currentTarget;
        const statusKey = checkbox.dataset.combatStatusToggle;
        if (statusKey !== "mainActionUsed" && statusKey !== "reactionUsed") return;
        this._saveScrollPosition();
        try {
            await updateCombatTurnStatus(this.actor, {[statusKey]:checkbox.checked});
        } catch (error) {
            console.error("Beyond | Could not update combat turn status", error);
            ui.notifications.error("Could not update the combat action tracker.");
        }
    }

    async _onCombatPositionChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = String(field.dataset.combatPosition ?? "");
        if (!["cover", "concealment", "size"].includes(key)) return;
        this._saveScrollPosition();
        try {
            if (key === "size") await applyCombatTokenSize(this.actor, field.value);
            else await updateCombatPosition(this.actor, {[key]:field.value});
        } catch (error) {
            console.error("Beyond | Could not update combat position", error);
            ui.notifications.error("Could not save the combat position.");
        }
    }

    async _onCombatManeuverUse(event) {
        event.preventDefault();
        if (!this.isEditable || !getCombatTurnStatus(this.actor).visible) return;
        this._saveScrollPosition();
        const key = this.element.querySelector("[data-combat-maneuver]")?.value;
        try {
            const used = await useCombatManeuver(this.actor, key);
            if (used && key === "castEffect") {
                this._activePage = "beyonder";
                await this.render({force:true});
                const effectMaker = this.element.querySelector("[data-effect-maker]");
                if (effectMaker) {
                    effectMaker.open = true;
                    effectMaker.scrollIntoView({block:"nearest"});
                }
            }
        } catch (error) {
            console.error("Beyond | Could not resolve combat maneuver", error);
            ui.notifications.error("Could not resolve the combat maneuver.");
        }
    }


    /* ============================================
       1. PREPARE SHEET CONTEXT
    ============================================ */

    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        context.actor = this.actor;
        context.system = this.actor.system;
        context.editable = this.isEditable;
        context.experienceEditable = this.isEditable && (getWorldSetting("xpOwnerEditing") || game.user.isGM);
        context.advantageousSequenceRuleAvailable = getWorldSetting("advantageousSequences") === true;
        context.isGM = game.user.isGM;
        const creationDraftSource = this._characterCreationDraft ?? this.actor.getFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG);
        if (creationDraftSource?.active === true && this.isEditable) {
            this._characterCreationDraft = normalizeCharacterCreationDraft(creationDraftSource);
            let creationPathwayItem = null;
            if (this._characterCreationDraft.pathway?.uuid) {
                try { creationPathwayItem = await fromUuid(this._characterCreationDraft.pathway.uuid); }
                catch (error) { console.warn("Beyond | Could not load the draft Pathway", error); }
            }
            context.characterCreation = buildCharacterCreationContext(this._characterCreationDraft, this.actor, creationPathwayItem);
            return context;
        }
        context.characterCreation = {active:false};
        const characterJournalUuid = String(this.actor.getFlag("Beyond", CHARACTER_JOURNAL_FLAG) ?? "").trim();
        const availableCharacterJournals = Array.from(game.journal ?? [])
            .filter(entry => entry.testUserPermission(game.user, "OBSERVER"))
            .sort((left, right) => left.name.localeCompare(right.name))
            .map(entry => ({uuid:entry.uuid, name:entry.name, selected:entry.uuid === characterJournalUuid}));
        context.characterJournal = {
            uuid:characterJournalUuid,
            options:availableCharacterJournals,
            unavailable:Boolean(characterJournalUuid && !availableCharacterJournals.some(entry => entry.uuid === characterJournalUuid)),
            unavailableLabel:"Linked Journal unavailable or permission denied"
        };
        const combatStatus = getCombatTurnStatus(this.actor);
        const combatPosition = getCombatPosition(this.actor);
        const displayMeters = amount => Number.isInteger(amount) ? String(amount) : Number(amount).toFixed(1).replace(/\.0$/, "");
        context.combatTurnStatus = {
            ...combatStatus,
            initiativeLabel:combatStatus.initiative === null || combatStatus.initiative === undefined ? "—" : combatStatus.initiative,
            movementLabel:displayMeters(combatStatus.movementMeters),
            maxMovementLabel:displayMeters(combatStatus.maxMovementMeters),
            coverOptions:Object.entries(COMBAT_COVER_OPTIONS).map(([value, label]) => ({value, label, selected:value === combatPosition.cover})),
            concealmentOptions:Object.entries(COMBAT_CONCEALMENT_OPTIONS).map(([value, label]) => ({value, label, selected:value === combatPosition.concealment})),
            sizeOptions:Object.entries(COMBAT_SIZE_OPTIONS).map(([value, label]) => ({value, label, selected:value === combatPosition.size})),
            maneuverOptions:COMBAT_MANEUVER_OPTIONS.map(option => ({...option}))
        };
        const socialState = context.system.socialCombat ?? {};
        const composure = getComposureTrack(this.actor);
        const socialConditions = context.system.conditions?.social ?? {};
        const currentVector = SOCIAL_ATTACK_VECTORS.find(entry => entry.key === socialState.attackVector) ?? SOCIAL_ATTACK_VECTORS[0];
        const selectedManeuver = SOCIAL_MANEUVER_OPTIONS.find(entry => entry.key === socialState.maneuver) ?? null;
        const standardDefenseMarker = ". Standard defense:";
        const standardDefenseIndex = currentVector.description.indexOf(standardDefenseMarker);
        const attackVectorDescription = standardDefenseIndex >= 0
            ? currentVector.description.slice(0, standardDefenseIndex + 1)
            : currentVector.description;
        const attackVectorStandardDefense = standardDefenseIndex >= 0
            ? currentVector.description.slice(standardDefenseIndex + standardDefenseMarker.length).trim()
            : "";
        const socialDeterminationTemp = Math.max(0, Math.trunc(Number(context.system.determination?.determination?.temp) || 0));
        const socialBackgroundRating = background => {
            const legendary = Math.max(0, Math.trunc(Number(background?.legendary) || 0));
            return legendary > 0 ? Math.min(10, 5 + legendary) : Math.max(0, Math.trunc(Number(background?.value) || 0));
        };
        context.socialCombatPage = {
            barVisible:getWorldSetting("socialCombatTracker") && socialState.active === true,
            round:Math.max(1, Math.trunc(Number(socialState.round) || 1)),
            mainActionUsed:socialState.mainActionUsed === true,
            reactionUsed:socialState.reactionUsed === true,
            composure:{
                ...composure,
                boxes:Array.from({length:composure.maximum}, (_, index) => ({value:index + 1, marked:index < composure.strain})),
                canRecover:context.editable && composure.strain > 0 && socialDeterminationTemp > 0
            },
            groundOptions:[
                {value:"home", label:"Home ground · Difficulty 4"},
                {value:"neutral", label:"Neutral ground · Difficulty 6"},
                {value:"intruder", label:"Intruder · Difficulty 8"}
            ].map(option => ({...option, selected:(socialState.ground ?? "neutral") === option.value})),
            audienceOptions:[
                {value:"neutral", label:"Neutral"},
                {value:"favorable", label:"Favorable (+1 die to social attacks and defenses)"},
                {value:"hostile", label:"Hostile (−1 die to social attacks and defenses)"},
                {value:"numerous", label:"Neutral, numerous (+2 dice for Protocol; +1 difficulty to open Coercion)"}
            ].map(option => ({...option, selected:(socialState.audience ?? "neutral") === option.value})),
            initiativeSuccesses:socialState.initiativeSuccesses,
            hasInitiativeRoll:socialState.initiativeSuccesses !== null && socialState.initiativeSuccesses !== undefined,
            backgroundModifiers:[
                {key:"contacts", label:"Contacts backing", rating:socialBackgroundRating(context.system.backgrounds?.contacts), description:"Available to Blackmail when Contacts provide relevant leverage."},
                {key:"influence", label:"Influence", rating:socialBackgroundRating(context.system.backgrounds?.influence), description:"Reduce a relevant Social Attack’s difficulty by this rating, up to 3."},
                {key:"resources", label:"Resources", rating:socialBackgroundRating(context.system.backgrounds?.resources), description:"Add this many dice when a material offer or Resources are relevant."},
                {key:"beyonderOrganization", label:"Beyonder Organization", rating:socialBackgroundRating(context.system.backgrounds?.beyonderOrganization), description:"Add this many dice when acting on behalf of a relevant organization."}
            ].map(modifier => ({...modifier, checked:socialState.backgroundModifiers?.[modifier.key] === true, available:modifier.rating > 0})).filter(modifier => modifier.available),
            nextDefensePenalty:Math.max(0, Math.trunc(Number(socialState.nextDefensePenalty) || 0)),
            nextAttackDifficultyReduction:Math.max(0, Math.trunc(Number(socialState.nextAttackDifficultyReduction) || 0)),
            hasNextAttackBonus:Boolean(socialState.nextAttackTargetUuid && Number(socialState.nextAttackDifficultyReduction) > 0),
            attackVectorOptions:SOCIAL_ATTACK_VECTORS.map(entry => ({...entry, selected:entry.key === currentVector.key})),
            attackVectorDescription,
            attackVectorStandardDefense,
            maneuverOptions:SOCIAL_MANEUVER_OPTIONS.map(entry => ({...entry, selected:entry.key === socialState.maneuver})),
            canUseManeuver:context.editable && Boolean(selectedManeuver),
            selectedManeuverDescription:selectedManeuver?.description ?? "Select a maneuver to read its rules.",
            conditions:SOCIAL_CONDITION_OPTIONS.map(entry => ({...entry, checked:socialConditions[entry.key] === true}))
        };
        const averageEnemySequence = context.system.combatRules?.averageEnemySequence;
        context.hasAverageEnemySequence = Number.isInteger(Number(averageEnemySequence)) &&
            averageEnemySequence !== null && averageEnemySequence !== undefined;
        context.enemyAverageSequenceOptions = Array.from({length:10}, (_, sequence) => ({
            number:sequence,
            label:`Sequence ${sequence} (${10 - sequence} Sequence Points)`,
            selected:context.hasAverageEnemySequence && Number(averageEnemySequence) === sequence
        }));
        context.tierLabel = getSequenceTier(
            context.system.pathway?.sequence?.number
        ) ?? "Mundane";

        const pathwaySystem = context.system.pathway ?? {};
        const currentSequenceNumber = Number(pathwaySystem.sequence?.number);
        const pathwayProfileLabels = {
            mystic:"Mystic",
            mixed:"Mixed",
            corporeal:"Corporeal"
        };
        let pathwayItemForContext = null;
        let pathwayIcon = this.actor.getFlag("Beyond", "pathwayIcon");
        if (!pathwayIcon && pathwaySystem.pathway?.name) {
            try {
                pathwayItemForContext = await getPathwayItemForActor(this.actor);
                if (pathwayItemForContext?.img) {
                    pathwayIcon = pathwayItemForContext.img;
                    if (this.isEditable) {
                        await this.actor.setFlag("Beyond", "pathwayIcon", pathwayIcon);
                    }
                }
            } catch (error) {
                console.warn("Beyond | Could not load the assigned Pathway icon", error);
            }
        }
        context.pathwayPage = {
            name:pathwaySystem.pathway?.name || "No Pathway assigned",
            hasPathway:Boolean(pathwaySystem.pathway?.name),
            sequenceNumber:pathwaySystem.sequence?.number,
            sequenceName:pathwaySystem.sequence?.name,
            hasSequence:pathwaySystem.sequence?.number !== null && pathwaySystem.sequence?.number !== undefined,
            profile:pathwayProfileLabels[pathwaySystem.pathway?.profile] ?? (pathwaySystem.pathway?.profile || "Not set"),
            authorities:pathwaySystem.pathway?.authority,
            icon:pathwayIcon,
            actingMethod:pathwaySystem.actingMethod ?? "",
            anchorEntries:(Array.from(pathwaySystem.anchorEntries ?? []).length
                ? Array.from(pathwaySystem.anchorEntries).map((entry, index) => {
                    const type = ["personalBond", "personalObject", "routine", "believers", "communityFaithOrder"].includes(String(entry.type ?? "")) ? String(entry.type) : "personalBond";
                    return {id:String(entry.id || `anchor-${index}`), name:String(entry.name ?? ""), type, typeLabel:PATHWAY_ANCHOR_TYPES[type], description:String(entry.description ?? "")};
                })
                : getPathwayAnchorEntries(this.actor).map(entry => ({...entry}))),
            anchorTypeOptions:Object.entries(PATHWAY_ANCHOR_TYPES).map(([value, label]) => ({value, label})),
            activeAnchorLimit:getActiveAnchorLimit(this.actor)
        };
        const activeMythicalForm = getMythicalCreatureForm(this.actor);
        const creatorWillState = this.actor.getFlag("Beyond", MYTHICAL_FORM_WILL_FLAG) ?? {};
        let formQuality = String(activeMythicalForm?.quality ?? "");
        let formBurden = String(activeMythicalForm?.burden ?? "");
        if (activeMythicalForm && (!formQuality || !formBurden)) {
            try {
                pathwayItemForContext ??= await getPathwayItemForActor(this.actor);
                formQuality ||= String(pathwayItemForContext?.system?.mythicalQuality ?? "");
                formBurden ||= String(pathwayItemForContext?.system?.mythicalBurden ?? "");
            } catch (error) {
                console.warn("Beyond | Could not load Pathway Mythical Form descriptions", error);
            }
        }
        context.mythicalIntegrity = getMythicalFormIntegrity(this.actor);
        const formSequence = activeMythicalForm ? Number(activeMythicalForm.sequence) : currentSequenceNumber;
        const formName = getMythicalFormDisplayName(formSequence);
        const buttonFormName = getMythicalFormButtonName(formSequence);
        const mythicAttributeLabels = {
            strength:"Strength", dexterity:"Dexterity", stamina:"Stamina",
            presence:"Presence", manipulation:"Manipulation", appearance:"Appearance",
            perception:"Perception", intelligence:"Intelligence", wisdom:"Wisdom"
        };
        const mythicDiceAttributes = Object.entries(activeMythicalForm?.mythicDiceAllocation?.byAttribute ?? {})
            .filter(([, dice]) => Math.max(0, Math.trunc(Number(dice) || 0)) > 0)
            .map(([attribute]) => mythicAttributeLabels[attribute] ?? attribute);
        const mythicProficiencies = (activeMythicalForm?.mythicProfile?.signatureAbilities ?? [])
            .map(abilityKey => {
                const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey);
                if (!ability) return null;
                return {
                    label:ability.label,
                    difficultyReduction:getMythicProficiencyDifficultyReduction(this.actor, abilityKey)
                };
            })
            .filter(Boolean);
        const sessionFormPenalty = Math.max(0, Math.trunc(Number(this.actor.getFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG)) || 0));
        const formRecovery = this.actor.getFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG) ?? {};
        const physicalRecoveryPenalty = Math.max(0, Math.trunc(Number(formRecovery.physicalPenalty) || 0));
        let safeDuration = "Safe duration: no limit.";
        if (activeMythicalForm?.sequence === 4) {
            const safeRounds = Math.max(0, Math.trunc(Number(activeMythicalForm.safeRounds) || 0));
            const roundsElapsed = Math.max(0, Math.trunc(Number(activeMythicalForm.roundsElapsed) || 0));
            const scenesElapsed = Math.max(0, Math.trunc(Number(activeMythicalForm.scenesElapsed) || 0));
            const remainingRounds = scenesElapsed >= 1 ? 0 : Math.max(0, safeRounds - roundsElapsed);
            safeDuration = `Safe for ${remainingRounds} more round${remainingRounds === 1 ? "" : "s"}, up to one scene.`;
        } else if (activeMythicalForm?.sequence === 3 || activeMythicalForm?.sequence === 2) {
            const safeScenes = Math.max(0, Math.trunc(Number(activeMythicalForm.safeScenes) || 0));
            const scenesElapsed = Math.max(0, Math.trunc(Number(activeMythicalForm.scenesElapsed) || 0));
            const scenesRemaining = Math.max(0, safeScenes - scenesElapsed);
            safeDuration = `Safe for ${scenesRemaining} scene${scenesRemaining === 1 ? "" : "s"}.`;
        } else if (activeMythicalForm?.sequence === 0) {
            safeDuration = "Permanent form.";
        }
        context.mythicalForm = {
            available:Boolean(activeMythicalForm) || (
                pathwaySystem.sequence?.number !== null &&
                pathwaySystem.sequence?.number !== undefined &&
                pathwaySystem.sequence?.number !== "" &&
                Number.isInteger(currentSequenceNumber) &&
                currentSequenceNumber >= 0 &&
                currentSequenceNumber <= 4 &&
                Boolean(pathwaySystem.pathway?.name)
            ),
            active:Boolean(activeMythicalForm),
            name:formName,
            buttonLabel:activeMythicalForm ? `Leave ${buttonFormName}` : `Enter ${buttonFormName}`,
            showTransformation:Boolean(activeMythicalForm && formSequence <= 2),
            transformationLabel:activeMythicalForm?.transformation === "partial" ? "Partial" : "Full",
            quality:formQuality,
            burden:formBurden,
            mythicDiceAttributes,
            mythicProficiencies,
            mythicBoxes:getMythicalFormIntegrity(this.actor)?.maximum ?? 0,
            tokenSize:activeMythicalForm?.tokenSize ?? "",
            safeDuration,
            roundsElapsed:Math.max(0, Math.trunc(Number(activeMythicalForm?.roundsElapsed) || 0)),
            scenesElapsed:Math.max(0, Math.trunc(Number(activeMythicalForm?.scenesElapsed) || 0)),
            overstayRounds:Math.max(0, Math.trunc(Number(activeMythicalForm?.overstayRounds) || 0)),
            spiritualitySpent:Math.max(0, Math.trunc(Number(activeMythicalForm?.spiritualitySpent) || 0)),
            showWitnessButton:Boolean(activeMythicalForm && activeMythicalForm.transformation !== "partial"),
            witnessProtectionSlots:Math.max(0, Math.trunc(Number(activeMythicalForm?.witnessProtectionSlots) || 0)),
            containedWitnessCount:Array.isArray(activeMythicalForm?.containedWitnessUuids) ? activeMythicalForm.containedWitnessUuids.length : 0,
            containmentEntireScene:activeMythicalForm?.containmentEntireScene === true,
            willOfCreatorAccumulation:Math.max(0, Math.trunc(Number(creatorWillState.accumulation ?? activeMythicalForm?.willOfCreatorAccumulation) || 0)),
            willOfCreatorTarget:Math.max(1, 10 - (Number(activeMythicalForm?.sequence) || 0)),
            willOfCreatorRollReady:Boolean(activeMythicalForm && Math.max(0, Math.trunc(Number(creatorWillState.accumulation ?? activeMythicalForm.willOfCreatorAccumulation) || 0)) >= Math.max(1, 10 - (Number(activeMythicalForm.sequence) || 0))),
            willOfCreatorTakeover:creatorWillState.takeover === true || activeMythicalForm?.willOfCreatorTakeover === true,
            manualRoundAvailable:!game.combat?.started || !Array.from(game.combat.combatants ?? []).some(combatant => combatant.actorId === this.actor.id),
            sessionPenalty:sessionFormPenalty,
            canClearSessionPenalty:game.user.isGM && sessionFormPenalty > 0,
            physicalRecoveryPenalty,
            lockedSpirituality:getMythicalFormLockedSpirituality(this.actor)
        };
        const progressionDetermination = context.system.determination ?? {};
        const digestionValue = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(pathwaySystem.sequence?.digestion) || 0)));
        const digestionBaseMax = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(
            pathwaySystem.sequence?.digestionMax === undefined
                ? 100
                : Number(pathwaySystem.sequence.digestionMax) || 0
        )));
        const digestionTarget = getDigestionTarget(this.actor);
        const digestionMaxLocked = pathwaySystem.sequence?.digestionMaxLocked !== false;
        const digestionOverflow = Math.min(19, Math.max(0, Math.trunc(Number(pathwaySystem.sequence?.digestionOverflow) || 0)));
        const stabilityValue = getStabilityValue(this.actor);
        const transgressionRaw = progressionDetermination.transgressions?.value;
        const transgressionValue = transgressionRaw === null || transgressionRaw === undefined
            ? null
            : Number(transgressionRaw);
        const transgressionOverflow = Math.max(0, Math.trunc(Number(progressionDetermination.transgressions?.overflow) || 0));
        const transgressionMarks = Array.from(this.actor.items ?? [])
            .filter(item => item.type === "Transgression")
            .map(item => ({
                id:item.id,
                name:String(item.name ?? "Transgression"),
                image:String(item.img ?? "icons/svg/radiation.svg"),
                description:String(item.system?.description ?? "").trim()
            }));
        const derangementMarks = Array.from(this.actor.items ?? [])
            .filter(item => item.type === "Derangement")
            .map(item => ({
                id:item.id,
                name:String(item.name ?? "Derangement"),
                image:String(item.img ?? "icons/svg/skull.svg"),
                description:String(item.system?.description ?? "").trim()
            }));
        const stabilityStages = ["Lucid", "Tense", "Shaken", "Fragmented", "Fragmented", "Dissociated", "Dissociated", "Collapse"];
        const transgressionStage = transgressionValue === null ? "None" :
            transgressionValue === 0 ? "Clear" :
            transgressionValue <= 2 ? "Residue" :
            transgressionValue <= 4 ? "Dissonance" :
            transgressionValue <= 6 ? "Resonance" :
            transgressionValue <= 8 ? "Creator's Voice" :
            transgressionValue === 9 ? "Imminent Rupture" : "Rupture";
        const imminentRuptureUsed = this.actor.getFlag("Beyond", "imminentRuptureLastSceneKey") === getNarrativeSceneKey(this.actor);
        const collapseCondition = isSanityCollapse(this.actor);
        const collapseApplied = collapseCondition && progressionDetermination.stability?.collapseApplied === true;
        const collapsePending = collapseCondition && !collapseApplied;
        const stabilityEffects = [
            "No Stability penalties.",
            "Effective Determination -1; Stability roll difficulty +1.",
            "Effective Determination -2; Perception and Wisdom rolls -1 die.",
            "Effective Determination -3; mental and social rolls -2 dice.",
            "Effective Determination -4; mental and social rolls -2 dice.",
            "Effective Determination -5; mental and social rolls -3 dice; Sequence rolls -1 die.",
            "Effective Determination -6; mental and social rolls -3 dice; Sequence rolls -1 die.",
            collapseApplied
                ? "Collapse applied: Temporary Determination is unavailable."
                : "Collapse applies when Sanity Penalty reaches 7 or reduces effective maximum Determination to zero. Use the button below to apply its effects."
        ];
        let transgressionEffects = transgressionValue === null
            ? "No transgressions recorded."
            : transgressionValue === 0
                ? "Rupture cleared the Transgression track."
                : transgressionValue <= 2
                    ? "The next Stability roll difficulty increases by 1."
                    : transgressionValue <= 4
                        ? "Sequence roll difficulty +1; Loss of Control difficulty +1."
                        : transgressionValue <= 6
                            ? "Narrative consequences decided by the Narrator."
                            : transgressionValue <= 8
                                ? "Creator's Voice; narrative consequences."
                                : transgressionValue === 9
                                    ? "Imminent Rupture; narrative consequences."
                                    : "Rupture is ready to apply; it clears this track and advances Loss of Control.";
        if (transgressionOverflow > 0) {
            transgressionEffects += ` ${transgressionOverflow} additional Transgression${transgressionOverflow === 1 ? " is" : "s are"} queued after Rupture.`;
        }
        const residuePending = progressionDetermination.transgressions?.residuePending === true;
        if (residuePending && (transgressionValue === null || transgressionValue > 2)) {
            transgressionEffects += " A Residue penalty is pending on the next Stability roll.";
        }
        const controlValue = Math.min(4, Math.max(0, Math.trunc(Number(progressionDetermination.control?.value) || 0)));
        const lossControlRules = getLossOfControlRollRules(this.actor);
        context.progressionPage = {
            digestion:digestionValue,
            digestionFill:digestionTarget ? Math.min(100, digestionValue / digestionTarget * 100) : 0,
            digestionBaseMax,
            digestionTarget,
            digestionTargetReduction:Math.max(0, digestionBaseMax - digestionTarget),
            digestionMaxLocked,
            digestionMaxInputDisabled:!this.isEditable || digestionMaxLocked,
            digestionImage:getDigestionImagePath(digestionValue, digestionTarget),
            digestionOverflow,
            canIncreaseDigestion:digestionValue < digestionTarget,
            canDecreaseDigestion:digestionValue > 0,
            canAdvance:digestionValue >= Math.max(0, Math.trunc(Number(getWorldSetting("digestionAdvanceThreshold")) || 0)) && Boolean(pathwaySystem.pathway?.name) &&
                Number.isInteger(Number(pathwaySystem.sequence?.number)) && Number(pathwaySystem.sequence.number) > 0,
            transgressions:transgressionValue,
            transgressionOverflow,
            transgressionMarks,
            derangementMarks,
            hasTransgressions:transgressionValue !== null,
            canApplyRupture:transgressionValue === 10,
            canRollImminentRupture:transgressionValue === 9 && !imminentRuptureUsed,
            imminentRuptureUsed,
            canIncreaseTransgressions:transgressionValue === null || transgressionValue < 10,
            canDecreaseTransgressions:(transgressionValue !== null && transgressionValue > 0) || transgressionOverflow > 0,
            transgressionBoxes:Array.from({length:10}, (_, index) => ({
                active:transgressionValue !== null && transgressionValue >= index + 1
            })),
            transgressionStage,
            transgressionEffects,
            stability:stabilityValue,
            stabilityStage:collapseCondition ? "Collapse" : stabilityStages[stabilityValue],
            stabilityEffects:collapseCondition ? stabilityEffects[7] : stabilityEffects[stabilityValue],
            stabilityBoxes:Array.from({length:7}, (_, index) => ({active:stabilityValue >= index + 1})),
            isCollapse:collapseApplied,
            collapsePending,
            stabilityAtMaximum:stabilityValue === 7,
            canRollStability:getEffectiveDeterminationMax(this.actor) > 0,
            control:controlValue,
            controlAtFinalRung:controlValue >= 4,
            canRollLossOfControl:lossControlRules.hasSequence,
            lossControlEffectiveDetermination:lossControlRules.effectiveDetermination,
            lossControlSequencePoints:lossControlRules.sequencePoints,
            lossControlDeterminationShortfall:lossControlRules.determinationShortfall,
            lossControlMandatoryFailure:lossControlRules.mandatoryFailure,
            controlRungs:[
                {number:1, label:"Instability", description:"−1 die on Mental and Social rolls; +1 difficulty on Sequence rolls; +1 Transgression at session end."},
                {number:2, label:"Destabilization", description:"−2 dice on Mental and Social rolls. In tense scenes, a pathway effect may manifest involuntarily; resolve it with the Narrator."},
                {number:3, label:"Mental Pollution", description:"Temporary Determination is unavailable and the Archetype is suspended. Role driven actions are resolved with the Narrator."},
                {number:4, label:"Absolute Loss of Control", description:"Resolve the character's fate and control with the Narrator."}
            ].map(rung => ({
                ...rung,
                active:controlValue >= rung.number,
                current:controlValue === rung.number
            })),
            controlSessionCostAvailable:controlValue === 1
        };
        const stabilityHistory = Array.from(progressionDetermination.stability?.history ?? []);
        const stabilityTriggerMap = new Map();
        for (const entry of stabilityHistory) {
            const triggerKey = String(entry.trigger ?? "").trim().toLocaleLowerCase();
            if (!triggerKey) continue;
            const previous = stabilityTriggerMap.get(triggerKey);
            stabilityTriggerMap.set(triggerKey, {
                trigger:String(entry.trigger).trim(),
                baseDifficulty:Number(entry.baseDifficulty) || 6,
                exposures:(previous?.exposures ?? 0) + 1
            });
        }
        context.stabilityTriggers = [...stabilityTriggerMap.values()]
            .sort((a, b) => a.trigger.localeCompare(b.trigger));
        context.stabilityHistory = [...stabilityHistory]
            .reverse()
            .map(entry => ({
                ...entry,
                outcomeLabel:getStabilityOutcomeLabel(entry),
                timestampLabel:entry.timestamp ? new Date(entry.timestamp).toLocaleString() : ""
            }));
        context.stabilityHistoryCount = stabilityHistory.length;
        const pendingCogitation = this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.stabilityCogitationPending) ?? {};
        context.stabilityCogitation = {
            active:Math.max(0, Math.trunc(Number(pendingCogitation.difficultyReduction) || 0)) > 0 || pendingCogitation.preventsDerangement === true,
            difficultyReduction:Math.max(0, Math.trunc(Number(pendingCogitation.difficultyReduction) || 0)),
            preventsDerangement:pendingCogitation.preventsDerangement === true
        };

        context.importanceOptions = ["Primary", "Secondary", "Tertiary"];
        context.importanceInitials = {Primary: "P", Secondary: "S", Tertiary: "T"};
        context.attributeDots = {};
        context.abilityGroups = {};

        const currentSequence = context.system.pathway?.sequence?.number;
        const activeMythicDiceByAttribute = activeMythicalForm?.mythicDiceAllocation?.byAttribute ?? {};

        const favoritePowerIds = new Set(
            this.actor.getFlag("Beyond", "favoriteBeyonderPowers") ?? []
        );
        const toggleStates = this.actor.getFlag("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {};
        const makeToggleContexts = (item, configuredToggles, premadeRolls = []) =>
            normalizePowerToggles(configuredToggles).map((toggle, index) => {
                const rollIndex = Number(toggle.rollIndex);
                const linkedRoll = toggle.rollIndex !== "" && Number.isInteger(rollIndex) ? premadeRolls[rollIndex] : null;
                return {
                    key:`${item.id}:${toggle.id}`,
                    name:String(toggle.name ?? "").trim() || `Toggle ${index + 1}`,
                    isActive:toggleStates[`${item.id}:${toggle.id}`] === true,
                    rollTriggerTitle:linkedRoll
                        ? `Turns on after a successful ${String(linkedRoll.name ?? "").trim() || `Premade Roll ${rollIndex + 1}`} roll`
                        : "Manual toggle"
                };
            });
        context.beyonderPowers = this.actor.items
            .filter(item => item.type === "BeyonderPower")
            .map(item => {
                const activeVersion = getEffectiveBeyonderPowerVersion(item.system, currentSequence);
                const relevantAbilities = getBeyonderPowerAbilityModifiers(item.system, currentSequence);
                const relevantAttributes = getBeyonderPowerAttributeModifiers(item.system, currentSequence);
                const configuredRolls = Array.from(activeVersion.preMadeRolls ?? []);
                const preMadeRolls = configuredRolls.map((roll, index) => {
                    const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === roll.ability);
                    const attribute = ABILITY_ATTRIBUTE_OPTIONS.find(option => option.key === roll.attribute);
                    const poolType = BEYONDER_POWER_BASE_POOL_TYPES[roll.poolType] ? roll.poolType : "ability";
                    const poolSummary = poolType === "ability" && roll.ability !== "none"
                        ? `${ability?.label ?? roll.ability} + ${attribute?.label ?? roll.attribute}`
                        : poolType === "attribute" || (poolType === "ability" && roll.ability === "none")
                            ? attribute?.label ?? roll.attribute
                            : poolType === "determination"
                                ? "Effective Determination"
                                : "Sequence Points";
                    return {
                        ...roll,
                        index,
                        poolType,
                        poolSummary,
                        isAbilityPool:poolType === "ability",
                        displayName:roll.name || poolSummary,
                        abilityLabel:ability?.label ?? roll.ability,
                        attributeLabel:attribute?.label ?? roll.attribute,
                        quickRollLabel:configuredRolls.length === 1 ? "Roll" : `Roll ${index + 1}`
                    };
                });
                return {
                    id:item.id,
                    name:item.name,
                    sequence:Number(item.system.sequence),
                    spiritualityCost:getEffectiveBeyonderPowerSpiritualityCost(item.system, currentSequence),
                    pathwayName:item.system.pathwayName,
                    description:item.system.description,
                    tags:normalizeBeyonderPowerTags(item.system.tags),
                    toggles:makeToggleContexts(item, activeVersion.toggles, activeVersion.preMadeRolls),
                    newResource:activeVersion.newResource,
                    activeVersionSequence:activeVersion.sequence,
                    activeVersionLabel:activeVersion.isUpgrade
                        ? `S.${activeVersion.sequence}`
                        : `Origin · S.${activeVersion.sequence}`,
                    isUpgraded:activeVersion.isUpgrade,
                    enhancements:Array.from(item.system.upgrades ?? [])
                        .filter(upgrade =>
                            currentSequence !== null && currentSequence !== undefined && currentSequence !== "" &&
                            Number.isInteger(Number(currentSequence)) &&
                            Number(upgrade.sequence) >= Number(currentSequence) &&
                            Number(upgrade.sequence) < Number(item.system.sequence)
                        )
                        .map(upgrade => ({
                            sequence:Number(upgrade.sequence),
                            description:String(upgrade.description ?? "")
                        }))
                        .sort((a, b) => b.sequence - a.sequence),
                    isFavorite:favoritePowerIds.has(item.id),
                    relevantAbilities:relevantAbilities.map(ability => ({
                        key:ability.key,
                        label:ability.label,
                        modifier:ability.modifier,
                        difficultyReduction:ability.difficultyReduction,
                        automaticSuccesses:ability.automaticSuccesses,
                        description:ability.description,
                        modifierLabel:`${ability.modifier > 0 ? "+" : ""}${ability.modifier}`
                    })),
                    relevantAttributes:relevantAttributes.map(attribute => ({
                        key:attribute.key,
                        label:attribute.label,
                        modifier:attribute.modifier,
                        difficultyReduction:attribute.difficultyReduction,
                        automaticSuccesses:attribute.automaticSuccesses,
                        doubleDice:attribute.doubleDice,
                        description:attribute.description,
                        modifierLabel:`${attribute.modifier > 0 ? "+" : ""}${attribute.modifier}`
                    })),
                    effectRolls:item.system.effectRolls,
                    preMadeRolls
                };
            })
            .sort((a, b) => b.sequence - a.sequence || a.name.localeCompare(b.name));

        context.beyonderPowerFilterSequences = [...new Set(context.beyonderPowers.map(power => power.sequence))]
            .sort((a, b) => b - a)
            .map(sequence => ({value:String(sequence), label:`Sequence ${sequence}`}));
        context.beyonderPowerFilterAttributes = BEYONDER_POWER_ATTRIBUTE_OPTIONS;
        context.beyonderPowerFilterAbilities = BEYONDER_POWER_ABILITY_OPTIONS;
        context.beyonderPowerFilterTags = [...new Set(context.beyonderPowers.flatMap(power => power.tags))]
            .sort((a, b) => a.localeCompare(b, undefined, {sensitivity:"base"}));
        context.beyonderPowers.forEach(power => {
            power.attributeFilterValues = power.relevantAttributes.map(attribute => attribute.key).filter(Boolean).join(" ");
            power.abilityFilterValues = power.relevantAbilities.map(ability => ability.key).filter(Boolean).join(" ");
        });

        const savedNewResourceAmounts = {
            ...(this.actor.getFlag("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {}),
            ...(this._newResourceAmounts ?? {})
        };
        const resourceSources = [
            ...context.beyonderPowers.flatMap(power => getNewResourceEntries(power.newResource).map((resource, index) => ({
                itemId:index === 0 ? power.id : `${power.id}#${resource.id}`, sourceName:power.name, resource
            }))),
            ...this.actor.items
                .filter(item => item.type === "Advantage" || item.type === "Transgression" || item.type === "Derangement")
                .flatMap(item => getNewResourceEntries(normalizeNewResource(item.system?.newResource)).map((resource, index) => ({
                    itemId:index === 0 ? item.id : `${item.id}#${resource.id}`, sourceName:item.name, resource
                }))),
            ...getSealedArtifactModifierSources(this.actor.items)
                .flatMap(source => getNewResourceEntries(normalizeNewResource(source.system?.newResource)).map((resource, index) => ({
                    itemId:index === 0 ? source.id : `${source.id}#${resource.id}`, sourceName:source.name, resource
                })))
        ];
        context.newResources = resourceSources
            .map(source => {
                const resource = source.resource;
                if (!String(resource?.name ?? "").trim()) return null;

                const minimum = Math.max(0, Math.trunc(Number(resource.minimum) || 0));
                const maximum = Math.max(minimum, Math.trunc(Number(resource.maximum) || 0));
                const storedAmount = Object.hasOwn(savedNewResourceAmounts, source.itemId)
                    ? Number(savedNewResourceAmounts[source.itemId])
                    : minimum;
                const current = Math.min(maximum, Math.max(minimum,
                    Math.trunc(Number.isFinite(storedAmount) ? storedAmount : minimum)));
                return {
                    itemId:source.itemId,
                    name:resource.name,
                    sourceName:source.sourceName,
                    minimum,
                    maximum,
                    current,
                    showPlus:maximum > 10,
                    plusActive:current > 10,
                    plusDisabled:!context.editable || current >= maximum,
                    dots:Array.from({length:Math.min(10, maximum)}, (_, index) => ({
                        value:index + 1,
                        active:index + 1 <= current,
                        belowMinimum:index + 1 < minimum,
                        editable:context.editable && index + 1 >= minimum
                    }))
                };
            })
            .filter(Boolean);

            const favoritePowers = context.beyonderPowers.filter(power => power.isFavorite);

            context.beyonderPowerSections = [
                ...(favoritePowers.length
                    ? [{key:"favorites", label:"Favorite Powers", isFavorite:true, hasPowers:true, powers:favoritePowers}]
                    : []),

                ...Array.from({length:10}, (_, index) => 9 - index)
                    .map(sequence => {
                        const powers = context.beyonderPowers.filter(
                            power => power.sequence === sequence && !power.isFavorite
                        );
                        return {
                            key:`sequence-${sequence}`,
                            sequence,
                            label:`Sequence ${sequence} Powers`,
                            hasPowers:powers.length > 0,
                            powers
                        };
                    })
                    .filter(section => section.powers.length > 0)
            ];

        const previousEffectMakerAllocation = this._effectMakerState?.allocation;
        if (previousEffectMakerAllocation && previousEffectMakerAllocation.bonusDice === undefined && Number(previousEffectMakerAllocation.bonuses) > 0) {
            const oldBonus = Math.max(0, Math.trunc(Number(previousEffectMakerAllocation.bonuses) || 0));
            const legacyType = this._effectMakerState.bonusType;
            previousEffectMakerAllocation.bonusDice = legacyType === "dice" ? Math.min(5, oldBonus) : 0;
            previousEffectMakerAllocation.bonusDifficulty = legacyType === "difficulty" ? Math.min(3, Math.floor(oldBonus / 2)) : 0;
            previousEffectMakerAllocation.bonusAutomatic = legacyType === "automatic" ? oldBonus : 0;
            delete previousEffectMakerAllocation.bonuses;
            delete this._effectMakerState.bonusType;
        }
        const activeEffectMakerEffects = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? []);
        const effectMakerPresets = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_PRESETS_FLAG) ?? []);
        const preparedEffectMaker = prepareEffectMakerSheetContext({
            actor:this.actor,
            state:this._effectMakerState,
            activeEffects:activeEffectMakerEffects,
            presets:effectMakerPresets,
            sequence:currentSequenceNumber,
            activeMythicalForm,
            editable:this.isEditable
        });
        this._effectMakerState = preparedEffectMaker.state;
        context.effectMaker = preparedEffectMaker.context;

        const traitItems = this.actor.items.filter(item => item.type === "Advantage");
        const buildTraitContext = polarity => traitItems
            .filter(item => (item.system.polarity === "disadvantage" ? "disadvantage" : "advantage") === polarity)
            .map(item => {
                const magnitude = Math.abs(Math.trunc(Number(item.system.points) || 0));
                const points = polarity === "disadvantage" ? -magnitude : magnitude;
                const abilities = getBeyonderPowerAbilityModifiers(item.system, null);
                const attributes = getBeyonderPowerAttributeModifiers(item.system, null);
                return {
                    id:item.id,
                    name:item.name,
                    description:item.system.description,
                    toggles:makeToggleContexts(item, item.system.toggles),
                    typeLabel:polarity === "disadvantage" ? "Disadvantage" : "Advantage",
                    points,
                    pointsLabel:`${points > 0 ? "+" : ""}${points}`,
                    abilities:abilities.map(ability => ({
                        label:ability.label,
                        modifierLabel:`${ability.modifier > 0 ? "+" : ""}${ability.modifier}`,
                        modifier:ability.modifier,
                        difficultyReduction:ability.difficultyReduction,
                        automaticSuccesses:ability.automaticSuccesses,
                        description:ability.description
                    })),
                    attributes:attributes.map(attribute => ({
                        label:attribute.label,
                        modifierLabel:`${attribute.modifier > 0 ? "+" : ""}${attribute.modifier}`,
                        modifier:attribute.modifier,
                        difficultyReduction:attribute.difficultyReduction,
                        automaticSuccesses:attribute.automaticSuccesses,
                        doubleDice:attribute.doubleDice,
                        description:attribute.description
                    }))
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));

        context.pathwayPage.advantages = buildTraitContext("advantage");
        context.pathwayPage.disadvantages = buildTraitContext("disadvantage");
        const advantagePoints = context.pathwayPage.advantages.reduce((total, item) => total + item.points, 0);
        const disadvantagePoints = context.pathwayPage.disadvantages.reduce((total, item) => total + item.points, 0);
        const totalPointsUsed = advantagePoints + disadvantagePoints;
        const formatPoints = points => `${points > 0 ? "+" : ""}${points}`;
        context.pathwayPage.advantagePointsLabel = `Advantage points: ${formatPoints(advantagePoints)}`;
        context.pathwayPage.disadvantagePointsLabel = `Disadvantage points: ${formatPoints(disadvantagePoints)}`;
        context.pathwayPage.pointsUsedText = `Total points used: ${formatPoints(totalPointsUsed)} (Advantages ${formatPoints(advantagePoints)}; Disadvantages ${formatPoints(disadvantagePoints)})`;

        context.attributeLocked = context.system.attributes.locked;
        context.abilityLocked = context.system.abilities.locked;
        context.backgroundLocked = context.system.backgrounds.locked;
        const spiritualityRecovery = getSpiritualityRecovery(this.actor);
        context.spiritualityRecovery = spiritualityRecovery;

        /* ============================================
           INTEGRITY
        ============================================ */

        const integrity = context.system.health.integrity;
        const damage = context.system.health.damage;
        const conditionState = context.system.conditions ?? {};
        const exhaustionLevel = Math.max(0, Math.min(3, Math.trunc(Number(conditionState.physical?.exhausted) || 0)));
        context.physicalConditions = PHYSICAL_CONDITIONS.map(condition => ({
            ...condition,
            path:`system.conditions.physical.${condition.key}`,
            checked:conditionState.physical?.[condition.key] === true
        }));
        context.mentalConditions = MENTAL_CONDITIONS.map(condition => ({
            ...condition,
            path:`system.conditions.mental.${condition.key}`,
            checked:conditionState.mental?.[condition.key] === true
        }));
        context.exhaustionLevel = exhaustionLevel;
        context.exhaustionDescription = EXHAUSTION_DESCRIPTION;
        context.exhaustionDots = Array.from({length:3}, (_, index) => ({
            value:index + 1,
            active:exhaustionLevel >= index + 1
        }));
        const lastingEffects = conditionState.lastingEffects ?? {};
        context.bleedingLevel = Math.max(0, Math.min(4, Math.trunc(Number(lastingEffects.bleedingLevel) || 0)));
        context.bleedingDots = Array.from({length:4}, (_, index) => ({
            value:index + 1,
            active:context.bleedingLevel >= index + 1
        }));
        const mentalDamage = Math.max(0, Math.min(6, Math.trunc(Number(context.system.determination?.mentalDamage) || 0)));
        context.mentalDamage = mentalDamage;
        context.mentalDamageDots = Array.from({length:6}, (_, index) => ({value:index + 1, active:mentalDamage >= index + 1}));
        context.mentalDamageCondition = getMentalDamageCondition(mentalDamage);
        context.mentalDamageAggravated = Math.min(mentalDamage, Math.max(0, Math.trunc(Number(context.system.determination?.mentalDamageAggravated) || 0)));
        const mentalRecovery = getMentalDamageRecovery(this.actor, 1);
        const mentalRecoveryDay = getWorldDayIndex();
        context.canCogitateMentalRecovery = mentalRecovery.recoverable > 0 && this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageCogitationDay) !== mentalRecoveryDay;
        context.canSleepMentalRecovery = mentalRecovery.recoverable > 0 && this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageSleepRecoveryDay) !== mentalRecoveryDay;
        context.mentalDamageBufferMaximum = getMentalDamageBufferMaximum(this.actor);
        context.mentalDamageBufferDamage = Math.min(context.mentalDamageBufferMaximum,
            Math.max(0, Math.trunc(Number(context.system.determination?.mentalDamageBufferDamage) || 0)));
        context.hasMentalDamageBuffer = context.mentalDamageBufferMaximum > 0;
        context.burning = lastingEffects.burning === true;
        context.burningMystical = lastingEffects.burningMystical === true;
        context.poisoned = lastingEffects.poisoned === true;
        context.sick = lastingEffects.sick === true;
        context.sickMystical = lastingEffects.sickMystical === true;
        context.corrupted = lastingEffects.corrupted === true;

        const bashing = Number(damage.bashing) || 0;
        const lethal = Number(damage.lethal) || 0;
        const aggravated = Number(damage.aggravated) || 0;

        context.integrityBoxes = Array.from({length: integrity.max}, (_, i) => {
            const type = i < aggravated ? "aggravated" :
                i < aggravated + lethal ? "lethal" :
                i < aggravated + lethal + bashing ? "bashing" : "empty";

            return {
                index: i,
                type,
                label: type.charAt(0).toUpperCase() + type.slice(1)
            };
        });

        const freeIntegrity = Math.max(0, integrity.max - bashing - lethal - aggravated);
        const integrityState = getIntegrityState(this.actor);
        const brinkRulesApply = usesOnTheBrinkRules(this.actor);
        const onTheBrink = brinkRulesApply && integrityState.onTheBrink && freeIntegrity === 0 && aggravated === 0;
        const awakeAfterBashing = integrityState.awakeAfterBashing && freeIntegrity === 0 && aggravated === 0;
        const awaitingConsciousnessRoll = brinkRulesApply && freeIntegrity === 0 && aggravated === 0 && !onTheBrink && !integrityState.brinkRollFailed;
        const incapacitated = freeIntegrity === 0 && !onTheBrink && !awakeAfterBashing && !awaitingConsciousnessRoll;
        const currentWoundPenalty = Math.abs(getIntegrityPenalty(this.actor));
        const currentPenaltyLabel = currentWoundPenalty
            ? `−${currentWoundPenalty} ${currentWoundPenalty === 1 ? "die" : "dice"} on physical rolls`
            : "no physical dice penalty";

        context.integrityConditions = {
            unharmed: freeIntegrity >= 5,
            bruised: freeIntegrity === 4,
            wounded: freeIntegrity === 3,
            badlyWounded: freeIntegrity === 2,
            crippled: freeIntegrity === 1,
            incapacitated,
            awaitingConsciousnessRoll,
            awakeAfterBashing,
            zeroIntegrity:freeIntegrity === 0,
            onTheBrink,
            currentPenaltyLabel,
            bruisedPenalty:"−1 die on physical rolls",
            woundedPenalty:"−2 dice on physical rolls",
            badlyWoundedPenalty:"−3 dice on physical rolls; no running or jumping actions",
            crippledPenalty:"−5 dice on physical rolls; a single action per turn"
        };
        const consciousnessRoll = getStayConsciousRollInfo(this.actor);
        context.integrityConsciousness = {
            visible:consciousnessRoll.available,
            difficulty:consciousnessRoll.difficulty,
            successfulRollsLabel:`${consciousnessRoll.successfulRolls} successful roll${consciousnessRoll.successfulRolls === 1 ? "" : "s"} this scene`,
            disabled:!context.editable
        };
        context.integritySuppression = {
            visible:(currentWoundPenalty > 0 || integrityState.suppressedDice > 0) && !incapacitated && !awaitingConsciousnessRoll,
            used:integrityState.suppressionUsed,
            active:integrityState.suppressionUsed && integrityState.suppressedDice > 0,
            onTheBrink,
            incapacitated,
            currentPenaltyLabel,
            difficulty:freeIntegrity <= 1 ? 8 : freeIntegrity === 2 ? 7 : 6,
            disabled:!context.editable || (integrityState.suppressionUsed && integrityState.suppressedDice <= 0)
        };
        this._integrityAdjustmentAmounts ??= {bashing:0, lethal:0, aggravated:0};
        context.integrityDamageControls = [
            {type:"bashing", label:"Bashing"},
            {type:"lethal", label:"Lethal"},
            {type:"aggravated", label:"Aggravated"}
        ].map(control => {
            const amount = Math.max(-100, Math.min(100, Math.trunc(Number(this._integrityAdjustmentAmounts[control.type]) || 0)));
            this._integrityAdjustmentAmounts[control.type] = amount;
            return {
                ...control,
                amount,
                actionLabel:amount > 0 ? "Deal" : amount < 0 ? "Heal" : "Set Amount",
                disabled:!context.editable || amount === 0
            };
        });

        context.conditionPenalty = getIntegrityPenalty(this.actor);


        /* ============================================
           ATTRIBUTES
        ============================================ */

        for (const [category, attributes] of Object.entries(context.system.attributes)) {
            if (category === "locked") continue;

            context.attributeDots[category] = {
                importance: attributes.importance,
                categories: context.importanceOptions,
                totalPoints:0
            };

            for (const [name, attribute] of Object.entries(attributes)) {
                if (name === "importance" || name === "locked") continue;

                const mythicDiceCount = Math.max(0, Math.trunc(Number(activeMythicDiceByAttribute[name]) || 0));

                context.attributeDots[category][name] = {
                    name,
                    mythicDiceCount,
                    // This is an editable value. Keep injury penalties in the roll calculation only.
                    bonus: Number(attribute.bonus) || 0,
                    max: attribute.max,
                    cap: attribute.cap,
                    dots: Array.from({length: 10}, (_, i) => ({
                        value: i + 1,
                        checked: attribute.value >= i + 1,
                        locked: i + 1 > attribute.cap,
                        creationCap: i + 1 === 5,
                        mythicEnhanced: i < mythicDiceCount,
                        editable: context.editable && !context.attributeLocked
                    }))
                };
                context.attributeDots[category].totalPoints += Math.max(
                    0,
                    Math.trunc(Number(attribute.value) || 0) - 1
                );
            }
        }


        /* ============================================
           ABILITIES
        ============================================ */

        const sequenceNumber = context.system.pathway?.sequence?.number ?? null;

        for (const [category, abilities] of Object.entries(context.system.abilities)) {
            if (category === "locked") continue;

            const abilityEntries = Object.entries(abilities)
                .filter(([name]) => name !== "importance" && name !== "locked");

            context.abilityGroups[category] = {
                importance: abilities.importance,
                categories: context.importanceOptions,
                totalPoints:abilityEntries.reduce((total, [, ability]) => total + Math.max(0, Math.trunc(Number(ability.value) || 0)), 0),
                abilities: abilityEntries
                    .map(([name, ability]) => {
                        const abilityOption = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === `${category}.${name}`);
                        const dangerousLimit = ability.dangerous &&
                            (sequenceNumber === null || sequenceNumber >= 6)
                            ? 3
                            : ability.max;

                        return {
                            name,
                            label:abilityOption?.label ?? name.charAt(0).toUpperCase() + name.slice(1),
                            bonus: ability.bonus,
                            dangerous: ability.dangerous,
                            dots: Array.from({length: 5}, (_, i) => ({
                                value: i + 1,
                                checked: ability.value >= i + 1,
                                locked: i + 1 > dangerousLimit,
                                editable: context.editable && !context.abilityLocked
                            }))
                        };
                    })
            };
        }


        /* ============================================
           BACKGROUNDS
        ============================================ */

        context.backgroundGroups = Object.entries(context.system.backgrounds)
            .filter(([name]) => name !== "locked")
            .map(([name, background]) => ({
                name,
                isSpirituality:name === "spirituality",
                rating:name === "spirituality"
                    ? spiritualityRecovery.rating
                    : Math.max(0, Math.min(10, background.legendary > 0 ? 5 + background.legendary : background.value)),
                label: {
                    allies: "Allies",
                    contacts: "Contacts",
                    spirituality: "Spirituality",
                    inheritance: "Inheritance",
                    beyonderOrganization: "Beyonder Organization",
                    influence: "Influence",
                    mentor: "Mentor",
                    resources: "Resources"
                }[name] ?? name,
                valueDots: Array.from({length: 5}, (_, i) => ({
                    value: i + 1,
                    checked: (background.legendary > 0 && name !== "spirituality" ? 5 : background.value) >= i + 1,
                    sequenceBased:name === "spirituality" && spiritualityRecovery.sequencePoints >= i + 1,
                    editable: context.editable && !context.backgroundLocked
                })),
                legendaryDots: Array.from({length: 5}, (_, i) => ({
                    value: i + 6,
                    checked:name === "spirituality"
                        ? spiritualityRecovery.sequencePoints >= i + 6
                        : background.legendary >= i + 1,
                    sequenceBased:name === "spirituality" && spiritualityRecovery.sequencePoints >= i + 6,
                    editable:context.editable && !context.backgroundLocked && name !== "spirituality"
                }))
            }));

        const walletData = context.system.inventory?.wallet ?? {};
        const walletBalance = Math.trunc(Number(walletData.balancePence) || 0);
        const resourcesRating = Math.max(0, Math.min(5, Math.trunc(Number(context.system.backgrounds?.resources?.value) || 0)));
        const weeklyIncome = WEEKLY_INCOME_BY_RESOURCES[resourcesRating] ?? WEEKLY_INCOME_BY_RESOURCES[0];
        context.wallet = {
            balancePence:walletBalance,
            balanceLabel:formatWalletMoney(walletBalance),
            resourcesRating,
            weeklyIncomePence:weeklyIncome.pence,
            weeklyIncomeLabel:weeklyIncome.label,
            ledgerCount:Array.from(walletData.ledger ?? []).length
        };

        const inventoryItems = Array.from(this.actor.items ?? [])
            .filter(item => INVENTORY_ITEM_TYPES.has(item.type))
            .sort((a, b) => String(a.name).localeCompare(String(b.name)))
            .map(item => {
                const system = item.system ?? {};
                const isWeapon = item.type === "Weapon";
                const isArmor = item.type === "Armor";
                const isContainer = item.type === "Container";
                const isShield = isArmor && system.armorType === "shield";
                const weaponType = system.weaponType === "ranged" ? "ranged" : "melee";
                const weaponRange = getWeaponRangeMeters(system);
                const restriction = system.restriction ?? {};
                const socialImpact = system.socialImpact ?? {};
                const penalty = system.penalty ?? {};
                return {
                    id:item.id,
                    name:item.name,
                    itemType:item.type,
                    isWeapon,
                    isArmor,
                    isContainer,
                    isOther:item.type === "Other",
                    isShield,
                    isArmorType:isArmor && !isShield,
                    carried:system.carried !== false,
                    carriedLabel:system.carried === false ? "Stored" : "Carried",
                    slots:Math.max(0, Math.trunc(Number(system.slots) || 0)),
                    containerCapacity:Math.max(0, Math.trunc(Number(system.slots) || 0)),
                    description:String(system.description ?? ""),
                    weaponType,
                    weaponTypeLabel:weaponType === "ranged" ? "Ranged" : "Melee",
                    isRanged:weaponType === "ranged",
                    meleeAttributeLabel:system.meleeAttribute === "dexterity" ? "Dexterity" : "Strength",
                    range:weaponRange ? `${weaponRange.minimum}–${weaponRange.maximum ?? "∞"} m` : "",
                    damageModifier:Number(system.damageModifier) || 0,
                    damageModifierLabel:formatSignedBonus(system.damageModifier),
                    damageTypeLabel:INVENTORY_DAMAGE_TYPES[system.damageType] ?? "Bashing",
                    damageType:system.damageType ?? "bashing",
                    reloadTurns:Math.max(1, Math.trunc(Number(system.reloadTurns) || 1)),
                    reloadActionType:system.reloadActionType === "move" ? "Move" : "Main",
                    reloadActions:Math.max(1, Math.trunc(Number(system.reloadActions) || 1)),
                    reloadPeople:system.reloadPeople,
                    reloadSingleUse:system.reloadSingleUse === true,
                    shots:Math.max(1, Math.min(100, Math.trunc(Number(system.shots) || 1))),
                    shotsRemaining:Math.max(0, Math.min(
                        Math.max(1, Math.min(100, Math.trunc(Number(system.shots) || 1))),
                        Math.trunc(Number(system.shotsRemaining ?? system.shots) || 0)
                    )),
                    outOfShots:weaponType === "ranged" && Math.trunc(Number(system.shotsRemaining ?? system.shots) || 0) <= 0,
                    jammed:system.jammed === true,
                    weaponUseDisabled:!this.isEditable || (weaponType === "ranged" && system.jammed !== true && Math.trunc(Number(system.shotsRemaining ?? system.shots) || 0) <= 0),
                    canReload:weaponType === "ranged" && system.reloadSingleUse !== true &&
                        Math.trunc(Number(system.shotsRemaining ?? system.shots) || 0) < Math.max(1, Math.trunc(Number(system.shots) || 1)),
                    weaponProperties:Object.entries(WEAPON_PROPERTIES)
                        .filter(([key]) => system.properties?.[key] === true)
                        .map(([key, description]) => ({label:key === "twoHanded" ? "Two-handed" : key.charAt(0).toUpperCase() + key.slice(1), description})),
                    equipped:system.equipped === true,
                    equippedLabel:system.equipped === true ? "Unequip" : "Equip",
                    armorTypeLabel:isShield ? "Shield" : "Armor",
                    armorLayer:system.armorLayer ?? "middle",
                    armorLayerLabel:({inner:"Inner", middle:"Middle", outer:"Outer"})[system.armorLayer] ?? "Middle",
                    protection:{
                        bashing:Math.max(0, Math.trunc(Number(system.protection?.bashing) || 0)),
                        lethal:Math.max(0, Math.trunc(Number(system.protection?.lethal) || 0)),
                        aggravated:Math.max(0, Math.trunc(Number(system.protection?.aggravated) || 0)),
                        mental:Math.max(0, Math.trunc(Number(system.protection?.mental) || 0)),
                        spiritual:Math.max(0, Math.trunc(Number(system.protection?.spiritual) || 0))
                    },
                    defenseDice:Math.max(0, Math.trunc(Number(system.defenseDice) || 0)),
                    minimumStrength:Math.max(0, Math.trunc(Number(system.minimumStrength) || 0)),
                    containerPenaltyApplies:system.carried !== false &&
                        Math.max(0, Math.trunc(Number(context.system.attributes?.physical?.strength?.value) || 0)) < Math.max(0, Math.trunc(Number(system.minimumStrength) || 0)),
                    containerPenaltyDescription:String(penalty.description ?? ""),
                    containerPenaltyAbilities:getInventoryModifierDescriptions(penalty.abilityModifiers, BEYONDER_POWER_ABILITY_OPTIONS),
                    containerPenaltyAttributes:getInventoryModifierDescriptions(penalty.attributeModifiers, BEYONDER_POWER_ATTRIBUTE_OPTIONS),
                    restrictionDescription:String(restriction.description ?? ""),
                    restrictionAbilities:getInventoryModifierDescriptions(restriction.abilityModifiers, BEYONDER_POWER_ABILITY_OPTIONS),
                    restrictionAttributes:getInventoryModifierDescriptions(restriction.attributeModifiers, BEYONDER_POWER_ATTRIBUTE_OPTIONS),
                    socialImpactDescription:String(socialImpact.description ?? ""),
                    socialImpactAbilities:getInventoryModifierDescriptions(socialImpact.abilityModifiers, BEYONDER_POWER_ABILITY_OPTIONS),
                    socialImpactAttributes:getInventoryModifierDescriptions(socialImpact.attributeModifiers, BEYONDER_POWER_ATTRIBUTE_OPTIONS)
                };
            });
        const carriedItems = inventoryItems.filter(item => item.carried);
        const storedItems = inventoryItems.filter(item => !item.carried);
        const baseLoadCapacity = Math.max(0, Math.trunc(Number(context.system.attributes?.physical?.strength?.value) || 0)) +
            Math.max(0, Math.trunc(Number(context.system.attributes?.physical?.stamina?.value) || 0));
        const containerCapacity = carriedItems.reduce((total, item) => total + (item.isContainer ? item.containerCapacity : 0), 0);
        const loadCapacity = baseLoadCapacity + containerCapacity;
        const carriedArtifactItems = Array.from(this.actor.items ?? []).filter(item => item.type === "SealedArtifact" && item.system?.carried !== false);
        const carriedArtifactSlots = carriedArtifactItems.reduce((total, item) => total + Math.max(0, Math.trunc(Number(item.system?.slots) || 0)), 0);
        const usedSlots = carriedItems.reduce((total, item) => total + (item.isContainer ? 0 : item.slots), 0) + carriedArtifactSlots;
        const loadOverage = getInventoryLoadOverage(this.actor);
        const wornArmorCount = inventoryItems.filter(item => item.isArmorType && item.carried && item.equipped).length;
        const wornShieldCount = inventoryItems.filter(item => item.isShield && item.carried && item.equipped).length;
        context.load = {
            items:inventoryItems,
            carriedItems,
            storedItems,
            capacity:loadCapacity,
            baseCapacity:baseLoadCapacity,
            containerCapacity,
            carriedArtifactSlots,
            usedSlots,
            remainingSlots:loadCapacity - usedSlots,
            overloaded:loadOverage > 0,
            overage:loadOverage,
            canApplyOverloadExhaustion:loadOverage >= 4 && loadOverage <= 6,
            overloadDescription:loadOverage <= 0 ? ""
                : loadOverage <= 3 ? "+1 difficulty on Physical rolls; running is unavailable."
                : loadOverage <= 6 ? "+2 difficulty on Physical rolls; −1 die on Dodge; gain 1 Exhaustion at the end of a combat scene or long march."
                : "+2 difficulty on Physical rolls; Dexterity rolls automatically fail; movement is capped at 1.5 m per round.",
            wornArmorCount,
            wornShieldCount,
            hasWornArmor:wornArmorCount > 0,
            socialSuitability:Math.max(-3, Math.min(3, Math.trunc(Number(context.system.inventory?.socialSuitability) || 0))),
            hasItems:inventoryItems.length > 0 || carriedArtifactItems.length > 0
        };
        const sealedArtifactToggleStates = this.actor.getFlag("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {};
        const sealedArtifactResourceAmounts = {
            ...(this.actor.getFlag("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {}),
            ...(this._newResourceAmounts ?? {})
        };
        context.sealedArtifacts = Array.from(this.actor.items ?? [])
            .filter(item => item.type === "SealedArtifact")
            .sort((a, b) => String(a.name).localeCompare(String(b.name)))
            .map(item => ({
                id:item.id,
                name:String(item.name ?? "Sealed Artifact"),
                carried:item.system?.carried !== false,
                slots:Math.max(0, Math.trunc(Number(item.system?.slots) || 0)),
                grade:Number(item.system?.grade ?? 3),
                gradeLabel:getSealedArtifactGradeLabel(item.system?.grade),
                effectTier:String(item.system?.effectTier ?? "9-7"),
                effectTierLabel:getSealedArtifactTierLabel(item.system?.effectTier),
                description:String(item.system?.description ?? "").trim(),
                mainEffectDescription:String(item.system?.mainEffect?.description ?? "").trim(),
                toggles:getSealedArtifactModifierSources([item]).flatMap(source => normalizePowerToggles(source.system?.toggles).map((toggle, index) => {
                    const rollIndex = Number(toggle.rollIndex);
                    const linkedRoll = toggle.rollIndex !== "" && Number.isInteger(rollIndex)
                        ? Array.from(item.system?.activeEffects ?? [])[rollIndex]
                        : null;
                    const key = `${source.id}:${toggle.id}`;
                    return {
                        key,
                        name:String(toggle.name ?? "").trim() || `Toggle ${index + 1}`,
                        sourceLabel:source.effectKey === "mainEffect" ? "Effect" : "Flaw",
                        isActive:sealedArtifactToggleStates[key] === true,
                        rollTriggerTitle:linkedRoll
                            ? `Turns on after a successful ${String(linkedRoll.name ?? "").trim() || `Active Effect ${rollIndex + 1}`} roll`
                            : "Manual toggle"
                    };
                })),
                resources:getSealedArtifactModifierSources([item]).flatMap(source => getNewResourceEntries(normalizeNewResource(source.system?.newResource)).map((resource, index) => {
                    if (!String(resource?.name ?? "").trim()) return null;
                    const itemId = index === 0 ? source.id : `${source.id}#${resource.id}`;
                    const minimum = Math.max(0, Math.trunc(Number(resource.minimum) || 0));
                    const maximum = Math.max(minimum, Math.trunc(Number(resource.maximum) || 0));
                    const rawCurrent = Object.hasOwn(sealedArtifactResourceAmounts, itemId)
                        ? Number(sealedArtifactResourceAmounts[itemId])
                        : minimum;
                    const current = Math.min(maximum, Math.max(minimum, Math.trunc(Number.isFinite(rawCurrent) ? rawCurrent : minimum)));
                    return {
                        itemId,
                        name:resource.name,
                        sourceLabel:source.effectKey === "mainEffect" ? "Effect" : "Flaw",
                        minimum,
                        maximum,
                        current,
                        showPlus:maximum > 10,
                        plusActive:current > 10,
                        plusDisabled:!context.editable || current >= maximum,
                        dots:Array.from({length:Math.min(10, maximum)}, (_, dotIndex) => ({
                            value:dotIndex + 1,
                            active:dotIndex + 1 <= current,
                            belowMinimum:dotIndex + 1 < minimum
                        }))
                    };
                }).filter(Boolean)),
                flaws:getSealedArtifactFlaws(item.system).map(flaw => ({
                    storage:flaw.storage,
                    index:flaw.index,
                    label:getSealedArtifactFlawLabel(flaw.type),
                    rule:getSealedArtifactFlawRule(flaw.type, item.system?.grade),
                    description:String(flaw.description ?? "").trim()
                })),
                sealingProtocolDescription:String(item.system?.sealingProtocol?.description ?? "").trim(),
                protocolIntact:item.system?.sealingProtocol?.intact !== false,
                showNarrativeReminder:getWorldSetting("narrativeReminders"),
                contaminationFailures:Math.max(0, Math.min(3, Math.trunc(Number(item.system?.contaminationFailures) || 0))),
                contaminationFailureDots:Array.from({length:3}, (_, index) => ({
                    value:index + 1,
                    active:Math.max(0, Math.min(3, Math.trunc(Number(item.system?.contaminationFailures) || 0))) >= index + 1
                })),
                activeEffects:Array.from(item.system?.activeEffects ?? []).map((effect, index) => {
                    const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === effect.ability);
                    const attribute = ABILITY_ATTRIBUTE_OPTIONS.find(option => option.key === effect.attribute);
                    const poolType = SEALED_ARTIFACT_ACTIVE_POOL_TYPES[effect.poolType] ? effect.poolType : "ability";
                    const poolSummary = poolType === "ability" && effect.ability !== "none"
                        ? `${ability?.label ?? effect.ability} + ${attribute?.label ?? effect.attribute}`
                        : poolType === "attribute" || (poolType === "ability" && effect.ability === "none")
                            ? attribute?.label ?? effect.attribute
                            : poolType === "determination" ? "Effective Determination"
                                : poolType === "sequence" ? "Sequence Points"
                                    : `${String(effect.customPoolLabel || "Custom Pool")} · ${Math.max(0, Math.min(100, Math.trunc(Number(effect.customPool ?? 1) || 0)))} dice`;
                    return {
                        artifactId:item.id,
                        index,
                        name:String(effect.name || poolSummary),
                        poolType,
                        poolSummary,
                        difficulty:Math.max(3, Math.min(10, Math.trunc(Number(effect.difficulty) || 6))),
                        successEffect:String(effect.successEffect ?? "")
                    };
                })
            }));
        context.sealedArtifactsCarried = context.sealedArtifacts.filter(artifact => artifact.carried);
        context.sealedArtifactsStored = context.sealedArtifacts.filter(artifact => !artifact.carried);
        context.convergence = getConvergenceState(this.actor);
        context.ritualMagic = getRitualMagicPageContext(this.actor, this.isEditable);
        context.divination = getDivinationPageContext(this.actor, this.isEditable);

        const savedCraftingSetup = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG) ?? {};
        const savedCraftingTask = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
        const defaultCraftingAttribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.some(option => option.value === savedCraftingSetup.attribute)
            ? savedCraftingSetup.attribute
            : "intelligence";
        const defaultCraftingAbility = BEYONDER_POWER_ABILITY_OPTIONS.some(option => option.value === savedCraftingSetup.ability)
            ? savedCraftingSetup.ability
            : "skills.Crafts";
        const regularTemplateKey = CRAFTING_TEMPLATES.regular.some(template => template.key === savedCraftingSetup.regularTemplate)
            ? savedCraftingSetup.regularTemplate
            : "simple";
        const mysticalTemplateKey = CRAFTING_TEMPLATES.mystical.some(template => template.key === savedCraftingSetup.mysticalTemplate)
            ? savedCraftingSetup.mysticalTemplate
            : "talisman";
        const customRegular = {
            templateLabel:String(savedCraftingSetup.customRegular?.templateLabel ?? ""),
            difficulty:Number.isInteger(Number(savedCraftingSetup.customRegular?.difficulty)) ? Number(savedCraftingSetup.customRegular.difficulty) : 6,
            target:Number.isSafeInteger(Number(savedCraftingSetup.customRegular?.target)) ? Number(savedCraftingSetup.customRegular.target) : 6,
            timePerRollHours:Number.isFinite(Number(savedCraftingSetup.customRegular?.timePerRollHours)) ? Number(savedCraftingSetup.customRegular.timePerRollHours) : 1
        };
        const customMystical = {
            templateLabel:String(savedCraftingSetup.customMystical?.templateLabel ?? ""),
            difficulty:Number.isInteger(Number(savedCraftingSetup.customMystical?.difficulty)) ? Number(savedCraftingSetup.customMystical.difficulty) : 6,
            target:Number.isSafeInteger(Number(savedCraftingSetup.customMystical?.target)) ? Number(savedCraftingSetup.customMystical.target) : 8,
            timePerRollHours:Number.isFinite(Number(savedCraftingSetup.customMystical?.timePerRollHours)) ? Number(savedCraftingSetup.customMystical.timePerRollHours) : 2,
            spiritualityTarget:Number.isSafeInteger(Number(savedCraftingSetup.customMystical?.spiritualityTarget)) ? Number(savedCraftingSetup.customMystical.spiritualityTarget) : 3,
            uses:String(savedCraftingSetup.customMystical?.uses ?? "")
        };
        const abilityRecordForTask = key => {
            const [category, name] = String(key ?? "").split(".");
            return this.actor.system.abilities?.[category]?.[name] ?? null;
        };
        const activeCraftingTask = savedCraftingTask && typeof savedCraftingTask === "object" &&
            ["regular", "mystical"].includes(savedCraftingTask.category)
            ? savedCraftingTask
            : null;
        const taskAttribute = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === activeCraftingTask?.attributeKey);
        const taskAbility = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === activeCraftingTask?.abilityKey);
        context.crafting = {
            active:Boolean(activeCraftingTask),
            setup:{
                attribute:defaultCraftingAttribute,
                ability:defaultCraftingAbility,
                itemName:String(savedCraftingSetup.itemName ?? ""),
                regularTemplate:regularTemplateKey,
                mysticalTemplate:mysticalTemplateKey,
                customRegular,
                customMystical
            },
            attributeOptions:BEYONDER_POWER_ATTRIBUTE_OPTIONS.map(option => ({
                ...option,
                selected:option.value === defaultCraftingAttribute
            })),
            abilityOptions:BEYONDER_POWER_ABILITY_OPTIONS.map(option => ({
                ...option,
                selected:option.value === defaultCraftingAbility
            })),
            regularTemplates:CRAFTING_TEMPLATES.regular.map(template => ({
                ...template,
                selected:template.key === regularTemplateKey,
                optionLabel:template.custom ? template.label : `${template.label} · ${template.examples ? `${template.examples} · ` : ""}${template.summary}`
            })),
            mysticalTemplates:CRAFTING_TEMPLATES.mystical.map(template => ({
                ...template,
                selected:template.key === mysticalTemplateKey,
                optionLabel:template.custom ? template.label : `${template.label} · ${template.summary}`
            })),
            task:activeCraftingTask ? {
                id:String(activeCraftingTask.id ?? ""),
                categoryLabel:activeCraftingTask.category === "mystical" ? "Mystical item" : "Regular item",
                templateLabel:String(activeCraftingTask.templateLabel ?? "Custom template"),
                itemName:String(activeCraftingTask.itemName ?? "Untitled item"),
                attributeLabel:taskAttribute?.label ?? activeCraftingTask.attributeKey,
                abilityLabel:taskAbility?.label ?? activeCraftingTask.abilityKey,
                abilityValue:Math.max(0, Math.trunc(Number(abilityRecordForTask(activeCraftingTask.abilityKey)?.value) || 0)),
                attributeValue:Math.max(0, Math.trunc(Number(this.actor.system.attributes?.[taskAttribute?.category]?.[taskAttribute?.value]?.value) || 0)),
                difficulty:Math.max(3, Math.min(10, Math.trunc(Number(activeCraftingTask.difficulty) || 6))),
                target:Math.max(1, Math.trunc(Number(activeCraftingTask.target) || 1)),
                successes:Math.trunc(Number(activeCraftingTask.successes) || 0),
                timePerRollLabel:formatCraftingHours(activeCraftingTask.timePerRollHours),
                timeSpentLabel:formatCraftingHours(activeCraftingTask.elapsedHours),
                spiritualityTarget:Math.max(0, Math.trunc(Number(activeCraftingTask.spiritualityTarget) || 0)),
                spiritualityInvested:Math.max(0, Math.trunc(Number(activeCraftingTask.spiritualityInvested) || 0)),
                hasSpiritualityTarget:activeCraftingTask.category === "mystical",
                uses:String(activeCraftingTask.uses ?? "")
            } : null
        };


        /* ============================================
           SPIRITUALITY
        ============================================ */

        const spirituality = context.system.pathway?.spirituality;

        const spiritualityMax = getSpiritualityMaximum(this.actor);
        const spiritualityBaseMax = Math.min(20, Math.max(0, Math.trunc(Number(spirituality?.max) || 0)));
        context.spiritualityLoweredMaximum = Math.min(spiritualityBaseMax, Math.max(0, Math.trunc(Number(spirituality?.loweredMaximum) || 0)));
        context.spiritualityBaseMaximum = spiritualityBaseMax;

        const lockedSpirituality = getMythicalFormLockedSpirituality(this.actor);
        const spiritualityAvailableMax = Math.max(0, spiritualityMax - lockedSpirituality);
        const spiritualityValue = Math.min(
            spiritualityAvailableMax,
            Math.max(0, Math.trunc(Number(spirituality?.value) || 0))
        );

        context.spirituality = {
            max: spiritualityMax,
            baseMax:spiritualityBaseMax,
            loweredMaximum:context.spiritualityLoweredMaximum,
            value: spiritualityValue,
            locked:lockedSpirituality,
            backgroundRating:spiritualityRecovery.rating,
            availableMax:spiritualityAvailableMax,
            boxes: Array.from({length: spiritualityMax}, (_, i) => ({
                index: i,
                value: i + 1,
                checked: i < spiritualityValue,
                aggravated:i >= spiritualityAvailableMax,
                locked:i >= spiritualityAvailableMax,
                editable: context.editable && i < spiritualityAvailableMax
            }))
        };


        /* ============================================
           DETERMINATION
        ============================================ */

        const determinationData = context.system.determination?.determination;

        const determinationBaseMax = Math.min(
            10,
            Math.max(0, Math.trunc(Number(determinationData?.max) || 0))
        );

        const determinationMax = getEffectiveDeterminationMax(this.actor, determinationBaseMax);
        const determinationAvailableMax = getAvailableDeterminationMaximum(this.actor, determinationBaseMax);

        const determinationTemp = Math.min(
            determinationAvailableMax,
            Math.max(0, Math.trunc(Number(determinationData?.temp) || 0))
        );

        const determinationLocked = context.system.determination?.locked ?? true;

        // Locked: show only the current maximum number of boxes.
        // Unlocked: show all ten boxes so the maximum can be changed.
        const determinationBoxCount = determinationLocked
            ? determinationBaseMax
            : 10;

        context.determinationLocked = determinationLocked;

        context.determination = {
            max: determinationMax,
            baseMax:determinationBaseMax,
            canRoll:determinationMax > 0,
            temp: determinationTemp,

            maxBoxes: Array.from({length: determinationBoxCount}, (_, i) => ({
                value: i + 1,
                checked: i < determinationMax,
                penalized:i >= determinationMax && i < determinationBaseMax
            })),

            tempBoxes: Array.from({length: determinationAvailableMax}, (_, i) => ({
                value: i + 1,
                checked: i < determinationTemp,
                disabled: i >= determinationAvailableMax
            }))
        };

        const interludeXpOptions = getInterludeAdvancementOptions(this.actor);
        const interludeXpHistory = Array.from(this.actor.getFlag("Beyond", INTERLUDE_XP_HISTORY_FLAG) ?? [])
            .filter(entry => entry && typeof entry === "object")
            .slice(-8)
            .reverse()
            .map(entry => ({
                label:String(entry.label ?? "Improvement"),
                cost:Math.max(0, Math.trunc(Number(entry.cost) || 0)),
                date:Number(entry.timestamp) > 0 ? new Date(Number(entry.timestamp)).toLocaleString() : ""
            }));
        context.interludeProgression = {
            currentXp:Math.max(0, Math.trunc(Number(context.system.details?.totalExperience) || 0)),
            editable:context.editable,
            groups:[
                {key:"attribute", label:"Attributes"},
                {key:"ability", label:"Abilities"},
                {key:"determination", label:"Determination"},
                {key:"background", label:"Backgrounds"}
            ]
                .map(label => ({
                    key:label.key,
                    label:label.label,
                    options:interludeXpOptions.filter(option => option.kind === label.key)
                })),
            purchasedAdvantages:Array.from(this.actor.items ?? [])
                .filter(item => item.type === "Advantage" && item.getFlag("Beyond", "interludeXpPurchaseSourceUuid"))
                .map(item => ({
                    id:item.id,
                    name:item.name,
                    points:Math.abs(Math.trunc(Number(item.system?.points) || 0)),
                    xpCost:Math.max(0, Math.trunc(Number(item.getFlag("Beyond", "interludeXpCost")) || 0))
                })),
            hasPurchasedAdvantages:Array.from(this.actor.items ?? [])
                .some(item => item.type === "Advantage" && item.getFlag("Beyond", "interludeXpPurchaseSourceUuid")),
            history:interludeXpHistory,
            hasHistory:interludeXpHistory.length > 0
        };


        // All derived context must be prepared before this return.
        return context;
    }

    async _onAddSealedArtifact(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;

        this._saveScrollPosition();
        try {
            const [item] = await this.actor.createEmbeddedDocuments("Item", [{
                name:"New Sealed Artifact",
                type:"SealedArtifact",
                system:{description:""}
            }]);
            if (item?.sheet) await item.sheet.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not create Sealed Artifact", error);
            ui.notifications.error("Could not create this Sealed Artifact.");
        }
    }

    async _onAddInventoryItem(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const type = event.currentTarget.dataset.addInventoryItem;
        const labels = {Weapon:"New Weapon", Armor:"New Armor", Other:"New Item", Container:"New Container"};
        if (!Object.hasOwn(labels, type)) return;
        const menu = event.currentTarget.closest(".load-add-menu");
        if (menu) menu.open = false;
        this._saveScrollPosition();
        try {
            const [item] = await this.actor.createEmbeddedDocuments("Item", [{name:labels[type], type, system:{}}]);
            if (item?.sheet) await item.sheet.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not create inventory item", error);
            ui.notifications.error("Could not create this inventory item.");
        }
    }

    async _onEditInventoryItem(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.editInventoryItem);
        if (!item || (!INVENTORY_ITEM_TYPES.has(item.type) && item.type !== "SealedArtifact")) return;

        this._saveScrollPosition();
        try {
            if (item.sheet) await item.sheet.render({force:true});
        } catch (error) {
            console.error("Beyond | Could not open inventory item", error);
            ui.notifications.error("Could not edit this inventory item.");
        }
    }

    async _onToggleInventoryCarried(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.toggleInventoryCarried);
        if (!item || !INVENTORY_ITEM_TYPES.has(item.type)) return;
        const carried = item.system.carried !== false;
        const update = {"system.carried":!carried};
        if (carried && item.type === "Armor" && item.system.equipped) update["system.equipped"] = false;
        this._saveScrollPosition();
        try {
            await item.update(update);
        } catch (error) {
            console.error("Beyond | Could not change inventory carry state", error);
            ui.notifications.error("Could not move this item between Carried and Stored.");
        }
    }

    async _onToggleSealedArtifactCarried(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.toggleSealedArtifactCarried);
        if (item?.type !== "SealedArtifact") return;
        this._saveScrollPosition();
        try {
            await item.update({"system.carried":item.system.carried === false});
        } catch (error) {
            console.error("Beyond | Could not change Sealed Artifact carry state", error);
            ui.notifications.error("Could not move this Sealed Artifact between Carried and Not Carried.");
        }
    }

    async _onToggleSealedArtifactProtocol(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.toggleSealedArtifactProtocol);
        if (item?.type !== "SealedArtifact") return;
        this._saveScrollPosition();
        try {
            await item.update({"system.sealingProtocol.intact":item.system.sealingProtocol?.intact === false});
        } catch (error) {
            console.error("Beyond | Could not change Sealed Artifact protocol state", error);
            ui.notifications.error("Could not change the Sealing Protocol state.");
        }
    }

    async _onArtifactContaminationDot(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.artifactContaminationDot);
        if (item?.type !== "SealedArtifact") return;
        const dot = Number(event.currentTarget.dataset.dotValue);
        if (!Number.isInteger(dot) || dot < 1 || dot > 3) return;
        const current = Math.max(0, Math.min(3, Math.trunc(Number(item.system.contaminationFailures) || 0)));
        const next = dot <= current ? dot - 1 : dot;
        this._saveScrollPosition();
        try {
            await item.update({"system.contaminationFailures":next});
        } catch (error) {
            console.error("Beyond | Could not update Sealed Artifact contamination track", error);
            ui.notifications.error("Could not update this artifact's contamination failures.");
        }
    }

    async _onUseSealedArtifactEffect(event) {
        event.preventDefault();
        event.stopPropagation();
        const button = event.currentTarget;
        const artifact = this.actor.items.get(button.dataset.useSealedArtifactEffect);
        const effectIndex = Number(button.dataset.sealedArtifactEffectIndex);
        if (artifact?.type !== "SealedArtifact" || !Number.isInteger(effectIndex)) return;
        if (artifact.system.carried === false) {
            ui.notifications.warn("This Sealed Artifact is not carried.");
            return;
        }
        const effect = artifact.system.activeEffects?.[effectIndex];
        if (!effect) return;
        const actionBlock = getConditionActionBlockReason(this.actor, "beyonderEffect");
        if (actionBlock) {
            ui.notifications.warn(actionBlock);
            return;
        }

        const sequence = Number(this.actor.system.pathway?.sequence?.number);
        const useRules = getSealedArtifactUseRules(artifact.system.effectTier, sequence);
        if (!useRules.valid) {
            ui.notifications.warn("Assign a valid Pathway Sequence before using this Sealed Artifact.");
            return;
        }
        const activeFlaws = artifact.system.sealingProtocol?.intact === false
            ? getSealedArtifactFlaws(artifact.system)
            : [];
        const spiritualityHungerCost = Number(artifact.system.grade) >= 2
            ? activeFlaws.filter(flaw => flaw.type === "hunger").length
            : 0;
        const lethalHungerDamage = Number(artifact.system.grade) < 2
            ? activeFlaws.filter(flaw => flaw.type === "hunger").length
            : 0;
        if (spiritualityHungerCost > 0 && getUsableSpirituality(this.actor) < spiritualityHungerCost) {
            ui.notifications.warn(`${artifact.name}'s Hunger Flaw costs ${spiritualityHungerCost} Spirituality per use; this character does not have enough available.`);
            return;
        }

        if (!useRules.safe) {
            if (!this.isEditable) {
                ui.notifications.warn("You need permission to resolve this artifact's Determination roll.");
                return;
            }
            this._saveScrollPosition();
            const contaminationResult = await rollD10Pool({
                basePool:getEffectiveDeterminationMax(this.actor),
                sheetBonus:0,
                situational:0,
                difficulty:useRules.difficulty,
                baseLabel:"Effective Determination",
                bonusLabel:"Determination Modifier",
                label:`Artifact Contamination: ${artifact.name}`,
                actor:this.actor,
                maxPool:10,
                minDifficulty:3,
                maxDifficulty:10,
                allowDifficultyEdit:false,
                hideDifficultyControl:true,
                allowWhenActionBlocked:true,
                isDeterminationRoll:true,
                dialogClasses:["beyond-progression-dialog"],
                successDescription:"At least one success avoids the listed contamination loss. The artifact can still be used."
            });
            if (!contaminationResult) return;
            if (contaminationResult.successes < 1) {
                await this._applySealedArtifactContaminationFailure(artifact);
            }
        }

        if (Number(artifact.system.grade) >= 2) {
            const markUpdates = {};
            for (const flaw of activeFlaws.filter(entry => entry.type === "mark")) {
                const path = flaw.storage === "legacy"
                    ? "system.flaw.markedScene"
                    : `system.flaws.${flaw.index}.markedScene`;
                markUpdates[path] = getNarrativeSceneKey(this.actor);
            }
            if (Object.keys(markUpdates).length) await artifact.update(markUpdates);
        }

        if (spiritualityHungerCost > 0) {
            const current = Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.value) || 0));
            await this.actor.update({"system.pathway.spirituality.value":current - spiritualityHungerCost});
            await recordMythicalFormSpiritualitySpend(this.actor, spiritualityHungerCost);
        }
        if (lethalHungerDamage > 0) {
            const damageResult = await applyDamage(this.actor, lethalHungerDamage, "lethal", `${artifact.name}: Hunger Flaw`);
            if (damageResult) ui.notifications.warn(damageResult);
        }

        await this._rollSealedArtifactActiveEffect(artifact, effect, effectIndex);
    }

    async _applySealedArtifactContaminationFailure(artifact) {
        const tier = String(artifact.system.effectTier ?? "9-7");
        const determination = this.actor.system.determination?.determination ?? {};
        const currentTemporary = Math.max(0, Math.trunc(Number(determination.temp) || 0));
        const update = {};
        let consequence = "";
        if (tier === "6-5") {
            update["system.determination.determination.temp"] = Math.max(0, currentTemporary - 2);
            consequence = "Lose 2 temporary Determination and add a Derangement chosen with the Narrator.";
        } else if (tier === "4-2") {
            update["system.determination.determination.temp"] = 0;
            consequence = "Temporary Determination falls to 0; the Narrator declares a physical mutation.";
        } else if (tier === "1-0") {
            update["system.determination.control.value"] = 4;
            consequence = "Immediate Absolute Loss of Control (rung 4). Resolve the character’s fate with the Narrator.";
        } else {
            return;
        }
        await this.actor.update(update);
        await ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor:this.actor}),
            content:`<div class="beyond-roll-card sealed-artifact-contamination-card"><div class="beyond-roll-header"><h2>${foundry.utils.escapeHTML(artifact.name)} · Contamination Failure</h2></div><p>${foundry.utils.escapeHTML(consequence)}</p><p>Update one of the three contamination failure dots manually on the artifact card if appropriate.</p></div>`
        });
    }

    async _rollSealedArtifactActiveEffect(artifact, effect, effectIndex) {
        const poolType = SEALED_ARTIFACT_ACTIVE_POOL_TYPES[effect.poolType] ? effect.poolType : "ability";
        const [abilityCategory, abilityName] = String(effect.ability ?? "").split(".");
        const abilityOption = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === effect.ability);
        const attributeOption = ABILITY_ATTRIBUTE_OPTIONS.find(option => option.key === effect.attribute);
        const hasAbilityBase = poolType === "ability" && effect.ability !== "none";
        const hasAttributeBase = poolType === "attribute" || (poolType === "ability" && !hasAbilityBase);
        const abilityRecord = hasAbilityBase ? this.actor.system.abilities?.[abilityCategory]?.[abilityName] : null;
        const attributeRecord = attributeOption && (hasAbilityBase || hasAttributeBase)
            ? this.actor.system.attributes?.[attributeOption.category]?.[attributeOption.key]
            : null;
        if (hasAbilityBase && (!abilityOption || !attributeOption || !abilityRecord || !attributeRecord)) {
            ui.notifications.error("This Active Effect has an invalid Attribute or Ability selection.");
            return;
        }
        if (hasAttributeBase && (!attributeOption || !attributeRecord)) {
            ui.notifications.error("This Active Effect has an invalid Attribute selection.");
            return;
        }

        let basePool = 0;
        let baseLabel = "Base Pool";
        let bonusLabel = "Sheet Bonus";
        let sheetBonus = 0;
        let attributeSelector = null;
        let attributeKey = null;
        let sequenceRoll = false;
        const abilityValue = hasAbilityBase ? Math.max(0, Math.trunc(Number(abilityRecord.value) || 0)) : null;
        const untrained = hasAbilityBase && abilityValue === 0;
        const attributeValue = attributeRecord ? Math.max(0, Math.trunc(Number(attributeRecord.value) || 0)) : 0;

        if (hasAbilityBase) {
            basePool = abilityValue;
            baseLabel = "Ability Rating";
            bonusLabel = "Ability Bonus";
            const conditionPenalty = attributeOption.category === "physical" ? getIntegrityPenalty(this.actor) : 0;
            sheetBonus = (Number(abilityRecord.bonus) || 0) + conditionPenalty;
            attributeSelector = {selected:attributeOption.key, options:[{
                value:attributeOption.key,
                label:attributeOption.label,
                attributeValue,
                sheetBonus
            }]};
        } else if (hasAttributeBase) {
            basePool = attributeValue;
            baseLabel = `Attribute: ${attributeOption.label}`;
            bonusLabel = "Attribute Bonus";
            attributeKey = attributeOption.key;
            sheetBonus = (Number(attributeRecord.bonus) || 0) + (attributeOption.category === "physical" ? getIntegrityPenalty(this.actor) : 0);
        } else if (poolType === "determination") {
            basePool = getEffectiveDeterminationMax(this.actor);
            baseLabel = "Effective Determination";
        } else if (poolType === "custom") {
            basePool = Math.max(0, Math.min(100, Math.trunc(Number(effect.customPool ?? 1) || 0)));
            baseLabel = String(effect.customPoolLabel || "Custom Pool").trim() || "Custom Pool";
        } else {
            const currentSequence = Number(this.actor.system.pathway?.sequence?.number);
            if (!Number.isInteger(currentSequence) || currentSequence < 0 || currentSequence > 9) {
                ui.notifications.warn("A Sequence roll needs a character with a valid Sequence.");
                return;
            }
            basePool = 10 - currentSequence;
            baseLabel = "Sequence Points";
            sequenceRoll = true;
        }

        const currentSequence = this.actor.system.pathway?.sequence?.number;
        const relevantPowers = hasAbilityBase || hasAttributeBase
            ? this.actor.items
                .filter(item => item.type === "BeyonderPower")
                .map(item => {
                    const effectiveVersion = getEffectiveBeyonderPowerVersion(item.system, currentSequence);
                    const abilitySetting = hasAbilityBase
                        ? getBeyonderPowerAbilityModifiers(item.system, currentSequence).find(entry => entry.key === effect.ability)
                        : null;
                    return {
                        id:item.id,
                        name:item.name,
                        sourceCategory:"power",
                        abilityModifier:abilitySetting?.modifier ?? 0,
                        abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                        abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                        abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                        abilityDescription:abilitySetting?.description ?? "",
                        abilityCategoryChange:hasAbilityBase
                            ? effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === effect.ability) ?? null
                            : null,
                        attributeModifiers:getBeyonderPowerAttributeModifiers(item.system, currentSequence)
                    };
                })
                .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction !== 0 || item.abilityAutomaticSuccesses !== 0 ||
                    item.abilityCategoryChange ||
                    item.attributeModifiers.some(entry => entry.modifier !== 0 || entry.difficultyReduction !== 0 || entry.automaticSuccesses !== 0 || entry.doubleDice))
            : [];
        const applicableRollModifiers = getApplicableAdvantageRollModifiers(this.actor.items, {
            ...(hasAbilityBase ? {abilityKey:effect.ability} : {}),
            attributeKey:hasAbilityBase || hasAttributeBase ? attributeOption.key : "__none",
            ...(sequenceRoll ? {rollCategory:"sequence"} : poolType === "determination" ? {rollCategory:"determination"} : {})
        });
        relevantPowers.push(...applicableRollModifiers);

        this._saveScrollPosition();
        const activeFlaws = artifact.system.sealingProtocol?.intact === false
            ? getSealedArtifactFlaws(artifact.system)
            : [];
        const flawNote = activeFlaws.map(flaw =>
            `Flaw (${getSealedArtifactFlawLabel(flaw.type)}): ${getSealedArtifactFlawRule(flaw.type, artifact.system.grade)}`
        ).join("\n");
        const rollResult = await rollD10Pool({
            basePool,
            abilityValue,
            sheetBonus,
            situational:0,
            difficulty:Math.max(3, Math.min(10, Math.trunc(Number(effect.difficulty) || 6))),
            label:`${artifact.name}: ${String(effect.name || "Active Effect")}`,
            actor:this.actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:true,
            baseLabel,
            bonusLabel,
            attributeSelector,
            attributeKey,
            untrained,
            relevantPowers,
            isSequenceRoll:sequenceRoll,
            isDeterminationRoll:poolType === "determination",
            abilityKey:hasAbilityBase ? effect.ability : null,
            successDescription:String(effect.successEffect ?? "").trim(),
            powerDescription:[String(effect.successEffect ?? "").trim(), flawNote].filter(Boolean).join("\n\n")
        });
        if (Number(rollResult?.successes) > 0) {
            await this._activateSealedArtifactTogglesForRoll(artifact, effectIndex);
        }
        return rollResult;
    }

    async _activateSealedArtifactTogglesForRoll(artifact, rollIndex) {
        if (!this.isEditable || artifact?.type !== "SealedArtifact" || !Number.isInteger(rollIndex)) return;
        const activated = getSealedArtifactModifierSources([artifact]).flatMap(source =>
            normalizePowerToggles(source.system?.toggles)
                .filter(toggle => toggle.rollIndex !== "" && Number(toggle.rollIndex) === rollIndex)
                .map(toggle => ({key:`${source.id}:${toggle.id}`, toggle}))
        );
        if (!activated.length) return;
        const states = {...(this.actor.getFlag("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {})};
        for (const entry of activated) states[entry.key] = true;
        try {
            await this.actor.setFlag("Beyond", POWER_TOGGLE_STATES_FLAG, states);
            await syncConditionalTiedItems(this.actor);
            const activatedKeys = new Set(activated.map(entry => entry.key));
            this.element.querySelectorAll("[data-power-toggle-state]").forEach(input => {
                if (!activatedKeys.has(String(input.dataset.powerToggleState ?? ""))) return;
                input.checked = true;
                input.closest(".actor-power-toggle-control")?.classList.add("active");
            });
        } catch (error) {
            console.error("Beyond | Could not activate a Sealed Artifact Toggle after a successful roll", error);
            ui.notifications.warn("The roll succeeded, but its artifact Toggle could not be activated.");
        }
    }

    async _onRemoveInventoryItem(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.removeInventoryItem);
        if (!item || (!INVENTORY_ITEM_TYPES.has(item.type) && item.type !== "SealedArtifact")) return;

        this._saveScrollPosition();
        try {
            await this.actor.deleteEmbeddedDocuments("Item", [item.id]);
            ui.notifications.info(`${item.name} removed from ${this.actor.name}.`);
        } catch (error) {
            console.error("Beyond | Could not remove inventory item", error);
            ui.notifications.error("Could not remove this item from the character.");
        }
    }

    async _onToggleInventoryEquipped(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const item = this.actor.items.get(event.currentTarget.dataset.toggleInventoryEquipped);
        if (item?.type !== "Armor") return;
        const currentlyEquipped = item.system.equipped === true;
        if (!currentlyEquipped && item.system.carried === false) {
            ui.notifications.warn("Move this item to Carried before equipping it.");
            return;
        }

        if (!currentlyEquipped && item.system.armorType === "armor") {
            const equippedArmor = this.actor.items.filter(candidate =>
                candidate.type === "Armor" && candidate.system?.armorType === "armor" &&
                candidate.system?.carried !== false && candidate.system?.equipped === true
            );
            const layer = item.system?.armorLayer ?? "middle";
            if (equippedArmor.some(candidate => (candidate.system?.armorLayer ?? "middle") === layer)) {
                ui.notifications.warn(`The ${layer} armor layer is already occupied. Unequip it first.`);
                return;
            }
            if (equippedArmor.length >= 3) {
                ui.notifications.warn("A character can wear up to 3 armor layers.");
                return;
            }
        }

        if (!currentlyEquipped && item.system.armorType === "shield") {
            const strength = Math.max(0, Math.trunc(Number(this.actor.system.attributes?.physical?.strength?.value) || 0));
            const minimum = Math.max(0, Math.trunc(Number(item.system.minimumStrength) || 0));
            if (strength < minimum) {
                ui.notifications.warn(`${item.name} requires Strength ${minimum} to equip.`);
                return;
            }
        }

        this._saveScrollPosition();
        try {
            await item.update({"system.equipped":!currentlyEquipped});
        } catch (error) {
            console.error("Beyond | Could not equip inventory item", error);
            ui.notifications.error("Could not equip or unequip this item.");
        }
    }

    async _onSocialSuitabilityChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const value = Number(field.value);
        if (!Number.isSafeInteger(value) || value < -3 || value > 3) {
            ui.notifications.warn("Social Suitability must be a whole number from -3 to 3.");
            field.value = String(this.actor.system.inventory?.socialSuitability ?? 0);
            return;
        }
        this._saveScrollPosition();
        try {
            await this.actor.update({"system.inventory.socialSuitability":value});
        } catch (error) {
            console.error("Beyond | Could not save Social Suitability", error);
            ui.notifications.error("Could not save Social Suitability.");
        }
    }

    _updateCraftingCustomFields(category) {
        const template = this.element.querySelector(`[data-crafting-template="${category}"]`);
        const fields = this.element.querySelector(`[data-crafting-custom-fields="${category}"]`);
        if (!template || !fields) return;
        const isCustom = template.value === "custom";
        fields.hidden = !isCustom;
        fields.querySelectorAll("input").forEach(input => {
            input.disabled = !isCustom || !this.isEditable;
        });
    }

    async _onCraftingSetupChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = field.dataset.craftingSetup;
        if (!["attribute", "ability", "itemName"].includes(key)) return;
        const value = key === "itemName" ? String(field.value ?? "").slice(0, 120) : field.value;
        const current = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG) ?? {};
        const next = {...current, [key]:value};
        this._saveScrollPosition();
        try {
            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG, next);
        } catch (error) {
            console.error("Beyond | Could not save crafting setup", error);
            ui.notifications.error("Could not save the crafting setup.");
        }
    }

    async _onCraftingTemplateChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const category = field.dataset.craftingTemplate;
        if (!Object.hasOwn(CRAFTING_TEMPLATES, category)) return;
        const current = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG) ?? {};
        const key = category === "regular" ? "regularTemplate" : "mysticalTemplate";
        this._saveScrollPosition();
        try {
            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG, {...current, [key]:field.value});
        } catch (error) {
            console.error("Beyond | Could not save crafting template", error);
            ui.notifications.error("Could not save the selected crafting template.");
        }
    }

    async _onCraftingCustomChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const [category, ...keyParts] = String(field.dataset.craftingCustom ?? "").split("-");
        const key = keyParts.join("-");
        if (!Object.hasOwn(CRAFTING_TEMPLATES, category) || !key) return;
        const current = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG) ?? {};
        const sectionKey = category === "regular" ? "customRegular" : "customMystical";
        const currentSection = current[sectionKey] && typeof current[sectionKey] === "object" ? current[sectionKey] : {};
        const value = field.type === "number" ? field.value : String(field.value ?? "").slice(0, 120);
        this._saveScrollPosition();
        try {
            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG, {
                ...current,
                [sectionKey]:{...currentSection, [key]:value}
            });
        } catch (error) {
            console.error("Beyond | Could not save custom crafting template", error);
            ui.notifications.error("Could not save the custom crafting template.");
        }
    }

    async _onStartCrafting(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._craftingPending) return;
        if (this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG)) {
            ui.notifications.warn("Finish the active task before starting another.");
            return;
        }

        const category = event.currentTarget.dataset.craftingStart;
        if (!Object.hasOwn(CRAFTING_TEMPLATES, category)) return;
        const templateKey = this.element.querySelector(`[data-crafting-template="${category}"]`)?.value;
        const template = CRAFTING_TEMPLATES[category].find(option => option.key === templateKey);
        if (template?.roleplay) {
            ui.notifications.info(`${template.label} is resolved through roleplay with the Narrator. No automatic crafting roll is made.`);
            return;
        }
        const attributeKey = this.element.querySelector('[data-crafting-setup="attribute"]')?.value;
        const abilityKey = this.element.querySelector('[data-crafting-setup="ability"]')?.value;
        const itemName = String(this.element.querySelector('[data-crafting-setup="itemName"]')?.value ?? "").trim().slice(0, 120);
        const attributeOption = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === attributeKey);
        const abilityOption = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey);

        if (!template || !attributeOption || !abilityOption || !itemName) {
            ui.notifications.warn("Choose an Attribute and Ability, and enter an item name before starting.");
            return;
        }

        let settings = template;
        if (template.custom) {
            const readCustom = key => this.element.querySelector(`[data-crafting-custom="${category}-${key}"]`)?.value;
            const templateLabel = String(readCustom("templateLabel") ?? "").trim().slice(0, 120);
            const difficulty = Number(readCustom("difficulty"));
            const target = Number(readCustom("target"));
            const timePerRollHours = Number(readCustom("timePerRollHours"));
            const spiritualityTarget = category === "mystical" ? Number(readCustom("spiritualityTarget")) : 0;
            const uses = category === "mystical" ? String(readCustom("uses") ?? "").trim().slice(0, 120) : "";
            if (!templateLabel || !Number.isInteger(difficulty) || difficulty < 3 || difficulty > 10 ||
                !Number.isSafeInteger(target) || target < 1 || !Number.isFinite(timePerRollHours) || timePerRollHours <= 0 ||
                (category === "mystical" && (!Number.isSafeInteger(spiritualityTarget) || spiritualityTarget < 1))) {
                ui.notifications.warn("Enter a template name, difficulty 3–10, a positive target, and valid time and Spirituality values.");
                return;
            }
            settings = {
                ...template,
                label:templateLabel,
                difficulty,
                target,
                timePerRollHours,
                spiritualityTarget,
                uses
            };
        }

        const taskId = foundry.utils.randomID();
        const historyId = foundry.utils.randomID();
        const task = {
            id:taskId,
            extendedRollId:historyId,
            category,
            templateKey:template.key,
            templateLabel:settings.label,
            itemName,
            attributeKey,
            abilityKey,
            difficulty:settings.difficulty,
            target:settings.target,
            timePerRollHours:settings.timePerRollHours,
            spiritualityTarget:category === "mystical" ? settings.spiritualityTarget : 0,
            spiritualityInvested:0,
            uses:category === "mystical" ? settings.uses ?? "" : "",
            successes:0,
            elapsedHours:0,
            startedAt:Date.now()
        };
        const setup = {
            ...(this.actor.getFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG) ?? {}),
            attribute:attributeKey,
            ability:abilityKey,
            itemName
        };
        const oldHistory = this.actor.getFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG);
        const nextHistory = Array.isArray(oldHistory) ? [...oldHistory] : [];
        nextHistory.push({
            id:historyId,
            name:`Craft / Repair: ${itemName}`,
            target:task.target,
            successes:0,
            createdAt:Date.now(),
            source:"crafting"
        });

        this._craftingPending = true;
        this._saveScrollPosition();
        try {
            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_SETUP_FLAG, setup);
            await this.actor.setFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG, nextHistory);
            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG, task);
            ui.notifications.info(`Crafting / repair started for ${itemName}.`);
        } catch (error) {
            console.error("Beyond | Could not start crafting or repair task", error);
            const latestHistory = this.actor.getFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG);
            if (Array.isArray(latestHistory)) {
                const remaining = latestHistory.filter(entry => String(entry?.id ?? "") !== historyId);
                if (remaining.length) await this.actor.setFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG, remaining);
                else await this.actor.unsetFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG);
            }
            ui.notifications.error("Could not start this crafting or repair task.");
        } finally {
            this._craftingPending = false;
        }
    }

    async _removeCraftingExtendedRoll(historyId) {
        const stored = this.actor.getFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG);
        if (!Array.isArray(stored)) return;
        const next = stored.filter(entry => String(entry?.id ?? "") !== String(historyId));
        if (next.length === stored.length) return;
        if (next.length) await this.actor.setFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG, next);
        else await this.actor.unsetFlag("Beyond", EXTENDED_ROLL_HISTORY_FLAG);
    }

    async _onCancelCrafting(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._craftingPending) return;

        const task = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
        if (!task || String(task.id ?? "") !== String(event.currentTarget.dataset.craftingCancel ?? "")) return;
        this._craftingPending = true;
        this._saveScrollPosition();
        try {
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-progression-dialog"],
                window:{title:"Cancel Crafting / Repair?"},
                content:`<p>Cancel work on <strong>${foundry.utils.escapeHTML(String(task.itemName ?? "this item"))}</strong>?</p><p>This discards all accumulated progress. Spirituality already invested will not be refunded.</p>`,
                rejectClose:false,
                modal:true
            });
            if (!confirmed) return;

            const currentTask = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
            if (!currentTask || String(currentTask.id ?? "") !== String(task.id ?? "")) return;
            await this._removeCraftingExtendedRoll(task.extendedRollId);
            await this.actor.unsetFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
            ui.notifications.info(`Crafting / repair cancelled for ${task.itemName}.`);
        } catch (error) {
            console.error("Beyond | Could not cancel crafting or repair task", error);
            ui.notifications.error("Could not cancel this crafting or repair task.");
        } finally {
            this._craftingPending = false;
        }
    }

    async _onCraftingRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._craftingPending) return;
        const task = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
        if (!task || !["regular", "mystical"].includes(task.category)) return;

        const attributeOption = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(option => option.value === task.attributeKey);
        const abilityOption = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === task.abilityKey);
        const [abilityCategory, abilityName] = String(task.abilityKey ?? "").split(".");
        const attributeRecord = this.actor.system.attributes?.[attributeOption?.category]?.[task.attributeKey];
        const abilityRecord = this.actor.system.abilities?.[abilityCategory]?.[abilityName];
        if (!attributeOption || !abilityOption || !attributeRecord || !abilityRecord) {
            ui.notifications.warn("The selected Attribute or Ability is no longer available for this task.");
            return;
        }
        const abilityValue = Math.max(0, Math.trunc(Number(abilityRecord.value) || 0));
        const attributeValue = Math.max(0, Math.trunc(Number(attributeRecord.value) || 0));
        const abilityBonus = Math.trunc(Number(abilityRecord.bonus) || 0);
        const conditionPenalty = attributeOption.category === "physical" ? getIntegrityPenalty(this.actor) : 0;
        const untrained = abilityValue === 0;
        const selectedAttribute = {value:attributeOption.value, label:attributeOption.label, attributeValue, sheetBonus:abilityBonus + conditionPenalty};
        const relevantPowers = this.actor.items
            .filter(item => item.type === "BeyonderPower")
            .map(item => {
                const currentSequence = this.actor.system.pathway?.sequence?.number;
                const effectiveVersion = getEffectiveBeyonderPowerVersion(item.system, currentSequence);
                const abilitySetting = getBeyonderPowerAbilityModifiers(item.system, currentSequence)
                    .find(modifier => modifier.key === task.abilityKey);
                const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, currentSequence);
                return {
                    id:item.id,
                    name:item.name,
                    sourceCategory:"power",
                    abilityModifier:abilitySetting?.modifier ?? 0,
                    abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                    abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                    abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                    abilityDescription:abilitySetting?.description ?? "",
                    abilityCategoryChange:effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === task.abilityKey) ?? null,
                    attributeModifiers,
                    integrityRecovery:effectiveVersion.integrityRecovery,
                    versionSequence:getEffectivePowerSequence(item.system, currentSequence)
                };
            })
            .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction !== 0 || item.abilityAutomaticSuccesses !== 0 || item.abilityCategoryChange ||
                item.attributeModifiers.some(attribute => attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice));
        relevantPowers.push(...getApplicableAdvantageRollModifiers(this.actor.items, {
            abilityKey:task.abilityKey,
            attributeKey:task.attributeKey
        }));

        const usesSpirituality = task.category === "mystical";
        const spiritualityRemaining = usesSpirituality
            ? Math.max(0, Math.trunc(Number(task.spiritualityTarget) || 0) - Math.trunc(Number(task.spiritualityInvested) || 0))
            : null;
        this._craftingPending = true;
        this._saveScrollPosition();
        try {
            const result = await rollD10Pool({
                basePool:abilityValue,
                abilityValue,
                sheetBonus:selectedAttribute.sheetBonus,
                difficulty:Math.max(3, Math.min(10, Math.trunc(Number(task.difficulty) || 6))),
                label:`Crafting / Repair: ${task.itemName}`,
                actor:this.actor,
                maxPool:100,
                minDifficulty:3,
                maxDifficulty:10,
                allowDifficultyEdit:false,
                baseLabel:"Ability",
                bonusLabel:"Ability Modifier",
                attributeSelector:{selected:attributeOption.value, options:[selectedAttribute]},
                abilityKey:task.abilityKey,
                untrained,
                relevantPowers,
                allowSpiritualitySpending:usesSpirituality,
                spiritualitySpendingPurpose:usesSpirituality ? "investment" : "difficulty",
                spiritualitySpendingMax:usesSpirituality && spiritualityRemaining <= 0 ? 0 : null,
                extendedRollRecord:{
                    id:task.extendedRollId,
                    name:`Craft / Repair: ${task.itemName}`,
                    target:task.target,
                    successes:task.successes
                },
                allowExtendedRollCompletionRemoval:false
            });
            if (!result) return;

            const latestTask = this.actor.getFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
            if (!latestTask || latestTask.id !== task.id) return;
            const successes = Math.trunc(Number(result.extendedRollProgress?.successes ?? (Number(task.successes) + Number(result.successes))) || 0);
            const spiritualityInvested = Math.max(0, Math.trunc(Number(task.spiritualityInvested) || 0)) + Math.max(0, Math.trunc(Number(result.spiritualitySpent) || 0));
            const elapsedHours = Math.max(0, Number(task.elapsedHours) || 0) + Math.max(0, Number(task.timePerRollHours) || 0);
            const catastrophicFailure = Number(result.successes) === 0 && Math.max(0, Math.trunc(Number(result.ones) || 0)) > 0;

            if (catastrophicFailure) {
                await this.actor.unsetFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
                await this._removeCraftingExtendedRoll(task.extendedRollId);
                let damageSummary = "";
                const lethalDamage = task.category === "mystical" ? Math.floor(spiritualityInvested / 2) : 0;
                if (lethalDamage > 0) {
                    damageSummary = await applyDamage(this.actor, lethalDamage, "lethal", `${task.itemName} crafting catastrophe`) ?? "The damage could not be applied.";
                }
                await ChatMessage.create({
                    speaker:ChatMessage.getSpeaker({actor:this.actor}),
                    content:`<div class="crafting-outcome-card catastrophic"><h3>Catastrophic Failure</h3><p>${foundry.utils.escapeHTML(task.itemName)} is broken. All crafting or repair progress is lost.</p><p>Time spent before the failure: ${foundry.utils.escapeHTML(formatCraftingHours(elapsedHours))}.</p>${task.category === "mystical" ? `<p>Spirituality invested: ${spiritualityInvested} / ${task.spiritualityTarget}.</p><p>${lethalDamage} Lethal damage from the failed creation. ${foundry.utils.escapeHTML(damageSummary).replace(/\r?\n/g, "<br>")}</p>` : ""}</div>`
                });
                ui.notifications.warn(`${task.itemName} was broken by a catastrophic failure; the task's progress was lost.`);
                return;
            }

            const requiredSpirituality = task.category === "mystical" ? Math.max(0, Math.trunc(Number(task.spiritualityTarget) || 0)) : 0;
            const isComplete = successes >= Math.max(1, Math.trunc(Number(task.target) || 1)) && spiritualityInvested >= requiredSpirituality;
            if (isComplete) {
                await this.actor.unsetFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG);
                await this._removeCraftingExtendedRoll(task.extendedRollId);
                await ChatMessage.create({
                    speaker:ChatMessage.getSpeaker({actor:this.actor}),
                    content:`<div class="crafting-outcome-card"><h3>Crafting / Repair Complete</h3><p>${foundry.utils.escapeHTML(task.itemName)} is complete after ${successes} successes in ${foundry.utils.escapeHTML(formatCraftingHours(elapsedHours))}.</p>${task.category === "mystical" ? `<p>Spirituality invested: ${spiritualityInvested} / ${requiredSpirituality}. Uses: ${foundry.utils.escapeHTML(task.uses || "Unspecified")}.</p>` : ""}<p>The item was not added to Load; add it there manually if appropriate.</p></div>`
                });
                ui.notifications.info(`${task.itemName} is complete.`);
                return;
            }

            await this.actor.setFlag("Beyond", INVENTORY_CRAFTING_TASK_FLAG, {
                ...latestTask,
                successes,
                spiritualityInvested,
                elapsedHours,
                lastRollAt:Date.now()
            });
        } catch (error) {
            console.error("Beyond | Crafting or repair roll failed", error);
            ui.notifications.error("Could not update crafting or repair progress.");
        } finally {
            this._craftingPending = false;
        }
    }

    async _onUseLoadWeapon(event) {
        event.preventDefault();
        if (!this.isEditable || this._weaponAttackPending) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.useLoadWeapon);
        if (weapon?.type !== "Weapon" || weapon.system.carried === false) return;
        this._weaponAttackPending = true;
        this._saveScrollPosition();
        try {
            await runWeaponAttack({attacker:this.actor, weapon});
        } catch (error) {
            console.error("Beyond | Weapon attack failed", error);
            ui.notifications.error("Could not complete this weapon attack.");
        } finally {
            this._weaponAttackPending = false;
        }
    }

    async _onReloadLoadWeapon(event) {
        event.preventDefault();
        if (!this.isEditable || this._weaponReloadPending) return;
        const weapon = this.actor.items.get(event.currentTarget.dataset.reloadLoadWeapon);
        if (weapon?.type !== "Weapon" || weapon.system.carried === false) return;
        this._weaponReloadPending = true;
        this._saveScrollPosition();
        try {
            await reloadWeapon(weapon);
        } catch (error) {
            console.error("Beyond | Weapon reload failed", error);
            ui.notifications.error("Could not reload this weapon.");
        } finally {
            this._weaponReloadPending = false;
        }
    }

    _renderWalletLedgerContent(entries) {
        const typeLabels = {gain:"Gain", set:"Set", spend:"Spend", weeklyIncome:"Weekly Income"};
        const ledgerRows = entries.map((entry, index) => ({entry, index})).reverse().map(({entry, index}) => {
            const type = String(entry.type ?? "gain");
            const before = Math.trunc(Number(entry.balanceBeforePence) || 0);
            const after = Math.trunc(Number(entry.balanceAfterPence) || 0);
            const change = after - before;
            const amount = type === "set"
                ? Math.abs(change)
                : Math.max(0, Math.trunc(Number(entry.amountPence) || 0));
            const timestamp = Math.max(0, Math.trunc(Number(entry.timestamp) || 0));
            const date = timestamp ? new Date(timestamp).toLocaleString() : "";
            const sign = change < 0 ? "-" : change > 0 ? "+" : "";
            const description = String(entry.description ?? "").trim();
            const heading = description || typeLabels[type] || "Transaction";

            return `
                <li class="wallet-ledger-entry">
                    <header>
                        <strong>${foundry.utils.escapeHTML(heading)}</strong>
                        <time>${foundry.utils.escapeHTML(date)}</time>
                    </header>
                    ${description ? `<p class="wallet-ledger-type">${foundry.utils.escapeHTML(typeLabels[type] ?? "Transaction")}</p>` : ""}
                    <div class="wallet-ledger-change-row">
                        <p class="wallet-ledger-change">Change: ${sign}${foundry.utils.escapeHTML(formatWalletMoney(amount))}</p>
                        ${this.isEditable ? `<button type="button" class="wallet-ledger-remove" data-wallet-ledger-remove="${index}">Remove</button>` : ""}
                    </div>
                    <div class="wallet-ledger-balances">
                        <p><span>Before:</span> ${foundry.utils.escapeHTML(formatWalletMoney(before))}</p>
                        <p><span>After:</span> ${foundry.utils.escapeHTML(formatWalletMoney(after))}</p>
                    </div>
                </li>
            `;
        }).join("");

        const rows = ledgerRows || `<li class="empty">No Wallet transactions recorded yet.</li>`;
        return `<div class="wallet-ledger-popup"><ol class="wallet-ledger-list">${rows}</ol></div>`;
    }

    async _openWalletLedger() {
        const entries = Array.from(this.actor.system.inventory?.wallet?.ledger ?? []);
        await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog", "wallet-ledger-dialog"],
            window:{title:"Wallet Ledger"},
            position:{width:720},
            rejectClose:false,
            content:this._renderWalletLedgerContent(entries),
            ok:{label:"Close"},
            render:(event, dialog) => {
                const bindRemoveButtons = () => {
                    dialog.element.querySelectorAll("[data-wallet-ledger-remove]").forEach(button => {
                        button.addEventListener("click", async clickEvent => {
                            clickEvent.preventDefault();
                            clickEvent.stopPropagation();
                            if (!this.isEditable || this._walletLedgerRemovePending) return;

                            const index = Number(button.dataset.walletLedgerRemove);
                            const currentLedger = Array.from(this.actor.system.inventory?.wallet?.ledger ?? []);
                            if (!Number.isInteger(index) || index < 0 || index >= currentLedger.length) return;

                            this._walletLedgerRemovePending = true;
                            try {
                                const nextLedger = currentLedger.filter((_, entryIndex) => entryIndex !== index);
                                this._saveScrollPosition();
                                await this.actor.update({"system.inventory.wallet.ledger":nextLedger});
                                const content = dialog.element.querySelector(".wallet-ledger-popup");
                                if (content) content.outerHTML = this._renderWalletLedgerContent(nextLedger);
                                bindRemoveButtons();
                            } catch (error) {
                                console.error("Beyond | Could not remove Wallet ledger entry", error);
                                ui.notifications.error("Could not remove this Wallet ledger entry.");
                            } finally {
                                this._walletLedgerRemovePending = false;
                            }
                        });
                    });
                };
                bindRemoveButtons();
            }
        });
    }

    async _onWalletAction(event) {
        event.preventDefault();
        if (!this.isEditable || this._walletActionPending) return;

        const action = event.currentTarget.dataset.walletAction;
        if (!Object.hasOwn({gain:true, set:true, spend:true, "weekly-income":true}, action)) return;
        this._walletActionPending = true;

        try {
            const resourcesRating = Math.max(0, Math.min(5, Math.trunc(Number(this.actor.system.backgrounds?.resources?.value) || 0)));
            const weeklyIncome = WEEKLY_INCOME_BY_RESOURCES[resourcesRating] ?? WEEKLY_INCOME_BY_RESOURCES[0];
            let amountPence;

            if (action === "weekly-income") {
                amountPence = weeklyIncome.pence;
                if (amountPence <= 0) {
                    ui.notifications.info("Resources 0 provides no Weekly Income.");
                    return;
                }
            } else {
                const amountInput = this.element.querySelector("[data-wallet-amount]");
                const amount = Number(amountInput?.value);
                const coin = this.element.querySelector("[data-wallet-coin]")?.value;
                const conversion = WALLET_CURRENCY_PENCE[coin];
                const minimumAmount = action === "set" ? 0 : 1;
                if (!Number.isSafeInteger(amount) || amount < minimumAmount || !conversion) {
                    ui.notifications.warn(`Enter a whole number ${action === "set" ? "of 0 or more" : "above 0"} and choose a valid Coin.`);
                    amountInput?.focus();
                    return;
                }
                amountPence = amount * conversion;
                if (!Number.isSafeInteger(amountPence) || (action !== "set" && amountPence <= 0)) {
                    ui.notifications.warn("That amount is too large to add to the Wallet.");
                    return;
                }
            }

            const wallet = this.actor.system.inventory?.wallet ?? {};
            const before = Number(wallet.balancePence ?? 0);
            if (!Number.isSafeInteger(before)) {
                ui.notifications.error("The current Wallet balance is invalid and could not be changed.");
                return;
            }

            const isSpend = action === "spend";
            const after = action === "set"
                ? amountPence
                : before + (isSpend ? -amountPence : amountPence);
            if (!Number.isSafeInteger(after)) {
                ui.notifications.warn("That transaction would exceed the Wallet's supported balance.");
                return;
            }

            if (action === "set") {
                const confirmed = await foundry.applications.api.DialogV2.confirm({
                    classes:["beyond-progression-dialog"],
                    window:{title:"Set Wallet Balance?"},
                    content:`<p>Set the Wallet total from <strong>${foundry.utils.escapeHTML(formatWalletMoney(before))}</strong> to <strong>${foundry.utils.escapeHTML(formatWalletMoney(after))}</strong>?</p>`,
                    rejectClose:false,
                    modal:true
                });
                if (!confirmed) return;
                if (after === before) {
                    const amountInput = this.element.querySelector("[data-wallet-amount]");
                    const descriptionInput = this.element.querySelector("[data-wallet-description]");
                    if (amountInput) amountInput.value = "";
                    if (descriptionInput) descriptionInput.value = "";
                    ui.notifications.info(`The Wallet already contains ${formatWalletMoney(after)}.`);
                    return;
                }
            }

            if (isSpend && after < 0) {
                const confirmed = await foundry.applications.api.DialogV2.confirm({
                    classes:["beyond-progression-dialog"],
                    window:{title:"Spend Beyond Current Funds?"},
                    content:`<p>This spend will leave the Wallet at <strong>${foundry.utils.escapeHTML(formatWalletMoney(after))}</strong>. Continue?</p>`,
                    rejectClose:false,
                    modal:true
                });
                if (!confirmed) return;
            }

            const descriptionInput = this.element.querySelector("[data-wallet-description]");
            const suppliedDescription = String(descriptionInput?.value ?? "").trim().slice(0, 200);
            const transactionType = action === "weekly-income" ? "weeklyIncome" : action;
            const description = suppliedDescription || (transactionType === "weeklyIncome"
                ? `Weekly Income (Resources ${resourcesRating})`
                : transactionType === "set" ? "Wallet balance set" : "");
            const ledger = foundry.utils.deepClone(Array.from(wallet.ledger ?? []));
            ledger.push({
                type:transactionType,
                amountPence:transactionType === "set" ? Math.abs(after - before) : amountPence,
                balanceBeforePence:before,
                balanceAfterPence:after,
                description,
                timestamp:Date.now()
            });

            this._saveScrollPosition();
            await this.actor.update({
                "system.inventory.wallet.balancePence":after,
                "system.inventory.wallet.ledger":ledger
            });

            const amountInput = this.element.querySelector("[data-wallet-amount]");
            const currentDescriptionInput = this.element.querySelector("[data-wallet-description]");
            if (amountInput) amountInput.value = "";
            if (currentDescriptionInput) currentDescriptionInput.value = "";
            ui.notifications.info(transactionType === "set"
                ? `Wallet balance set to ${formatWalletMoney(after)}.`
                : `${transactionType === "weeklyIncome" ? "Weekly Income collected" : isSpend ? "Money spent" : "Money gained"}: ${formatWalletMoney(amountPence)}.`);
        } catch (error) {
            console.error("Beyond | Could not update Wallet", error);
            ui.notifications.error("Could not save this Wallet transaction.");
        } finally {
            this._walletActionPending = false;
        }
    }

    _renderStabilityHistoryContent(history) {
        const groups = new Map();
        for (const entry of history) {
            const name = String(entry.trigger ?? "").trim();
            const key = name.toLocaleLowerCase();
            if (!key) continue;
            const group = groups.get(key) ?? {name, count:0, baseDifficulty:Number(entry.baseDifficulty) || 6};
            group.count += 1;
            group.baseDifficulty = Number(entry.baseDifficulty) || group.baseDifficulty;
            groups.set(key, group);
        }

        const categoryList = groups.size
            ? [...groups.entries()].map(([key, group]) => `
                <li>
                    <span>${foundry.utils.escapeHTML(group.name)} · ${group.count} exposure${group.count === 1 ? "" : "s"} · Trigger difficulty ${group.baseDifficulty}</span>
                    ${this.isEditable ? `<button type="button" data-remove-stability-category="${foundry.utils.escapeHTML(key)}">Remove category</button>` : ""}
                </li>
            `).join("")
            : `<li class="empty">No trigger categories recorded.</li>`;

        const outcomeLabel = entry => getStabilityOutcomeLabel(entry);

        const rollList = history.length
            ? [...history].reverse().map(entry => `
                <li>
                    <strong>${foundry.utils.escapeHTML(String(entry.trigger ?? "Uncategorized trigger"))}</strong>
                    <span>Exposure ${Number(entry.exposure) || 1} · Difficulty ${Number(entry.difficulty) || 6} · ${Number(entry.pool) || 0} dice · ${Number(entry.successes) || 0} successes</span>
                    <span class="${entry.passed ? "passed" : "failed"}">${entry.passed ? "Success" : "Fail"} ${entry.timestamp ? new Date(entry.timestamp).toLocaleString() : ""}</span>
                    ${outcomeLabel(entry) ? `<span>${foundry.utils.escapeHTML(outcomeLabel(entry))}</span>` : ""}
                </li>
            `).join("")
            : `<li class="empty">No Stability rolls recorded yet.</li>`;

        return `
            <div class="stability-history-popup">
                <section>
                    <h3>Trigger categories</h3>
                    <ul class="stability-history-categories">${categoryList}</ul>
                </section>
                <section>
                    <h3>Rolls</h3>
                    <ol class="progression-stability-history">${rollList}</ol>
                </section>
            </div>
        `;
    }

    async _openStabilityHistory() {
        const history = Array.from(this.actor.system.determination?.stability?.history ?? []);
        await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog"],
            window:{title:"Stability History"},
            position:{width:700},
            rejectClose:false,
            content:this._renderStabilityHistoryContent(history),
            render:(event, dialog) => {
                const bindRemoveButtons = () => {
                    dialog.element.querySelectorAll("[data-remove-stability-category]").forEach(button => {
                        button.addEventListener("click", async clickEvent => {
                            clickEvent.preventDefault();
                            clickEvent.stopPropagation();
                            if (!this.isEditable) return;

                            const categoryKey = button.dataset.removeStabilityCategory;
                            const currentHistory = Array.from(this.actor.system.determination?.stability?.history ?? []);
                            const nextHistory = currentHistory.filter(entry =>
                                String(entry.trigger ?? "").trim().toLocaleLowerCase() !== categoryKey
                            );

                            try {
                                await this.actor.update({"system.determination.stability.history":nextHistory});
                                const content = dialog.element.querySelector(".stability-history-popup");
                                if (content) content.outerHTML = this._renderStabilityHistoryContent(nextHistory);
                                bindRemoveButtons();
                            } catch (error) {
                                console.error("Beyond | Could not remove Stability trigger category", error);
                                ui.notifications.error("Could not remove this trigger category.");
                            }
                        });
                    });
                };
                bindRemoveButtons();
            },
            ok:{label:"Close"}
        });
    }

    async _onCogitationRoll(event) {
        event?.preventDefault?.();
        if (!this.isEditable) return;
        const wisdom = this.actor.system?.attributes?.mental?.wisdom;
        const mysticism = this.actor.system?.abilities?.knowledges?.Mysticism;
        if (!wisdom || !mysticism) {
            ui.notifications.warn("Cogitation needs Wisdom and Mysticism on the character sheet.");
            return;
        }
        this._saveScrollPosition();
        const result = await rollD10Pool({
            basePool:Math.max(0, Math.trunc(Number(mysticism.value) || 0)),
            abilityValue:Math.max(0, Math.trunc(Number(mysticism.value) || 0)),
            sheetBonus:(Number(mysticism.bonus) || 0) + (Number(wisdom.bonus) || 0),
            difficulty:6,
            label:"Cogitation Before Stability Roll",
            baseLabel:"Ability Rating",
            bonusLabel:"Ability Bonus",
            actor:this.actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            attributeKey:"wisdom",
            abilityKey:"knowledges.Mysticism",
            rollContext:"cogitation",
            relevantPowers:getActorRollModifiers(this.actor, "knowledges.Mysticism", "wisdom", "general"),
            attributeSelector:{
                selected:"wisdom",
                options:[{value:"wisdom", label:"Wisdom", attributeValue:Math.max(0, Math.trunc(Number(wisdom.value) || 0)), sheetBonus:(Number(mysticism.bonus) || 0) + (Number(wisdom.bonus) || 0)}]
            },
            successDescription:"Each success reduces the difficulty of your next Stability roll by 1. Two or more successes also prevent a Derangement from that roll's Catastrophic Failure."
        });
        if (!result) return;
        const successes = Math.max(0, Math.trunc(Number(result.successes) || 0));
        if (!successes) {
            await this.actor.unsetFlag("Beyond", ACTOR_FLAG_KEYS.stabilityCogitationPending);
            ui.notifications.info("Cogitation produced no bonus for the next Stability roll.");
            return;
        }
        await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.stabilityCogitationPending, {
            difficultyReduction:successes,
            preventsDerangement:successes >= 2,
            successes,
            createdAt:Date.now()
        });
        ui.notifications.info(`Cogitation prepared: −${successes} difficulty on the next Stability roll${successes >= 2 ? ", and protection from its Catastrophic Failure Derangement" : ""}.`);
    }

    async _onMentalDamageCogitationRecovery(event) {
        event?.preventDefault?.();
        if (!this.isEditable) return;
        const day = getWorldDayIndex();
        if (this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageCogitationDay) === day) {
            ui.notifications.warn("Mental Damage can be recovered by Cogitation once per in-world day.");
            return;
        }
        const recovery = getMentalDamageRecovery(this.actor, 1);
        if (recovery.recoverable <= 0) {
            ui.notifications.info("Only Aggravated Mental Damage remains; it needs a specific treatment.");
            return;
        }
        const wisdom = this.actor.system?.attributes?.mental?.wisdom;
        const meditation = this.actor.system?.abilities?.skills?.Meditation;
        if (!wisdom || !meditation) {
            ui.notifications.warn("Cogitation recovery needs Wisdom and Meditation on the character sheet.");
            return;
        }
        this._saveScrollPosition();
        const wisdomValue = Math.max(0, Math.trunc(Number(wisdom.value) || 0));
        const meditationValue = Math.max(0, Math.trunc(Number(meditation.value) || 0));
        const sheetBonus = (Number(wisdom.bonus) || 0) + (Number(meditation.bonus) || 0);
        const result = await rollD10Pool({
            basePool:meditationValue,
            abilityValue:meditationValue,
            difficulty:6,
            label:"Cogitation: Mental Damage Recovery",
            baseLabel:"Meditation",
            bonusLabel:"Ability Bonus",
            actor:this.actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            abilityKey:"skills.Meditation",
            rollContext:"cogitationRecovery",
            relevantPowers:getActorRollModifiers(this.actor, "skills.Meditation", "wisdom", "general"),
            attributeSelector:{selected:"wisdom", options:[{value:"wisdom", label:"Wisdom", attributeValue:wisdomValue, sheetBonus}]},
            successDescription:"Each success recovers one non-Aggravated Mental Damage level, once per in-world day."
        });
        if (!result) return;
        await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageCogitationDay, day);
        const applied = await recoverMentalDamage(this.actor, result.successes);
        await ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor:this.actor}),
            content:`<div class="beyond-roll-card"><div class="beyond-roll-header"><h2>Cogitation Recovery</h2></div><p>Recovered ${applied.recovered} non-Aggravated Mental Damage level${applied.recovered === 1 ? "" : "s"}. ${applied.aggravated} Aggravated level${applied.aggravated === 1 ? "" : "s"} remain protected from ordinary recovery.</p></div>`
        });
    }

    _refreshConvergenceDisplay(looseOverride = undefined) {
        const convergence = getConvergenceState(this.actor, looseOverride);
        const currentLevel = this.element.querySelector("[data-convergence-current-level]");
        if (currentLevel) currentLevel.textContent = String(convergence.currentLevel);
        this.element.querySelectorAll("[data-convergence-roll]").forEach(button => {
            button.disabled = !this.isEditable || !convergence.canRoll;
        });
        const looseInput = this.element.querySelector("[data-convergence-loose]");
        if (looseInput && looseOverride !== undefined) looseInput.value = String(convergence.looseCharacteristics);
        this.element.querySelectorAll("[data-convergence-loose-adjust]").forEach(button => {
            button.disabled = !this.isEditable || (Number(button.dataset.convergenceLooseAdjust) < 0 && convergence.looseCharacteristics <= 0);
        });
    }

    async _onConvergenceLooseChange(event) {
        if (!this.isEditable) return;
        const input = event.currentTarget;
        const raw = String(input.value ?? "").trim();
        const value = Number(raw);
        if (!raw || !Number.isSafeInteger(value) || value < 0) {
            input.value = String(Math.max(0, Math.trunc(Number(this.actor.system.mysticism?.convergence?.looseCharacteristics) || 0)));
            ui.notifications.warn("Loose Characteristics must be a non-negative whole number.");
            this._refreshConvergenceDisplay();
            return;
        }
        if (value === Number(this.actor.system.mysticism?.convergence?.looseCharacteristics ?? 0)) {
            this._refreshConvergenceDisplay(value);
            return;
        }

        this._saveScrollPosition();
        try {
            await this._updateActorWithoutSheetRender({"system.mysticism.convergence.looseCharacteristics":value});
            this._refreshConvergenceDisplay(value);
        } catch (error) {
            input.value = String(Math.max(0, Math.trunc(Number(this.actor.system.mysticism?.convergence?.looseCharacteristics) || 0)));
            this._refreshConvergenceDisplay();
            console.error("Beyond | Could not update Loose Characteristics", error);
            ui.notifications.error("Could not save Loose Characteristics.");
        }
    }

    async _onConvergenceLooseAdjust(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const delta = Number(event.currentTarget.dataset.convergenceLooseAdjust);
        if (![-1, 1].includes(delta)) return;
        const input = this.element.querySelector("[data-convergence-loose]");
        if (!input) return;
        const current = Math.max(0, Math.trunc(Number(input.value) || 0));
        input.value = String(Math.max(0, current + delta));
        await this._onConvergenceLooseChange({currentTarget:input});
    }

    async _onConvergenceToggleChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = String(field.dataset.convergenceToggle ?? "");
        if (!["bearingUniqueness", "bearingSefirah"].includes(key)) return;
        this._saveScrollPosition();
        try {
            await this.actor.update({[`system.mysticism.convergence.${key}`]:field.checked});
        } catch (error) {
            field.checked = this.actor.system.mysticism?.convergence?.[key] === true;
            console.error(`Beyond | Could not update Convergence ${key}`, error);
            ui.notifications.error("Could not save this Convergence setting.");
        }
    }

    async _onDivinationSettingChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = String(field.dataset.divinationSetting ?? "");
        let value;
        if (key === "method") {
            value = DIVINATION_METHODS.some(option => option.value === field.value) ? field.value : "medium";
        } else if (key === "question") {
            value = DIVINATION_QUESTIONS.some(option => option.value === field.value) ? field.value : "touched";
        } else if (key === "lawOfSimilarity") {
            value = field.checked;
        } else {
            return;
        }

        this._saveScrollPosition();
        try {
            await this._updateActorWithoutSheetRender({[`system.mysticism.divination.${key}`]:value});
            const context = getDivinationPageContext(this.actor, this.isEditable);
            const methodDetails = this.element.querySelector("[data-divination-method-details]");
            const questionDetails = this.element.querySelector("[data-divination-question-details]");
            if (methodDetails) methodDetails.textContent = context.methodDetails;
            if (questionDetails) questionDetails.textContent = context.questionDetails;
        } catch (error) {
            if (key === "lawOfSimilarity") field.checked = this.actor.system.mysticism?.divination?.lawOfSimilarity === true;
            else field.value = String(this.actor.system.mysticism?.divination?.[key] ?? "");
            console.error("Beyond | Could not save Divination settings", error);
            ui.notifications.error("Could not save the Divination settings.");
        }
    }

    async _onDivinationRoll(event) {
        event?.preventDefault?.();
        if (!this.isEditable) return;

        const settings = this.actor.system.mysticism?.divination ?? {};
        const method = DIVINATION_METHODS.find(option => option.value === settings.method) ?? DIVINATION_METHODS[0];
        const question = DIVINATION_QUESTIONS.find(option => option.value === settings.question) ?? DIVINATION_QUESTIONS[0];
        const abilityKey = method.value === "dream" ? "knowledges.Mysticism" : "knowledges.Occult";
        const abilityDefinition = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === abilityKey);
        const wisdom = this.actor.system.attributes?.mental?.wisdom;
        const ability = foundry.utils.getProperty(this.actor.system, `abilities.${abilityKey}`);
        if (!wisdom || !ability || !abilityDefinition) {
            ui.notifications.warn(`${method.poolLabel} is not available on this character sheet.`);
            return;
        }

        const wisdomValue = Math.max(0, Math.trunc(Number(wisdom.value) || 0));
        const abilityValue = Math.max(0, Math.trunc(Number(ability.value) || 0));
        const sheetBonus = (Number(wisdom.bonus) || 0) + (Number(ability.bonus) || 0);
        const baseDifficulty = Math.max(3, question.difficulty - (settings.lawOfSimilarity === true ? 1 : 0));
        this._saveScrollPosition();

        try {
            const result = await rollD10Pool({
                basePool:abilityValue,
                abilityValue,
                difficulty:baseDifficulty,
                label:"Divination",
                rollCategory:"divination",
                rollSubtype:method.value,
                baseLabel:abilityDefinition.label,
                bonusLabel:"Ability Bonus",
                actor:this.actor,
                maxPool:100,
                minDifficulty:3,
                maxDifficulty:10,
                allowDifficultyEdit:false,
                allowWhenActionBlocked:true,
                abilityKey,
                relevantPowers:getActorRollModifiers(this.actor, abilityKey, "wisdom", "general"),
                abilitySelector:{
                    selected:abilityKey,
                    options:[{
                        value:abilityKey,
                        label:abilityDefinition.label,
                        abilityValue,
                        attributeOptions:[{
                            value:"wisdom",
                            label:"Wisdom",
                            attributeValue:wisdomValue,
                            sheetBonus
                        }]
                    }]
                },
                attributeSelector:{
                    selected:"wisdom",
                    options:[{value:"wisdom", label:"Wisdom", attributeValue:wisdomValue, sheetBonus}]
                },
                silentRoll:true
            });
            if (!result) return;
            await createDivinationGMRequest(this.actor, {
                method:method.value,
                question:question.value,
                baseDifficulty:result.difficulty,
                rollResult:result
            });
            ui.notifications.info("Divination rolled. Its private anti-divination adjustment is waiting for the Narrator.");
        } catch (error) {
            console.error("Beyond | Could not make Divination roll", error);
            ui.notifications.error(error.message || "Could not make the Divination roll.");
        }
    }

    _renderDivinationHistoryContent(history) {
        const entries = Array.from(history ?? []).map((entry, index) => ({entry, index})).reverse().map(({entry, index}) => {
            const timestamp = Math.max(0, Math.trunc(Number(entry.timestamp) || 0));
            const successes = Math.trunc(Number(entry.successes) || 0);
            const historyId = String(entry.id || `legacy-${timestamp}-${index}`);
            return `
                <li class="divination-history-entry">
                    <header>
                        <strong>${foundry.utils.escapeHTML(String(entry.method ?? "Divination"))}</strong>
                        <time>${foundry.utils.escapeHTML(timestamp ? new Date(timestamp).toLocaleString() : "")}</time>
                        ${this.isEditable ? `<button type="button" class="divination-history-remove" data-remove-divination-history="${foundry.utils.escapeHTML(historyId)}">Remove</button>` : ""}
                    </header>
                    <p class="divination-history-question">Asked: ${foundry.utils.escapeHTML(String(entry.question ?? ""))}</p>
                    <p><strong>${successes} success${successes === 1 ? "" : "es"}</strong> · ${foundry.utils.escapeHTML(String(entry.description ?? ""))}</p>
                </li>
            `;
        }).join("");
        return `<div class="divination-history-popup"><ol class="divination-history-list">${entries || `<li class="empty">No Divination results recorded yet.</li>`}</ol></div>`;
    }

    async _openDivinationHistory() {
        const history = Array.from(this.actor.system.mysticism?.divination?.history ?? []);
        await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog", "divination-history-dialog"],
            window:{title:"Divination History"},
            position:{width:720},
            rejectClose:false,
            content:this._renderDivinationHistoryContent(history),
            ok:{label:"Close"},
            render:(event, dialog) => {
                const bindRemoveButtons = () => {
                    dialog.element.querySelectorAll("[data-remove-divination-history]").forEach(button => {
                        button.addEventListener("click", async clickEvent => {
                            clickEvent.preventDefault();
                            clickEvent.stopPropagation();
                            if (!this.isEditable || this._divinationHistoryRemovePending) return;
                            const historyId = String(button.dataset.removeDivinationHistory ?? "");
                            if (!historyId) return;
                            const currentHistory = Array.from(this.actor.system.mysticism?.divination?.history ?? []);
                            const nextHistory = currentHistory.filter((entry, index) => {
                                const timestamp = Math.max(0, Math.trunc(Number(entry.timestamp) || 0));
                                const entryId = String(entry.id || `legacy-${timestamp}-${index}`);
                                return entryId !== historyId;
                            });
                            if (nextHistory.length === currentHistory.length) return;
                            this._divinationHistoryRemovePending = true;
                            try {
                                this._saveScrollPosition();
                                await this.actor.update({"system.mysticism.divination.history":nextHistory});
                                const content = dialog.element.querySelector(".divination-history-popup");
                                if (content) content.outerHTML = this._renderDivinationHistoryContent(nextHistory);
                                bindRemoveButtons();
                            } catch (error) {
                                console.error("Beyond | Could not remove Divination history entry", error);
                                ui.notifications.error("Could not remove this Divination history entry.");
                            } finally {
                                this._divinationHistoryRemovePending = false;
                            }
                        });
                    });
                };
                bindRemoveButtons();
            }
        });
    }

    async _onCloseDivinationResult(event) {
        event?.preventDefault?.();
        if (!this.isEditable || this.actor.system.mysticism?.divination?.resultAvailable !== true) return;
        this._saveScrollPosition();
        try {
            await this.actor.update({"system.mysticism.divination.resultAvailable":false});
        } catch (error) {
            console.error("Beyond | Could not close Divination result", error);
            ui.notifications.error("Could not close the Divination result.");
        }
    }

    _getRitualMagicState() {
        const stored = this.actor.getFlag("Beyond", RITUAL_MAGIC_FLAG) ?? {};
        return {
            settings:stored.settings && typeof stored.settings === "object" ? foundry.utils.deepClone(stored.settings) : {},
            current:stored.current && typeof stored.current === "object" ? foundry.utils.deepClone(stored.current) : null,
            history:Array.isArray(stored.history) ? foundry.utils.deepClone(stored.history) : []
        };
    }

    _getRitualSettingsFromForm() {
        const getValue = key => this.element.querySelector(`[data-ritual-setting="${key}"]`)?.value;
        const rawCurrentSequence = this.actor.system.pathway?.sequence?.number;
        const currentSequence = rawCurrentSequence === null || rawCurrentSequence === undefined || rawCurrentSequence === ""
            ? Number.NaN
            : Number(rawCurrentSequence);
        const effectSequence = Number(getValue("effectSequence"));
        const maximumSoulHundreds = Math.max(1, 10 - (Number.isInteger(currentSequence) ? currentSequence : 9));
        const soulHundreds = Number(getValue("soulHundreds"));
        return {
            effectSequence:Number.isInteger(effectSequence) && effectSequence >= 0 && effectSequence <= 9
                ? effectSequence
                : Number.isInteger(currentSequence) && currentSequence >= 0 && currentSequence <= 9 ? currentSequence : 9,
            targetType:String(getValue("targetType") ?? "orthodox"),
            targetName:String(getValue("targetName") ?? "").trim().slice(0, 120),
            honorific:String(getValue("honorific") ?? "1"),
            sacrifice:String(getValue("sacrifice") ?? "none"),
            soulHundreds:Number.isInteger(soulHundreds) ? Math.min(maximumSoulHundreds, Math.max(1, soulHundreds)) : 1
        };
    }

    async _onRitualSettingChange(event) {
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = String(field.dataset.ritualSetting ?? "");
        if (!["effectSequence", "targetType", "targetName", "honorific", "sacrifice", "soulHundreds"].includes(key)) return;
        const stored = this._getRitualMagicState();
        if (stored.current) return;
        const settings = {...stored.settings};
        if (key === "effectSequence") {
            const value = Number(field.value);
            if (!Number.isInteger(value) || value < 0 || value > 9) return;
            settings[key] = value;
        } else if (key === "soulHundreds") {
            const value = Number(field.value);
            const sequence = Number(this.actor.system.pathway?.sequence?.number);
            const maximum = Math.max(1, 10 - (Number.isInteger(sequence) ? sequence : 9));
            if (!Number.isInteger(value) || value < 1 || value > maximum) {
                field.value = String(Math.max(1, Math.min(maximum, Math.trunc(Number(settings.soulHundreds) || 1))));
                ui.notifications.warn(`100-soul units must be between 1 and ${maximum}.`);
                return;
            }
            settings[key] = value;
        } else {
            settings[key] = key === "targetName" ? String(field.value ?? "").trim().slice(0, 120) : String(field.value ?? "");
        }
        this._saveScrollPosition();
        try {
            await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {...stored, settings});
        } catch (error) {
            console.error("Beyond | Could not save ritual settings", error);
            ui.notifications.error("Could not save the ritual settings.");
        }
    }

    _getRitualAbilityRollData(options, label) {
        const abilityOptions = [];
        for (const option of options) {
            const abilityDefinition = BEYONDER_POWER_ABILITY_OPTIONS.find(entry => entry.value === option.ability);
            const attributeDefinition = BEYONDER_POWER_ATTRIBUTE_OPTIONS.find(entry => entry.value === option.attribute);
            if (!abilityDefinition || !attributeDefinition) continue;
            const ability = foundry.utils.getProperty(this.actor.system, `abilities.${abilityDefinition.value}`);
            const attribute = this.actor.system.attributes?.[attributeDefinition.category]?.[attributeDefinition.value];
            if (!ability || !attribute) continue;
            const attributeOption = {
                value:attributeDefinition.value,
                label:attributeDefinition.label,
                attributeValue:Math.max(0, Math.trunc(Number(attribute.value) || 0)),
                sheetBonus:(Number(attribute.bonus) || 0) + (Number(ability.bonus) || 0)
            };
            abilityOptions.push({
                value:abilityDefinition.value,
                label:abilityDefinition.label,
                abilityValue:Math.max(0, Math.trunc(Number(ability.value) || 0)),
                untrained:Math.max(0, Math.trunc(Number(ability.value) || 0)) === 0,
                attributeOptions:[attributeOption]
            });
        }
        if (!abilityOptions.length) return null;
        const selected = abilityOptions[0];
        const selectedAttribute = selected.attributeOptions[0];
        const modifierSources = new Map();
        for (const ability of abilityOptions) {
            const attribute = ability.attributeOptions[0];
            for (const modifier of getActorRollModifiers(this.actor, ability.value, attribute.value, "general")) {
                modifierSources.set(String(modifier.id ?? modifier.name), modifier);
            }
        }
        return {
            basePool:selected.abilityValue,
            abilityValue:selected.abilityValue,
            sheetBonus:selectedAttribute.sheetBonus,
            baseLabel:"Ability Rating",
            bonusLabel:"Ability Bonus",
            actor:this.actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            abilityKey:selected.value,
            attributeKey:selectedAttribute.value,
            abilitySelector:{selected:selected.value, options:abilityOptions},
            attributeSelector:{selected:selectedAttribute.value, options:selected.attributeOptions},
            relevantPowers:[...modifierSources.values()],
            label
        };
    }

    async _applyRitualStartingCosts(rules) {
        const transgressionCost = Math.max(0, Math.trunc(Number(rules.transgressions) || 0)) +
            Math.max(0, Math.trunc(Number(rules.sacrificeTransgressions) || 0));
        for (let index = 0; index < transgressionCost; index++) await this._addTransgressionPoint();
        const stabilityCost = Math.max(0, Math.trunc(Number(rules.sacrificeStability) || 0));
        if (stabilityCost) {
            const current = getStabilityValue(this.actor);
            const next = Math.min(7, current + stabilityCost);
            const update = {"system.determination.stability.value":next};
            if (next >= 7 && current < 7) update["system.determination.stability.collapseApplied"] = false;
            await this.actor.update(update);
        }
    }

    async _finishRitual(current, outcome, failureNote = "", catastrophic = false) {
        const stored = this._getRitualMagicState();
        const target = RITUAL_TARGET_OPTIONS.find(option => option.value === current.targetType) ?? RITUAL_TARGET_OPTIONS[0];
        const honorific = RITUAL_HONORIFIC_OPTIONS.find(option => option.value === String(current.honorific)) ?? {label:"One name or symbol"};
        const sacrifice = RITUAL_SACRIFICE_OPTIONS.find(option => option.value === String(current.sacrifice)) ?? {label:"No sacrifice"};
        const targetName = String(current.targetName || target.label);
        const historyEntry = {
            id:foundry.utils.randomID(),
            targetName,
            targetType:current.targetType,
            targetLabel:target.label,
            effectSequence:current.effectSequence,
            gap:current.gap,
            totalSuccesses:Math.max(0, Math.trunc(Number(current.totalSuccesses) || 0)),
            successTarget:Math.max(1, Math.trunc(Number(current.target) || 1)),
            spiritualityCost:Math.max(0, Math.trunc(Number(current.spiritualityCost) || 0)),
            honorific:String(current.honorific ?? "1"),
            honorificLabel:honorific.label,
            sacrifice:String(current.sacrifice ?? "none"),
            sacrificeLabel:current.sacrifice === "souls"
                ? `${sacrifice.label} (${Math.max(1, Math.trunc(Number(current.soulHundreds) || 1))} × 100)`
                : sacrifice.label,
            outcome,
            outcomeLabel:outcome === "full" ? "Effect at full strength"
                : outcome === "reduced" ? "Reduced effect"
                    : outcome === "cancelled" ? "Cancelled"
                    : outcome === "expired" ? "Suspension expired"
                        : catastrophic ? "Catastrophic failure" : "Ritual failed",
            failureNote:String(failureNote ?? ""),
            steps:foundry.utils.deepClone(current.steps ?? []),
            timestamp:Date.now()
        };
        const nextHistory = [...stored.history, historyEntry].slice(-50);
        await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {
            settings:stored.settings,
            current:null,
            history:nextHistory
        });
        if (Number(current.gap) >= 3 && !["cancelled", "expired"].includes(outcome)) {
            const now = Math.max(1, Math.trunc(Number(game.time?.worldTime) || 0));
            const windowDays = Math.max(0, Math.trunc(Number(getWorldSetting("convergenceRitualWindowDays")) || 0));
            const windowSeconds = windowDays ? windowDays * 86400 : Number.POSITIVE_INFINITY;
            const recent = (this.actor.system?.mysticism?.convergence?.ritualBonusHistory ?? [])
                .map(Number)
                .filter(timestamp => Number.isFinite(timestamp) && timestamp > 0 && now - timestamp <= windowSeconds);
            await this.actor.update({"system.mysticism.convergence.ritualBonusHistory":[...recent, now]});
        }

        const effectText = outcome === "full"
            ? "The requested Beyonder Effect is produced at its requested Sequence."
            : outcome === "reduced"
                ? "The effect is reduced by one scale band, its duration is halved, and requested refinements are omitted."
                : outcome === "cancelled"
                    ? "The ritual was cancelled. Its progress and components are lost; Spirituality already spent is not returned."
                : outcome === "expired"
                    ? "The ritual expired after its one-day suspension window. Progress and components are lost; Spirituality already spent is not returned."
                    : "The ritual fails.";
        const catastropheText = catastrophic
            ? getWorldSetting("narrativeReminders")
                ? `<p><strong>Catastrophic failure:</strong> ${foundry.utils.escapeHTML(target.failure)}</p>`
                : "<p>Resolve catastrophic consequences with the Narrator.</p>"
            : "";
        const failureText = failureNote && getWorldSetting("narrativeReminders")
            ? `<p>${foundry.utils.escapeHTML(failureNote)}</p>`
            : "";
        const honorificText = String(current.honorific) === "2" ? "The target learns who performed the ritual." : "";
        const sacrificeLabel = current.sacrifice === "souls"
            ? `${sacrifice.label} (${Math.max(1, Math.trunc(Number(current.soulHundreds) || 1))} × 100)`
            : sacrifice.label;
        try {
            await ChatMessage.create({
                speaker:ChatMessage.getSpeaker({actor:this.actor}),
                content:`<article class="beyond-ritual-card"><h3>Ritual · ${foundry.utils.escapeHTML(targetName)}</h3><p>${foundry.utils.escapeHTML(target.label)} · Effect Sequence ${Number(current.effectSequence)} · Gap ${Number(current.gap)}</p><p>${Math.max(0, Math.trunc(Number(current.totalSuccesses) || 0))}/${Math.max(1, Math.trunc(Number(current.target) || 1))} accumulated successes</p><p>Honorific: ${foundry.utils.escapeHTML(honorific.label)} · Sacrifice: ${foundry.utils.escapeHTML(sacrificeLabel)}</p><p>${foundry.utils.escapeHTML(effectText)}</p>${honorificText ? `<p>${honorificText}</p>` : ""}${failureText}${catastropheText}</article>`
            });
        } catch (error) {
            console.error("Beyond | Could not post ritual result", error);
            ui.notifications.warn("The ritual was recorded, but its chat card could not be posted.");
        }

        if (outcome === "cancelled") return;
        if (catastrophic && current.targetType === "demon") {
            await this._addTransgressionPoint();
            await this._onStabilityRoll({allowRepeat:true});
        } else if (current.stabilityAtEnd) {
            await this._onStabilityRoll({allowRepeat:true});
        }
    }

    _renderRitualHistoryContent(history) {
        const entries = history.length
            ? history.map((entry, index) => ({entry, index})).reverse().map(({entry, index}) => {
                const historyId = String(entry.id ?? `legacy-${entry.timestamp ?? index}`);
                return `
                <li class="ritual-history-entry">
                    <header>
                        <strong>${foundry.utils.escapeHTML(String(entry.targetName || entry.targetLabel || "Unnamed ritual"))}</strong>
                        <time>${foundry.utils.escapeHTML(entry.timestamp ? new Date(entry.timestamp).toLocaleString() : "")}</time>
                        ${this.isEditable ? `<button type="button" class="ritual-history-remove" data-remove-ritual-history="${foundry.utils.escapeHTML(historyId)}">Remove</button>` : ""}
                    </header>
                    <p>${foundry.utils.escapeHTML(String(entry.targetLabel ?? ""))} · S.${Number(entry.effectSequence)} · Gap ${Number(entry.gap)}</p>
                    <p>${foundry.utils.escapeHTML(String(entry.outcomeLabel ?? ""))} · ${Math.max(0, Math.trunc(Number(entry.totalSuccesses) || 0))}/${Math.max(1, Math.trunc(Number(entry.successTarget) || 1))} successes · ${Math.max(0, Math.trunc(Number(entry.spiritualityCost) || 0))} Spirituality</p>
                    <p>Honorific: ${foundry.utils.escapeHTML(String(entry.honorificLabel ?? ""))} · Sacrifice: ${foundry.utils.escapeHTML(String(entry.sacrificeLabel ?? ""))}</p>
                    ${entry.failureNote ? `<p>${foundry.utils.escapeHTML(String(entry.failureNote))}</p>` : ""}
                </li>
            `;
            }).join("")
            : `<li class="empty">No rituals recorded yet.</li>`;
        return `<div class="ritual-history-popup"><ol class="ritual-history-list">${entries}</ol></div>`;
    }

    async _openRitualHistory() {
        const history = this._getRitualMagicState().history;
        await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog", "ritual-history-dialog"],
            window:{title:"Ritual History"},
            position:{width:720},
            rejectClose:false,
            content:this._renderRitualHistoryContent(history),
            ok:{label:"Close"},
            render:(event, dialog) => {
                const bindRemoveButtons = () => {
                    dialog.element.querySelectorAll("[data-remove-ritual-history]").forEach(button => {
                        button.addEventListener("click", async clickEvent => {
                            clickEvent.preventDefault();
                            clickEvent.stopPropagation();
                            if (!this.isEditable || this._ritualHistoryRemovePending) return;
                            const historyId = String(button.dataset.removeRitualHistory ?? "");
                            if (!historyId) return;
                            const stored = this._getRitualMagicState();
                            const nextHistory = stored.history.filter((entry, index) => {
                                const entryId = String(entry.id ?? `legacy-${entry.timestamp ?? index}`);
                                return entryId !== historyId;
                            });
                            if (nextHistory.length === stored.history.length) return;
                            this._ritualHistoryRemovePending = true;
                            try {
                                this._saveScrollPosition();
                                await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {...stored, history:nextHistory});
                                const content = dialog.element.querySelector(".ritual-history-popup");
                                if (content) content.outerHTML = this._renderRitualHistoryContent(nextHistory);
                                bindRemoveButtons();
                            } catch (error) {
                                console.error("Beyond | Could not remove ritual history entry", error);
                                ui.notifications.error("Could not remove this ritual history entry.");
                            } finally {
                                this._ritualHistoryRemovePending = false;
                            }
                        });
                    });
                };
                bindRemoveButtons();
            }
        });
    }

    async _onRitualStep(event) {
        event?.preventDefault?.();
        if (!this.isEditable || this._ritualActionInProgress) return;
        this._ritualActionInProgress = true;
        try {
            const stepKey = String(event.currentTarget?.dataset.ritualStep ?? "");
            const stepIndex = RITUAL_STEPS.findIndex(step => step.key === stepKey);
            if (stepIndex < 0) return;
            const stored = this._getRitualMagicState();
            let current = stored.current && ["active", "suspended"].includes(stored.current.status)
                ? stored.current
                : null;
            const starting = !current;
            if (starting && stepKey !== "requirements") return;
            if (!starting && (current.status !== "active" || Number(current.nextStep) !== stepIndex)) return;

            if (stepKey === "closing") {
                current.steps = [...(current.steps ?? []), {key:"closing", successes:0, timestamp:Date.now()}];
                const outcome = Number(current.totalSuccesses) >= Number(current.target) ? "full" : "reduced";
                await this._finishRitual(current, outcome);
                return;
            }

            const settings = starting ? this._getRitualSettingsFromForm() : current;
            const rawPractitionerSequence = starting
                ? this.actor.system.pathway?.sequence?.number
                : current.practitionerSequence;
            const practitionerSequence = rawPractitionerSequence === null || rawPractitionerSequence === undefined || rawPractitionerSequence === ""
                ? Number.NaN
                : Number(rawPractitionerSequence);
            if (!Number.isInteger(practitionerSequence) || practitionerSequence < 0 || practitionerSequence > 9) {
                ui.notifications.warn("Assign a valid Pathway Sequence before starting a ritual.");
                return;
            }
            if (starting && settings.targetType === "demon" && settings.sacrifice === "none") {
                ui.notifications.warn("A ritual targeting a Demon or Outer Deity requires a sacrifice.");
                return;
            }
            const rules = getRitualParameters(practitionerSequence, settings.effectSequence, settings.honorific, settings.sacrifice, settings.soulHundreds);
            if (starting && getUsableSpirituality(this.actor) < rules.spiritualityCost) {
                ui.notifications.warn(`This ritual requires ${rules.spiritualityCost} Spirituality; only ${getUsableSpirituality(this.actor)} is available.`);
                return;
            }

            const step = RITUAL_STEPS[stepIndex];
            const rollData = this._getRitualAbilityRollData(step.options, `Ritual · ${step.rollLabel}`);
            if (!rollData) {
                ui.notifications.warn(`The ${step.label} roll needs its listed Attribute and Ability on the character sheet.`);
                return;
            }
            const missingPenalty = starting || stepIndex === 0 ? 0 : Math.max(0, Math.trunc(Number(current.missingComponents) || 0));
            const honorificBonus = stepKey === "incantation" ? rules.honorificDice : 0;
            const totalDiceAdjustment = -rules.dicePenalty - missingPenalty + honorificBonus;
            const notes = {
                requirements:"Missing components impose -1 die each on every following step.",
                altar:"If this step fails, make a Stability roll at the end of the ritual.",
                wall:"On failure, the Narrator chooses what comes through the Spirituality Wall.",
                symbol:"On failure, the Narrator changes one detail of the requested effect.",
                incantation:"If this roll has no success, the ritual fails. A Catastrophic Failure applies the target's failure result.",
            };
            this._saveScrollPosition();
            const result = await rollD10Pool({
                ...rollData,
                difficulty:rules.difficulty,
                situational:totalDiceAdjustment,
                fixedSpiritualityCost:starting ? rules.spiritualityCost : 0,
                fixedSpiritualityCostLabel:"Ritual",
                label:`Ritual · ${step.rollLabel}`,
                rollCategory:"ritualisticMagic",
                rollSubtype:stepKey,
                extraDialogContent:`<p class="ritual-roll-note">Gap penalty: -${rules.dicePenalty} dice.${missingPenalty ? ` Missing components: -${missingPenalty} dice.` : ""}${honorificBonus ? ` Honorific names: +${honorificBonus} dice.` : ""} ${foundry.utils.escapeHTML(notes[stepKey] ?? "")}</p>`,
                successDescription:notes[stepKey] ?? "Each success contributes to the ritual's success target."
            });
            if (!result) return;
            if (starting && Number(result.spiritualityCost) !== rules.spiritualityCost) {
                ui.notifications.warn("The ritual's Spirituality cost was not paid, so it did not begin.");
                return;
            }

            const stepResult = {
                key:stepKey,
                successes:Math.max(0, Math.trunc(Number(result.successes) || 0)),
                ones:Math.max(0, Math.trunc(Number(result.ones) || 0)),
                difficulty:Math.max(3, Math.trunc(Number(result.difficulty) || rules.difficulty)),
                timestamp:Date.now()
            };
            if (starting) {
                current = {
                    ...settings,
                    id:foundry.utils.randomID(),
                    practitionerSequence,
                    ...rules,
                    status:"active",
                    nextStep:1,
                    missingComponents:0,
                    totalSuccesses:rules.sacrificeSuccesses + stepResult.successes,
                    stabilityAtEnd:rules.stabilityAtEnd,
                    steps:[stepResult],
                    startedAt:Date.now(),
                    upfrontCostsApplied:false
                };
                await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {settings, current, history:stored.history});
                await this._applyRitualStartingCosts(rules);
                current.upfrontCostsApplied = true;
            } else {
                current.steps = [...(current.steps ?? []), stepResult];
                current.totalSuccesses = Math.max(0, Math.trunc(Number(current.totalSuccesses) || 0)) + stepResult.successes;
                current.nextStep = stepIndex + 1;
                if (stepKey === "altar" && stepResult.successes < 1) current.stabilityAtEnd = true;
            }

            if (stepKey === "incantation" && stepResult.successes < 1) {
                const catastrophic = stepResult.ones > 0;
                const target = RITUAL_TARGET_OPTIONS.find(option => option.value === current.targetType) ?? RITUAL_TARGET_OPTIONS[0];
                await this._finishRitual(current, "failed", catastrophic ? target.failure : "Incantation produced no successes.", catastrophic);
                return;
            }
            const updated = this._getRitualMagicState();
            await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {
                settings:updated.settings,
                current,
                history:updated.history
            });
        } catch (error) {
            console.error("Beyond | Could not resolve ritual step", error);
            ui.notifications.error("Could not save this ritual step.");
        } finally {
            this._ritualActionInProgress = false;
        }
    }

    async _onRitualMissingComponentsChange(event) {
        if (!this.isEditable) return;
        const input = event.currentTarget;
        const raw = String(input.value ?? "").trim();
        const value = Number(raw);
        const stored = this._getRitualMagicState();
        if (!stored.current || !stored.current.steps?.some(step => step.key === "requirements")) return;
        if (!raw || !Number.isSafeInteger(value) || value < 0 || value > 99) {
            input.value = String(Math.max(0, Math.trunc(Number(stored.current.missingComponents) || 0)));
            ui.notifications.warn("Missing components must be a whole number from 0 to 99.");
            return;
        }
        stored.current.missingComponents = value;
        this._saveScrollPosition();
        await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, stored);
    }

    async _onLeaveRitualOpen(event) {
        event?.preventDefault?.();
        if (!this.isEditable || this._ritualActionInProgress) return;
        const current = this._getRitualMagicState().current;
        if (!current || current.status !== "active" || Number(current.nextStep) !== RITUAL_STEPS.length - 1) return;
        this._ritualActionInProgress = true;
        try {
            current.steps = [...(current.steps ?? []), {key:"closing", successes:0, leftOpen:true, timestamp:Date.now()}];
            await this.actor.setFlag("Beyond", RITUAL_OPEN_STABILITY_PENALTY_FLAG, true);
            const outcome = Number(current.totalSuccesses) >= Number(current.target) ? "full" : "reduced";
            await this._finishRitual(current, outcome, "The ritual was left open. Stability rolls have +1 difficulty until a Long Rest.");
        } catch (error) {
            console.error("Beyond | Could not leave ritual open", error);
            ui.notifications.error("Could not finish the ritual with its Spirituality Wall open.");
        } finally {
            this._ritualActionInProgress = false;
        }
    }

    async _onSuspendRitual(event) {
        event?.preventDefault?.();
        if (!this.isEditable || this._ritualActionInProgress) return;
        const stored = this._getRitualMagicState();
        const current = stored.current;
        if (!current || current.status !== "active") return;
        this._ritualActionInProgress = true;
        try {
            const rollData = this._getRitualAbilityRollData([{attribute:"wisdom", ability:"knowledges.Mysticism"}], "Suspend Ritual");
            if (!rollData) {
                ui.notifications.warn("Suspending a ritual needs Wisdom and Mysticism on the character sheet.");
                return;
            }
            this._saveScrollPosition();
            const result = await rollD10Pool({
                ...rollData,
                difficulty:8,
                label:"Suspend Ritual",
                allowDifficultyEdit:false,
                extraDialogContent:"<p>Wisdom + Mysticism, difficulty 8. Success preserves progress and invested Spirituality for up to one in-world day.</p>",
                successDescription:"On a success, accumulated successes and invested Spirituality remain frozen for up to one day of fiction."
            });
            if (!result) return;
            if (result.successes >= 1) {
                current.status = "suspended";
                current.suspendedAtWorldTime = Number(game.time?.worldTime) || 0;
                await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {...stored, current});
                ui.notifications.info("The ritual is suspended. Resume it within one in-world day.");
            } else if (result.ones > 0) {
                const target = RITUAL_TARGET_OPTIONS.find(option => option.value === current.targetType) ?? RITUAL_TARGET_OPTIONS[0];
                await this._finishRitual(current, "failed", target.failure, true);
            } else {
                current.totalSuccesses = Math.floor(Math.max(0, Number(current.totalSuccesses) || 0) / 2);
                await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {...stored, current});
                ui.notifications.info("Suspending failed. Half the accumulated successes are lost; the ritual remains active.");
            }
        } catch (error) {
            console.error("Beyond | Could not suspend ritual", error);
            ui.notifications.error("Could not resolve the ritual suspension roll.");
        } finally {
            this._ritualActionInProgress = false;
        }
    }

    async _onCancelRitual(event) {
        event?.preventDefault?.();
        if (!this.isEditable || this._ritualActionInProgress) return;
        const current = this._getRitualMagicState().current;
        if (!current || !["active", "suspended"].includes(current.status)) return;
        const ritualId = String(current.id ?? current.startedAt ?? "");
        this._ritualActionInProgress = true;
        this._saveScrollPosition();
        try {
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-progression-dialog"],
                window:{title:"Cancel Ritual?"},
                content:`<p>Cancel the ritual targeting <strong>${foundry.utils.escapeHTML(String(current.targetName || current.targetType || "the selected target"))}</strong>?</p><p>Accumulated progress and components are lost. Spirituality already spent will not be refunded.</p>`,
                rejectClose:false,
                modal:true
            });
            if (!confirmed) return;
            const latest = this._getRitualMagicState().current;
            if (!latest || String(latest.id ?? latest.startedAt ?? "") !== ritualId) return;
            await this._finishRitual(latest, "cancelled", "The ritual was cancelled before Closing.");
            ui.notifications.info("Ritual cancelled. Spirituality already spent was not refunded.");
        } catch (error) {
            console.error("Beyond | Could not cancel ritual", error);
            ui.notifications.error("Could not cancel this ritual.");
        } finally {
            this._ritualActionInProgress = false;
        }
    }

    async _onResumeRitual(event) {
        event?.preventDefault?.();
        if (!this.isEditable) return;
        const stored = this._getRitualMagicState();
        const current = stored.current;
        if (!current || current.status !== "suspended") return;
        const now = Number(game.time?.worldTime);
        const suspendedAt = Number(current.suspendedAtWorldTime);
        if (Number.isFinite(now) && Number.isFinite(suspendedAt) && now - suspendedAt > 86400) {
            await this._finishRitual(current, "expired", "The suspension lasted longer than one in-world day.");
            ui.notifications.warn("The ritual's one-day suspension window expired. Its progress and components are lost.");
            return;
        }
        current.status = "active";
        delete current.suspendedAtWorldTime;
        await this.actor.setFlag("Beyond", RITUAL_MAGIC_FLAG, {...stored, current});
    }

    async _onConvergenceRoll(event) {
        event?.preventDefault?.();
        if (!this.isEditable) return;
        const convergence = getConvergenceState(this.actor);
        if (convergence.currentLevel < 1) {
            ui.notifications.info("At Convergence Level 0, skip the roll.");
            return;
        }
        if (getWorldSetting("convergenceOncePerInterlude") && convergence.rollUsed) {
            ui.notifications.info("Convergence can only be rolled once per Interlude.");
            return;
        }
        const wisdom = this.actor.system.attributes?.mental?.wisdom;
        const occult = this.actor.system.abilities?.knowledges?.Occult;
        if (!wisdom || !occult) {
            ui.notifications.warn("Convergence needs Wisdom and Occult on the character sheet.");
            return;
        }
        const wisdomValue = Math.max(0, Math.trunc(Number(wisdom.value) || 0));
        const occultValue = Math.max(0, Math.trunc(Number(occult.value) || 0));
        const level = convergence.currentLevel;
        const sheetBonus = (Number(wisdom.bonus) || 0) + (Number(occult.bonus) || 0);
        this._saveScrollPosition();
        const result = await rollD10Pool({
            basePool:occultValue,
            abilityValue:occultValue,
            difficulty:6,
            label:"Convergence Roll",
            baseLabel:"Occult",
            bonusLabel:"Ability Bonus",
            actor:this.actor,
            maxPool:100,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            abilityKey:"knowledges.Occult",
            relevantPowers:getActorRollModifiers(this.actor, "knowledges.Occult", "wisdom", "general"),
            abilitySelector:{
                selected:"knowledges.Occult",
                options:[{
                    value:"knowledges.Occult",
                    label:"Occult",
                    abilityValue:occultValue,
                    attributeOptions:[{
                        value:"wisdom",
                        label:"Wisdom",
                        attributeValue:wisdomValue,
                        sheetBonus
                    }]
                }]
            },
            attributeSelector:{
                selected:"wisdom",
                options:[{
                    value:"wisdom",
                    label:"Wisdom",
                    attributeValue:wisdomValue,
                    sheetBonus
                }]
            },
            situational:level,
            extraDialogContent:`<p class="convergence-roll-dialog-note">Convergence Level: +${level} dice.</p>`,
            successDescription:"Nothing converges this time."
        });
        if (result) await this.actor.update({"system.mysticism.convergence.rollUsed":true});
    }

    async _onStabilityRoll({triggerName = null, allowRepeat = false} = {}) {
        if (!this.isEditable) return;

        const history = Array.from(this.actor.system.determination?.stability?.history ?? []);
        const sceneId = String(canvas?.scene?.id ?? game.scenes?.current?.id ?? "world");
        const triggerMap = new Map(STABILITY_TRIGGER_RULES.map(rule => [rule.label.toLocaleLowerCase(), {
            ...rule,
            name:rule.label,
            baseDifficulty:Number(rule.difficulty) || 6,
            exposures:0
        }]));
        for (const entry of history) {
            const key = String(entry.trigger ?? "").trim().toLocaleLowerCase();
            if (!key) continue;
            const previous = triggerMap.get(key);
            triggerMap.set(key, {
                ...(previous ?? {effects:[{type:"stability", amount:1}]}),
                name:String(entry.trigger).trim(),
                baseDifficulty:Number(previous?.baseDifficulty ?? previous?.difficulty ?? entry.baseDifficulty) || 6,
                exposures:(previous?.exposures ?? 0) + 1
            });
        }
        const triggers = [...triggerMap.values()];
        const forcedTrigger = String(triggerName ?? "").trim();
        const triggerChoices = forcedTrigger
            ? [triggerMap.get(forcedTrigger.toLocaleLowerCase())].filter(Boolean)
            : triggers.filter(trigger => !history.some(entry =>
                String(entry.trigger ?? "").trim().toLocaleLowerCase() === trigger.name.toLocaleLowerCase() &&
                String(entry.sceneId ?? "") === sceneId
            ));
        const triggerOptions = triggerChoices.map((trigger, index) =>
            `<option value="${index}" ${index === 0 ? "selected" : ""}>${foundry.utils.escapeHTML(trigger.name)} (Difficulty ${trigger.baseDifficulty}; ${trigger.exposures} exposure${trigger.exposures === 1 ? "" : "s"})</option>`
        ).join("");
        const stabilityPenalty = getStabilityValue(this.actor) === 1 ? 1 : 0;
        const residuePenalty = this.actor.system.determination?.transgressions?.residuePending === true ? 1 : 0;
        const pendingCogitation = this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.stabilityCogitationPending) ?? {};
        const cogitationDifficultyReduction = Math.max(0, Math.trunc(Number(pendingCogitation.difficultyReduction) || 0));
        const cogitationPreventsDerangement = pendingCogitation.preventsDerangement === true;
        const pool = getEffectiveDeterminationMax(this.actor);
        const anchorEntries = getPathwayAnchorEntries(this.actor);
        const activeAnchorLimit = getActiveAnchorLimit(this.actor);
        let selectedStabilitySetup = null;

        const resolveStabilitySetup = (choice, newTriggerValue, newDifficultyValue, situationalValue = 0) => {
            let trigger;
            let baseDifficulty;
            let effects;
            if (String(choice) === "new") {
                trigger = String(newTriggerValue ?? "").trim();
                baseDifficulty = Number(newDifficultyValue);
                effects = [{type:"stability", amount:1}];
            } else {
                const selected = triggerChoices[Number(choice)];
                if (!selected) return null;
                trigger = selected.name;
                baseDifficulty = selected.baseDifficulty;
                effects = selected.effects;
            }

            if (!trigger || !Number.isInteger(baseDifficulty) || baseDifficulty < 3 || baseDifficulty > 10) return null;

            const triggerKey = trigger.toLocaleLowerCase();
            const exposure = history.filter(entry =>
                String(entry.trigger ?? "").trim().toLocaleLowerCase() === triggerKey
            ).length + 1;
            const habituation = exposure >= 3 ? 1 : 0;
            return {
                trigger,
                baseDifficulty,
                exposure,
                habituation,
                effects,
                usedThisScene:!allowRepeat && history.some(entry =>
                    String(entry.trigger ?? "").trim().toLocaleLowerCase() === triggerKey &&
                    String(entry.sceneId ?? "") === sceneId
                ),
                difficultyPenalty:stabilityPenalty + residuePenalty + (this.actor.getFlag("Beyond", RITUAL_OPEN_STABILITY_PENALTY_FLAG) === true ? 1 : 0) + Math.max(-2, Math.min(2, Math.trunc(Number(situationalValue) || 0))),
                difficulty:baseDifficulty
            };
        };

        const extraDialogContent = `
            <div class="stability-roll-setup">
                <label>
                    Trigger category
                    <select name="stabilityTriggerChoice">
                        ${triggerOptions}
                        ${forcedTrigger ? "" : `<option value="new" ${triggerChoices.length ? "" : "selected"}>New trigger category</option>`}
                    </select>
                </label>
                ${forcedTrigger ? "" : `<div class="stability-roll-new-trigger">
                    <label>
                        New trigger category
                        <input type="text" name="stabilityNewTrigger" maxlength="120" placeholder="Describe the trigger category">
                    </label>
                    <label>
                        Trigger difficulty
                        <input type="number" name="stabilityNewDifficulty" min="3" max="10" step="1" value="6">
                    </label>
                </div>`}
                ${this.actor.getFlag("Beyond", RITUAL_OPEN_STABILITY_PENALTY_FLAG) === true ? `<p>Ritual left open: +1 difficulty until your next Long Rest.</p>` : ""}
                <div class="stability-roll-preview">
                    <span>Exposure</span><strong data-stability-exposure>1</strong>
                    <span>Roll difficulty</span><strong data-stability-difficulty>6</strong>
                </div>
                <fieldset class="stability-anchor-choices"><legend>Anchors</legend>
                    ${renderAnchorChoices(anchorEntries, activeAnchorLimit, "stabilityAnchor-")}
                    <small>Each selected anchor adds one die. Apply the once-per-session limit with the table.</small>
                </fieldset>
                <label>Situational adjustment (−2 to +2)
                    <input type="number" name="stabilitySituation" min="-2" max="2" step="1" value="0">
                </label>
                ${cogitationDifficultyReduction || cogitationPreventsDerangement ? `<p>Cogitation is prepared: −${cogitationDifficultyReduction} difficulty${cogitationPreventsDerangement ? "; prevents a Derangement from a Catastrophic Failure" : ""}.</p>` : ""}
                <p>From the third exposure onward, habituation reduces difficulty by 1. All difficulty reductions together are capped at 3, and final difficulty cannot be lower than 3.</p>
            </div>
        `;

        this._saveScrollPosition();
        const result = await rollD10Pool({
            basePool:pool,
            sheetBonus:0,
            sheetBonusResolver:formData => countSelectedAnchors(formData, anchorEntries, activeAnchorLimit, "stabilityAnchor-"),
            situational:0,
            difficulty:6,
            baseLabel:"Effective Determination",
            bonusLabel:"Stability Modifier",
            label:"Stability Roll",
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            isStabilityRoll:true,
            isDeterminationRoll:true,
            extraDialogContent,
            hideDifficultyControl:true,
            dialogClasses:["beyond-progression-dialog"],
            difficultyResolver:formData => {
                selectedStabilitySetup = resolveStabilitySetup(
                    formData.stabilityTriggerChoice,
                    formData.stabilityNewTrigger,
                    formData.stabilityNewDifficulty,
                    formData.stabilitySituation
                );
                if (selectedStabilitySetup?.usedThisScene) {
                    ui.notifications.warn("You can make only one Stability roll for the same trigger in a scene.");
                    return Number.NaN;
                }
                return selectedStabilitySetup?.difficulty ?? Number.NaN;
            },
            difficultyPenaltyResolver:() => selectedStabilitySetup?.difficultyPenalty ?? 0,
            difficultyReductionResolver:() => (selectedStabilitySetup?.habituation ?? 0) + cogitationDifficultyReduction,
            onDialogRender:(event, dialog) => {
                const root = dialog.element;
                const choice = root.querySelector('[name="stabilityTriggerChoice"]');
                const newTrigger = root.querySelector('[name="stabilityNewTrigger"]');
                const newDifficulty = root.querySelector('[name="stabilityNewDifficulty"]');
                const situation = root.querySelector('[name="stabilitySituation"]');
                const exposureOutput = root.querySelector("[data-stability-exposure]");
                const difficultyOutput = root.querySelector("[data-stability-difficulty]");
                const anchorCheckboxes = [...root.querySelectorAll('[data-anchor-choice="stabilityAnchor-"]')];

                const enforceAnchorLimit = changed => {
                    const selected = anchorCheckboxes.filter(input => input.checked);
                    if (selected.length > activeAnchorLimit && changed) changed.checked = false;
                    const count = anchorCheckboxes.filter(input => input.checked).length;
                    for (const input of anchorCheckboxes) input.disabled = count >= activeAnchorLimit && !input.checked;
                };

                const updateSetupPreview = () => {
                    const useNew = choice?.value === "new";
                    if (newTrigger) {
                        newTrigger.disabled = !useNew;
                        newTrigger.required = useNew;
                    }
                    if (newDifficulty) {
                        newDifficulty.disabled = !useNew;
                        newDifficulty.required = useNew;
                    }

                    const setup = resolveStabilitySetup(
                        choice?.value,
                        newTrigger?.value,
                        newDifficulty?.value,
                        situation?.value
                    );
                    if (exposureOutput) exposureOutput.textContent = setup ? String(setup.exposure) : "—";
                    const restReduction = this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.shortRestDeterminationPending) === true ? 1 : 0;
                    const reductions = Math.min(3, (setup?.habituation ?? 0) + restReduction + cogitationDifficultyReduction);
                    const finalDifficulty = setup
                        ? Math.min(10, Math.max(3, setup.difficulty + setup.difficultyPenalty - reductions))
                        : null;
                    if (difficultyOutput) difficultyOutput.textContent = finalDifficulty === null ? "—" : String(finalDifficulty);
                };

                choice?.addEventListener("change", updateSetupPreview);
                newTrigger?.addEventListener("input", updateSetupPreview);
                newDifficulty?.addEventListener("input", updateSetupPreview);
                situation?.addEventListener("input", updateSetupPreview);
                anchorCheckboxes.forEach(input => input.addEventListener("change", () => enforceAnchorLimit(input)));
                enforceAnchorLimit(null);
                updateSetupPreview();
            }
        });
        if (!result) return;

        if (!selectedStabilitySetup) {
            ui.notifications.warn("Choose or enter a valid trigger category and difficulty.");
            return;
        }
        if (cogitationDifficultyReduction || cogitationPreventsDerangement) {
            await this.actor.unsetFlag("Beyond", ACTOR_FLAG_KEYS.stabilityCogitationPending);
        }

        const {trigger, baseDifficulty, exposure} = selectedStabilitySetup;
        if (selectedStabilitySetup.usedThisScene) {
            ui.notifications.warn("You can make only one Stability roll for the same trigger in a scene.");
            return;
        }

        const passed = result.successes >= 1;
        let selectedOutcomes = [];
        const alwaysTransgressions = (selectedStabilitySetup.effects ?? [])
            .filter(effect => effect.type === "transgression" && effect.always === true)
            .reduce((total, effect) => total + Math.max(0, Math.trunc(Number(effect.amount) || 0)), 0);
        if (alwaysTransgressions) selectedOutcomes.push({type:"transgression", amount:alwaysTransgressions});
        const consequenceUpdate = {};

        if (!passed) {
            const determination = this.actor.system.determination?.determination ?? {};
            const catastrophic = result.ones > 0;
            const derangementPrevented = catastrophic && cogitationPreventsDerangement;
            const multiplier = catastrophic ? 2 : 1;
            let maximum = Math.min(10, Math.max(0, Math.trunc(Number(determination.max) || 0)));
            let temporary = Math.min(maximum, Math.max(0, Math.trunc(Number(determination.temp) || 0)));
            let stability = getStabilityValue(this.actor);
            for (const effect of selectedStabilitySetup.effects ?? [{type:"stability", amount:1}]) {
                const amount = Math.max(0, Math.trunc(Number(effect.amount) || 0)) * multiplier;
                if (effect.type === "stability") {
                    const applied = Math.min(7 - stability, amount);
                    stability += applied;
                    if (applied > 0) selectedOutcomes.push({type:"stability", amount:applied});
                } else if (effect.type === "determinationMax") {
                    const applied = Math.min(maximum, amount);
                    maximum -= applied;
                    temporary = Math.min(temporary, maximum);
                    selectedOutcomes.push({type:"determinationMax", amount:applied});
                } else if (effect.type === "determinationTemp") {
                    const applied = Math.min(temporary, amount);
                    temporary -= applied;
                    selectedOutcomes.push({type:"determinationTemp", amount:applied});
                }
            }
            consequenceUpdate["system.determination.stability.value"] = stability;
            consequenceUpdate["system.determination.determination.max"] = maximum;
            consequenceUpdate["system.determination.determination.temp"] = temporary;
            if (stability >= 7 && getStabilityValue(this.actor) < 7) {
                consequenceUpdate["system.determination.stability.collapseApplied"] = false;
            }
            if (catastrophic && !derangementPrevented) {
                selectedOutcomes.push({type:"derangement", amount:1});
                ui.notifications.info("Catastrophic Failure: the loss was doubled. Add the appropriate Derangement item manually.");
            } else if (derangementPrevented) {
                ui.notifications.info("Cogitation prevented the Derangement from this Catastrophic Failure.");
            }
        } else if (result.successes >= 2 && getStabilityValue(this.actor) > 0) {
            const currentStability = getStabilityValue(this.actor);
            consequenceUpdate["system.determination.stability.value"] = currentStability - 1;
            if (currentStability >= 7) consequenceUpdate["system.determination.stability.collapseApplied"] = false;
            selectedOutcomes.push({type:"stabilityRecovery", amount:1});
        }

        const nextHistory = foundry.utils.deepClone(
            this.actor.system.determination?.stability?.history ?? []
        );
        nextHistory.push({
            trigger,
            baseDifficulty,
            difficulty:result.difficulty,
            exposure,
            pool:result.pool,
            successes:result.successes,
            ones:result.ones,
            catastrophic:!passed && result.ones > 0,
            cogitationDifficultyReduction,
            cogitationPreventedDerangement:!passed && result.ones > 0 && cogitationPreventsDerangement,
            passed,
            outcome:selectedOutcomes.length > 1 ? "multiple" : selectedOutcomes[0]?.type ?? "none",
            outcomeAmount:selectedOutcomes.length === 1 ? Number(selectedOutcomes[0].amount) || 0 : 0,
            outcomes:selectedOutcomes,
            sceneId,
            timestamp:Date.now()
        });

        const update = {
            "system.determination.stability.history":nextHistory,
            ...consequenceUpdate
        };
        if (residuePenalty) update["system.determination.transgressions.residuePending"] = false;

        try {
            await this.actor.update(update);
            for (let index = 0; index < alwaysTransgressions; index++) {
                await this._addTransgressionPoint();
            }
        } catch (error) {
            console.error("Beyond | Could not save Stability roll history", error);
            ui.notifications.error("Could not save Stability roll history.");
        }
        return result;
    }

    async _onDeterminationRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;

        const baseMaximum = Math.max(0, Math.trunc(Number(this.actor.system?.determination?.determination?.max) || 0));
        const pool = getEffectiveDeterminationMax(this.actor);
        if (baseMaximum <= 0) {
            ui.notifications.warn("Maximum Determination is 0, so no Determination roll is available.");
            return;
        }

        this._saveScrollPosition();
        const rollResult = await rollD10Pool({
            basePool:pool,
            sheetBonus:0,
            situational:0,
            difficulty:6,
            baseLabel:"Effective Determination",
            bonusLabel:"Determination Modifier",
            label:"Determination Roll",
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowWhenActionBlocked:true,
            allowExtendedRoll:true,
            isDeterminationRoll:true
        });
    }

    async _onSequenceRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;

        const sequenceValue = this.actor.system.pathway?.sequence?.number;
        const sequence = Number(sequenceValue);
        if (sequenceValue === null || sequenceValue === undefined || sequenceValue === "" ||
            !Number.isInteger(sequence) || sequence < 0 || sequence > 9) {
            ui.notifications.warn("Assign a valid Pathway Sequence before rolling.");
            return;
        }

        this._saveScrollPosition();
        await rollD10Pool({
            basePool:10 - sequence,
            sheetBonus:0,
            situational:0,
            difficulty:6,
            baseLabel:"Sequence Points",
            bonusLabel:"Sequence Modifier",
            label:"Sequence Roll",
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowWhenActionBlocked:true,
            allowSpiritualitySpending:true,
            allowExtendedRoll:true,
            isSequenceRoll:true
        });
    }

    async _promptPathwayAttributeScores(options, title) {
        const available = options.filter(option => option.maxIncrease > 0);
        const inputs = available.map((option, index) => `
            <label class="pathway-score-option">
                <span>${foundry.utils.escapeHTML(option.label)} <small>${option.currentScore} → ${option.currentScore + option.maxIncrease} (cap ${option.resultingCap})</small></span>
                <input type="number" name="pathwayScore${index}" min="0" max="${option.maxIncrease}" step="1" value="${option.maxIncrease}">
            </label>
        `).join("");
        const response = await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog"],
            window:{title},
            position:{width:560},
            rejectClose:false,
            content:`
                <div class="pathway-score-dialog">
                    <p>Choose how which attributes to increase. The values start at their maximum; set any to 0 to skip it.</p>
                    ${inputs || '<p class="pathway-score-empty">No Attribute score increases are available at this Sequence.</p>'}
                </div>
            `
        });
        if (!response) return null;

        return Object.fromEntries(available.map((option, index) => {
            const requested = Math.trunc(Number(response[`pathwayScore${index}`]) || 0);
            return [option.key, Math.min(option.maxIncrease, Math.max(0, requested))];
        }));
    }

    async _onAdvancePathway(event) {
        if (!this.isEditable) return;

        event.preventDefault();
        await this._pendingFastActorUpdate?.catch(() => {});
        this._saveScrollPosition();

        const pathway = this.actor.system.pathway ?? {};
        const currentSequence = Number(pathway.sequence?.number);
        const digestion = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(pathway.sequence?.digestion) || 0)));
        if (!Number.isInteger(currentSequence) || currentSequence <= 0) {
            ui.notifications.warn("This Actor has no lower Sequence to advance to.");
            return;
        }
        const digestionThreshold = Math.max(0, Math.trunc(Number(getWorldSetting("digestionAdvanceThreshold")) || 0));
        if (digestion < digestionThreshold) {
            ui.notifications.warn(`At least ${digestionThreshold} Digestion is required to advance.`);
            return;
        }

        try {
            const pathwayItem = await getPathwayItemForActor(this.actor);
            if (!pathwayItem) {
                ui.notifications.error("Could not find the assigned Pathway Item. Reassign the Pathway, then try again.");
                return;
            }

            const targetSequence = currentSequence - 1;
            const sequenceData = Array.from(pathwayItem.system.sequences ?? [])
                .find(sequence => Number(sequence.number) === targetSequence);
            if (!sequenceData) {
                ui.notifications.error(`The assigned Pathway has no data for Sequence ${targetSequence}.`);
                return;
            }

            const profile = pathwayItem.system.profile ?? pathway.pathway?.profile;
            const scaling = getPathwayProfileScaling(profile, targetSequence);
            if (!scaling) {
                ui.notifications.error(`Could not find progression values for the ${profile || "unknown"} Pathway profile.`);
                return;
            }

            const attributeScoreOptions = getPathwayAttributeScoreOptions(
                this.actor,
                pathwayItem,
                targetSequence
            );
            const attributeScores = await this._promptPathwayAttributeScores(
                attributeScoreOptions,
                `Advance to ${sequenceData.name || `Sequence ${targetSequence}`}`
            );
            if (!attributeScores) return;

            const transgressionsGained = getWorldSetting("lowDigestionTransgression")
                ? Math.max(0, Math.floor((100 - digestion) / 10))
                : 0;
            const update = {
                "system.pathway.pathway.name":pathwayItem.name,
                "system.pathway.pathway.profile":profile,
                "system.pathway.sequence.number":targetSequence,
                "system.pathway.sequence.sequencePoints":10 - targetSequence,
                "system.backgrounds.spirituality.legendary":Math.max(0, 5 - targetSequence),
                "system.pathway.sequence.name":sequenceData.name ?? "",
                "system.pathway.sequence.digestion":0,
                "system.pathway.tier":getPathwayTierValue(targetSequence),
                "system.pathway.spirituality.max":scaling.spirituality,
                "system.health.integrity.max":scaling.integrity
            };

            for (const category of ["physical", "social", "mental"]) {
                for (const [attribute, advancement] of Object.entries(sequenceData.attributeAdvancements?.[category] ?? {})) {
                    const prefix = `system.attributes.${category}.${attribute}.advancements`;
                    const currentLevels = Number(foundry.utils.getProperty(this.actor, `${prefix}.pathwayLevels`)) || 0;
                    const addedLevels = Math.max(0, Math.trunc(Number(advancement?.levels) || 0));
                    const pathwayLevels = Math.min(10, currentLevels + addedLevels);
                    const pathwayCeiling = getPathwayAttributeCeiling(pathwayItem, targetSequence, category, attribute);
                    update[`${prefix}.pathwayLevels`] = pathwayLevels;
                    update[`${prefix}.pathwayCeiling`] = pathwayCeiling;

                    const record = this.actor.system.attributes[category][attribute];
                    const normalLevels = record.advancements?.active
                        ? Number(record.advancements.levelsGained) || 0
                        : 0;
                    const resultingCap = pathwayCeiling !== null
                        ? pathwayCeiling
                        : Math.min(10, (Number(record.baseCap) || 0) + normalLevels);
                    if (Number(record.value) > resultingCap) {
                        update[`system.attributes.${category}.${attribute}.value`] = resultingCap;
                    }
                }
            }

            for (const option of attributeScoreOptions) {
                const amount = Math.min(option.maxIncrease, Math.max(0, Math.trunc(Number(attributeScores[option.key]) || 0)));
                const prefix = `system.attributes.${option.category}.${option.attribute}`;
                const advancementPrefix = `${prefix}.advancements`;
                update[`${advancementPrefix}.pathwayScoreLevels`] = option.previousScoreLevels + amount;
                if (amount > 0) update[`${prefix}.value`] = option.currentScore + amount;
            }

            let trackValue = this.actor.system.determination?.transgressions?.value;
            let track = trackValue == null ? 0 : Math.max(0, Math.trunc(Number(trackValue) || 0));
            let residuePending = this.actor.system.determination?.transgressions?.residuePending === true;
            let overflow = Math.max(0, Math.trunc(Number(this.actor.system.determination?.transgressions?.overflow) || 0));
            if (transgressionsGained > 0) {
                const slotsBeforeRupture = Math.max(0, 10 - track);
                if (track < 2 && track + transgressionsGained >= 1) residuePending = true;
                overflow += Math.max(0, transgressionsGained - slotsBeforeRupture);
                track = Math.min(10, track + transgressionsGained);
                update["system.determination.transgressions.value"] = track;
                update["system.determination.transgressions.residuePending"] = residuePending;
                update["system.determination.transgressions.overflow"] = Math.min(999, overflow);
            }

            await this.actor.update(update);

            let grantedPowers = [];
            try {
                grantedPowers = await grantEligibleBeyonderPowers(this.actor, {includeCurrentSequence:true});
            } catch (error) {
                console.error("Beyond | Could not grant Pathway powers after advancement", error);
                ui.notifications.error("The Actor advanced, but Pathway Powers could not be added.");
            }

            const sequenceName = sequenceData.name || `Sequence ${targetSequence}`;
            const powerMessage = grantedPowers.length
                ? ` Added ${grantedPowers.length} Pathway Power${grantedPowers.length === 1 ? "" : "s"}.`
                : "";
            const transgressionMessage = transgressionsGained
                ? ` Gained ${transgressionsGained} Transgression${transgressionsGained === 1 ? "" : "s"}.`
                : " No Transgressions gained.";
            const attributeMessage = attributeScoreOptions
                .filter(option => Number(attributeScores[option.key]) > 0)
                .map(option => `${option.label} +${attributeScores[option.key]}`)
                .join(", ");
            ui.notifications.info(`${pathwayItem.name} advanced to ${sequenceName}.${transgressionMessage}${powerMessage}${attributeMessage ? ` Attribute scores increased: ${attributeMessage}.` : ""}`);
        } catch (error) {
            console.error("Beyond | Could not advance Pathway", error);
            ui.notifications.error("Could not advance this Pathway. Check the configured sequence data and try again.");
        }
    }

    async _onRemovePathway(event) {
        if (!this.isEditable) return;
        event.preventDefault();

        const pathwayName = String(this.actor.system.pathway?.pathway?.name ?? "").trim();
        if (!pathwayName) return;

        const normalizeName = value => String(value ?? "").trim().toLocaleLowerCase();
        const autoGrantedPowers = this.actor.items.filter(item => {
            if (item.type !== "BeyonderPower") return false;
            const grant = item.flags?.Beyond?.pathwayPowerGrant;
            return grant?.granted === true &&
                normalizeName(grant.pathwayName ?? item.system.pathwayName) === normalizeName(pathwayName);
        });
        const powerCount = autoGrantedPowers.length;
        const response = await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog"],
            window:{title:"Remove Pathway"},
            rejectClose:false,
            content:`
                <div class="pathway-remove-dialog">
                    <p>Remove the ${foundry.utils.escapeHTML(pathwayName)} Pathway from this character?</p>
                    <p>This clears its Sequence, digestion, attribute increases and caps, ingegrity and spirituality.</p>
                    <p>Attribute scores above their initial cap will be lowered to those caps.</p>
                    <p>Dangerous Knowledges above 3 will be lowered to 3.</p>
                    <label>
                        <input type="checkbox" name="removeAutoPowers">
                        <span>Also remove its ${powerCount} auto-granted Power${powerCount === 1 ? "" : "s"}</span>
                    </label>
                </div>
            `
        });
        if (!response) return;

        const removeAutoPowers = response.removeAutoPowers === true ||
            response.removeAutoPowers === "true" ||
            response.removeAutoPowers === "on";

        const update = {
            "system.pathway.pathway.name":"",
            "system.pathway.pathway.profile":"",
            "system.pathway.pathway.group":"",
            "system.pathway.pathway.authority":"",
            "system.pathway.actingMethod":"",
            "system.pathway.anchors":"",
            "system.pathway.anchorEntries":[],
            "system.pathway.sequence.number":null,
            "system.pathway.sequence.name":"",
            "system.pathway.sequence.digestion":0,
            "system.pathway.sequence.digestionOverflow":0,
            "system.pathway.sequence.sequencePoints":1,
            "system.backgrounds.spirituality.legendary":0,
            "system.pathway.tier":"Mundane",
            "system.pathway.spirituality.max":0,
            "system.pathway.spirituality.value":0,
            "system.health.integrity.max":6,
            "system.health.integrity.value":Math.min(6, Math.max(0, Number(this.actor.system.health?.integrity?.value) || 0))
        };

        for (const category of ["physical", "social", "mental"]) {
            for (const attribute of Object.keys(this.actor.system.attributes?.[category] ?? {})) {
                if (attribute === "importance") continue;
                const record = this.actor.system.attributes[category][attribute];
                const advancement = record.advancements ?? {};
                const normalLevels = advancement.active ? Number(advancement.levelsGained) || 0 : 0;
                const remainingCap = Math.min(10, (Number(record.baseCap) || 0) + normalLevels);
                const prefix = `system.attributes.${category}.${attribute}`;
                update[`${prefix}.advancements.pathwayLevels`] = 0;
                update[`${prefix}.advancements.pathwayScoreLevels`] = 0;
                update[`${prefix}.advancements.pathwayCeiling`] = null;
                if (Number(record.value) > remainingCap) {
                    update[`${prefix}.value`] = remainingCap;
                }
            }
        }

        const loweredDangerousKnowledges = [];
        for (const [name, ability] of Object.entries(this.actor.system.abilities?.knowledges ?? {})) {
            if (!ability?.dangerous || Number(ability.value) <= 3) continue;
            update[`system.abilities.knowledges.${name}.value`] = 3;
            loweredDangerousKnowledges.push(name);
        }

        try {
            this._saveScrollPosition();
            await this.actor.update(update);

            await this.actor.unsetFlag("Beyond", "pathwaySourceUuid");
            await this.actor.unsetFlag("Beyond", "pathwayIcon");

            if (removeAutoPowers && autoGrantedPowers.length) {
                const removedIds = new Set(autoGrantedPowers.map(item => item.id));
                await this.actor.deleteEmbeddedDocuments("Item", [...removedIds]);

                const favorites = this.actor.getFlag("Beyond", "favoriteBeyonderPowers") ?? [];
                const remainingFavorites = favorites.filter(id => !removedIds.has(id));
                if (remainingFavorites.length) {
                    await this.actor.setFlag("Beyond", "favoriteBeyonderPowers", remainingFavorites);
                } else {
                    await this.actor.unsetFlag("Beyond", "favoriteBeyonderPowers");
                }
            }

            const knowledgeMessage = loweredDangerousKnowledges.length
                ? ` Dangerous Knowledges lowered to 3: ${loweredDangerousKnowledges.join(", ")}.`
                : "";
            ui.notifications.info(`${pathwayName} removed from ${this.actor.name}.${knowledgeMessage}`);
        } catch (error) {
            console.error("Beyond | Could not remove Pathway", error);
            ui.notifications.error("Could not fully remove the Pathway. Check the console for details.");
        }
    }

    async _spendPowerSpirituality(power) {
        const currentSequence = this.actor.system.pathway?.sequence?.number;
        const baseCost = getEffectiveBeyonderPowerSpiritualityCost(power?.system, currentSequence);
        const cost = baseCost * (isSpiritualDamageBacklashActive(this.actor) ? 2 : 1);
        if (!cost) return true;
        if (!this.isEditable) {
            ui.notifications.warn("You need permission to spend this character's Spirituality.");
            return false;
        }

        const available = getUsableSpirituality(this.actor);
        if (available < cost) {
            ui.notifications.warn(`${power.name} costs ${cost} Spirituality, but this character only has ${available}.`);
            return false;
        }
        const currentValue = Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.value) || 0));

        this._saveScrollPosition();
        try {
            await this.actor.update({"system.pathway.spirituality.value":currentValue - cost});
            await recordMythicalFormSpiritualitySpend(this.actor, cost);
            ui.notifications.info(`${power.name} used. Spent ${cost} Spirituality.`);
            return true;
        } catch (error) {
            console.error("Beyond | Could not spend Spirituality for Beyonder Power", error);
            ui.notifications.error("Could not spend Spirituality for this Power.");
            return false;
        }
    }

    async _onUseBeyonderPower(event) {
        event.preventDefault();
        event.stopPropagation();

        const power = this.actor.items.get(event.currentTarget.dataset.useBeyonderPower);
        const currentSequence = this.actor.system.pathway?.sequence?.number;
        const activeVersion = getEffectiveBeyonderPowerVersion(power?.system, currentSequence);
        if (!power || power.type !== "BeyonderPower" || activeVersion.preMadeRolls?.length) return;
        const actionBlock = getConditionActionBlockReason(this.actor, "beyonderEffect");
        if (actionBlock) {
            ui.notifications.warn(actionBlock);
            return;
        }
        const spent = await this._spendPowerSpirituality(power);
        if (!spent) return;

        if (String(activeVersion.tiedItem?.name ?? "").trim()) {
            try {
                await grantTiedItem(this.actor, activeVersion.tiedItem, `direct:${power.id}:${activeVersion.sequence}`);
            } catch (error) {
                console.error("Beyond | Could not grant a Tied Item from Power use", error);
                ui.notifications.error(`The Power was used, but ${activeVersion.tiedItem.name} could not be added to the inventory.`);
            }
        }

        this._saveScrollPosition();
        const integrityRecoveryResult = await applyConfiguredIntegrityRecovery(this.actor, [{
            id:power.id,
            name:power.name,
            integrityRecovery:activeVersion.integrityRecovery
        }], {canEdit:this.isEditable});

        const description = String(power.system.description ?? "").trim();
        const enhancementsHtml = renderPowerEnhancementsChatHtml(power);
        await ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor:this.actor}),
            content:`
                <div class="beyond-roll-card beyond-power-use-card">
                    <div class="beyond-roll-header">
                        <h2>${foundry.utils.escapeHTML(power.name)}</h2>
                    </div>
                    <details class="beyond-roll-power-description">
                        <summary>Ability Description</summary>
                        ${description
                            ? `<p>${foundry.utils.escapeHTML(description)}</p>`
                            : `<p>No description configured.</p>`}
                    </details>
                    ${enhancementsHtml}
                    ${integrityRecoveryResult?.message ? `
                        <div class="beyond-roll-success-description beyond-roll-integrity-recovery">
                            <strong>Integrity Recovery:</strong>
                            <p>${foundry.utils.escapeHTML(integrityRecoveryResult.message)}</p>
                        </div>
                    ` : ""}
                </div>
            `
        });
    }

    async _onShowBeyonderPower(event) {
        event.preventDefault();
        event.stopPropagation();

        const power = this.actor.items.get(event.currentTarget.dataset.showBeyonderPower);
        if (!power || power.type !== "BeyonderPower") return;
        const description = String(power.system.description ?? "").trim();
        const enhancementsHtml = renderPowerEnhancementsChatHtml(power);
        await ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor:this.actor}),
            content:`
                <div class="beyond-roll-card beyond-power-use-card beyond-power-show-card">
                    <div class="beyond-roll-header">
                        <h2>${foundry.utils.escapeHTML(power.name)}</h2>
                    </div>
                    <details class="beyond-roll-power-description">
                        <summary>Ability Description</summary>
                        ${description
                            ? `<p>${foundry.utils.escapeHTML(description)}</p>`
                            : `<p>No description configured.</p>`}
                    </details>
                    ${enhancementsHtml}
                </div>
            `
        });
    }

    _refreshEffectMaker() {
        const root = this.element.querySelector("[data-effect-maker]");
        if (!root) return;
        const state = this._effectMakerState ?? EFFECT_MAKER_DEFAULT_STATE;
        const allocation = state.allocation ?? EFFECT_MAKER_DEFAULT_STATE.allocation;
        const allocationCost =
            Math.max(0, Math.trunc(Number(allocation.damage) || 0)) +
            Math.max(0, Math.trunc(Number(allocation.duration) || 0)) +
            Math.max(0, Math.trunc(Number(allocation.targets) || 0)) +
            Math.max(0, Math.trunc(Number(allocation.conditions) || 0)) +
            Math.max(0, Math.trunc(Number(allocation.bonusDice) || 0)) +
            (Math.max(0, Math.min(3, Math.trunc(Number(allocation.bonusDifficulty) || 0))) * 2) +
            Math.max(0, Math.trunc(Number(allocation.bonusAutomatic) || 0));
        const allocated = allocationCost > 0 ? allocationCost + 1 : 0;
        const hasRoll = Number.isInteger(state.successes);
        const activeEffects = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? []);
        const attemptDifficulty = getEffectMakerAttemptDifficulty(state.attempt);
        const preservesEffectMakerSpend = state.rollError === "Rolling..." || hasRoll;
        const spiritualityReductionMax = Math.max(
            getEffectMakerSpiritualityReductionLimit(this.actor, state.attempt, activeEffects.length),
            preservesEffectMakerSpend ? Math.max(0, Math.trunc(Number(state.spiritualityReduction) || 0)) : 0
        );
        const determinationSpendMax = Math.max(
            getEffectMakerDeterminationLimit(this.actor),
            preservesEffectMakerSpend ? Math.max(0, Math.trunc(Number(state.determinationSpend) || 0)) : 0
        );
        state.spiritualityReduction = Math.min(spiritualityReductionMax, Math.max(0, Math.trunc(Number(state.spiritualityReduction) || 0)));
        state.determinationSpend = Math.min(determinationSpendMax, Math.max(0, Math.trunc(Number(state.determinationSpend) || 0)));
        const reduction = state.spiritualityReduction;
        const difficulty = Math.max(3, attemptDifficulty + activeEffects.length - reduction);
        const total = hasRoll ? Number(state.successes) : null;
        const castCostRequired = ((allocation.damage > 0 && ["aggravated", "healing"].includes(state.damageType)) || allocation.duration >= 6) && reduction < 1;
        const sequenceValue = this.actor.system.pathway?.sequence?.number;
        const currentSequence = sequenceValue === null || sequenceValue === undefined || sequenceValue === ""
            ? 9
            : Number(sequenceValue);
        const conditionOptions = getEffectMakerConditionOptions(allocation.conditions, currentSequence);
        if (conditionOptions.length && !conditionOptions.some(condition => condition.value === state.conditionKey)) {
            state.conditionKey = conditionOptions[0].value;
        }

        root.querySelectorAll("[data-effect-maker-field]").forEach(field => {
            const key = field.dataset.effectMakerField;
            const value = state[key];
            if (value === undefined) return;
            if (field.type === "checkbox") field.checked = value === true;
            else if (document.activeElement !== field) field.value = String(value ?? "");
        });
        const conditionSelect = root.querySelector('[data-effect-maker-field="conditionKey"]');
        const aggravatedDamageRow = root.querySelector(".effect-maker-aggravated-damage");
        if (aggravatedDamageRow) aggravatedDamageRow.hidden = !["mental", "spiritual"].includes(state.damageType);
        if (conditionSelect) {
            conditionSelect.replaceChildren();
            if (conditionOptions.length) {
                for (const condition of conditionOptions) {
                    conditionSelect.add(new Option(condition.label, condition.value));
                }
                conditionSelect.value = state.conditionKey;
                conditionSelect.disabled = !this.isEditable;
            } else {
                conditionSelect.add(new Option("Allocate Condition successes first", ""));
                conditionSelect.value = "";
                conditionSelect.disabled = true;
            }
        }
        for (const [key, value] of Object.entries(allocation)) {
            const output = root.querySelector(`[data-effect-maker-count="${key}"]`);
            if (output) output.textContent = String(value);
        }
        const spiritualityValue = root.querySelector('[data-effect-maker-resource-value="spiritualityReduction"]');
        if (spiritualityValue) spiritualityValue.textContent = String(state.spiritualityReduction);
        const determinationValue = root.querySelector('[data-effect-maker-resource-value="determinationSpend"]');
        if (determinationValue) determinationValue.textContent = String(state.determinationSpend);
        root.querySelectorAll("[data-effect-maker-adjust]").forEach(button => {
            const key = button.dataset.effectMakerAdjust;
            if (!Object.hasOwn({spiritualityReduction:true, determinationSpend:true}, key)) return;
            const current = key === "spiritualityReduction" ? state.spiritualityReduction : state.determinationSpend;
            const maximum = key === "spiritualityReduction" ? spiritualityReductionMax : determinationSpendMax;
            const delta = Number(button.dataset.delta);
            button.disabled = !this.isEditable || (delta < 0 ? current <= 0 : current >= maximum);
        });

        const descriptions = {
            damage:getEffectMakerDamageDescription(allocation.damage, state.damageType),
            duration:getEffectMakerDurationLabel(allocation.duration),
            targets:getEffectMakerTargetDescription(allocation.targets),
            conditions:getEffectMakerConditionDescription(allocation.conditions, state.conditionKey),
            bonusDice:getEffectMakerBonusDescription(allocation.bonusDice, "dice"),
            bonusDifficulty:getEffectMakerBonusDescription(allocation.bonusDifficulty, "difficulty"),
            bonusAutomatic:getEffectMakerBonusDescription(allocation.bonusAutomatic, "automatic")
        };
        for (const [key, value] of Object.entries(descriptions)) {
            const output = root.querySelector(`[data-effect-maker-description="${key}"]`);
            if (output) {
                output.textContent = value;
                if (key.startsWith("bonus")) output.hidden = Number(allocation[key]) <= 0;
            }
        }
        root.querySelectorAll("[data-effect-maker-condition-option]").forEach(option => {
            option.hidden = !conditionOptions.some(condition => condition.value === state.conditionKey) ||
                option.dataset.effectMakerConditionOption !== state.conditionKey;
        });

        const result = root.querySelector("[data-effect-maker-result]");
        if (result) result.innerHTML = hasRoll
            ? `<strong>${total} ${total === 1 ? "success" : "successes"}</strong> · Difficulty ${Number(state.difficulty) || difficulty}`
            : state.rollError || "Roll to determine available successes.";
        const difficultyOutput = root.querySelector("[data-effect-maker-difficulty]");
        if (difficultyOutput) difficultyOutput.textContent = String(difficulty);
        const allocationOutput = root.querySelector("[data-effect-maker-allocated]");
        if (allocationOutput) allocationOutput.textContent = String(allocated);
        const totalOutput = root.querySelector("[data-effect-maker-success-total]");
        if (totalOutput) totalOutput.textContent = hasRoll ? String(total) : "—";
        const remainingOutput = root.querySelector("[data-effect-maker-remaining]");
        if (remainingOutput) remainingOutput.textContent = hasRoll ? `(${total - allocated} remaining)` : "";
        const activeCountOutput = root.querySelector("[data-effect-maker-active-count]");
        if (activeCountOutput) activeCountOutput.textContent = `${activeEffects.length} active effect${activeEffects.length === 1 ? "" : "s"}: +${activeEffects.length} difficulty`;
        const castButton = root.querySelector("[data-effect-maker-cast]");
        if (castButton) castButton.disabled = !this.isEditable || !hasRoll || allocated <= 0 || allocated > total || allocation.damage + allocation.conditions + allocation.bonusDice + allocation.bonusDifficulty + allocation.bonusAutomatic <= 0;
        const costWarning = root.querySelector("[data-effect-maker-cost-warning]");
        if (costWarning) costWarning.hidden = !castCostRequired;
    }

    _onEffectMakerFieldChange(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const field = event.currentTarget;
        const key = field.dataset.effectMakerField;
        if (!key) return;
        const state = this._effectMakerState ??= structuredClone(EFFECT_MAKER_DEFAULT_STATE);
        let value;
        if (field.type === "checkbox") value = field.checked;
        else if (field.type === "number") value = Math.max(0, Math.trunc(Number(field.value) || 0));
        else value = field.value;

        if (key === "attempt" && !EFFECT_MAKER_ATTEMPTS[value]) value = "current";
        const sequenceValue = this.actor.system.pathway?.sequence?.number;
        const currentSequence = sequenceValue === null || sequenceValue === undefined || sequenceValue === ""
            ? 9
            : Number(sequenceValue);
        if (key === "conditionKey" && !getEffectMakerConditionOptions(state.allocation.conditions, currentSequence).some(condition => condition.value === value)) {
            value = getEffectMakerConditionOptions(state.allocation.conditions, currentSequence)[0]?.value ?? "";
        }
        state[key] = value;
        state.rollError = "";
        const activeEffectCount = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? []).length;
        state.spiritualityReduction = Math.min(
            getEffectMakerSpiritualityReductionLimit(this.actor, state.attempt, activeEffectCount),
            Math.max(0, Math.trunc(Number(state.spiritualityReduction) || 0))
        );
        state.determinationSpend = Math.min(
            getEffectMakerDeterminationLimit(this.actor),
            Math.max(0, Math.trunc(Number(state.determinationSpend) || 0))
        );
        if (["attempt", "spiritualityReduction", "determinationSpend", "mythicalScope"].includes(key)) {
            state.successes = null;
            state.difficulty = null;
        }
        this._refreshEffectMaker();
    }

    async _onEffectMakerSequenceRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) {
            ui.notifications.warn("You need permission to roll this character's Sequence and spend resources.");
            return;
        }
        const actionBlock = getConditionActionBlockReason(this.actor, "beyonderEffect");
        if (actionBlock) {
            ui.notifications.warn(actionBlock);
            return;
        }
        const state = this._effectMakerState ??= structuredClone(EFFECT_MAKER_DEFAULT_STATE);
        const sequence = Number(this.actor.system.pathway?.sequence?.number);
        if (!Number.isInteger(sequence) || sequence < 0 || sequence > 9) {
            ui.notifications.warn("The Effect Maker needs a character with a valid Sequence.");
            return;
        }
        const button = event.currentTarget;
        button.disabled = true;
        state.successes = null;
        state.difficulty = null;
        state.rollError = "Rolling...";
        this._refreshEffectMaker();
        try {
            const activeEffects = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? []);
            const baseDifficulty = getEffectMakerAttemptDifficulty(state.attempt) + activeEffects.length;
            const spiritualityReduction = Math.min(
                getEffectMakerSpiritualityReductionLimit(this.actor, state.attempt, activeEffects.length),
                Math.max(0, Math.trunc(Number(state.spiritualityReduction) || 0))
            );
            state.spiritualityReduction = spiritualityReduction;
            const availableDetermination = getEffectMakerDeterminationLimit(this.actor);
            const determinationSpend = Math.min(
                availableDetermination,
                Math.max(0, Math.trunc(Number(state.determinationSpend) || 0))
            );
            state.determinationSpend = determinationSpend;
            const activeForm = getMythicalCreatureForm(this.actor);
            const mythicScope = activeForm && Number(activeForm.sequence) <= 1 ? state.mythicalScope : "none";
            this._saveScrollPosition();
            const result = await rollD10Pool({
                basePool:10 - sequence,
                baseLabel:"Sequence Points",
                difficulty:baseDifficulty,
                minDifficulty:3,
                maxDifficulty:100,
                allowDifficultyEdit:false,
                allowSpiritualitySpending:false,
                fixedSpiritualityCost:spiritualityReduction,
                difficultyReductionResolver:() => spiritualityReduction,
                silentRoll:true,
                silentDeterminationSpend:determinationSpend,
                silentMythicRollScope:mythicScope,
                isSequenceRoll:true,
                isBeyonderEffectRoll:true,
                actor:this.actor,
                onRollResolved:rollResult => {
                    // Store the result before rollD10Pool updates spent resources. Those updates can refresh this sheet.
                    const currentState = this._effectMakerState ?? state;
                    currentState.successes = rollResult.successes;
                    currentState.difficulty = rollResult.difficulty;
                    currentState.rollError = "";
                },
                label:"Effect Maker Sequence Roll"
            });
            if (!result || !Number.isInteger(result.successes)) {
                const currentState = this._effectMakerState ?? state;
                currentState.rollError = "Roll did not complete. Check the notification and console for details.";
                return;
            }
            // Spending resources can refresh the Actor sheet during rollD10Pool.
            // That refresh replaces _effectMakerState, so update the live state object.
            const currentState = this._effectMakerState ?? state;
            currentState.successes = result.successes;
            currentState.difficulty = result.difficulty;
            currentState.rollError = "";
        } catch (error) {
            console.error("Beyond | Effect Maker Sequence roll failed", error);
            const currentState = this._effectMakerState ?? state;
            currentState.rollError = "Roll failed. Check the console for details.";
            ui.notifications.error(error?.message ?? "The Effect Maker roll failed.");
        } finally {
            button.disabled = false;
            this._refreshEffectMaker();
        }
    }

    _onEffectMakerAdjust(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const key = button.dataset.effectMakerAdjust;
        const delta = Number(button.dataset.delta);
        const allocationKey = Object.hasOwn(EFFECT_MAKER_DEFAULT_STATE.allocation, key);
        const resourceKey = key === "spiritualityReduction" || key === "determinationSpend";
        if ((!allocationKey && !resourceKey) || ![-1, 1].includes(delta)) return;
        const state = this._effectMakerState ??= structuredClone(EFFECT_MAKER_DEFAULT_STATE);
        state.rollError = "";
        if (allocationKey) {
            const maximum = key === "bonusDice" ? 5 : key === "bonusDifficulty" ? 3 : Number.POSITIVE_INFINITY;
            state.allocation[key] = Math.max(0, Math.min(maximum, Math.trunc(Number(state.allocation[key]) || 0) + delta));
        } else {
            const activeEffectCount = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_ACTIVE_FLAG) ?? []).length;
            const current = Math.max(0, Math.trunc(Number(state[key]) || 0));
            const maximum = key === "spiritualityReduction"
                ? getEffectMakerSpiritualityReductionLimit(this.actor, state.attempt, activeEffectCount)
                : getEffectMakerDeterminationLimit(this.actor);
            state[key] = Math.max(0, Math.min(maximum, current + delta));
            state.successes = null;
            state.difficulty = null;
        }
        this._refreshEffectMaker();
    }

    async _onEffectMakerCast(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        const actionBlock = getConditionActionBlockReason(this.actor, "beyonderEffect");
        if (actionBlock) {
            ui.notifications.warn(actionBlock);
            return;
        }
        const state = this._effectMakerState ??= structuredClone(EFFECT_MAKER_DEFAULT_STATE);
        const button = event.currentTarget;
        button.disabled = true;
        try {
            this._saveScrollPosition();
            const targets = [...(game.user.targets ?? [])].map(token => token.actor).filter(Boolean);
            await castEffectMaker({
                caster:this.actor,
                state,
                successes:state.successes,
                targetedActors:targets
            });
            state.successes = null;
            state.difficulty = null;
            state.allocation = {damage:0, duration:0, targets:0, conditions:0, bonusDice:0, bonusDifficulty:0, bonusAutomatic:0};
            await this.render({force:true});
        } catch (error) {
            console.error("Beyond | Effect Maker cast failed", error);
            ui.notifications.warn(error?.message ?? "Could not cast this Effect.");
            button.disabled = false;
        }
    }

    async _onEffectMakerLoadPreset(event) {
        event.preventDefault();
        event.stopPropagation();
        const selector = this.element.querySelector("[data-effect-maker-preset]");
        const presetId = selector?.value;
        const preset = Array.from(this.actor.getFlag("Beyond", EFFECT_MAKER_PRESETS_FLAG) ?? [])
            .find(entry => entry.id === presetId);
        if (!preset) return;
        const state = this._effectMakerState ??= structuredClone(EFFECT_MAKER_DEFAULT_STATE);
        const loadedPreset = structuredClone(preset);
        delete loadedPreset.physicalResistance;
        const presetAllocation = loadedPreset.allocation ?? {};
        if (presetAllocation.bonusDice === undefined && Number(presetAllocation.bonuses) > 0) {
            const legacyBonus = Math.max(0, Math.trunc(Number(presetAllocation.bonuses) || 0));
            presetAllocation.bonusDice = loadedPreset.bonusType === "dice" ? Math.min(5, legacyBonus) : 0;
            presetAllocation.bonusDifficulty = loadedPreset.bonusType === "difficulty" ? Math.min(3, Math.floor(legacyBonus / 2)) : 0;
            presetAllocation.bonusAutomatic = loadedPreset.bonusType === "automatic" ? legacyBonus : 0;
        }
        delete presetAllocation.bonuses;
        delete loadedPreset.bonusType;
        loadedPreset.allocation = {...EFFECT_MAKER_DEFAULT_STATE.allocation, ...presetAllocation};
        Object.assign(state, loadedPreset, {successes:null, difficulty:null});
        delete state.id;
        this._refreshEffectMaker();
    }

    async _onEffectMakerEnd(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        await removeEffectMakerActiveEffect(this.actor, event.currentTarget.dataset.effectMakerEnd);
        await this.render({force:true});
    }

    async _onRollPremadePower(event) {
        event.preventDefault();
        event.stopPropagation();

        const button = event.currentTarget;
        const power = this.actor.items.get(button.dataset.rollPremadePower);
        if (!power || power.type !== "BeyonderPower") return;
        const actionBlock = getConditionActionBlockReason(this.actor, "beyonderEffect");
        if (actionBlock) {
            ui.notifications.warn(actionBlock);
            return;
        }
        const currentSequenceForVersion = this.actor.system.pathway?.sequence?.number;
        const activeVersion = getEffectiveBeyonderPowerVersion(power.system, currentSequenceForVersion);
        const configuredRolls = Array.from(activeVersion.preMadeRolls ?? []);
        let rollIndex = button.dataset.premadeRollIndex === undefined
            ? Number.NaN
            : Number(button.dataset.premadeRollIndex);

        if (!Number.isInteger(rollIndex) && configuredRolls.length === 1) rollIndex = 0;
        if (!Number.isInteger(rollIndex) && configuredRolls.length > 1) {
            const options = configuredRolls.map((roll, index) => {
                const ability = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === roll.ability);
                const attribute = ABILITY_ATTRIBUTE_OPTIONS.find(option => option.key === roll.attribute);
                const poolType = BEYONDER_POWER_BASE_POOL_TYPES[roll.poolType] ? roll.poolType : "ability";
                const poolLabel = poolType === "ability" && roll.ability !== "none"
                    ? `${ability?.label ?? roll.ability} + ${attribute?.label ?? roll.attribute}`
                    : poolType === "attribute" || (poolType === "ability" && roll.ability === "none")
                        ? attribute?.label ?? roll.attribute
                        : poolType === "determination"
                            ? "Effective Determination"
                            : "Sequence Points";
                const name = String(roll.name || poolLabel);
                return `<option value="${index}">${foundry.utils.escapeHTML(name)} · ${roll.difficulty == null ? "Choose difficulty" : "Difficulty " + roll.difficulty}</option>`;
            }).join("");
            const selection = await foundry.applications.api.DialogV2.input({
                window:{title:`Roll ${power.name}`},
                position:{width:420},
                rejectClose:false,
                content:`<label class="beyond-premade-roll-select-label">Choose a roll<select name="premadeRollIndex">${options}</select></label>`
            });
            if (!selection) return;
            rollIndex = Number(selection.premadeRollIndex);
        }

        const premadeRoll = configuredRolls[rollIndex];
        if (!premadeRoll) return;
        const spiritualityCost = getEffectiveBeyonderPowerSpiritualityCost(power.system, currentSequenceForVersion);
        if (spiritualityCost && !this.isEditable) {
            ui.notifications.warn("You need permission to spend this character's Spirituality.");
            return;
        }

        const poolType = BEYONDER_POWER_BASE_POOL_TYPES[premadeRoll.poolType] ? premadeRoll.poolType : "ability";
        const [abilityCategory, abilityName] = String(premadeRoll.ability ?? "").split(".");
        const abilityOption = BEYONDER_POWER_ABILITY_OPTIONS.find(option => option.value === premadeRoll.ability);
        const attributeOption = ABILITY_ATTRIBUTE_OPTIONS.find(option => option.key === premadeRoll.attribute);
        const hasAbilityBase = poolType === "ability" && premadeRoll.ability !== "none";
        const hasAttributeBase = poolType === "attribute" || (poolType === "ability" && !hasAbilityBase);
        const abilityRecord = hasAbilityBase
            ? this.actor.system.abilities?.[abilityCategory]?.[abilityName]
            : null;
        const attributeRecord = attributeOption && (hasAbilityBase || hasAttributeBase)
            ? this.actor.system.attributes?.[attributeOption.category]?.[attributeOption.key]
            : null;

        if (hasAbilityBase && (!abilityOption || !attributeOption || !abilityRecord || !attributeRecord)) {
            ui.notifications.error("This premade roll has an invalid Attribute or Ability selection.");
            return;
        }
        if (hasAttributeBase && (!attributeOption || !attributeRecord)) {
            ui.notifications.error("This premade roll has an invalid Attribute selection.");
            return;
        }

        const abilityValue = hasAbilityBase
            ? Math.max(0, Math.trunc(Number(abilityRecord.value) || 0))
            : null;
        const untrained = hasAbilityBase && abilityValue === 0;
        const successDescription = String(premadeRoll.successEffect ?? "").trim();
        const powerDescription = String(power.system.description ?? "").trim();
        const powerEnhancements = getPowerEnhancementsForChat(power);
        const attributeValue = attributeRecord
            ? Math.max(0, Math.trunc(Number(attributeRecord.value) || 0))
            : 0;
        let basePool = 0;
        let baseLabel = "Base Pool";
        let bonusLabel = "Sheet Bonus";
        let sheetBonus = 0;
        let attributeSelector = null;
        let attributeKey = null;
        let sequenceRoll = false;

        if (hasAbilityBase) {
            basePool = abilityValue;
            baseLabel = "Ability Rating";
            bonusLabel = "Ability Bonus";
            const conditionPenalty = attributeOption.category === "physical"
                ? getIntegrityPenalty(this.actor)
                : 0;
            sheetBonus = (Number(abilityRecord.bonus) || 0) + conditionPenalty;
            attributeSelector = {
                selected:attributeOption.key,
                options:[{
                    value:attributeOption.key,
                    label:attributeOption.label,
                    attributeValue,
                    sheetBonus
                }]
            };
        } else if (hasAttributeBase) {
            basePool = attributeValue;
            baseLabel = `Attribute: ${attributeOption.label}`;
            attributeKey = attributeOption.key;
            const conditionPenalty = attributeOption.category === "physical"
                ? getIntegrityPenalty(this.actor)
                : 0;
            sheetBonus = (Number(attributeRecord.bonus) || 0) + conditionPenalty;
            bonusLabel = "Attribute Bonus";
        } else if (poolType === "determination") {
            basePool = getEffectiveDeterminationMax(this.actor);
            baseLabel = "Effective Determination";
        } else {
            const currentSequence = Number(this.actor.system.pathway?.sequence?.number);
            if (!Number.isInteger(currentSequence) || currentSequence < 0 || currentSequence > 9) {
                ui.notifications.warn("A Sequence roll needs a character with a valid Sequence.");
                return;
            }
            basePool = 10 - currentSequence;
            baseLabel = "Sequence Points";
            sequenceRoll = true;
        }

        const poolSummary = hasAbilityBase
            ? `${abilityOption.label} + ${attributeOption.label}`
            : hasAttributeBase
                ? attributeOption.label
                : poolType === "determination"
                    ? "Effective Determination"
                    : "Sequence Points";
        const rollLabel = `${power.name}: ${premadeRoll.name || poolSummary}`;


        const currentSequence = this.actor.system.pathway?.sequence?.number;
        const relevantPowers = hasAbilityBase || hasAttributeBase
            ? this.actor.items
            .filter(item => item.type === "BeyonderPower")
            .map(item => {
                const effectiveVersion = getEffectiveBeyonderPowerVersion(item.system, currentSequence);
                const abilitySetting = hasAbilityBase
                    ? getBeyonderPowerAbilityModifiers(item.system, currentSequence)
                        .find(ability => ability.key === premadeRoll.ability)
                    : null;
                const attributeModifiers = getBeyonderPowerAttributeModifiers(item.system, currentSequence);
                return {
                    id:item.id,
                    name:item.name,
                    sourceCategory:"power",
                    abilityModifier:abilitySetting?.modifier ?? 0,
                    abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                    abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                    abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                    abilityDescription:abilitySetting?.description ?? "",
                    abilityCategoryChange:hasAbilityBase
                        ? effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === premadeRoll.ability) ?? null
                        : null,
                    attributeModifiers,
                    integrityRecovery:effectiveVersion.integrityRecovery,
                    tiedItem:String(effectiveVersion.tiedItem?.name ?? "").trim() ? effectiveVersion.tiedItem : null,
                    modifierActiveByDefault:String(effectiveVersion.tiedItem?.name ?? "").trim() !== "",
                    versionSequence:getEffectivePowerSequence(item.system, currentSequence)
                };
            })
            .filter(item => item.abilityModifier !== 0 || item.abilityDifficultyReduction !== 0 || item.abilityAutomaticSuccesses !== 0 || item.abilityCategoryChange ||
                Boolean(item.tiedItem?.name) ||
                item.attributeModifiers.some(attribute => attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice))
            : [];
        if (hasAbilityBase || hasAttributeBase) {
            relevantPowers.push(...getApplicableAdvantageRollModifiers(this.actor.items, {
                ...(hasAbilityBase ? {abilityKey:premadeRoll.ability} : {}),
                attributeKey:attributeOption.key
            }));
        }

        this._saveScrollPosition();
        const rollResult = await rollD10Pool({
            basePool,
            abilityValue,
            sheetBonus,
            situational:0,
            difficulty:premadeRoll.difficulty ?? null,
            label:rollLabel,
            actor:this.actor,
            fixedSpiritualityCost:spiritualityCost,
            allowFixedSpiritualityCostToggle:true,
            allowSpiritualitySpending:true,
            isBeyonderEffectRoll:true,
            allowExtendedRoll:true,
            maxPool:100,
            allowDifficultyEdit:true,
            baseLabel,
            bonusLabel,
            attributeSelector,
            attributeKey,
            untrained,
            relevantPowers,
            isSequenceRoll:sequenceRoll,
            isDeterminationRoll:poolType === "determination",
            abilityKey:hasAbilityBase ? premadeRoll.ability : null,
            successDescription,
            powerDescription,
            powerEnhancements,
            integrityRecoverySource:{
                id:power.id,
                name:power.name,
                integrityRecovery:activeVersion.integrityRecovery
            },
            integrityRecoveryRollIndex:String(rollIndex)
        });
        if (rollResult && String(activeVersion.tiedItem?.name ?? "").trim()) {
            try {
                await grantTiedItem(this.actor, activeVersion.tiedItem, `direct:${power.id}:${activeVersion.sequence}`);
            } catch (error) {
                console.error("Beyond | Could not grant a Tied Item from Power roll", error);
                ui.notifications.error(`The Power roll completed, but ${activeVersion.tiedItem.name} could not be added to the inventory.`);
            }
        }
        if (Number(rollResult?.successes) > 0) {
            await this._activatePowerTogglesForRoll(power, activeVersion, rollIndex);
        }
    }

    async _onApplyRupture(event) {
        if (!this.isEditable) return;
        event.preventDefault();

        const button = event.currentTarget;
        if (Number(this.actor.system.determination?.transgressions?.value) !== 10) return;
        button.disabled = true;
        this._saveScrollPosition();

        try {
            const control = Math.min(4, Math.max(0, Number(this.actor.system.determination?.control?.value) || 0));
            const nextControl = Math.min(4, control + 1);
            const overflow = Math.max(0, Math.trunc(Number(this.actor.system.determination?.transgressions?.overflow) || 0));
            const nextCount = Math.min(10, overflow);
            await this.actor.update({
                "system.determination.transgressions.value":nextCount,
                "system.determination.transgressions.residuePending":nextCount > 0,
                "system.determination.transgressions.overflow":Math.max(0, overflow - nextCount),
                "system.determination.control.value":nextControl
            });
            ui.notifications.warn(nextControl >= 4
                ? "Rupture advanced Loss of Control to its final rung."
                : "Rupture advanced Loss of Control by one rung.");
        } catch (error) {
            button.disabled = false;
            console.error("Beyond | Could not apply Rupture", error);
            ui.notifications.error("Could not apply Rupture.");
        }
    }

    async _onApplyCollapse(event) {
        if (!this.isEditable) return;
        event.preventDefault();

        const button = event.currentTarget;
        if (!isSanityCollapse(this.actor) || this.actor.system.determination?.stability?.collapseApplied === true) return;
        button.disabled = true;
        this._saveScrollPosition();

        try {
            await this.actor.update({
                "system.determination.stability.collapseApplied":true,
                "system.determination.determination.temp":0
            });
            ui.notifications.warn("Collapse applied. Temporary Determination is unavailable.");
        } catch (error) {
            button.disabled = false;
            console.error("Beyond | Could not apply Collapse", error);
            ui.notifications.error("Could not apply Collapse.");
        }
    }

    async _onProgressionAdjust(event) {
        if (!this.isEditable) return;

        const button = event.currentTarget;
        const track = button.dataset.progressionAdjust;
        const delta = Number(button.dataset.delta);
        if (![-5, -1, 1, 5].includes(delta)) return;

        try {
            this._saveScrollPosition();

            if (track === "digestion") {
                const current = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(this.actor.system.pathway?.sequence?.digestion) || 0)));
                const digestionTarget = getDigestionTarget(this.actor);
                const next = delta < 0
                    ? Math.max(0, current + delta)
                    : Math.min(digestionTarget, current + delta);
                if (next === current) return;
                this._updateDigestionDisplay(next, digestionTarget);
                await this._updateActorWithoutSheetRender({"system.pathway.sequence.digestion":next});
                return;
            }

            if (track === "stability") {
                const current = getStabilityValue(this.actor);
                const next = Math.min(7, Math.max(0, current + delta));
                if (next === current) return;

                const update = {"system.determination.stability.value":next};
                if (next < 7) update["system.determination.stability.collapseApplied"] = false;
                else if (current < 7) update["system.determination.stability.collapseApplied"] = false;
                await this.actor.update(update);
                return;
            }

            if (track !== "transgressions") return;
            const currentRaw = this.actor.system.determination?.transgressions?.value;
            const currentValue = currentRaw === null || currentRaw === undefined ? 0 : Number(currentRaw);
            const overflow = Math.max(0, Math.trunc(Number(this.actor.system.determination?.transgressions?.overflow) || 0));
            if (delta < 0 && overflow > 0) {
                await this.actor.update({"system.determination.transgressions.overflow":overflow - 1});
                return;
            }
            if (delta < 0 && currentValue <= 0) return;

            const nextCount = Math.max(0, Math.min(10, currentValue + delta));
            const nextValue = delta < 0 && currentValue === 1
                ? null
                : nextCount;
            const update = {"system.determination.transgressions.value":nextValue};

            if (delta > 0) {
                const digestion = Math.max(0, Number(this.actor.system.pathway?.sequence?.digestion) || 0);
                const digestionOverflow = Math.min(19, Math.max(0, Math.trunc(Number(this.actor.system.pathway?.sequence?.digestionOverflow) || 0)));
                const negativeDigestion = Math.max(0, 10 - digestion);
                const overflowTotal = digestionOverflow + negativeDigestion;
                const stabilityGain = Math.floor(overflowTotal / 20);
                update["system.pathway.sequence.digestion"] = Math.max(0, digestion - 10);
                update["system.pathway.sequence.digestionOverflow"] = overflowTotal % 20;

                if (stabilityGain > 0) {
                    const currentStability = getStabilityValue(this.actor);
                    const nextStability = Math.min(7, currentStability + stabilityGain);
                    if (nextStability > currentStability) {
                        update["system.determination.stability.value"] = nextStability;
                        if (currentStability < 7) update["system.determination.stability.collapseApplied"] = false;
                    }
                }

                if (currentValue < 2 && nextCount >= 1 && nextCount < 10) {
                    update["system.determination.transgressions.residuePending"] = true;
                }

            } else if (nextCount === 0) {
                update["system.determination.transgressions.residuePending"] = false;
            } else if (currentValue > 2 && nextCount <= 2) {
                update["system.determination.transgressions.residuePending"] = true;
            }

            await this.actor.update(update);
        } catch (error) {
            if (track === "digestion") {
                this._updateDigestionDisplay(this.actor.system.pathway?.sequence?.digestion);
            }
            console.error("Beyond | Could not adjust progression track", error);
            ui.notifications.error("Could not update this progression track.");
        }
    }

    async _onControlRungClick(event, button = event.currentTarget) {
        const rung = Number(button.dataset.controlRung);
        if (!Number.isInteger(rung) || rung < 1 || rung > 4) return;

        const current = Math.min(4, Math.max(0, Number(this.actor.system.determination?.control?.value) || 0));
        const next = current >= rung ? rung - 1 : rung;
        this._saveScrollPosition();
        try {
            await this.actor.update({"system.determination.control.value":next});
        } catch (error) {
            console.error("Beyond | Could not update Loss of Control", error);
            ui.notifications.error("Could not update Loss of Control.");
        }
    }

    async _onControlSessionCost(event) {
        event.preventDefault();
        if (!this.isEditable || Number(this.actor.system.determination?.control?.value) !== 1) return;
        const button = event.currentTarget;
        button.disabled = true;
        try {
            this._saveScrollPosition();
            await this._addTransgressionPoint();
        } catch (error) {
            button.disabled = false;
            console.error("Beyond | Could not apply the Instability session cost", error);
            ui.notifications.error("Could not apply the Instability session cost.");
        }
    }

    async _onLoadOverloadExhaustion(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const overage = getInventoryLoadOverage(this.actor);
        if (overage < 4 || overage > 6) return;
        const exhausted = Math.max(0, Math.min(3, Math.trunc(Number(this.actor.system.conditions?.physical?.exhausted) || 0)));
        if (exhausted >= 3) {
            ui.notifications.info("Exhaustion is already at its maximum level.");
            return;
        }
        this._saveScrollPosition();
        await this.actor.update({"system.conditions.physical.exhausted":exhausted + 1});
        ui.notifications.warn("Overload added 1 Exhaustion. Use this at the end of a combat scene or long march.");
    }

    async _onImminentRuptureRoll(event) {
        event.preventDefault();
        if (!this.isEditable || Number(this.actor.system.determination?.transgressions?.value) !== 9) return;
        const sceneKey = getNarrativeSceneKey(this.actor);
        if (this.actor.getFlag("Beyond", "imminentRuptureLastSceneKey") === sceneKey) {
            ui.notifications.warn("The Imminent Rupture roll has already been made this scene.");
            return;
        }
        this._saveScrollPosition();
        const effectiveMaximum = getEffectiveDeterminationMax(this.actor);
        const result = await rollD10Pool({
            basePool:effectiveMaximum,
            sheetBonus:0,
            difficulty:8,
            label:"Imminent Rupture: Keep Control",
            baseLabel:"Effective Maximum Determination",
            bonusLabel:"Anchor Dice",
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            successDescription:"At least one success avoids Rupture for this scene."
        });
        if (!result) return;
        await this.actor.setFlag("Beyond", "imminentRuptureLastSceneKey", sceneKey);
        if (result.successes < 1) {
            await this.actor.update({"system.determination.transgressions.value":10});
            ui.notifications.warn("The roll failed. Rupture is ready to apply; use the Rupture button to resolve its effects.");
        }
    }

    async _onLossOfControlRoll(label = "Loss of Control Roll") {
        if (!this.isEditable) return;

        const rules = getLossOfControlRollRules(this.actor);
        if (!rules.hasSequence) {
            ui.notifications.warn("Assign a valid Pathway Sequence before rolling for Loss of Control.");
            return;
        }

        const actingMethod = String(this.actor.system.pathway?.actingMethod ?? "").trim();
        const anchors = getPathwayAnchorEntries(this.actor);
        const activeAnchorLimit = getActiveAnchorLimit(this.actor);
        const extraDialogContent = `
            <section class="loss-control-roll-adjustments">
                <h3>Loss of Control Adjustments</h3>
                <p>Base difficulty 6. The listed adjustments are applied to this roll.</p>
                ${actingMethod ? `<p><strong>Acting Method:</strong> ${foundry.utils.escapeHTML(actingMethod)}</p>` : ""}
                <fieldset class="loss-control-anchor-choices"><legend>Active Anchors</legend>
                    ${renderAnchorChoices(anchors, activeAnchorLimit, "lossAnchor-")}
                </fieldset>
                <div class="loss-control-roll-adjustment-fields">
                    <label class="loss-control-roll-check">
                        <input type="checkbox" name="actingMethodMastery">
                        <span>Acting Method mastery recognized by the Narrator (cancels up to 2 Sequence shortfall difficulty)</span>
                    </label>
                    <label class="loss-control-roll-check">
                        <input type="checkbox" name="pathwayCompatibleArchetype">
                        <span>Archetype compatible with the Pathway (+1 difficulty)</span>
                    </label>
                    <label>Chaos Sea pollution failures (+1 difficulty per failure)
                        <input type="number" name="chaosSeaFailures" min="0" max="99" step="1" value="0">
                    </label>
                </div>
            </section>
        `;

        const checked = value => value === true || value === "true" || value === "on" || value === "1";
        const result = await rollD10Pool({
            basePool:rules.effectiveDetermination,
            sheetBonus:0,
            situational:0,
            difficulty:6,
            baseLabel:"Effective Determination",
            bonusLabel:"Determination Modifier",
            label,
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            isLossOfControlRoll:true,
            isDeterminationRoll:true,
            rollCategory:"lossOfControl",
            extraDialogContent,
            hideDifficultyControl:true,
            dialogClasses:["beyond-progression-dialog"],
            difficultyPenaltyResolver:formData => {
                const archetypePenalty = checked(formData.pathwayCompatibleArchetype) ? 1 : 0;
                const pollutionFailures = Math.max(0, Math.min(99, Math.trunc(Number(formData.chaosSeaFailures) || 0)));
                return archetypePenalty + pollutionFailures;
            },
            difficultyReductionResolver:formData => {
                const activeAnchorCount = countSelectedAnchors(formData, anchors, activeAnchorLimit, "lossAnchor-");
                const masteryReduction = checked(formData.actingMethodMastery)
                    ? Math.min(2, Math.max(0, Math.trunc(Number(formData.lossControlDeterminationPenalty) || 0)))
                    : 0;
                return activeAnchorCount + masteryReduction;
            },
            onDialogRender:(event, dialog) => {
                const anchorCheckboxes = [...dialog.element.querySelectorAll('[data-anchor-choice="lossAnchor-"]')];
                const enforceLimit = changed => {
                    const selected = anchorCheckboxes.filter(input => input.checked);
                    if (selected.length > activeAnchorLimit && changed) changed.checked = false;
                    const count = anchorCheckboxes.filter(input => input.checked).length;
                    anchorCheckboxes.forEach(input => input.disabled = count >= activeAnchorLimit && !input.checked);
                };
                anchorCheckboxes.forEach(input => input.addEventListener("change", () => enforceLimit(input)));
                enforceLimit(null);
            },
            successDescription:"One success prevents the Loss of Control track from advancing."
        });

        if (result?.mandatoryFailure) {
            await this._advanceLossOfControlRung({automaticFailure:true});
        } else if (result && result.successes < 1) {
            await this._advanceLossOfControlRung();
        }
    }

    async _advanceLossOfControlRung({automaticFailure = false, reason = ""} = {}) {
        const current = Math.min(4, Math.max(0, Math.trunc(Number(this.actor.system.determination?.control?.value) || 0)));
        const next = Math.min(4, current + 1);
        if (next === current) {
            ui.notifications.warn("The Loss of Control track is already at its final rung.");
            return;
        }

        try {
            this._saveScrollPosition();
            await this.actor.update({"system.determination.control.value":next});
            ui.notifications.warn(reason || (automaticFailure
                ? "The automatic Loss of Control failure advanced the track by one rung."
                : "The failed Loss of Control roll advanced the track by one rung."));
        } catch (error) {
            console.error("Beyond | Could not advance Loss of Control", error);
            ui.notifications.error("Could not advance the Loss of Control track.");
        }
    }

    async _onProgressionFieldChange(event) {
        if (!this.isEditable) return;

        const field = event.currentTarget;
        const fieldName = field.dataset.progressionField;
        if (fieldName === "digestionMax" && this.actor.system.pathway?.sequence?.digestionMaxLocked !== false) return;
        const paths = {
            actingMethod:"system.pathway.actingMethod",
            anchors:"system.pathway.anchors",
            digestion:"system.pathway.sequence.digestion",
            digestionMax:"system.pathway.sequence.digestionMax"
        };
        const path = paths[fieldName];
        if (!path) return;

        let value = field.value;
        const maximum = fieldName === "digestion"
            ? getDigestionTarget(this.actor)
            : Number.MAX_SAFE_INTEGER;
        if (fieldName !== "actingMethod" && fieldName !== "anchors") {
            value = Number(value);

            const minimum = 0;
            if (value !== null && (!Number.isSafeInteger(value) || value < minimum || value > maximum)) {
                ui.notifications.warn(`${fieldName} must be a whole number from 0 to ${maximum}.`);
                field.value = String(foundry.utils.getProperty(
                    this.actor,
                    path
                ) ?? "");
                return;
            }
        }

        try {
            this._saveScrollPosition();
            if (fieldName === "digestion") this._updateDigestionDisplay(value, maximum);
            await this._updateActorWithoutSheetRender({[path]:value});
            if (fieldName === "digestionMax") {
                this._updateDigestionDisplay(this.actor.system.pathway?.sequence?.digestion, getDigestionTarget(this.actor));
            }
        } catch (error) {
            if (fieldName === "digestion") {
                this._updateDigestionDisplay(foundry.utils.getProperty(this.actor, path), getDigestionTarget(this.actor));
            } else {
                field.value = String(foundry.utils.getProperty(this.actor, path) ?? "");
            }
            console.error("Beyond | Could not update progression", error);
            ui.notifications.error("Could not save progression changes.");
        }
    }

    _readAnchorEntriesFromSheet() {
        return Array.from(this.element.querySelectorAll(".progression-anchor-card"))
            .map((row, index) => ({
                id:String(row.dataset.anchorId || foundry.utils.randomID()),
                name:String(row.querySelector('[data-anchor-field="name"]')?.value ?? "").trim(),
                type:Object.hasOwn(PATHWAY_ANCHOR_TYPES, String(row.querySelector('[data-anchor-field="type"]')?.value ?? ""))
                    ? String(row.querySelector('[data-anchor-field="type"]')?.value)
                    : "personalBond",
                description:String(row.querySelector('[data-anchor-field="description"]')?.value ?? ""),
                index
            }))
            .map(({index, ...entry}) => entry);
    }

    _renderAnchorEntries(entries) {
        const section = this.element.querySelector(".progression-anchor-list")?.closest(".progression-note-field") ??
            this.element.querySelector("[data-anchor-add]")?.closest(".progression-note-field");
        if (!section) return;
        const expandedIds = new Set(Array.from(section.querySelectorAll(".progression-anchor-card[open]")).map(card => card.dataset.anchorId));
        const html = entries.length ? `<div class="progression-anchor-list">${entries.map(entry => `
            <details class="progression-anchor-card" data-anchor-id="${foundry.utils.escapeHTML(entry.id)}" data-view-state-key="anchor-${foundry.utils.escapeHTML(entry.id)}" ${expandedIds.has(entry.id) ? "open" : ""}>
                <summary><span><strong>${foundry.utils.escapeHTML(entry.name || "New Anchor")}</strong><small>${foundry.utils.escapeHTML(PATHWAY_ANCHOR_TYPES[entry.type] ?? "Personal Bond")}</small></span></summary>
                <div class="progression-anchor-card-fields">
                    <label>Name<input type="text" aria-label="Anchor name" value="${foundry.utils.escapeHTML(entry.name)}" data-anchor-field="name" ${this.isEditable ? "" : "disabled"}></label>
                    <label>Type<select data-anchor-field="type" ${this.isEditable ? "" : "disabled"}>${Object.entries(PATHWAY_ANCHOR_TYPES).map(([value, label]) => `<option value="${value}" ${value === entry.type ? "selected" : ""}>${foundry.utils.escapeHTML(label)}</option>`).join("")}</select></label>
                    <label>Description<textarea rows="2" data-anchor-field="description" ${this.isEditable ? "" : "disabled"}>${foundry.utils.escapeHTML(entry.description)}</textarea></label>
                    <button type="button" data-anchor-remove="${foundry.utils.escapeHTML(entry.id)}" aria-label="Remove anchor" ${this.isEditable ? "" : "disabled"}>Remove</button>
                </div>
            </details>
        `).join("")}</div>` : `<small class="progression-anchor-empty">Add the character's named anchors here.</small>`;
        const current = section.querySelector(".progression-anchor-list, .progression-anchor-empty");
        if (current) current.outerHTML = html;
        else section.insertAdjacentHTML("beforeend", html);
    }

    async _saveAnchorEntries(entries) {
        if (!this.isEditable) return;
        this._saveScrollPosition();
        await this._updateActorWithoutSheetRender({"system.pathway.anchorEntries":entries});
        this._renderAnchorEntries(entries);
    }

    async _onAnchorAdd(event) {
        event.preventDefault();
        const entries = this._readAnchorEntriesFromSheet();
        entries.push({id:foundry.utils.randomID(), name:"", type:"personalBond", description:""});
        await this._saveAnchorEntries(entries);
        const input = this.element.querySelector(`.progression-anchor-card[data-anchor-id="${entries.at(-1).id}"] [data-anchor-field="name"]`);
        input?.focus();
    }

    async _onAnchorFieldChange(event) {
        if (!this.isEditable) return;
        await this._saveAnchorEntries(this._readAnchorEntriesFromSheet());
    }

    async _onAnchorRemove(event, button = event.currentTarget) {
        event.preventDefault();
        const id = String(button.dataset.anchorRemove ?? "");
        const entries = this._readAnchorEntriesFromSheet().filter(entry => entry.id !== id);
        await this._saveAnchorEntries(entries);
    }

    async _onDigestionMaxLockToggle(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const locked = this.actor.system.pathway?.sequence?.digestionMaxLocked !== false;
        const nextLocked = !locked;
        this._saveScrollPosition();
        try {
            await this._updateActorWithoutSheetRender({
                "system.pathway.sequence.digestionMaxLocked":nextLocked
            });
            const input = this.element.querySelector('[data-progression-field="digestionMax"]');
            const image = button.querySelector("img");
            if (input) input.disabled = nextLocked;
            if (image) image.src = "systems/Beyond/assets/icons/" + (nextLocked ? "lock-closed" : "lock-open") + ".svg";
            button.setAttribute("aria-label", (nextLocked ? "Unlock" : "Lock") + " maximum Digestion");
            button.dataset.tooltip = nextLocked
                ? "Unlock to edit the maximum Digestion target"
                : "Lock the maximum Digestion target";
        } catch (error) {
            console.error("Beyond | Could not change Digestion maximum lock", error);
            ui.notifications.error("Could not change the Digestion maximum lock.");
        }
    }

    async _onNewResourceDotClick(event) {
        if (!this.isEditable) return;
        const button = event.currentTarget;
        const entry = button.closest("[data-new-resource-id]");
        const amountInput = entry?.querySelector("[data-new-resource-current]");
        const current = Math.trunc(Number(amountInput?.value) || 0);
        const requested = button.hasAttribute("data-new-resource-plus")
            ? current + 1
            : Number(button.dataset.newResourceDot);
        if (!Number.isInteger(requested)) return;
        await this._setNewResourceAmount(entry, requested);
    }

    async _onNewResourceCurrentChange(event) {
        if (!this.isEditable) return;
        const input = event.currentTarget;
        const requested = Number(input.value);
        const entry = input.closest("[data-new-resource-id]");
        await this._setNewResourceAmount(entry, requested);
    }

    async _setNewResourceAmount(entry, requested) {
        if (!this.isEditable || !entry) return;
        const itemId = String(entry.dataset.newResourceId ?? "");
        const resourceSplitIndex = itemId.lastIndexOf("#");
        const sourceResourceId = resourceSplitIndex >= 0 ? itemId.slice(0, resourceSplitIndex) : itemId;
        const extraResourceId = resourceSplitIndex >= 0 ? itemId.slice(resourceSplitIndex + 1) : null;
        const [sourceItemId] = sourceResourceId.split(":");
        const item = this.actor.items.get(sourceItemId);
        const sealedArtifactSource = item?.type === "SealedArtifact"
            ? getSealedArtifactModifierSources([item]).find(source => source.id === sourceResourceId)
            : null;
        const sequence = this.actor.system.pathway?.sequence?.number;
        const resourceGroup = item?.type === "BeyonderPower"
            ? getEffectiveBeyonderPowerVersion(item.system, sequence).newResource
            : ["Advantage", "Transgression", "Derangement"].includes(item?.type)
                ? normalizeNewResource(item.system?.newResource)
                : item?.type === "SealedArtifact"
                    ? normalizeNewResource(sealedArtifactSource?.system?.newResource)
                : null;
        const resource = extraResourceId
            ? resourceGroup?.additionalResources?.find(candidate => candidate.id === extraResourceId)
            : resourceGroup;
        if (!String(resource?.name ?? "").trim()) return;

        const minimum = Math.max(0, Math.trunc(Number(resource.minimum) || 0));
        const maximum = Math.max(minimum, Math.trunc(Number(resource.maximum) || 0));
        const parsed = Number(requested);
        const value = Number.isFinite(parsed)
            ? Math.min(maximum, Math.max(minimum, Math.trunc(parsed)))
            : minimum;

        this._saveScrollPosition();
        const amountInput = entry.querySelector("[data-new-resource-current]");
        if (amountInput) amountInput.value = String(value);
        entry.querySelectorAll("[data-new-resource-dot]").forEach(dot => {
            const dotValue = Number(dot.dataset.newResourceDot);
            dot.classList.toggle("active", dotValue <= value);
            dot.disabled = !this.isEditable || dotValue < minimum;
        });
        const plus = entry.querySelector("[data-new-resource-plus]");
        if (plus) {
            plus.classList.toggle("active", value > 10);
            plus.disabled = !this.isEditable || value >= maximum;
        }
        const track = entry.querySelector(".new-resource-track");
        if (track) track.setAttribute("aria-label", `${resource.name}: ${value} of ${maximum}`);

        this._newResourceAmounts ??= {...(this.actor.getFlag("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {})};
        this._newResourceAmounts[itemId] = value;
        try {
            await this._updateActorWithoutSheetRender({
                [`flags.Beyond.${NEW_RESOURCE_VALUES_FLAG}`]:{...this._newResourceAmounts}
            });
            await syncConditionalTiedItems(this.actor);
            if (!this._pendingFastActorUpdate) this._newResourceAmounts = null;
        } catch (error) {
            console.error("Beyond | Could not update a New Resource amount", error);
            this._newResourceAmounts = {...(this.actor.getFlag("Beyond", NEW_RESOURCE_VALUES_FLAG) ?? {})};
            const restored = Object.hasOwn(this._newResourceAmounts, itemId)
                ? Math.min(maximum, Math.max(minimum, Math.trunc(Number(this._newResourceAmounts[itemId]) || minimum)))
                : minimum;
            if (amountInput) amountInput.value = String(restored);
            entry.querySelectorAll("[data-new-resource-dot]").forEach(dot => {
                dot.classList.toggle("active", Number(dot.dataset.newResourceDot) <= restored);
            });
            if (plus) plus.classList.toggle("active", restored > 10);
            ui.notifications.error("Could not save this resource amount.");
        }
    }

    async _onPowerToggleStateChange(event) {
        if (!this.isEditable) return;
        const key = String(event.currentTarget.dataset.powerToggleState ?? "");
        if (!key || !key.includes(":")) return;
        this._saveScrollPosition();
        event.currentTarget.closest(".actor-power-toggle-control")?.classList.toggle("active", event.currentTarget.checked);
        const states = {...(this.actor.getFlag("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {})};
        if (event.currentTarget.checked) states[key] = true;
        else states[key] = false;
        try {
            await this.actor.setFlag("Beyond", POWER_TOGGLE_STATES_FLAG, states);
            await syncConditionalTiedItems(this.actor);
        } catch (error) {
            event.currentTarget.checked = !event.currentTarget.checked;
            event.currentTarget.closest(".actor-power-toggle-control")?.classList.toggle("active", event.currentTarget.checked);
            console.error("Beyond | Could not change Power Toggle state", error);
            ui.notifications.error("Could not update this Toggle.");
        }
    }

    async _activatePowerTogglesForRoll(power, version, rollIndex) {
        if (!this.isEditable || !power || !Number.isInteger(rollIndex)) return;
        const activated = normalizePowerToggles(version?.toggles)
            .filter(toggle => toggle.rollIndex !== "" && Number(toggle.rollIndex) === rollIndex);
        if (!activated.length) return;
        const states = {...(this.actor.getFlag("Beyond", POWER_TOGGLE_STATES_FLAG) ?? {})};
        for (const toggle of activated) states[`${power.id}:${toggle.id}`] = true;
        try {
            await this.actor.setFlag("Beyond", POWER_TOGGLE_STATES_FLAG, states);
            await syncConditionalTiedItems(this.actor);
            const activatedKeys = new Set(activated.map(toggle => `${power.id}:${toggle.id}`));
            this.element.querySelectorAll("[data-power-toggle-state]").forEach(input => {
                if (!activatedKeys.has(String(input.dataset.powerToggleState ?? ""))) return;
                input.checked = true;
                input.closest(".actor-power-toggle-control")?.classList.add("active");
            });
        } catch (error) {
            console.error("Beyond | Could not activate a Power Toggle after a successful roll", error);
            ui.notifications.warn("The roll succeeded, but its Toggle could not be activated.");
        }
    }

    async _onSpiritualityBackgroundDraw(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._spiritualityRecoveryPending) return;

        const amount = Math.trunc(Number(event.currentTarget?.dataset?.spiritualityDrawAmount) || 0);
        const flag = getSpiritualityDrawFlag(amount);
        if (!flag) return;

        this._spiritualityRecoveryPending = true;
        this._saveScrollPosition();
        try {
            await this._pendingFastActorUpdate?.catch(() => {});
            const recovery = getSpiritualityRecovery(this.actor);
            const draw = recovery.draws.find(option => option.amount === amount);
            if (!draw) return;
            if (draw.used) {
                ui.notifications.warn(`The ${amount}-point Spirituality draw has already been used. Right-click its button to reset it.`);
                return;
            }

            const maximum = getSpiritualityMaximum(this.actor);
            const locked = getMythicalFormLockedSpirituality(this.actor);
            const availableMaximum = Math.max(0, maximum - locked);
            const current = Math.min(
                availableMaximum,
                Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.value) || 0))
            );
            const recovered = Math.min(amount, availableMaximum - current);
            if (recovered <= 0) {
                ui.notifications.info("Spirituality is already at its available maximum.");
                return;
            }

            // Claim the once-per-session use first to prevent rapid double clicks.
            await this.actor.setFlag("Beyond", flag, true);
            await this.actor.update({"system.pathway.spirituality.value":current + recovered});
            ui.notifications.info(`Recovered ${recovered} Spirituality.`);
        } catch (error) {
            try {
                await this.actor.unsetFlag("Beyond", flag);
            } catch (resetError) {
                console.error("Beyond | Could not release the Spirituality draw after a failed update", resetError);
            }
            console.error("Beyond | Could not recover Spirituality", error);
            ui.notifications.error("Could not recover Spirituality.");
        } finally {
            this._spiritualityRecoveryPending = false;
        }
    }

    async _onResetSpiritualityBackgroundDraw(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._spiritualityRecoveryPending) return;

        const amount = Math.trunc(Number(event.currentTarget?.dataset?.spiritualityDrawAmount) || 0);
        const flag = getSpiritualityDrawFlag(amount);
        const draw = getSpiritualityRecovery(this.actor).draws.find(option => option.amount === amount);
        if (!flag || !draw?.used) return;
        this._saveScrollPosition();
        try {
            for (const usedFlag of [flag, ...SPIRITUALITY_DRAW_LEGACY_FLAGS]) {
                if (this.actor.getFlag("Beyond", usedFlag) === true) {
                    await this.actor.unsetFlag("Beyond", usedFlag);
                }
            }
            ui.notifications.info(`The ${amount}-point Spirituality draw is available again.`);
        } catch (error) {
            console.error("Beyond | Could not reset the Spirituality draw", error);
            ui.notifications.error("Could not reset the Spirituality draw.");
        }
    }

    async _onClearDigestionOverflow(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;

        const overflow = Math.max(0, Math.trunc(Number(this.actor.system.pathway?.sequence?.digestionOverflow) || 0));
        if (overflow === 0) return;

        this._saveScrollPosition();
        try {
            await this.actor.update({"system.pathway.sequence.digestionOverflow":0});
        } catch (error) {
            console.error("Beyond | Could not clear negative Digestion", error);
            ui.notifications.error("Could not clear negative Digestion.");
        }
    }

    async _onDropItem(event, item) {
        if (this._characterCreationDraft?.active === true) {
            event.preventDefault();
            event.stopPropagation();
            const dropZone = event.target?.closest?.("[data-creation-drop]");
            if (!dropZone || !this.isEditable) return null;
            const kind = dropZone.dataset.creationDrop;
            const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
            if (kind === "advantages") {
                if (!["Advantage", "Disadvantage"].includes(item.type)) {
                    ui.notifications.warn("Drop an Advantage or Disadvantage item here.");
                    return null;
                }
                if (draft.advantages.some(entry => entry.uuid === item.uuid)) return item;
                draft.advantages.push({
                    uuid:item.uuid,
                    name:item.name,
                    type:item.type,
                    polarity:item.system?.polarity === "disadvantage" ? "disadvantage" : "advantage",
                    points:Math.abs(Math.trunc(Number(item.system?.points) || 0))
                });
            } else if (kind === "pathway") {
                if (item.type !== "Pathway") {
                    ui.notifications.warn("Drop a Pathway item here.");
                    return null;
                }
                draft.pathway = {uuid:item.uuid, name:item.name, img:item.img ?? ""};
                const starts = {Low:9, Mid:7, High:4, TrueGod:0};
                draft.sequence = starts[draft.tier] ?? null;
            }
            this._characterCreationDraft = draft;
            await this.actor.setFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG, draft);
            await this.render();
            return item;
        }

        const interludeAdvantageDrop = event.target?.closest?.("[data-interlude-advantage-drop]");
        if (interludeAdvantageDrop) {
            return this._onDropInterludeAdvantage(event, item);
        }

        if (item.type === "SealedArtifact" && event.target?.closest?.("[data-sealed-artifact-drop]")) {
            event.preventDefault();
            event.stopPropagation();
            if (!this.isEditable) return null;

            this._saveScrollPosition();
            const alreadyOwned = item.parent?.uuid === this.actor.uuid;
            if (alreadyOwned) return item;
            try {
                const addedItem = await super._onDropItem(event, item);
                if (addedItem) ui.notifications.info(`${item.name} added to Sealed Artifacts.`);
                return addedItem;
            } catch (error) {
                console.error("Beyond | Could not add dropped Sealed Artifact", error);
                ui.notifications.error(`Could not add ${item.name} to Sealed Artifacts.`);
                return null;
            }
        }

        if (item.type === "Transgression" && event.target?.closest?.("[data-transgression-drop]")) {
            event.preventDefault();
            event.stopPropagation();
            if (!this.isEditable) return null;

            this._saveScrollPosition();
            const alreadyOwned = item.parent?.uuid === this.actor.uuid;
            if (alreadyOwned) return item;
            try {
                const addedItem = await super._onDropItem(event, item);
                if (addedItem) ui.notifications.info(`${item.name} added to Transgression Marks.`);
                return addedItem;
            } catch (error) {
                console.error("Beyond | Could not add dropped Transgression", error);
                ui.notifications.error(`Could not add ${item.name} to Transgression Marks.`);
                return null;
            }
        }

        if (item.type === "Derangement" && event.target?.closest?.("[data-derangement-drop]")) {
            event.preventDefault();
            event.stopPropagation();
            if (!this.isEditable) return null;

            this._saveScrollPosition();
            const alreadyOwned = item.parent?.uuid === this.actor.uuid;
            if (alreadyOwned) return item;
            try {
                const addedItem = await super._onDropItem(event, item);
                if (addedItem) ui.notifications.info(`${item.name} added to Derangements.`);
                return addedItem;
            } catch (error) {
                console.error("Beyond | Could not add dropped Derangement", error);
                ui.notifications.error(`Could not add ${item.name} to Derangements.`);
                return null;
            }
        }

        if (INVENTORY_ITEM_TYPES.has(item.type)) {
            // ActorSheetV2 creates a copy of world and compendium Items on the Actor.
            // Keep the existing behavior for embedded Items, which Foundry can sort.
            this._saveScrollPosition();
            const alreadyOwned = item.parent?.uuid === this.actor.uuid;
            const destination = this.actor.type === "antagonist" && item.type === "Weapon" ? "Weapons" : "Load";
            try {
                const addedItem = await super._onDropItem(event, item);
                if (addedItem && !alreadyOwned) {
                    ui.notifications.info(`${item.name} added to ${this.actor.name}'s ${destination}.`);
                }
                return addedItem;
            } catch (error) {
                console.error("Beyond | Could not add dropped inventory item", error);
                ui.notifications.error(`Could not add ${item.name} to this character's ${destination}.`);
                return null;
            }
        }

        // Let Foundry handle every Item type other than Pathway normally.
        if (item.type !== "Pathway") {
            return super._onDropItem(event, item);
        }

        event.preventDefault();

        try {
            const sequences = Array.from(item.system.sequences ?? []);
            const currentSequenceValue = this.actor.system.pathway?.sequence?.number;
            const currentSequence = Number(currentSequenceValue);
            const hasCurrentSequence = currentSequenceValue !== null && currentSequenceValue !== undefined && currentSequenceValue !== "";
            const targetSequence = hasCurrentSequence && Number.isInteger(currentSequence) && sequences.some(sequence => Number(sequence.number) === currentSequence)
                ? currentSequence
                : 9;
            const existingSourceUuid = this.actor.getFlag?.("Beyond", "pathwaySourceUuid");
            const existingPathway = this.actor.system.pathway?.pathway ?? {};
            const samePathway = existingSourceUuid
                ? existingSourceUuid === item.uuid
                : String(existingPathway.name ?? "").trim().toLocaleLowerCase() === String(item.name ?? "").trim().toLocaleLowerCase() &&
                    String(existingPathway.profile ?? "").trim().toLocaleLowerCase() === String(item.system.profile ?? "").trim().toLocaleLowerCase();
            const attributeScoreOptions = getPathwayAttributeScoreOptions(
                this.actor,
                item,
                targetSequence,
                {resetProgress:!samePathway}
            );
            const attributeScores = await this._promptPathwayAttributeScores(
                attributeScoreOptions,
                `Assign ${item.name} Pathway`
            );
            if (!attributeScores) return null;

            const assignedPathway = await assignPathwayToActor(this.actor, item, {attributeScores});

            if (assignedPathway) {
                const scoreChanges = attributeScoreOptions
                    .filter(option => Number(attributeScores[option.key]) > 0)
                    .map(option => `${option.label} +${attributeScores[option.key]}`)
                    .join(", ");
                ui.notifications.info(
                    `${assignedPathway.name} assigned as the character's Pathway.${scoreChanges ? ` Attribute scores increased: ${scoreChanges}.` : ""}`
                );
            }

            return assignedPathway;
        } catch (error) {
            console.error("Beyond | Could not assign Pathway", error);
            ui.notifications.error("Could not assign this Pathway.");
            return null;
        }
    }

    async _onDropInterludeAdvantage(event, item) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._interludeXpPending) return null;
        if (item?.type !== "Advantage" || item.system?.polarity !== "advantage") {
            ui.notifications.warn("Drop an Advantage item here. Disadvantages cannot be purchased with XP.");
            return null;
        }
        if (item.parent?.uuid === this.actor.uuid) {
            ui.notifications.info("This Advantage is already on the character sheet.");
            return item;
        }

        const sourceUuid = String(item.uuid ?? "");
        const alreadyPurchased = Array.from(this.actor.items ?? []).some(owned =>
            owned.getFlag("Beyond", "interludeXpPurchaseSourceUuid") === sourceUuid
        );
        if (alreadyPurchased) {
            ui.notifications.warn(`${item.name} has already been purchased for this character.`);
            return null;
        }

        const pointCost = Math.abs(Math.trunc(Number(item.system?.points) || 0));
        const cost = pointCost * 2;
        const availableXp = Math.max(0, Math.trunc(Number(this.actor.system.details?.totalExperience) || 0));
        if (pointCost < 1 || cost > availableXp) {
            ui.notifications.warn(pointCost < 1
                ? "This Advantage needs a point cost of at least 1 before it can be purchased."
                : `${item.name} costs ${cost} XP, but only ${availableXp} XP is available.`);
            return null;
        }

        const safeName = foundry.utils.escapeHTML(item.name);
        this._interludeXpPending = true;
        this._saveScrollPosition();
        let createdItem = null;
        let xpDeducted = false;
        try {
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-progression-dialog"],
                window:{title:"Purchase Advantage"},
                content:`<p>Add <strong>${safeName}</strong> to the character for <strong>${cost} XP</strong>?</p><p>The item's ${pointCost} point cost is doubled for XP.</p><p>XP available after purchase: <strong>${availableXp - cost}</strong>.</p>`,
                rejectClose:false,
                modal:true
            });
            if (!confirmed) return null;

            const duplicateAfterPrompt = Array.from(this.actor.items ?? []).some(owned =>
                owned.getFlag("Beyond", "interludeXpPurchaseSourceUuid") === sourceUuid
            );
            if (duplicateAfterPrompt) {
                ui.notifications.warn(`${item.name} was already purchased while the confirmation was open.`);
                return null;
            }
            const latestXp = Math.max(0, Math.trunc(Number(this.actor.system.details?.totalExperience) || 0));
            if (latestXp < cost) {
                ui.notifications.warn("The character's XP changed before this Advantage could be purchased.");
                return null;
            }
            const data = item.toObject();
            delete data._id;
            data.flags ??= {};
            data.flags.Beyond = {
                ...(data.flags.Beyond ?? {}),
                interludeXpPurchaseSourceUuid:sourceUuid,
                interludeXpCost:cost
            };
            [createdItem] = await this.actor.createEmbeddedDocuments("Item", [data]);
            await this.actor.update({"system.details.totalExperience":latestXp - cost});
            xpDeducted = true;

            const history = Array.from(this.actor.getFlag("Beyond", INTERLUDE_XP_HISTORY_FLAG) ?? [])
                .filter(entry => entry && typeof entry === "object");
            history.push({label:`Advantage: ${item.name}`, cost, timestamp:Date.now()});
            await this.actor.setFlag("Beyond", INTERLUDE_XP_HISTORY_FLAG, history.slice(-50));
            ui.notifications.info(`${item.name} added to the character for ${cost} XP.`);
            return createdItem;
        } catch (error) {
            if (createdItem && !xpDeducted) {
                try { await createdItem.delete(); }
                catch (rollbackError) { console.error("Beyond | Could not roll back an uncharged Advantage purchase", rollbackError); }
            }
            console.error("Beyond | Could not purchase a dragged Advantage", error);
            ui.notifications.error(`Could not purchase ${item.name}.`);
            return null;
        } finally {
            this._interludeXpPending = false;
        }
    }


    /* ============================================
       2. RENDER AND EVENT HANDLERS
    ============================================ */

    async _onMythicalFormToggle(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        if (getMythicalCreatureForm(this.actor)) {
            await this._leaveMythicalCreatureForm();
            return;
        }
        if (this._mythicalFormEntryPending) return;
        this._mythicalFormEntryPending = true;
        try {
            await this._enterMythicalCreatureForm();
        } finally {
            this._mythicalFormEntryPending = false;
        }
    }

    async _enterMythicalCreatureForm() {
        const rawSequence = this.actor.system.pathway?.sequence?.number;
        const sequence = Number(rawSequence);
        if (rawSequence === null || rawSequence === undefined || rawSequence === "" || !Number.isInteger(sequence) || sequence < 0 || sequence > 4) {
            ui.notifications.warn("Mythical Creature Form is available from Sequence 4 onward.");
            return;
        }

        const maximum = getSpiritualityMaximum(this.actor);
        const locked = getMythicalFormLockedSpirituality(this.actor);
        const current = Math.min(
            Math.max(0, maximum - locked),
            getUsableSpirituality(this.actor)
        );
        let transformation = "";
        if (sequence <= 2) {
            const choice = await foundry.applications.api.DialogV2.input({
                classes:["beyond-progression-dialog"],
                window:{title:"Choose Mythical Creature Form"},
                rejectClose:false,
                content:`
                    <label class="beyond-rest-choice-label">Transformation
                        <select name="transformation">
                            <option value="full">Full</option>
                            <option value="partial">Partial</option>
                        </select>
                    </label>
                `
            });
            if (!choice) return;
            transformation = choice.transformation === "partial" ? "partial" : "full";
        }

        let containmentSpend = 0;
        if (transformation !== "partial") {
            const containment = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-progression-dialog"],
                window:{title:"Contain Witnesses"},
                rejectClose:false,
                content:"<p>Spend 1 additional Spirituality to attempt to contain witnesses to the transformation?</p><p>A separate Sequence roll at difficulty 6 protects 5 chosen witnesses per success. A Perfect Success contains the whole scene.</p>"
            });
            containmentSpend = containment ? 1 : 0;
        }
        const availableForForm = Math.max(0, current - containmentSpend);

        let investment = transformation === "partial" ? 1 : 3;
        if (sequence === 2 && transformation !== "partial") {
            if (availableForForm < 3) {
                ui.notifications.warn("A Full transformation requires at least 3 available Spirituality.");
                return;
            }
            const options = Array.from({length:availableForForm - 2}, (_, index) => index + 3)
                .map(value => `<option value="${value}" ${value === 3 ? "selected" : ""}>${value} Spirituality · ${value} safe scenes</option>`)
                .join("");
            const choice = await foundry.applications.api.DialogV2.input({
                classes:["beyond-progression-dialog"],
                window:{title:"Invest in Mythical Creature Form"},
                rejectClose:false,
                content:`<label class="beyond-rest-choice-label">Spirituality to invest (minimum 3)<select name="spiritualityInvestment">${options}</select></label>`
            });
            if (!choice) return;
            investment = Math.trunc(Number(choice.spiritualityInvestment));
            if (!Number.isInteger(investment) || investment < 3 || investment > availableForForm) {
                ui.notifications.warn("Choose an available investment of at least 3 Spirituality.");
                return;
            }
        }
        const totalEntryCost = investment + containmentSpend;
        if (current < totalEntryCost) {
            ui.notifications.warn(`${transformation === "partial" ? "A Partial transformation requires" : "Mythical Creature Form requires"} ${totalEntryCost} available Spirituality including containment.`);
            return;
        }

        const tokenSizeOptions = getMythicalFormTokenSizeOptions(sequence);
        let tokenSize = tokenSizeOptions[0] ?? "";
        if (tokenSizeOptions.length > 1) {
            const tokenSizeChoices = tokenSizeOptions
                .map(size => `<option value="${size}">${size}</option>`)
                .join("");
            const choice = await foundry.applications.api.DialogV2.input({
                classes:["beyond-progression-dialog"],
                window:{title:"Choose Mythical Form Size"},
                rejectClose:false,
                content:`<label class="beyond-rest-choice-label">Size<select name="tokenSize">${tokenSizeChoices}</select></label>`
            });
            if (!choice) return;
            tokenSize = tokenSizeOptions.includes(choice.tokenSize) ? choice.tokenSize : tokenSizeOptions[0];
        }

        const result = await rollD10Pool({
            basePool:10 - sequence,
            difficulty:6,
            label:"Mythical Creature Form Activation",
            actor:this.actor,
            maxPool:10,
            minDifficulty:3,
            maxDifficulty:10,
            allowDifficultyEdit:false,
            baseLabel:"Sequence Points",
            bonusLabel:"Sequence Modifier",
            isSequenceRoll:true,
            extraDialogContent:`<p class="mythical-form-activation-note">At least 1 success is needed. ${totalEntryCost} Spirituality is spent whether the activation succeeds or fails, including the containment attempt if selected.</p>`,
            successDescription:"One success is required to enter Mythical Creature Form."
        });
        if (!result) return;

        let stageLimit = null;
        let pathwayItem = null;
        let mythicDiceAllocation = {byAttribute:{}, overflowAttribute:null, total:0};
        let signatureAbilities = [];
        if (result.successes > 0) {
            try {
                stageLimit = getMythicalFormStageLimit(sequence);
                pathwayItem = await getPathwayItemForActor(this.actor);
                const pathwayMythicProfile = pathwayItem?.system?.mythicProfile?.toObject?.() ?? pathwayItem?.system?.mythicProfile ?? {};
                mythicDiceAllocation = allocateMythicDice(pathwayMythicProfile, sequence, {
                    partial:transformation === "partial"
                });
                signatureAbilities = [
                    pathwayMythicProfile.signatureAbilities?.first,
                    pathwayMythicProfile.signatureAbilities?.second
                ].filter(Boolean);
            } catch (error) {
                console.error("Beyond | Could not load the Pathway Mythic Profile", error);
                ui.notifications.error("Could not load the Pathway Mythic Profile; the form was not entered.");
                return;
            }
        }

        const latestValue = Math.min(
            Math.max(0, maximum - getMythicalFormLockedSpirituality(this.actor)),
            Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.value) || 0))
        );
        if (latestValue < totalEntryCost) {
            ui.notifications.warn("Spirituality changed during the roll; the entry cost could not be paid and the form was not entered.");
            return;
        }

        try {
            await this.actor.update({"system.pathway.spirituality.value":latestValue - totalEntryCost});
        } catch (error) {
            console.error("Beyond | Could not spend Spirituality for Mythical Form activation", error);
            ui.notifications.error("Could not spend the Mythical Form entry cost.");
            return;
        }

        if (result.successes < 1) {
            try {
                const damageSummary = await applyDamage(
                    this.actor,
                    2,
                    "bashing",
                    "Failed Mythical Creature Form activation"
                );
                await this.actor.update({"system.conditions.physical.stunned":true});
                await postConditionReminder(this.actor, "physical.stunned", {source:"Failed Mythical Creature Form activation"});
                if (damageSummary) {
                    await ChatMessage.create({
                        speaker:ChatMessage.getSpeaker({actor:this.actor}),
                        content:`<div class="beyond-form-activation-failure"><h3>Mythical Form Activation Failed</h3><p>${foundry.utils.escapeHTML(damageSummary)}</p><p>${foundry.utils.escapeHTML(this.actor.name)} is Stunned.</p></div>`
                    });
                }
            } catch (error) {
                console.error("Beyond | Could not apply failed Mythical Form activation consequences", error);
                ui.notifications.error("Activation failed and Spirituality was spent, but the failure consequences could not be applied.");
            }
            ui.notifications.warn(`The activation roll failed. ${totalEntryCost} Spirituality was spent; the form was not entered.`);
            return;
        }

        const safeRounds = sequence === 4 ? 3 + Math.max(0, result.successes - 1) : null;
        const safeScenes = sequence === 4 || sequence === 3 ? 1 : sequence === 2 ? investment : null;
        const combat = game.combat?.started ? game.combat : null;
        const creatorWillState = this.actor.getFlag("Beyond", MYTHICAL_FORM_WILL_FLAG) ?? {};
        let tokenSizeSnapshot = null;
        let containmentSuccesses = 0;
        if (containmentSpend) {
            const containmentRoll = await rollD10Pool({
                basePool:10 - sequence,
                difficulty:6,
                label:"Mythical Form Witness Containment",
                actor:this.actor,
                maxPool:10,
                allowDifficultyEdit:false,
                isSequenceRoll:true,
                rollContext:"sequence",
                successDescription:"Each success protects five chosen witnesses. A Perfect Success protects the whole scene."
            });
            containmentSuccesses = Math.max(0, Math.trunc(Number(containmentRoll?.successes) || 0));
        }
        const protectedTargets = containmentSuccesses > 0
            ? Array.from(game.user.targets ?? []).slice(0, containmentSuccesses * 5).map(token => token.actor?.uuid).filter(Boolean)
            : [];
        const formState = {
            active:true,
            sequence,
            transformation,
            quality:String(pathwayItem?.system?.mythicalQuality ?? ""),
            burden:String(pathwayItem?.system?.mythicalBurden ?? ""),
            mythicProfile:{signatureAbilities},
            mythicDiceAllocation,
            tokenSize,
            mythicIntegrity:{bashing:0, lethal:0, aggravated:0},
            mythicBoxes:transformation === "partial" ? 0 : stageLimit?.mythicBoxes ?? 0,
            activationSuccesses:result.successes,
            spiritualitySpent:totalEntryCost,
            containmentAttempted:containmentSpend > 0,
            containmentSuccesses,
            containmentEntireScene:containmentSuccesses >= 2,
            containedWitnessUuids:protectedTargets,
            witnessProtectionSlots:Math.max(0, containmentSuccesses * 5 - protectedTargets.length),
            willOfCreatorAccumulation:Math.max(0, Math.trunc(Number(creatorWillState.accumulation) || 0)),
            willOfCreatorRollCount:Math.max(0, Math.trunc(Number(creatorWillState.rollCount) || 0)),
            willOfCreatorTakeover:creatorWillState.takeover === true,
            safeRounds,
            safeScenes,
            roundsElapsed:0,
            scenesElapsed:0,
            overstayRounds:0,
            combatId:combat?.id ?? null,
            lastCombatRound:combat ? Math.max(0, Math.trunc(Number(combat.round) || 0)) : null,
            activatedAt:Number(game.time?.worldTime) || 0
        };

        try {
            tokenSizeSnapshot = await applyMythicalFormTokenSize(this.actor, tokenSize);
            formState.tokenSizeSnapshot = tokenSizeSnapshot;
            await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, formState);
            const formName = getMythicalFormDisplayName(sequence);
            ui.notifications.info(`${formName} entered. Roll successes: ${result.successes}.`);
        } catch (error) {
            try {
                await this.actor.update({"system.pathway.spirituality.value":latestValue});
            } catch (refundError) {
                console.error("Beyond | Could not restore Spirituality after failed form entry", refundError);
            }
            if (tokenSizeSnapshot) {
                try {
                    await restoreMythicalFormTokenSize(this.actor, tokenSizeSnapshot);
                } catch (restoreError) {
                    console.error("Beyond | Could not restore token size after failed form entry", restoreError);
                }
            }
            console.error("Beyond | Could not enter Mythical Creature Form", error);
            ui.notifications.error("Could not enter Mythical Creature Form.");
        }
    }

    async _leaveMythicalCreatureForm() {
        if (this._mythicalFormExitPending) return;
        this._mythicalFormExitPending = true;
        try {
            await this._confirmMythicalCreatureFormExit();
        } finally {
            this._mythicalFormExitPending = false;
        }
    }

    async _confirmMythicalCreatureFormExit() {
        const form = getMythicalCreatureForm(this.actor);
        if (!form) return;
        const answer = await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog"],
            window:{title:"Leave Mythical Creature Form"},
            rejectClose:false,
            content:`
                <p>Leaving the form causes 2 irreducible Bashing damage and −1 die on Physical rolls until this scene ends.</p>
                <label class="mythical-form-forced-choice"><input type="checkbox" name="forcedExit"> This exit is forced (double the exit penalties and make a Loss of Control roll)</label>
            `
        });
        if (!answer) return;
        const forced = answer.forcedExit === true || answer.forcedExit === "true" || answer.forcedExit === "on";
        const multiplier = forced ? 2 : 1;
        const existingLock = Math.max(0, Math.trunc(Number(this.actor.getFlag("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG)) || 0));
        const maxSpirituality = getSpiritualityMaximum(this.actor);
        const spent = Math.max(0, Math.trunc(Number(form.spiritualitySpent) || 0));
        const recovery = this.actor.getFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG) ?? {};
        const previousPhysicalPenalty = Math.max(0, Math.trunc(Number(recovery.physicalPenalty) || 0));

        try {
            await restoreMythicalFormTokenSize(this.actor, form.tokenSizeSnapshot);
            const exitDamage = await resolveIncomingDamage(this.actor, {
                levels:2 * multiplier,
                damageType:"bashing",
                source:"Leaving Mythical Creature Form"
            });
            if (!exitDamage.cancelled && exitDamage.levels > 0) {
                const currentDamage = Math.max(0, Math.trunc(Number(this.actor.system.health?.damage?.[exitDamage.damageType]) || 0));
                await this.actor.update({[`system.health.damage.${exitDamage.damageType}`]:currentDamage + exitDamage.levels});
            }
            await this.actor.setFlag("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG, Math.min(maxSpirituality, existingLock + spent));
            await this.actor.setFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG, {
                physicalPenalty:previousPhysicalPenalty + multiplier,
                scenesRemaining:1
            });
            // Mark the form inactive first so its bonuses and active display are
            // removed even if Foundry fails to delete the flag immediately.
            await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
                ...form,
                active:false
            });
            try {
                await this.actor.unsetFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG);
            } catch (error) {
                console.warn("Beyond | Could not remove the inactive Mythical Form flag; it is safely inactive", error);
            }
            ui.notifications.info(`Form ended. ${2 * multiplier} irreducible Bashing damage applied; Spirituality spent in the form is locked until a Long Rest.`);
        } catch (error) {
            console.error("Beyond | Could not leave Mythical Creature Form", error);
            ui.notifications.error("Could not finish leaving Mythical Creature Form.");
            return;
        }

        if (forced) {
            await this._onLossOfControlRoll("Forced Form Exit: Loss of Control");
        }
        await this.render({force:true});
    }

    async _addTransgressionPoint() {
        const determination = this.actor.system.determination ?? {};
        const currentRaw = determination.transgressions?.value;
        const current = currentRaw === null || currentRaw === undefined ? 0 : Math.max(0, Math.trunc(Number(currentRaw) || 0));
        const overflow = Math.max(0, Math.trunc(Number(determination.transgressions?.overflow) || 0));
        const next = Math.min(10, current + 1);
        const update = {};

        if (current >= 10) update["system.determination.transgressions.overflow"] = Math.min(999, overflow + 1);
        else update["system.determination.transgressions.value"] = next;

        const pathwaySequence = this.actor.system.pathway?.sequence ?? {};
        const digestion = Math.max(0, Math.trunc(Number(pathwaySequence.digestion) || 0));
        const digestionOverflow = Math.min(19, Math.max(0, Math.trunc(Number(pathwaySequence.digestionOverflow) || 0)));
        const overflowTotal = digestionOverflow + Math.max(0, 10 - digestion);
        const stabilityGain = Math.floor(overflowTotal / 20);
        update["system.pathway.sequence.digestion"] = Math.max(0, digestion - 10);
        update["system.pathway.sequence.digestionOverflow"] = overflowTotal % 20;

        if (stabilityGain > 0) {
            const stability = getStabilityValue(this.actor);
            const nextStability = Math.min(7, stability + stabilityGain);
            if (nextStability > stability) {
                update["system.determination.stability.value"] = nextStability;
                if (stability < 7) update["system.determination.stability.collapseApplied"] = false;
            }
        }
        if (current < 2 && next >= 1 && next < 10) update["system.determination.transgressions.residuePending"] = true;

        await this.actor.update(update);
    }

    async _onMythicalFormRound(event) {
        event.preventDefault();
        const trackedInCombat = game.combat?.started && Array.from(game.combat.combatants ?? [])
            .some(combatant => combatant.actorId === this.actor.id);
        if (!this.isEditable || trackedInCombat || !getMythicalCreatureForm(this.actor) || this._mythicalFormRoundPending) return;
        this._saveScrollPosition();
        this._mythicalFormRoundPending = true;
        try {
            await advanceMythicalFormRound(this.actor);
        } catch (error) {
            console.error("Beyond | Could not advance Mythical Form by one round", error);
            ui.notifications.error("Could not update Mythical Creature Form duration.");
        } finally {
            this._mythicalFormRoundPending = false;
        }
    }

    async _onMythicalFormSceneEnd(event) {
        event.preventDefault();
        if (!this.isEditable || this._mythicalFormScenePending) return false;
        this._mythicalFormScenePending = true;
        try {
            this._saveScrollPosition();
            const form = getMythicalCreatureForm(this.actor);
            if (form) {
                const currentTransgression = this.actor.system.determination?.transgressions?.value;
                const transgressionBeforeScene = currentTransgression === null || currentTransgression === undefined
                    ? 0
                    : Math.max(0, Math.trunc(Number(currentTransgression) || 0));
                const ruptureReminder = transgressionBeforeScene >= 9
                    ? `<p><strong>Rupture:</strong> after adding the point, reset Transgressions to 0 and reduce Loss of Control by one rung.</p>`
                    : "";
                if (getWorldSetting("mythicalFormSceneReminders") && getWorldSetting("narrativeReminders")) {
                    await ChatMessage.create({
                        speaker:ChatMessage.getSpeaker({actor:this.actor}),
                        content:`<div class="scene-end-rule-reminder"><h3>${foundry.utils.escapeHTML(this.actor.name)} · Scene End</h3><p>Add 1 Transgression for spending the scene in Mythical Creature Form.</p>${ruptureReminder}</div>`
                    });
                }
                const sessionPenalty = Math.max(0, Math.trunc(Number(this.actor.getFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG)) || 0));
                await this.actor.setFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG, sessionPenalty + 1);
                const willState = this.actor.getFlag("Beyond", MYTHICAL_FORM_WILL_FLAG) ?? {};
                const willAccumulation = Math.max(0, Math.trunc(Number(willState.accumulation ?? form.willOfCreatorAccumulation) || 0)) + 1;
                const willRollCount = Math.max(0, Math.trunc(Number(willState.rollCount ?? form.willOfCreatorRollCount) || 0));
                const willTakeover = willState.takeover === true || form.willOfCreatorTakeover === true;
                await this.actor.setFlag("Beyond", MYTHICAL_FORM_WILL_FLAG, {
                    accumulation:willAccumulation,
                    rollCount:willRollCount,
                    takeover:willTakeover
                });
                await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
                    ...form,
                    scenesElapsed:Math.max(0, Math.trunc(Number(form.scenesElapsed) || 0)) + 1,
                    willOfCreatorAccumulation:willAccumulation,
                    willOfCreatorRollCount:willRollCount,
                    willOfCreatorTakeover:willTakeover
                });
                const willThreshold = Math.max(1, 10 - Math.trunc(Number(form.sequence) || 0));
                if (willAccumulation >= willThreshold) {
                    ui.notifications.warn("The Original Creator's Will has reached its threshold; make the required Determination roll.");
                    await this._onWillOfCreatorRoll(event);
                }
            }
            if (this.actor.getFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG)) {
                await this.actor.unsetFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG);
            }
            return true;
        } catch (error) {
            console.error("Beyond | Could not record the Mythical Form scene end", error);
            ui.notifications.error("Could not update Mythical Form scene progress.");
            return false;
        } finally {
            this._mythicalFormScenePending = false;
        }
    }

    async _onMythicalFormWitness(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const form = getMythicalCreatureForm(this.actor);
        if (!form || form.transformation === "partial") return;
        const targets = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
        if (!targets.length) {
            ui.notifications.warn("Target the witnesses who can see the form first.");
            return;
        }
        let protectedUuids = Array.from(form.containedWitnessUuids ?? []);
        let remainingSlots = Math.max(0, Math.trunc(Number(form.witnessProtectionSlots) || 0));
        const results = [];
        for (const target of targets) {
            if (form.containmentEntireScene || protectedUuids.includes(target.uuid) || remainingSlots > 0) {
                if (!form.containmentEntireScene && !protectedUuids.includes(target.uuid) && remainingSlots > 0) {
                    protectedUuids.push(target.uuid);
                    remainingSlots -= 1;
                }
                results.push(`${target.name}: protected by containment.`);
                continue;
            }
            const result = await requestTargetOwner(target, "mythical-form-witness-request", {sourceActorUuid:this.actor.uuid, sourceName:this.actor.name});
            if (result?.cancelled) results.push(`${target.name}: check was not resolved.`);
            else results.push(`${target.name}: ${result?.description ?? "check resolved"}.`);
        }
        await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
            ...form,
            containedWitnessUuids:protectedUuids,
            witnessProtectionSlots:remainingSlots
        });
        await ChatMessage.create({
            speaker:ChatMessage.getSpeaker({actor:this.actor}),
            content:`<div class="mythical-form-witness-card"><h3>Witnessing ${foundry.utils.escapeHTML(form.name ?? "Mythical Creature Form")}</h3><ul>${results.map(text => `<li>${foundry.utils.escapeHTML(text)}</li>`).join("")}</ul></div>`
        });
    }

    async _onWillOfCreatorRoll(event) {
        event.preventDefault();
        if (!this.isEditable) return;
        const form = getMythicalCreatureForm(this.actor);
        if (!form) return;
        const target = Math.max(1, 10 - Math.trunc(Number(form.sequence) || 0));
        const willState = this.actor.getFlag("Beyond", MYTHICAL_FORM_WILL_FLAG) ?? {};
        const accumulation = Math.max(0, Math.trunc(Number(willState.accumulation ?? form.willOfCreatorAccumulation) || 0));
        if (accumulation < target) return;
        const result = await rollD10Pool({
            basePool:getEffectiveDeterminationMax(this.actor),
            difficulty:8,
            label:"Will of the Original Creator",
            baseLabel:"Effective Determination",
            actor:this.actor,
            maxPool:10,
            allowDifficultyEdit:false,
            allowWhenActionBlocked:true,
            isDeterminationRoll:true,
            rollContext:"willOfOriginalCreator",
            successDescription:"Three successes are needed to resist the Original Creator's will."
        });
        if (!result) return;
        const resisted = safeCount(result.successes) >= 3;
        const nextAccumulation = Math.max(0, accumulation - target);
        const rollCount = Math.max(0, Math.trunc(Number(willState.rollCount ?? form.willOfCreatorRollCount) || 0)) + 1;
        const takeover = !resisted;
        await this.actor.setFlag("Beyond", MYTHICAL_FORM_WILL_FLAG, {
            accumulation:nextAccumulation,
            rollCount,
            takeover
        });
        await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
            ...form,
            willOfCreatorAccumulation:nextAccumulation,
            willOfCreatorRollCount:rollCount,
            willOfCreatorTakeover:takeover
        });
        ui.notifications[resisted ? "info" : "warn"](resisted
            ? "You resisted the Original Creator's will."
            : "The Original Creator's will prevails; the Narrator takes one character action per scene.");
    }

    async _onClearMythicalFormStrain(event) {
        event.preventDefault();
        if (!this.isEditable || !game.user.isGM) return;
        this._saveScrollPosition();
        await this.actor.unsetFlag("Beyond", MYTHICAL_FORM_LOSS_CONTROL_PENALTY_FLAG);
        ui.notifications.info("Mythical Form Loss of Control difficulty penalty cleared for the new session.");
    }

    async _onWoundPainSuppression(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        await rollWoundPainSuppression(this.actor);
    }

    async _onClearWoundPainSuppression(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        await clearWoundPainSuppression(this.actor);
    }

    async _onStayConsciousRoll(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable) return;
        this._saveScrollPosition();
        await rollStayConscious(this.actor);
    }

    async _onSheetAction(event) {
        event.preventDefault();
        const action = event.currentTarget.dataset.sheetAction;
        if (action === "scene") {
            if (this.isEditable) {
                this._saveScrollPosition();
                const sceneCount = Math.max(0, Math.trunc(Number(this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.narrativeSceneCount)) || 0));
                await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.narrativeSceneCount, sceneCount + 1);
                await postEffectDurationSceneReminder(this.actor);
                const integrityScene = await finishIntegrityScene(this.actor);
                if (integrityScene.gainsExhaustion) {
                    ui.notifications.info(`Scene ended: wound suppression caused Exhaustion ${integrityScene.exhaustion}.`);
                }
                if (integrityScene.wakesFromBashing) {
                    ui.notifications.info("The character regains consciousness at the end of the scene; their injuries are only Bashing.");
                }
            }
            const formIsActive = Boolean(getMythicalCreatureForm(this.actor));
            const recoveryIsActive = Boolean(this.actor.getFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG));
            const maddened = this.actor.system.conditions?.mental?.maddened === true;
            if (formIsActive || recoveryIsActive) {
                const recorded = await this._onMythicalFormSceneEnd(event);
                if (recorded && formIsActive) ui.notifications.info("Scene recorded. Mythical Form duration advanced; add 1 Transgression from the scene-end reminder.");
                else if (recorded) ui.notifications.info("Scene recorded. Mythical Form's physical recovery penalty has ended.");
                if (recorded && maddened && this.isEditable) {
                    if (!isConditionIgnored(this.actor, "mental.maddened")) await this._onStabilityRoll();
                    await this.actor.update({"system.conditions.mental.maddened":false});
                }
                return;
            }
            if (maddened && this.isEditable) {
                if (!isConditionIgnored(this.actor, "mental.maddened")) await this._onStabilityRoll();
                await this.actor.update({"system.conditions.mental.maddened":false});
                ui.notifications.info("Maddened ended with the scene.");
                return;
            }
            return;
        }
        if (!this.isEditable) return;
        if (["short-rest", "long-rest"].includes(action) && getMythicalCreatureForm(this.actor)) {
            ui.notifications.warn("Leave Mythical Creature Form before taking a rest.");
            return;
        }
        this._saveScrollPosition();

        if (action === "short-rest") {
            const stamina = Math.max(0, Math.trunc(Number(this.actor.system.attributes?.physical?.stamina?.value) || 0));
            const sick = this.actor.system.conditions?.lastingEffects?.sick === true && !isConditionIgnored(this.actor, "lastingEffects.sick");
            const normalHealing = Math.ceil(stamina / 2);
            const healing = sick ? Math.ceil(normalHealing / 2) : normalHealing;
            const damage = this.actor.system.health?.damage ?? {};
            const lethalHealed = Math.min(healing, Math.max(0, Number(damage.lethal) || 0));
            const aggravatedHealed = Math.min(healing - lethalHealed, Math.max(0, Number(damage.aggravated) || 0));
            await this.actor.update({
                "system.health.damage.lethal":Math.max(0, (Number(damage.lethal) || 0) - lethalHealed),
                "system.health.damage.aggravated":Math.max(0, (Number(damage.aggravated) || 0) - aggravatedHealed)
            });
            await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.shortRestDeterminationPending, true);
            ui.notifications.info(`Short Rest: healed ${lethalHealed} lethal and ${aggravatedHealed} aggravated damage${sick ? " (Sick halved the recovery)" : ""}. Your next Determination roll has −1 difficulty.`);
            return;
        }

        if (action === "long-rest") {
            const stamina = Math.max(0, Math.trunc(Number(this.actor.system.attributes?.physical?.stamina?.value) || 0));
            const sick = this.actor.system.conditions?.lastingEffects?.sick === true && !isConditionIgnored(this.actor, "lastingEffects.sick");
            const spiritualityRecovery = getSpiritualityRecovery(this.actor);
            const spiritualityRestHours = spiritualityRecovery.restHours;
            const mentalRecovery = getMentalDamageRecovery(this.actor, 1);
            const mentalRecoveryDay = getWorldDayIndex();
            const canRecoverMentalDamageBySleep = mentalRecovery.recoverable > 0 &&
                this.actor.getFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageSleepRecoveryDay) !== mentalRecoveryDay;
            const lethalRecovery = sick ? Math.ceil(stamina / 2) : stamina;
            const normalAggravatedRecovery = Math.ceil(stamina / 2);
            const aggravatedRecovery = sick ? Math.ceil(normalAggravatedRecovery / 2) : normalAggravatedRecovery;
            const damageChoice = await foundry.applications.api.DialogV2.input({
                classes:["beyond-progression-dialog"],
                window:{title:"Long Rest"},
                rejectClose:false,
                content:`
                    <label class="beyond-rest-choice-label">Choose additional damage to heal
                        <select name="damageType">
                            <option value="lethal">Lethal damage (${lethalRecovery})</option>
                            <option value="aggravated">Aggravated damage (${aggravatedRecovery})</option>
                        </select>
                    </label>
                    <p>Long Rest ${sick ? "heals half of Bashing damage" : "heals all Bashing damage"}, restores 1 Temporary Determination, and reduces Stability by 1.${sick ? " Sick halves the additional damage recovery as well." : ""}</p>
                    ${canRecoverMentalDamageBySleep ? '<label class="beyond-rest-choice-label"><input type="checkbox" name="safeCleanSleep"> This included safe, spiritually clean sleep (recover 1 non-Aggravated Mental Damage)</label>' : ""}
                    ${spiritualityRestHours ? `<p>At Spirituality Background ${spiritualityRecovery.rating}, this rest restores the full Spirituality reservoir after ${spiritualityRestHours} hours.</p>` : ""}
                `
            });
            if (!damageChoice) return;

            const damage = this.actor.system.health?.damage ?? {};
            const currentStability = getStabilityValue(this.actor);
            const nextStability = Math.max(0, currentStability - 1);
            const update = {
                "system.health.damage.bashing":sick
                    ? Math.floor(Math.max(0, Number(damage.bashing) || 0) / 2)
                    : 0,
                "system.determination.stability.value":nextStability
            };
            if (spiritualityRestHours) {
                update["system.pathway.spirituality.value"] = getSpiritualityMaximum(this.actor);
            }
            if (nextStability < 7) update["system.determination.stability.collapseApplied"] = false;
            if (damageChoice.damageType === "aggravated") {
                const healed = Math.min(aggravatedRecovery, Math.max(0, Number(damage.aggravated) || 0));
                update["system.health.damage.aggravated"] = Math.max(0, (Number(damage.aggravated) || 0) - healed);
            } else {
                const healed = Math.min(lethalRecovery, Math.max(0, Number(damage.lethal) || 0));
                update["system.health.damage.lethal"] = Math.max(0, (Number(damage.lethal) || 0) - healed);
            }
            const collapseApplied = nextStability >= 7 && this.actor.system.determination?.stability?.collapseApplied === true;
            const availableMaximum = collapseApplied
                ? 0
                : Math.max(0,
                    Math.min(10, Math.trunc(Number(this.actor.system.determination?.determination?.max) || 0)) -
                    nextStability
                );
            const currentTemporary = Math.max(0, Math.trunc(Number(this.actor.system.determination?.determination?.temp) || 0));
            const controlRung = Math.max(0, Math.trunc(Number(this.actor.system.determination?.control?.value) || 0));
            if (controlRung < 3) {
                update["system.determination.determination.temp"] = Math.min(availableMaximum, currentTemporary + 1);
            }
            await this.actor.update(update);
            if (canRecoverMentalDamageBySleep && (damageChoice.safeCleanSleep === true || damageChoice.safeCleanSleep === "on" || damageChoice.safeCleanSleep === "true")) {
                const recovered = await recoverMentalDamage(this.actor, 1);
                await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.mentalDamageSleepRecoveryDay, mentalRecoveryDay);
                if (recovered.recovered) ui.notifications.info("Safe, spiritually clean sleep recovered 1 non-Aggravated Mental Damage level.");
            }
            await this.actor.unsetFlag("Beyond", MYTHICAL_FORM_LOCKED_SPIRITUALITY_FLAG);
            await this.actor.unsetFlag("Beyond", MYTHICAL_FORM_RECOVERY_FLAG);
            await this.actor.unsetFlag("Beyond", RITUAL_OPEN_STABILITY_PENALTY_FLAG);
            ui.notifications.info(`Long Rest completed${sick ? " (Sick halved Integrity recovery)" : ""}${spiritualityRestHours ? "; Spirituality fully restored" : ""}.`);
            return;
        }

        if (action === "repose") await this._onRepose();
    }

    async _onRepose() {
        const abilityOptions = [];
        for (const category of ["talents", "skills", "knowledges"]) {
            for (const key of Object.keys(this.actor.system.abilities?.[category] ?? {})) {
                if (key === "importance") continue;
                const label = key.replaceAll(/([a-z])([A-Z])/g, "$1 $2");
                abilityOptions.push({value:`${category}.${key}`, label:`${label} (${category})`});
            }
        }
        const trainingOptions = abilityOptions.map(option => `<option value="${foundry.utils.escapeHTML(option.value)}">${foundry.utils.escapeHTML(option.label)}</option>`).join("");
        const cookingOptions = [
            {value:"knowledges.Academics", label:"Academics"},
            {value:"skills.Survival", label:"Survival"}
        ].map(option => `<option value="${option.value}">${option.label}</option>`).join("");
        const response = await foundry.applications.api.DialogV2.input({
            classes:["beyond-progression-dialog", "beyond-repose-dialog"],
            window:{title:"Repose"},
            position:{width:560},
            rejectClose:false,
            content:`
                <div class="beyond-repose-form">
                    <label>Repose activity
                        <select name="reposeType" data-repose-type>
                            <option value="eating">Eating</option>
                            <option value="training">Training</option>
                            <option value="custom">Custom</option>
                        </select>
                    </label>
                    <section data-repose-section="eating">
                        <label>Meal
                            <select name="mealMethod" data-meal-method>
                                <option value="ready">Ready meal (must be purchased)</option>
                                <option value="cook">Cook a meal (requires ingredients and utensils)</option>
                            </select>
                        </label>
                        <p data-cooking-note>Cooking requires an Intelligence or Wisdom + Academics or Survival roll. One success prepares the meal.</p>
                        <div class="beyond-repose-cooking-fields">
                            <label>Attribute
                                <select name="cookingAttribute">
                                    <option value="intelligence">Intelligence</option>
                                    <option value="wisdom">Wisdom</option>
                                </select>
                            </label>
                            <label>Ability
                                <select name="cookingAbility">${cookingOptions}</select>
                            </label>
                            <label>Difficulty
                                <input type="number" name="cookingDifficulty" value="6" min="3" max="10" step="1">
                            </label>
                        </div>
                        <p>Eating grants +1 die to one Skill or Knowledge roll outside combat.</p>
                    </section>
                    <section data-repose-section="training" hidden>
                        <label>Ability to train
                            <select name="trainingAbility">${trainingOptions}</select>
                        </label>
                        <p>Describe the study or practice to the DM. For one day, rolls with this Ability have −1 difficulty. This does not stack.</p>
                    </section>
                    <section data-repose-section="custom" hidden>
                        <p>Describe your proposed ongoing task to the DM.</p>
                    </section>
                </div>
            `,
            render:(event, dialog) => {
                const root = dialog.element;
                const typeSelect = root.querySelector("[data-repose-type]");
                const mealSelect = root.querySelector("[data-meal-method]");
                const updateVisibleFields = () => {
                    root.querySelectorAll("[data-repose-section]").forEach(section => {
                        section.hidden = section.dataset.reposeSection !== typeSelect?.value;
                    });
                    const cooking = mealSelect?.value === "cook";
                    root.querySelector(".beyond-repose-cooking-fields")?.toggleAttribute("hidden", !cooking);
                    root.querySelector("[data-cooking-note]")?.toggleAttribute("hidden", !cooking);
                };
                typeSelect?.addEventListener("change", updateVisibleFields);
                mealSelect?.addEventListener("change", updateVisibleFields);
                updateVisibleFields();
            }
        });
        if (!response) return;

        if (response.reposeType === "eating") {
            if (response.mealMethod === "ready") {
                await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.reposeSkillBonusPending, true);
                ui.notifications.info("Meal eaten. Your next Skill or Knowledge roll outside combat gets +1 die.");
                return;
            }
            const abilityPath = String(response.cookingAbility ?? "knowledges.Academics").split(".");
            const ability = this.actor.system.abilities?.[abilityPath[0]]?.[abilityPath[1]];
            const attributeKey = String(response.cookingAttribute ?? "intelligence");
            const attribute = this.actor.system.attributes?.mental?.[attributeKey];
            const difficulty = Number(response.cookingDifficulty);
            if (!ability || !attribute || !Number.isInteger(difficulty) || difficulty < 3 || difficulty > 10) {
                ui.notifications.warn("Choose a valid cooking Attribute, Ability, and difficulty.");
                return;
            }
            const abilityValue = Math.max(0, Math.trunc(Number(ability.value) || 0));
            const cookingAbilityKey = abilityPath.join(".");
            const cookingRollModifiers = getActorRollModifiers(this.actor, cookingAbilityKey, attributeKey);
            const result = await rollD10Pool({
                basePool:abilityValue,
                abilityValue,
                sheetBonus:Number(ability.bonus) || 0,
                difficulty,
                label:"Meal Preparation",
                actor:this.actor,
                maxPool:100,
                allowDifficultyEdit:true,
                baseLabel:"Ability",
                bonusLabel:"Ability Bonus",
                abilityKey:cookingAbilityKey,
                relevantPowers:cookingRollModifiers,
                attributeSelector:{
                    selected:attributeKey,
                    options:[{
                        value:attributeKey,
                        label:attributeKey === "intelligence" ? "Intelligence" : "Wisdom",
                        attributeValue:Math.max(0, Math.trunc(Number(attribute.value) || 0)),
                        sheetBonus:Number(ability.bonus) || 0
                    }]
                }
            });
            if (result?.successes > 0) {
                await this.actor.setFlag("Beyond", ACTOR_FLAG_KEYS.reposeSkillBonusPending, true);
                ui.notifications.info("Meal prepared. Your next Skill or Knowledge roll outside combat gets +1 die.");
            } else if (result) {
                ui.notifications.info("The meal was not prepared; the Eating benefit was not gained.");
            }
            return;
        }

        if (response.reposeType === "training") {
            const abilityKey = String(response.trainingAbility ?? "");
            if (!abilityOptions.some(option => option.value === abilityKey)) {
                ui.notifications.warn("Choose an Ability to train.");
                return;
            }
            const duration = 24 * 60 * 60;
            await this.actor.setFlag("Beyond", "reposeTraining", {
                abilityKey,
                expiresAt:(Number(game.time?.worldTime) || 0) + duration
            });
            ui.notifications.info("Training set: rolls with that Ability have −1 difficulty for one day.");
            return;
        }

        if (response.reposeType === "custom") {
            ui.notifications.info("Describe your proposed ongoing task to the DM.");
        }
    }

    async _saveCharacterCreationDraft(draft) {
        this._characterCreationDraft = normalizeCharacterCreationDraft(draft);
        await this.actor.setFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG, this._characterCreationDraft);
    }

    _refreshInterludeXpPreview(section = null) {
        const sections = section
            ? [section]
            : Array.from(this.element?.querySelectorAll("[data-interlude-stat-section]") ?? []);
        const available = Math.max(0, Math.trunc(Number(this.actor.system.details?.totalExperience) || 0));
        for (const entry of sections) {
            const select = entry.querySelector("[data-interlude-upgrade]");
            const costLabel = entry.querySelector("[data-interlude-xp-cost]");
            const button = entry.querySelector("[data-interlude-spend]");
            if (!select || !button) continue;
            const selected = select.selectedOptions?.[0];
            const cost = Math.max(0, Math.trunc(Number(selected?.dataset?.xpCost) || 0));
            if (costLabel) {
                costLabel.textContent = !selected
                    ? "Choose an improvement."
                    : cost > available
                        ? `Cost: ${cost} XP · ${available} XP available`
                        : `Cost: ${cost} XP · ${available - cost} XP remaining`;
            }
            button.disabled = !this.isEditable || !selected || cost < 1 || cost > available;
        }
    }

    async _onSpendInterludeXp(event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isEditable || this._interludeXpPending) return;

        const button = event.currentTarget;
        const section = button.closest("[data-interlude-stat-section]");
        const select = section?.querySelector("[data-interlude-upgrade]");
        const selectedValue = String(select?.value ?? "");
        if (!selectedValue) {
            ui.notifications.warn("Choose an improvement.");
            return;
        }

        const option = getInterludeAdvancementOptions(this.actor).find(entry => entry.value === selectedValue);
        if (!option || !Number.isInteger(option.current) || !Number.isInteger(option.next) || option.next !== option.current + 1) {
            ui.notifications.warn("That improvement is no longer available. Reopen the Interlude page and choose again.");
            return;
        }
        const cost = Math.max(0, Math.trunc(Number(option.cost) || 0));
        const currentXp = Math.max(0, Math.trunc(Number(this.actor.system.details?.totalExperience) || 0));
        if (cost < 1 || cost > currentXp) {
            ui.notifications.warn(`This improvement costs ${cost} XP, but only ${currentXp} XP is available.`);
            return;
        }

        const [kind, path] = selectedValue.split(":");
        const update = {};
        if (kind === "attribute") {
            update[`system.attributes.${path}.value`] = option.next;
        } else if (kind === "ability") {
            update[`system.abilities.${path}.value`] = option.next;
        } else if (kind === "determination") {
            update["system.determination.determination.max"] = option.next;
        } else if (kind === "background") {
            const backgroundName = path;
            if (backgroundName === "spirituality") {
                update["system.backgrounds.spirituality.value"] = option.next;
            } else if (option.next <= 5) {
                update[`system.backgrounds.${backgroundName}.value`] = option.next;
                update[`system.backgrounds.${backgroundName}.legendary`] = 0;
            } else {
                update[`system.backgrounds.${backgroundName}.value`] = 5;
                update[`system.backgrounds.${backgroundName}.legendary`] = option.next - 5;
            }
        }

        const label = `${option.group}: ${option.label.replace(/ \([^()]* XP\)$/, "")}`;
        const safeLabel = foundry.utils.escapeHTML(label);
        this._interludeXpPending = true;
        this._saveScrollPosition();
        try {
            const confirmed = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-progression-dialog"],
                window:{title:`Improve ${option.group}`},
                content:`<p>Spend <strong>${cost} XP</strong> on <strong>${safeLabel}</strong>?</p><p>XP available after purchase: <strong>${currentXp - cost}</strong>.</p>`,
                rejectClose:false,
                modal:true
            });
            if (!confirmed) return;

            const latestOption = getInterludeAdvancementOptions(this.actor).find(entry => entry.value === selectedValue);
            if (!latestOption || latestOption.current !== option.current || latestOption.cost !== cost) {
                ui.notifications.warn("That trait changed before this improvement could be purchased. Choose it again from the updated list.");
                return;
            }
            const latestXp = Math.max(0, Math.trunc(Number(this.actor.system.details?.totalExperience) || 0));
            if (latestXp < cost) {
                ui.notifications.warn("The character's XP changed before this improvement could be purchased.");
                return;
            }
            await this.actor.update({...update, "system.details.totalExperience":latestXp - cost});
            const history = Array.from(this.actor.getFlag("Beyond", INTERLUDE_XP_HISTORY_FLAG) ?? [])
                .filter(entry => entry && typeof entry === "object");
            history.push({label, cost, timestamp:Date.now()});
            await this.actor.setFlag("Beyond", INTERLUDE_XP_HISTORY_FLAG, history.slice(-50));
            ui.notifications.info(`${label} improved. ${cost} XP spent.`);
        } catch (error) {
            console.error("Beyond | Could not spend Interlude XP", error);
            ui.notifications.error("Could not apply this XP improvement.");
        } finally {
            this._interludeXpPending = false;
        }
    }

    async _openInterludePage() {
        if (!this.isEditable) {
            this._showPage("interlude");
            return false;
        }
        if (!getWorldSetting("characterCreationPrompt")) {
            this._showPage("interlude");
            return false;
        }
        const answered = this.actor.getFlag("Beyond", CHARACTER_CREATION_ANSWERED_FLAG) === true;
        let draft = this.actor.getFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG);
        if (!answered) {
            const accepted = await foundry.applications.api.DialogV2.confirm({
                classes:["beyond-character-creation-dialog"],
                window:{title:"Character Creation"},
                content:"<p>Do you wish to create a character from scratch?</p>",
                rejectClose:false,
                modal:true
            });
            await this.actor.setFlag("Beyond", CHARACTER_CREATION_ANSWERED_FLAG, true);
            if (!accepted) {
                this._showPage("interlude");
                return false;
            }
            draft = createCharacterCreationDraft();
        } else if (!draft) {
            this._showPage("interlude");
            return false;
        }
        draft = normalizeCharacterCreationDraft(draft);
        draft.active = true;
        this._characterCreationDraft = draft;
        await this.actor.setFlag("Beyond", CHARACTER_CREATION_DRAFT_FLAG, draft);
        await this.render();
        return true;
    }

    async _onCharacterCreationChange(event) {
        const field = event.target;
        const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
        if (field.matches("[data-creation-tier]")) {
            draft.tier = field.value;
            const starts = {Mundane:null, Low:9, Mid:7, High:4, TrueGod:0};
            draft.sequence = starts[draft.tier] ?? null;
            if (draft.tier === "Mundane") draft.pathway = null;
            if (draft.tier === "Mundane" && draft.page === 7) draft.page = 6;
        } else if (field.matches("[data-creation-archetype]")) {
            draft.archetype = field.value;
        } else if (field.matches("[data-creation-determination]")) {
            draft.determination = Math.max(1, Math.min(10, Math.trunc(Number(field.value) || 1)));
        } else if (field.matches("[data-creation-background]")) {
            draft.backgrounds[field.dataset.creationBackground] = Math.max(0, Math.min(5, Math.trunc(Number(field.value) || 0)));
        } else if (field.matches("[data-creation-importance]")) {
            const key = field.dataset.creationCategory;
            if (field.dataset.creationImportance === "attributes") draft.attributeImportance[key] = field.value;
            else draft.abilityImportance[key] = field.value;
        } else if (field.matches("[data-creation-attribute]")) {
            const [category, key] = field.dataset.creationAttribute.split(".");
            const hasSupernaturalGift = draft.advantages.some(entry => entry.polarity !== "disadvantage" && entry.name.trim().toLocaleLowerCase() === "supernatural gift");
            if (draft.attributeScores[category]) draft.attributeScores[category][key] = Math.max(1, Math.min(hasSupernaturalGift ? 6 : 5, Math.trunc(Number(field.value) || 1)));
        } else if (field.matches("[data-creation-ability]")) {
            const [category, key] = field.dataset.creationAbility.split(".");
            const maximum = Math.max(0, Math.min(5, Math.trunc(Number(field.dataset.creationAbilityMax) || 0)));
            if (draft.abilityScores[category]) draft.abilityScores[category][key] = Math.max(0, Math.min(maximum, Math.trunc(Number(field.value) || 0)));
        } else if (field.matches("[data-creation-sequence]")) {
            draft.sequence = Math.max(0, Math.min(9, Math.trunc(Number(field.value) || 0)));
        } else if (field.matches("[data-creation-pathway-attribute]")) {
            const key = field.dataset.creationPathwayAttribute;
            const maximum = Math.max(0, Math.min(10, Math.trunc(Number(field.max) || 0)));
            draft.pathwayAttributeScores[key] = Math.max(0, Math.min(maximum, Math.trunc(Number(field.value) || 0)));
        } else {
            return;
        }
        await this._saveCharacterCreationDraft(draft);
        await this.render();
    }

    async _onCharacterCreationClick(event) {
        const button = event.target?.closest?.("button");
        if (!button) return;
        if (button.matches("[data-creation-page]")) {
            event.preventDefault();
            const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
            draft.page = Math.max(1, Math.min(8, Math.trunc(Number(button.dataset.creationPage) || 1)));
            if (draft.tier === "Mundane" && draft.page === 7) draft.page = 8;
            await this._saveCharacterCreationDraft(draft);
            await this.render();
            return;
        }
        if (button.matches("[data-creation-remove-advantage]")) {
            event.preventDefault();
            const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
            draft.advantages.splice(Number(button.dataset.creationRemoveAdvantage), 1);
            await this._saveCharacterCreationDraft(draft);
            await this.render();
            return;
        }
        if (button.matches("[data-creation-clear-pathway]")) {
            event.preventDefault();
            const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
            draft.pathway = null;
            draft.sequence = null;
            await this._saveCharacterCreationDraft(draft);
            await this.render();
            return;
        }
        if (button.matches("[data-creation-exit]")) {
            event.preventDefault();
            const draft = normalizeCharacterCreationDraft(this._characterCreationDraft);
            draft.active = false;
            await this._saveCharacterCreationDraft(draft);
            this._activePage = "interlude";
            await this.render();
            return;
        }
        if (button.matches("[data-creation-create]")) {
            event.preventDefault();
            if (!this.isEditable || this._characterCreationSubmitting) return;
            this._characterCreationSubmitting = true;
            try {
                const result = await finishCharacterCreation(this.actor, this._characterCreationDraft);
                this._characterCreationDraft = null;
                this._activePage = "attributes";
                ui.notifications.info(`Character created at ${result.tier.label}${result.sequence === null ? "" : `, Sequence ${result.sequence}`}.`);
                await this.render();
            } catch (error) {
                console.error("Beyond | Could not finish character creation", error);
                ui.notifications.error(error.message || "Could not finish character creation.");
            } finally {
                this._characterCreationSubmitting = false;
            }
        }
    }

    _applyBeyonderPowerListFilters() {
        const browser = this.element.querySelector("[data-beyonder-power-browser]");
        if (!browser) return;

        const filters = this._beyonderPowerFilters ?? {};
        const nameQuery = String(filters.name ?? "").trim().toLocaleLowerCase();
        const descriptionQuery = String(filters.description ?? "").trim().toLocaleLowerCase();
        const tagQuery = String(filters.tag ?? "").trim().toLocaleLowerCase();
        const cards = [...browser.querySelectorAll("[data-beyonder-power-card]")];
        let visibleTotal = 0;

        for (const card of cards) {
            const matches =
                (!nameQuery || card.dataset.powerSearchName.toLocaleLowerCase().includes(nameQuery)) &&
                (!descriptionQuery || card.dataset.powerSearchDescription.toLocaleLowerCase().includes(descriptionQuery)) &&
                (!filters.sequence || card.dataset.powerSequence === String(filters.sequence)) &&
                (!filters.attribute || card.dataset.powerFilterAttributes.split(/\s+/).includes(String(filters.attribute))) &&
                (!filters.ability || card.dataset.powerFilterAbilities.split(/\s+/).includes(String(filters.ability))) &&
                (!tagQuery || [...card.querySelectorAll("[data-power-card-tag]")].some(tag => tag.textContent.trim().toLocaleLowerCase() === tagQuery));
            card.hidden = !matches;
            if (matches) visibleTotal += 1;
        }

        const hasFilters = Boolean(nameQuery || descriptionQuery || filters.sequence || filters.attribute || filters.ability || tagQuery);
        browser.querySelectorAll("[data-power-sequence-section]").forEach(section => {
            const sectionCards = [...section.querySelectorAll("[data-beyonder-power-card]")];
            const visibleCount = sectionCards.filter(card => !card.hidden).length;
            const count = section.querySelector("[data-power-sequence-count]");
            if (count) count.textContent = String(visibleCount);
            section.hidden = sectionCards.length ? visibleCount === 0 : hasFilters;
        });

        const noResults = browser.querySelector("[data-power-list-no-results]");
        if (noResults) noResults.hidden = visibleTotal > 0;
        browser.querySelectorAll("[data-power-tag-filter]").forEach(button => {
            const selected = String(button.dataset.powerTagFilter ?? "").toLocaleLowerCase() === tagQuery;
            button.classList.toggle("active", selected);
            button.setAttribute("aria-pressed", String(selected));
        });
    }

    _bindBeyonderPowerListFilters() {
        const browser = this.element.querySelector("[data-beyonder-power-browser]");
        if (!browser) return;
        this._beyonderPowerFilters ??= {name:"", description:"", sequence:"", attribute:"", ability:"", tag:""};

        const results = browser.querySelector(".beyonder-power-results");
        const tagList = browser.querySelector(".beyonder-power-tag-filter-list");
        if (results) {
            results.scrollTop = this._beyonderPowerResultsScrollTop ?? 0;
            results.addEventListener("scroll", () => {
                this._beyonderPowerResultsScrollTop = results.scrollTop;
            }, {passive:true});
        }
        if (tagList) {
            tagList.scrollTop = this._beyonderPowerTagsScrollTop ?? 0;
            tagList.addEventListener("scroll", () => {
                this._beyonderPowerTagsScrollTop = tagList.scrollTop;
            }, {passive:true});
        }

        browser.querySelectorAll("[data-power-list-filter]").forEach(field => {
            const key = field.dataset.powerListFilter;
            if (!Object.hasOwn(this._beyonderPowerFilters, key)) return;
            field.value = this._beyonderPowerFilters[key] ?? "";
            const eventName = field.tagName === "SELECT" ? "change" : "input";
            field.addEventListener(eventName, event => {
                this._beyonderPowerFilters[key] = event.currentTarget.value;
                this._applyBeyonderPowerListFilters();
            });
        });

        for (const key of ["sequence", "attribute", "ability"]) {
            const select = browser.querySelector(`[data-power-list-filter="${key}"]`);
            if (this._beyonderPowerFilters[key] &&
                ![...(select?.options ?? [])].some(option => option.value === this._beyonderPowerFilters[key])) {
                this._beyonderPowerFilters[key] = "";
            }
        }
        if (this._beyonderPowerFilters.tag && ![...browser.querySelectorAll("[data-power-tag-filter]")]
            .some(button => button.dataset.powerTagFilter.toLocaleLowerCase() === this._beyonderPowerFilters.tag.toLocaleLowerCase())) {
            this._beyonderPowerFilters.tag = "";
        }
        browser.querySelectorAll("[data-power-list-filter]").forEach(field => {
            field.value = this._beyonderPowerFilters[field.dataset.powerListFilter] ?? "";
        });

        browser.querySelectorAll("[data-power-tag-filter]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                const tag = String(event.currentTarget.dataset.powerTagFilter ?? "");
                this._beyonderPowerFilters.tag = tag && tag.toLocaleLowerCase() !== this._beyonderPowerFilters.tag.toLocaleLowerCase() ? tag : "";
                this._applyBeyonderPowerListFilters();
            });
        });
        this._applyBeyonderPowerListFilters();
    }

    _onRender(context, options) {
        super._onRender(context, options);
        if (!this._pendingFastActorUpdate) this._sheetContextStale = false;

        // Restore currently selected page after rerender.
        const activePage = this._activePage ??
            this.element.querySelector(".field-tab.active")?.dataset.page ??
            "attributes";

        this._activePage = activePage;

        this.element.querySelectorAll(".field-tab").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.page === activePage);
        });

        const sheetPages = [...this.element.querySelectorAll(".sheet-page")];
        sheetPages.forEach(section => {
            section.hidden = section.dataset.page !== activePage;
        });
        const interludeCatFooter = this.element.querySelector("[data-interlude-cat-footer]");
        if (interludeCatFooter) interludeCatFooter.hidden = activePage !== "interlude";

        preserveSheetViewState(this);
        if (!this._tiedItemSyncPending) {
            this._tiedItemSyncPending = syncConditionalTiedItems(this.actor)
                .catch(error => console.error("Beyond | Could not synchronize active Tied Items", error))
                .finally(() => { this._tiedItemSyncPending = null; });
        }
        this._bindBeyonderPowerListFilters();

        const characterCreation = this.element.querySelector("[data-character-creation]");
        if (characterCreation) {
            characterCreation.addEventListener("change", event => {
                void this._onCharacterCreationChange(event);
            });
            characterCreation.addEventListener("click", event => {
                void this._onCharacterCreationClick(event);
            });
            return;
        }

        this.element.querySelector("[data-character-journal-select]")?.addEventListener("change", event => {
            void this._onCharacterJournalSelectionChange(event);
        });
        if (activePage === "journal") requestAnimationFrame(() => void this._openCharacterJournal());
        else if (this._characterJournalChild) void this._closeCharacterJournal();

        this.element.querySelectorAll("[data-sheet-action]").forEach(button => {
            button.addEventListener("click", event => void this._onSheetAction(event));
        });

        this.element.querySelectorAll("[data-wallet-action]").forEach(button => {
            button.addEventListener("click", event => void this._onWalletAction(event));
        });
        this.element.querySelector("[data-open-wallet-ledger]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._openWalletLedger();
        });

        this.element.querySelectorAll("[data-add-inventory-item]").forEach(button => {
            button.addEventListener("click", event => void this._onAddInventoryItem(event));
        });
        this.element.querySelector("[data-add-sealed-artifact]")?.addEventListener("click", event => {
            void this._onAddSealedArtifact(event);
        });
        this.element.querySelectorAll("[data-edit-inventory-item]").forEach(button => {
            button.addEventListener("click", event => void this._onEditInventoryItem(event));
        });
        this.element.querySelectorAll("[data-toggle-inventory-carried]").forEach(button => {
            button.addEventListener("click", event => void this._onToggleInventoryCarried(event));
        });
        this.element.querySelectorAll("[data-toggle-sealed-artifact-carried]").forEach(button => {
            button.addEventListener("click", event => void this._onToggleSealedArtifactCarried(event));
        });
        this.element.querySelectorAll("[data-toggle-sealed-artifact-protocol]").forEach(button => {
            button.addEventListener("click", event => void this._onToggleSealedArtifactProtocol(event));
        });
        this.element.querySelectorAll("[data-artifact-contamination-dot]").forEach(button => {
            button.addEventListener("click", event => void this._onArtifactContaminationDot(event));
        });
        this.element.querySelectorAll("[data-use-sealed-artifact-effect]").forEach(button => {
            button.addEventListener("click", event => void this._onUseSealedArtifactEffect(event));
        });
        this.element.querySelectorAll("[data-remove-inventory-item]").forEach(button => {
            button.addEventListener("click", event => void this._onRemoveInventoryItem(event));
        });
        this.element.querySelectorAll("[data-toggle-inventory-equipped]").forEach(button => {
            button.addEventListener("click", event => void this._onToggleInventoryEquipped(event));
        });
        this.element.querySelectorAll("[data-use-load-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onUseLoadWeapon(event));
        });
        this.element.querySelectorAll("[data-reload-load-weapon]").forEach(button => {
            button.addEventListener("click", event => void this._onReloadLoadWeapon(event));
        });
        this.element.querySelector("[data-inventory-social-suitability]")?.addEventListener("change", event => {
            void this._onSocialSuitabilityChange(event);
        });
        this.element.querySelectorAll("[data-crafting-setup]").forEach(field => {
            field.addEventListener("change", event => void this._onCraftingSetupChange(event));
        });
        ["regular", "mystical"].forEach(category => this._updateCraftingCustomFields(category));
        this.element.querySelectorAll("[data-crafting-template]").forEach(select => {
            select.addEventListener("change", event => {
                this._updateCraftingCustomFields(event.currentTarget.dataset.craftingTemplate);
                void this._onCraftingTemplateChange(event);
            });
        });
        this.element.querySelectorAll("[data-crafting-custom]").forEach(field => {
            field.addEventListener("change", event => void this._onCraftingCustomChange(event));
        });
        this.element.querySelectorAll("[data-crafting-start]").forEach(button => {
            button.addEventListener("click", event => void this._onStartCrafting(event));
        });
        this.element.querySelector("[data-crafting-roll]")?.addEventListener("click", event => {
            void this._onCraftingRoll(event);
        });
        this.element.querySelector("[data-crafting-cancel]")?.addEventListener("click", event => {
            void this._onCancelCrafting(event);
        });

        this.element.querySelectorAll("[data-new-resource-dot]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onNewResourceDotClick(event);
            });
        });
        this.element.querySelectorAll("[data-new-resource-plus]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                void this._onNewResourceDotClick(event);
            });
        });
        this.element.querySelectorAll("[data-new-resource-current]").forEach(input => {
            input.addEventListener("change", event => void this._onNewResourceCurrentChange(event));
        });
        this.element.querySelectorAll("[data-power-toggle-state]").forEach(input => {
            input.closest(".actor-power-toggle-control")?.addEventListener("click", event => event.stopPropagation());
            input.addEventListener("change", event => void this._onPowerToggleStateChange(event));
        });

        this.element.querySelectorAll("[data-spirituality-background-draw]").forEach(spiritualityDrawButton => {
            spiritualityDrawButton.addEventListener("click", event => {
                void this._onSpiritualityBackgroundDraw(event);
            });
            spiritualityDrawButton.addEventListener("contextmenu", event => {
                void this._onResetSpiritualityBackgroundDraw(event);
            });
        });

        this.element.querySelector("[data-advantageous-sequences-toggle]")?.addEventListener("change", event => {
            void this._onAdvantageousSequenceSettingChange(event);
        });
        this.element.querySelector("[data-advantageous-sequences-average]")?.addEventListener("change", event => {
            void this._onAdvantageousSequenceSettingChange(event);
        });
        this.element.querySelectorAll("[data-combat-status-toggle]").forEach(checkbox => {
            checkbox.addEventListener("change", event => void this._onCombatTurnStatusToggle(event));
        });
        this.element.querySelector("[data-spiritual-combat-toggle]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            this._saveScrollPosition();
            await this.actor.update({"system.combatRules.spiritualCombat":event.currentTarget.checked});
        });
        this.element.querySelectorAll("[data-social-combat-toggle]").forEach(checkbox => {
            checkbox.addEventListener("change", async event => {
                if (!this.isEditable) return;
                this._saveScrollPosition();
                await this.actor.update({[`system.socialCombat.${event.currentTarget.dataset.socialCombatToggle}`]:event.currentTarget.checked});
            });
        });
        this.element.querySelectorAll("[data-social-background-toggle]").forEach(checkbox => {
            checkbox.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const key = event.currentTarget.dataset.socialBackgroundToggle;
                if (!["contacts", "influence", "resources", "beyonderOrganization"].includes(key)) return;
                this._saveScrollPosition();
                await this.actor.update({[`system.socialCombat.backgroundModifiers.${key}`]:event.currentTarget.checked});
            });
        });
        this.element.querySelectorAll("[data-social-combat-bar-action]").forEach(button => {
            button.addEventListener("click", async event => {
                if (!this.isEditable) return;
                const action = event.currentTarget.dataset.socialCombatBarAction;
                this._saveScrollPosition();
                if (action === "end") {
                    await this.actor.update({"system.socialCombat.active":false, "system.socialCombat.mainActionUsed":false, "system.socialCombat.reactionUsed":false});
                    return;
                }
                if (action === "advance") {
                    await this.actor.update({
                        "system.socialCombat.round":Math.max(1, Math.trunc(Number(this.actor.system.socialCombat?.round) || 1) + 1),
                        "system.socialCombat.mainActionUsed":false,
                        "system.socialCombat.reactionUsed":false
                    });
                }
            });
        });
        this.element.querySelectorAll("[data-combat-position]").forEach(select => {
            select.addEventListener("change", event => void this._onCombatPositionChange(event));
        });
        this.element.querySelector("[data-use-combat-maneuver]")?.addEventListener("click", event => {
            void this._onCombatManeuverUse(event);
        });

        this.element.querySelector("[data-mythical-form-toggle]")?.addEventListener("click", event => {
            void this._onMythicalFormToggle(event);
        });
        this.element.querySelector("[data-mythical-form-witness]")?.addEventListener("click", event => {
            void this._onMythicalFormWitness(event);
        });
        this.element.querySelector("[data-will-of-creator-roll]")?.addEventListener("click", event => {
            void this._onWillOfCreatorRoll(event);
        });
        this.element.querySelectorAll("[data-mythical-form-round]").forEach(button => {
            button.addEventListener("click", event => void this._onMythicalFormRound(event));
        });
        this.element.querySelector("[data-clear-mythical-form-strain]")?.addEventListener("click", event => {
            void this._onClearMythicalFormStrain(event);
        });

        this.element.querySelectorAll("[data-open-page]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                const page = event.currentTarget.dataset.openPage;
                if (page === "interlude" && await this._openInterludePage()) return;
                if (this._sheetContextStale && page !== this._activePage) {
                    this._saveScrollPosition();
                    await this._pendingFastActorUpdate?.catch(() => {});
                    this._activePage = page;
                    try {
                        await this.render();
                    } catch (error) {
                        console.error("Beyond | Could not refresh the sheet after a quick edit", error);
                        ui.notifications.error("Could not refresh the character sheet.");
                    }
                    return;
                }
                this._saveScrollPosition();
                this._showPage(page);
            });
        });

        const interludeCat = this.element.querySelector("[data-play-interlude-meow]");
        const playInterludeMeow = event => {
            event.preventDefault();
            try {
                this._interludeMeowAudio ??= new Audio("systems/Beyond/assets/Other/Meow.mp3");
                this._interludeMeowAudio.currentTime = 0;
                void this._interludeMeowAudio.play().catch(error => {
                    console.warn("Beyond | Could not play the Interlude cat audio", error);
                });
            } catch (error) {
                console.warn("Beyond | Could not play the Interlude cat audio", error);
            }
        };
        interludeCat?.addEventListener("click", playInterludeMeow);
        interludeCat?.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                interludeCat.click();
            }
        });

        this.element.querySelectorAll("[data-progression-field]").forEach(field => {
            if (field.dataset.progressionField === "digestion") {
                field.addEventListener("input", event => {
                    const digestion = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(event.currentTarget.value) || 0)));
                    const digestionTarget = getDigestionTarget(this.actor);
                    const section = event.currentTarget.closest(".progression-digestion-field");
                    const image = section?.querySelector("[data-digestion-image]");
                    const value = section?.querySelector("[data-digestion-value]");
                    if (image) {
                        image.src = getDigestionImagePath(digestion, digestionTarget);
                        image.alt = "Digestion: " + digestion + " out of " + digestionTarget;
                    }
                    if (value) value.textContent = digestion + " / " + digestionTarget;
                    event.currentTarget.style.setProperty("--digestion-fill", (digestionTarget ? Math.min(100, digestion / digestionTarget * 100) : 0) + "%");
                });
            }
            field.addEventListener("change", event => this._onProgressionFieldChange(event));
        });

        this.element.querySelectorAll("[data-progression-adjust]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                void this._onProgressionAdjust(event);
            });
        });

        this.element.querySelector("[data-digestion-lock-toggle]")?.addEventListener("click", event => {
            void this._onDigestionMaxLockToggle(event);
        });

        this.element.querySelector("[data-apply-rupture]")?.addEventListener("click", event => {
            void this._onApplyRupture(event);
        });

        this.element.querySelector("[data-imminent-rupture-roll]")?.addEventListener("click", event => {
            void this._onImminentRuptureRoll(event);
        });

        this.element.querySelector("[data-control-session-cost]")?.addEventListener("click", event => {
            void this._onControlSessionCost(event);
        });

        this.element.querySelector("[data-load-overload-exhaustion]")?.addEventListener("click", event => {
            void this._onLoadOverloadExhaustion(event);
        });

        this.element.querySelector("[data-apply-collapse]")?.addEventListener("click", event => {
            void this._onApplyCollapse(event);
        });

        this.element.querySelector("[data-advance-pathway]")?.addEventListener("click", event => {
            void this._onAdvancePathway(event);
        });

        this.element.querySelectorAll("[data-remove-pathway]").forEach(button => {
            button.addEventListener("click", event => {
                void this._onRemovePathway(event);
            });
        });

        this.element.querySelector("[data-sequence-roll]")?.addEventListener("click", event => {
            void this._onSequenceRoll(event);
        });

        this.element.querySelectorAll("[data-convergence-roll]").forEach(button => {
            button.addEventListener("click", event => void this._onConvergenceRoll(event));
        });
        this.element.querySelectorAll("[data-interlude-stat-section]").forEach(section => {
            section.querySelector("[data-interlude-upgrade]")?.addEventListener("change", () => this._refreshInterludeXpPreview(section));
            section.querySelector("[data-interlude-spend]")?.addEventListener("click", event => {
                void this._onSpendInterludeXp(event);
            });
        });
        this._refreshInterludeXpPreview();
        this.element.querySelectorAll("[data-convergence-loose]").forEach(input => {
            input.addEventListener("change", event => void this._onConvergenceLooseChange(event));
        });
        this.element.querySelectorAll("[data-convergence-loose-adjust]").forEach(button => {
            button.addEventListener("click", event => void this._onConvergenceLooseAdjust(event));
        });
        this.element.querySelectorAll("[data-convergence-toggle]").forEach(input => {
            input.addEventListener("change", event => void this._onConvergenceToggleChange(event));
        });
        this.element.querySelectorAll("[data-divination-setting]").forEach(field => {
            field.addEventListener("change", event => void this._onDivinationSettingChange(event));
        });
        this.element.querySelector("[data-divination-roll]")?.addEventListener("click", event => {
            void this._onDivinationRoll(event);
        });
        this.element.querySelector("[data-open-divination-history]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._openDivinationHistory();
        });
        this.element.querySelector("[data-divination-close-result]")?.addEventListener("click", event => {
            void this._onCloseDivinationResult(event);
        });
        this.element.querySelectorAll("[data-ritual-setting]").forEach(field => {
            field.addEventListener("change", event => void this._onRitualSettingChange(event));
        });
        this.element.querySelector("[data-open-ritual-history]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._openRitualHistory();
        });
        this.element.querySelectorAll("[data-ritual-step]").forEach(button => {
            button.addEventListener("click", event => void this._onRitualStep(event));
        });
        this.element.querySelector("[data-ritual-leave-open]")?.addEventListener("click", event => {
            void this._onLeaveRitualOpen(event);
        });
        this.element.querySelectorAll("[data-ritual-missing-components]").forEach(input => {
            input.addEventListener("change", event => void this._onRitualMissingComponentsChange(event));
        });
        this.element.querySelector("[data-ritual-suspend]")?.addEventListener("click", event => {
            void this._onSuspendRitual(event);
        });
        this.element.querySelector("[data-ritual-cancel]")?.addEventListener("click", event => {
            void this._onCancelRitual(event);
        });
        this.element.querySelector("[data-ritual-resume]")?.addEventListener("click", event => {
            void this._onResumeRitual(event);
        });

        this.element.querySelectorAll("[data-social-field]").forEach(field => {
            field.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const input = event.currentTarget;
                const key = String(input.dataset.socialField ?? "");
                if (!key) return;
                const value = input.type === "number" ? Math.trunc(Number(input.value) || 0) : String(input.value ?? "");
                const update = {[`system.socialCombat.${key}`]:value};
                if (key === "maneuver" && value) {
                    const selectedManeuver = SOCIAL_MANEUVER_OPTIONS.find(option => option.key === value);
                    if (selectedManeuver) {
                        const currentVector = this.actor.system.socialCombat?.attackVector;
                        update["system.socialCombat.attackVector"] = selectedManeuver.key === "press" && currentVector === "argument"
                            ? "argument"
                            : selectedManeuver.vector;
                    }
                }
                this._saveScrollPosition();
                await this.actor.update(update);
            });
        });

        this.element.querySelectorAll("[data-social-strain]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                if (!this.isEditable) return;
                const maximum = getComposureTrack(this.actor).maximum;
                const clicked = Math.max(0, Math.min(maximum, Math.trunc(Number(event.currentTarget.dataset.socialStrain) || 0)));
                const current = getComposureTrack(this.actor).strain;
                const strain = clicked <= current ? Math.max(0, clicked - 1) : clicked;
                this._saveScrollPosition();
                await this.actor.update({"system.socialCombat.strain":strain});
            });
        });

        this.element.querySelector("[data-social-initiative-roll]")?.addEventListener("click", async event => {
            event.preventDefault();
            if (!this.isEditable || this._socialRollPending) return;
            this._saveScrollPosition();
            this._socialRollPending = true;
            try { await rollSocialInitiative(this.actor); }
            catch (error) {
                console.error("Beyond | Could not roll Social Initiative", error);
                ui.notifications.error("Could not finish the Social Initiative roll.");
            } finally { this._socialRollPending = false; }
        });

        this.element.querySelector("[data-social-determination-recovery]")?.addEventListener("click", async event => {
            event.preventDefault();
            if (!this.isEditable) return;
            const determination = this.actor.system.determination?.determination ?? {};
            const track = getComposureTrack(this.actor);
            if (track.strain < 1 || Number(determination.temp) < 1) return;
            this._saveScrollPosition();
            await this.actor.update({
                "system.determination.determination.temp":Math.max(0, Math.trunc(Number(determination.temp) || 0) - 1),
                "system.socialCombat.strain":Math.max(0, track.strain - 1)
            });
        });

        this.element.querySelectorAll("[data-social-action]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                if (!this.isEditable || this._socialRollPending) return;
                const root = event.currentTarget.closest("[data-social-controls]") ?? this.element.querySelector("[data-social-controls]");
                const vectorKey = root?.querySelector('[data-social-field="attackVector"]')?.value ?? this.actor.system.socialCombat?.attackVector ?? "coercion";
                const maneuverKey = event.currentTarget.dataset.socialAction === "maneuver"
                    ? (root?.querySelector('[data-social-field="maneuver"]')?.value ?? this.actor.system.socialCombat?.maneuver ?? "")
                    : "";
                this._saveScrollPosition();
                this._socialRollPending = true;
                try { await runSocialAttack(this.actor, {vectorKey, maneuverKey}); }
                catch (error) {
                    console.error("Beyond | Could not resolve Social Attack", error);
                    ui.notifications.error("Could not finish the Social Attack.");
                } finally { this._socialRollPending = false; }
            });
        });

        this.element.querySelector("[data-clear-digestion-overflow]")?.addEventListener("contextmenu", event => {
            void this._onClearDigestionOverflow(event);
        });

        if (this._anchorClickHandler) this.element.removeEventListener("click", this._anchorClickHandler, true);
        this._anchorClickHandler = event => {
            const addButton = event.target?.closest?.("[data-anchor-add]");
            const removeButton = event.target?.closest?.("[data-anchor-remove]");
            if (!addButton && !removeButton) return;
            event.preventDefault();
            event.stopPropagation();
            if (addButton) void this._onAnchorAdd(event);
            else void this._onAnchorRemove(event, removeButton);
        };
        this.element.addEventListener("click", this._anchorClickHandler, true);

        if (this._anchorChangeHandler) this.element.removeEventListener("change", this._anchorChangeHandler, true);
        this._anchorChangeHandler = event => {
            if (!event.target?.matches?.("[data-anchor-field]")) return;
            void this._onAnchorFieldChange(event);
        };
        this.element.addEventListener("change", this._anchorChangeHandler, true);

        if (this._controlRungClickHandler) {
            this.element.removeEventListener("click", this._controlRungClickHandler, true);
        }
        this._controlRungClickHandler = event => {
            const button = event.target?.closest?.("[data-control-rung]");
            if (!button || !this.element.contains(button)) return;
            event.preventDefault();
            event.stopPropagation();
            void this._onControlRungClick(event, button);
        };
        this.element.addEventListener("click", this._controlRungClickHandler, true);

        this.element.querySelector("[data-stability-roll]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._onStabilityRoll();
        });

        this.element.querySelector("[data-cogitation-roll]")?.addEventListener("click", event => {
            void this._onCogitationRoll(event);
        });
        this.element.querySelector("[data-mental-damage-cogitation]")?.addEventListener("click", event => {
            void this._onMentalDamageCogitationRecovery(event);
        });

        this.element.querySelector("[data-determination-roll]")?.addEventListener("click", event => {
            void this._onDeterminationRoll(event);
        });

        this.element.querySelector("[data-loss-control-roll]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._onLossOfControlRoll();
        });

        this.element.querySelector("[data-open-stability-history]")?.addEventListener("click", event => {
            event.preventDefault();
            void this._openStabilityHistory();
        });


        /* ============================================
           ATTRIBUTE, ABILITY AND BACKGROUND DOTS
        ============================================ */

        this.element.querySelectorAll(
            ".attribute-dot input, .ability-dot input, .background-dot input"
        ).forEach(input => {
            input.addEventListener("click", async event => {
                event.stopPropagation();

                const path = event.currentTarget.dataset.path;

                if (path.startsWith("system.attributes.") && this.actor.system.attributes.locked) return;
                if (path.startsWith("system.abilities.") && this.actor.system.abilities.locked) return;
                if (path.startsWith("system.backgrounds.") && this.actor.system.backgrounds.locked) return;

                this._saveScrollPosition();
                const nextValue = Number(event.currentTarget.value);
                const backgroundMatch = path.match(/^system\.backgrounds\.([^.]+)\.(value|legendary)$/);
                let update = {[path]:nextValue};
                let displayValue = nextValue;
                if (backgroundMatch) {
                    const [, backgroundName, track] = backgroundMatch;
                    if (backgroundName === "spirituality") {
                        if (track === "value") displayValue = nextValue;
                    } else {
                        const rating = Math.max(0, Math.min(10, nextValue));
                        update = {
                            [`system.backgrounds.${backgroundName}.value`]:Math.min(5, rating),
                            [`system.backgrounds.${backgroundName}.legendary`]:Math.max(0, rating - 5)
                        };
                        displayValue = rating;
                    }
                }
                this._updateDotLine(path, displayValue);
                try {
                    // Background values feed other prepared sheet content (notably Spirituality
                    // recovery), so render the refreshed context as soon as the edit is saved.
                    await this.actor.update(update);
                    const confirmedDisplayValue = backgroundMatch
                        ? getBackgroundDotFillRating(this.actor, backgroundMatch[1])
                        : nextValue;
                    this._updateDotLine(path, confirmedDisplayValue);
                } catch (error) {
                    const currentValue = backgroundMatch
                        ? getBackgroundDotFillRating(this.actor, backgroundMatch[1])
                        : Number(foundry.utils.getProperty(this.actor, path)) || 0;
                    this._updateDotLine(path, currentValue);
                    console.error("Beyond | Could not update trait dots", error);
                    ui.notifications.error("Could not save this trait value.");
                }
            });
        });


        /* ============================================
           RIGHT-CLICK ABILITY DOT TO RESET
        ============================================ */

        this.element.querySelectorAll(".ability-dot").forEach(dot => {
            dot.addEventListener("contextmenu", async event => {
                event.preventDefault();
                event.stopPropagation();

                if (this.actor.system.abilities.locked) return;

                this._saveScrollPosition();

                const input = dot.querySelector("input");
                const path = input.dataset.path;
                this._updateDotLine(path, 0);
                try {
                    await this._updateActorWithoutSheetRender({[path]:0});
                    this._updateDotLine(path, 0);
                } catch (error) {
                    this._updateDotLine(path, Number(foundry.utils.getProperty(this.actor, path)) || 0);
                    console.error("Beyond | Could not reset Ability dots", error);
                    ui.notifications.error("Could not reset this Ability.");
                }
            });
        });


        /* ============================================
           RIGHT-CLICK BACKGROUND DOT TO RESET
        ============================================ */

        this.element.querySelectorAll(".background-dot").forEach(dot => {
            dot.addEventListener("contextmenu", async event => {
                event.preventDefault();
                event.stopPropagation();

                if (this.actor.system.backgrounds.locked) return;

                this._saveScrollPosition();

                const input = dot.querySelector("input");
                const path = input.dataset.path;
                const backgroundMatch = path.match(/^system\.backgrounds\.([^.]+)\.(value|legendary)$/);
                const update = backgroundMatch
                    ? backgroundMatch[1] === "spirituality"
                        ? {[path]:0}
                        : {
                            [`system.backgrounds.${backgroundMatch[1]}.value`]:0,
                            [`system.backgrounds.${backgroundMatch[1]}.legendary`]:0
                        }
                    : {[path]:0};
                const optimisticValue = 0;
                this._updateDotLine(path, optimisticValue);
                try {
                    await this.actor.update(update);
                    this._updateDotLine(path, backgroundMatch
                        ? getBackgroundDotFillRating(this.actor, backgroundMatch[1])
                        : 0);
                } catch (error) {
                    this._updateDotLine(path, backgroundMatch
                        ? getBackgroundDotFillRating(this.actor, backgroundMatch[1])
                        : Number(foundry.utils.getProperty(this.actor, path)) || 0);
                    console.error("Beyond | Could not reset Background dots", error);
                    ui.notifications.error("Could not reset this Background.");
                }
            });
        });


        /* ============================================
           ATTRIBUTE AND ABILITY BONUS BUTTONS
        ============================================ */

        this.element.querySelectorAll(
            ".attribute-bonus-button, .ability-bonus-button"
        ).forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                this._saveScrollPosition();

                const control = event.currentTarget.closest(
                    ".attribute-bonus-control, .ability-bonus-control"
                );

                const input = control.querySelector("input");
                const path = input.name;

                const currentValue = Number(
                    foundry.utils.getProperty(
                        this.actor.system,
                        path.replace(/^system\./, "")
                    )
                ) || 0;

                const change = Number(event.currentTarget.dataset.delta);

                await this.actor.update({
                    [path]: currentValue + change
                });
            });
        });


        /* ============================================
           IMPORTANCE SELECTIONS
        ============================================ */

        this.element.querySelectorAll(".category-importance input").forEach(input => {
            input.addEventListener("change", async event => {
                event.preventDefault();
                event.stopPropagation();

                const path = event.currentTarget.name;

                if (path.startsWith("system.attributes.") && this.actor.system.attributes.locked) return;
                if (path.startsWith("system.abilities.") && this.actor.system.abilities.locked) return;

                this._saveScrollPosition();

                await this.actor.update({
                    [path]: event.currentTarget.value
                });
            });
        });


        /* ============================================
           SECTION LOCKS
        ============================================ */

        this.element.querySelectorAll("[data-lock]").forEach(input => {
            input.addEventListener("change", async event => {
                const section = event.currentTarget.dataset.lock;
                const locked = event.currentTarget.checked;

                this._saveScrollPosition();

                await this.actor.update({
                    [`system.${section}.locked`]: locked
                });
            });
        });


        /* ============================================
           RESET ALL BONUSES IN A SECTION
        ============================================ */

        this.element.querySelectorAll("[data-reset-bonuses]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                const section = event.currentTarget.dataset.resetBonuses;
                const update = {};

                for (const [category, entries] of Object.entries(this.actor.system[section])) {
                    if (category === "locked") continue;

                    for (const [name, entry] of Object.entries(entries)) {
                        if (name === "importance" || !entry || typeof entry !== "object") continue;
                        if (!("bonus" in entry)) continue;

                        update[`system.${section}.${category}.${name}.bonus`] = 0;
                    }
                }

                await this.actor.update(update);
            });
        });


        /* ============================================
           NAVIGATION TABS
        ============================================ */

        this.element.querySelectorAll(".field-tab").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();

                const page = event.currentTarget.dataset.page;
                this._saveScrollPosition();
                this._showPage(page);
            });
        });


        /* ============================================
           CHANGE ACTOR PORTRAIT
        ============================================ */

        const portrait = this.element.querySelector('[data-action="edit-portrait"]');

        portrait?.addEventListener("click", event => {
            event.preventDefault();

            new FilePicker({
                type: "image",
                current: this.actor.img,
                callback: async path => {
                    await this.actor.update({img: path});
                }
            }).render(true);
        });


        /* ============================================
           INTEGRITY DAMAGE CONTROLS
        ============================================ */

        const changeIntegrityDamage = (direction, targetIndex, targetIsMythic = false) => withIntegrityUpdateLock(this.actor, async () => {
            const integrity = this.actor.system.health.integrity;
            const damage = this.actor.system.health.damage;
            const form = getMythicalCreatureForm(this.actor);
            const mythicMaximum = form ? getMythicalFormIntegrity(this.actor)?.maximum ?? 0 : 0;
            const mythicDamage = form?.mythicIntegrity ?? {};
            const mythicBashing = Math.max(0, Math.trunc(Number(mythicDamage.bashing) || 0));
            const mythicLethal = Math.max(0, Math.trunc(Number(mythicDamage.lethal) || 0));
            const mythicAggravated = Math.max(0, Math.trunc(Number(mythicDamage.aggravated) || 0));
            const normalBashing = Math.max(0, Math.trunc(Number(damage.bashing) || 0));
            const normalLethal = Math.max(0, Math.trunc(Number(damage.lethal) || 0));
            const normalAggravated = Math.max(0, Math.trunc(Number(damage.aggravated) || 0));
            const buildTrack = (maximum, bashing, lethal, aggravated) => Array.from({length:maximum}, (_, i) =>
                i < aggravated ? "aggravated" :
                i < aggravated + lethal ? "lethal" :
                i < aggravated + lethal + bashing ? "bashing" : "empty"
            );
            const boxes = [
                ...buildTrack(mythicMaximum, mythicBashing, mythicLethal, mythicAggravated),
                ...buildTrack(integrity.max, normalBashing, normalLethal, normalAggravated)
            ];
            const absoluteTargetIndex = targetIndex + (targetIsMythic ? 0 : mythicMaximum);
            if (!Number.isInteger(absoluteTargetIndex) || absoluteTargetIndex < 0 || absoluteTargetIndex >= boxes.length) return;

            let changedIndex = -1;

            if (direction > 0) {
                const prefix = boxes.slice(0, absoluteTargetIndex + 1);

                changedIndex = prefix.findIndex(type => type === "empty");
                if (changedIndex === -1) changedIndex = prefix.findIndex(type => type === "bashing");
                if (changedIndex === -1) changedIndex = prefix.findIndex(type => type === "lethal");

                if (changedIndex !== -1) {
                    boxes[changedIndex] = {
                        empty: "bashing",
                        bashing: "lethal",
                        lethal: "aggravated"
                    }[boxes[changedIndex]];
                }
            } else {
                for (let i = absoluteTargetIndex; i >= 0; i--) {
                    if (boxes[i] !== "empty") {
                        changedIndex = i;
                        break;
                    }
                }

                if (changedIndex !== -1) {
                    boxes[changedIndex] = {
                        aggravated: "lethal",
                        lethal: "bashing",
                        bashing: "empty"
                    }[boxes[changedIndex]];
                }
            }

            if (changedIndex === -1) return;

            const mythicBoxes = boxes.slice(0, mythicMaximum);
            const normalBoxes = boxes.slice(mythicMaximum);
            const countsFor = track => ({
                bashing:track.filter(type => type === "bashing").length,
                lethal:track.filter(type => type === "lethal").length,
                aggravated:track.filter(type => type === "aggravated").length
            });
            const mythicCounts = countsFor(mythicBoxes);
            const normalCounts = countsFor(normalBoxes);

            this._saveScrollPosition();
            if (form) {
                await this.actor.setFlag("Beyond", MYTHICAL_CREATURE_FORM_FLAG, {
                    ...form,
                    mythicIntegrity:mythicCounts
                });
                const savedForm = getMythicalCreatureForm(this.actor);
                const savedMythic = savedForm?.mythicIntegrity ?? {};
                if (["bashing", "lethal", "aggravated"].some(type => Number(savedMythic[type] ?? 0) !== mythicCounts[type])) {
                    throw new Error("Mythic Integrity did not save after the box change.");
                }
            }
            const normalUpdate = {
                "system.health.damage.bashing":normalCounts.bashing,
                "system.health.damage.lethal":normalCounts.lethal,
                "system.health.damage.aggravated":normalCounts.aggravated
            };
            await this.actor.update(normalUpdate);
            const savedDamage = this.actor.system.health.damage;
            const normalIntegritySaved = ["bashing", "lethal", "aggravated"]
                .every(type => Number(savedDamage[type] ?? 0) === normalCounts[type]);
            if (!normalIntegritySaved) {
                await this.actor.update(normalUpdate);
                const retryDamage = this.actor.system.health.damage;
                if (["bashing", "lethal", "aggravated"].some(type => Number(retryDamage[type] ?? 0) !== normalCounts[type])) {
                    throw new Error("Integrity damage did not save after the box change.");
                }
            }
        }).catch(error => {
            console.error("Beyond | Could not save Integrity box change", error);
            ui.notifications.error("Could not save the Integrity change. Please try again.");
        });

        this.element.querySelectorAll(".mythical-integrity-boxes > .mythical-integrity-box").forEach(box => {
            box.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                const index = Number(event.currentTarget.dataset.mythicIntegrityIndex);
                if (Number.isInteger(index)) await changeIntegrityDamage(1, index, true);
            });
            box.addEventListener("contextmenu", async event => {
                event.preventDefault();
                event.stopPropagation();
                const index = Number(event.currentTarget.dataset.mythicIntegrityIndex);
                if (Number.isInteger(index)) await changeIntegrityDamage(-1, index, true);
            });
        });

        this.element.querySelectorAll(".integrity-boxes > .integrity-box").forEach(box => {
            box.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                const index = Number(event.currentTarget.dataset.index);
                if (Number.isInteger(index)) await changeIntegrityDamage(1, index);
            });

            box.addEventListener("contextmenu", async event => {
                event.preventDefault();
                event.stopPropagation();

                const index = Number(event.currentTarget.dataset.index);
                if (Number.isInteger(index)) await changeIntegrityDamage(-1, index);
            });
        });

        this.element.querySelectorAll("[data-integrity-adjust]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                if (!this.isEditable) return;
                const controlType = event.currentTarget.dataset.integrityAdjust;
                const delta = Number(event.currentTarget.dataset.integrityDelta);
                if (!Object.hasOwn(this._integrityAdjustmentAmounts ?? {}, controlType) || ![-1, 1].includes(delta)) return;

                const amounts = this._integrityAdjustmentAmounts;
                amounts[controlType] = Math.max(-100, Math.min(100, amounts[controlType] + delta));
                const control = event.currentTarget.closest(".integrity-adjustment-control");
                const amountOutput = control?.querySelector("[data-integrity-adjustment-amount]");
                const applyButton = control?.querySelector("[data-integrity-adjustment-apply]");
                const amount = amounts[controlType];
                if (amountOutput) amountOutput.textContent = String(amount);
                if (applyButton) {
                    applyButton.textContent = amount > 0 ? "Deal" : amount < 0 ? "Heal" : "Set Amount";
                    applyButton.disabled = amount === 0;
                }
            });
        });

        this.element.querySelectorAll("[data-integrity-adjustment-apply]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                if (!this.isEditable) return;
                const damageType = event.currentTarget.dataset.integrityAdjustmentApply;
                const amount = Math.trunc(Number(this._integrityAdjustmentAmounts?.[damageType]) || 0);
                const typeLabels = {bashing:"Bashing", lethal:"Lethal", aggravated:"Aggravated"};
                if (!Object.hasOwn(typeLabels, damageType) || amount === 0) return;

                try {
                    this._saveScrollPosition();
                    let summary;
                    let actionLabel;
                    if (amount > 0) {
                        actionLabel = "Deal";
                        summary = await applyDamage(this.actor, amount, damageType, "Integrity adjustment", {manualAction:true});
                        if (summary === null) return;
                    } else {
                        actionLabel = "Heal";
                        const healing = await applyIntegrityHealing(this.actor, {
                            bashing:damageType === "bashing" ? -amount : 0,
                            lethal:damageType === "lethal" ? -amount : 0,
                            aggravated:damageType === "aggravated" ? -amount : 0
                        });
                        if (healing.error) throw healing.error;
                        const healed = healing.healedByType?.[damageType] ?? 0;
                        summary = healed > 0
                            ? `Healed ${healed} ${typeLabels[damageType]} Integrity${healing.mythicHealed ? ` (${healing.mythicHealed} Mythic Integrity first)` : ""}.`
                            : `There was no ${typeLabels[damageType]} Integrity damage to heal.`;
                    }

                    await ChatMessage.create({
                        speaker:ChatMessage.getSpeaker({actor:this.actor}),
                        content:`<div class="inventory-combat-summary"><h3>${actionLabel} ${typeLabels[damageType]} Integrity</h3><ul><li>${foundry.utils.escapeHTML(summary).replace(/\r?\n/g, "<br>")}</li></ul></div>`
                    });
                } catch (error) {
                    console.error("Beyond | Could not apply Integrity adjustment", error);
                    ui.notifications.error("Could not apply the Integrity adjustment.");
                }
            });
        });

        this.element.querySelector("[data-suppress-wound-pain]")?.addEventListener("click", event => {
            void this._onWoundPainSuppression(event);
        });

        this.element.querySelector("[data-suppress-wound-pain]")?.addEventListener("contextmenu", event => {
            void this._onClearWoundPainSuppression(event);
        });

        this.element.querySelector("[data-stay-conscious-roll]")?.addEventListener("click", event => {
            void this._onStayConsciousRoll(event);
        });

        this.element.querySelectorAll("[data-condition-field]").forEach(input => {
            input.addEventListener("change", async event => {
                if (!this.isEditable) return;
                const path = event.currentTarget.dataset.conditionField;
                const update = {[path]:event.currentTarget.checked};
                if (path === "system.conditions.social.captivated") {
                    if (event.currentTarget.checked) {
                        const targets = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
                        if (targets.length !== 1) {
                            event.currentTarget.checked = false;
                            ui.notifications.warn("Target exactly one token first to set who caused Captivated.");
                            return;
                        }
                        update["system.socialCombat.captivatedBy"] = targets[0].uuid;
                    } else {
                        update["system.socialCombat.captivatedBy"] = "";
                    }
                }
                if (!event.currentTarget.checked && path === "system.conditions.lastingEffects.burning") {
                    update["system.conditions.lastingEffects.burningMystical"] = false;
                }
                if (!event.currentTarget.checked && path === "system.conditions.lastingEffects.sick") {
                    update["system.conditions.lastingEffects.sickMystical"] = false;
                }
                this._saveScrollPosition();
                await this.actor.update(update);
                if (event.currentTarget.checked) await postConditionReminder(this.actor, path.replace(/^system\.conditions\./, ""));
            });
        });

        this.element.querySelector("[data-exhaustion-toggle]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const currentLevel = Math.max(0, Math.min(3, Math.trunc(Number(this.actor.system.conditions?.physical?.exhausted) || 0)));
            const nextLevel = event.currentTarget.checked ? Math.max(1, currentLevel) : 0;
            this._saveScrollPosition();
            await this.actor.update({"system.conditions.physical.exhausted":nextLevel});
            if (nextLevel > currentLevel) await postConditionReminder(this.actor, "physical.exhausted");
        });

        this.element.querySelectorAll("[data-exhaustion-level]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                if (!this.isEditable) return;
                const selectedLevel = Math.max(1, Math.min(3, Math.trunc(Number(event.currentTarget.dataset.exhaustionLevel) || 1)));
                const currentLevel = Math.max(0, Math.min(3, Math.trunc(Number(this.actor.system.conditions?.physical?.exhausted) || 0)));
                const nextLevel = selectedLevel === currentLevel ? selectedLevel - 1 : selectedLevel;
                this._saveScrollPosition();
                await this.actor.update({"system.conditions.physical.exhausted":nextLevel});
                if (nextLevel > currentLevel) await postConditionReminder(this.actor, "physical.exhausted");
            });
        });

        this.element.querySelector("[data-bleeding-toggle]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const currentLevel = Math.max(0, Math.min(4, Math.trunc(Number(this.actor.system.conditions?.lastingEffects?.bleedingLevel) || 0)));
            const nextLevel = event.currentTarget.checked ? Math.max(1, currentLevel) : 0;
            this._saveScrollPosition();
            await this.actor.update({"system.conditions.lastingEffects.bleedingLevel":nextLevel});
            if (nextLevel > currentLevel) await postConditionReminder(this.actor, "lastingEffects.bleeding");
        });

        this.element.querySelectorAll("[data-bleeding-level]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                if (!this.isEditable) return;
                const selectedLevel = Math.max(1, Math.min(4, Math.trunc(Number(event.currentTarget.dataset.bleedingLevel) || 1)));
                const currentLevel = Math.max(0, Math.min(4, Math.trunc(Number(this.actor.system.conditions?.lastingEffects?.bleedingLevel) || 0)));
                const nextLevel = selectedLevel === currentLevel ? selectedLevel - 1 : selectedLevel;
                this._saveScrollPosition();
                await this.actor.update({"system.conditions.lastingEffects.bleedingLevel":nextLevel});
                if (nextLevel > currentLevel) await postConditionReminder(this.actor, "lastingEffects.bleeding");
            });
        });


        /* ============================================
           SPIRITUALITY CONTROLS
        ============================================ */

        this.element.querySelectorAll(".spirituality-box").forEach(box => {
            box.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                if (!this.isEditable) return;

                const clickedValue = Number(event.currentTarget.dataset.value);
                const spirituality = this.actor.system.pathway?.spirituality;

                const max = getSpiritualityMaximum(this.actor);
                const locked = getMythicalFormLockedSpirituality(this.actor);
                const availableMax = Math.max(0, max - locked);

                const currentValue = Math.min(
                    availableMax,
                    Math.max(0, Math.trunc(Number(spirituality?.value) || 0))
                );

                if (
                    availableMax === 0 ||
                    !Number.isInteger(clickedValue) ||
                    clickedValue < 1 ||
                    clickedValue > availableMax
                ) return;

                const newValue = clickedValue;
                if (newValue === currentValue) return;

                this._saveScrollPosition();

                await this.actor.update({
                    "system.pathway.spirituality.value": newValue
                });
            });

            box.addEventListener("contextmenu", async event => {
                if (!this.isEditable || event.currentTarget.dataset.locked !== "true") return;
                event.preventDefault();
                event.stopPropagation();
                this._saveScrollPosition();
                try {
                    const removed = await reduceMythicalFormLockedSpirituality(this.actor, 1);
                    if (removed) ui.notifications.info("One locked Spirituality point was removed.");
                } catch (error) {
                    console.error("Beyond | Could not remove locked Spirituality", error);
                    ui.notifications.error("Could not remove the locked Spirituality point.");
                }
            });
        });

        this.element.querySelector("[data-spirituality-lowered-maximum]")?.addEventListener("change", async event => {
            if (!this.isEditable) return;
            const baseMaximum = Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.max) || 0));
            const loweredMaximum = Math.max(0, Math.min(baseMaximum, Math.trunc(Number(event.currentTarget.value) || 0)));
            const current = Math.max(0, Math.trunc(Number(this.actor.system.pathway?.spirituality?.value) || 0));
            this._saveScrollPosition();
            await this.actor.update({
                "system.pathway.spirituality.loweredMaximum":loweredMaximum,
                "system.pathway.spirituality.value":Math.min(current, baseMaximum - loweredMaximum)
            });
        });

        this.element.querySelectorAll("[data-mental-damage]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                if (!this.isEditable) return;
                const selected = Math.max(1, Math.min(6, Number(event.currentTarget.dataset.mentalDamage) || 1));
                const current = Math.max(0, Math.min(6, Math.trunc(Number(this.actor.system.determination?.mentalDamage) || 0)));
                const aggravated = Math.min(current, Math.max(0, Math.trunc(Number(this.actor.system.determination?.mentalDamageAggravated) || 0)));
                const next = selected === current ? selected - 1 : selected;
                this._saveScrollPosition();
                await this.actor.update({
                    "system.determination.mentalDamage":next,
                    "system.determination.mentalDamageAggravated":Math.min(aggravated, next)
                });
            });
        });
        this.element.querySelectorAll("[data-mental-buffer-adjust]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                if (!this.isEditable) return;
                const delta = Number(event.currentTarget.dataset.mentalBufferAdjust);
                if (![-1, 1].includes(delta)) return;
                const maximum = getMentalDamageBufferMaximum(this.actor);
                const current = Math.min(maximum, Math.max(0,
                    Math.trunc(Number(this.actor.system.determination?.mentalDamageBufferDamage) || 0)));
                const next = Math.max(0, Math.min(maximum, current + delta));
                if (next === current) return;
                this._saveScrollPosition();
                await this.actor.update({"system.determination.mentalDamageBufferDamage":next});
            });
        });


        /* ============================================
           DETERMINATION CONTROLS
        ============================================ */

        this.element.querySelectorAll(".determination-box").forEach(box => {
            box.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                if (!this.isEditable) return;

                const track = event.currentTarget.dataset.track;
                const clickedValue = Number(event.currentTarget.dataset.value);
                const determination = this.actor.system.determination?.determination;
                const locked = this.actor.system.determination?.locked ?? true;

                const max = Math.min(
                    10,
                    Math.max(0, Math.trunc(Number(determination?.max) || 0))
                );

                const temp = Math.min(
                    getAvailableDeterminationMaximum(this.actor, max),
                    Math.max(0, Math.trunc(Number(determination?.temp) || 0))
                );

                if (
                    !Number.isInteger(clickedValue) ||
                    clickedValue < 1 ||
                    clickedValue > 10
                ) return;

                this._saveScrollPosition();

                if (track === "max") {
                    // Maximum can only be changed while its section is unlocked.
                    if (locked) return;

                    const newMax = clickedValue;
                    const newTemp = Math.min(
                        Math.max(0, Math.trunc(Number(determination?.temp) || 0)),
                        newMax
                    );

                    await this.actor.update({
                        "system.determination.determination.max": newMax,
                        "system.determination.determination.temp": newTemp
                    });

                } else if (track === "temp") {
                    // Temporary cannot exceed the stability-adjusted maximum.
                    if (clickedValue > getAvailableDeterminationMaximum(this.actor, max)) return;

                    await this.actor.update({
                        "system.determination.determination.temp": clickedValue
                    });
                }
            });

            // Right-click resets the selected track.
            box.addEventListener("contextmenu", async event => {
                event.preventDefault();
                event.stopPropagation();

                if (!this.isEditable) return;

                const track = event.currentTarget.dataset.track;
                const locked = this.actor.system.determination?.locked ?? true;

                this._saveScrollPosition();

                if (track === "max") {
                    if (event.currentTarget.classList.contains("penalized")) {
                        const stability = getStabilityValue(this.actor);
                        if (stability <= 0) return;
                        await this.actor.update({
                            "system.determination.stability.value":stability - 1,
                            ...(stability >= 7 ? {"system.determination.stability.collapseApplied":false} : {})
                        });
                        return;
                    }
                    if (locked) return;

                    await this.actor.update({
                        "system.determination.determination.max": 0,
                        "system.determination.determination.temp": 0
                    });

                } else if (track === "temp") {
                    await this.actor.update({
                        "system.determination.determination.temp": 0
                    });
                }
            });
        });


        /* ============================================
           OPEN OWNED BEYONDER POWERS
        ============================================ */

        this.element.querySelectorAll("[data-open-beyonder-power]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                const power = this.actor.items.get(event.currentTarget.dataset.openBeyonderPower);
                power?.sheet?.render(true);
            });
        });

        this.element.querySelectorAll("[data-show-beyonder-power]").forEach(button => {
            button.addEventListener("click", event => {
                void this._onShowBeyonderPower(event);
            });
        });

        this.element.querySelectorAll("[data-roll-premade-power]").forEach(button => {
            button.addEventListener("click", event => {
                void this._onRollPremadePower(event);
            });
        });

        this.element.querySelectorAll("[data-effect-maker-field]").forEach(field => {
            field.addEventListener("input", event => this._onEffectMakerFieldChange(event));
            field.addEventListener("change", event => this._onEffectMakerFieldChange(event));
        });
        this.element.querySelectorAll("[data-effect-maker-adjust]").forEach(button => {
            button.addEventListener("click", event => this._onEffectMakerAdjust(event));
        });
        this.element.querySelector("[data-effect-maker-roll]")?.addEventListener("click", event => {
            void this._onEffectMakerSequenceRoll(event);
        });
        this.element.querySelector("[data-effect-maker-cast]")?.addEventListener("click", event => {
            void this._onEffectMakerCast(event);
        });
        this.element.querySelector("[data-effect-maker-load-preset]")?.addEventListener("click", event => {
            void this._onEffectMakerLoadPreset(event);
        });
        this.element.querySelectorAll("[data-effect-maker-end]").forEach(button => {
            button.addEventListener("click", event => void this._onEffectMakerEnd(event));
        });

        this.element.querySelectorAll("[data-use-beyonder-power]").forEach(button => {
            button.addEventListener("click", event => {
                void this._onUseBeyonderPower(event);
            });
        });

        this.element.querySelectorAll("[data-remove-beyonder-power]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();

                const powerId = event.currentTarget.dataset.removeBeyonderPower;
                const power = this.actor.items.get(powerId);
                if (!power) return;

                try {
                    const grantSourceUuid = power.flags?.Beyond?.pathwayPowerGrant?.sourceUuid;
                    const removedSourceUuids = new Set(
                        await this.actor.getFlag("Beyond", "removedBeyonderPowerSources") ?? []
                    );
                    const removedPowerKeys = new Set(
                        await this.actor.getFlag("Beyond", "removedBeyonderPowerKeys") ?? []
                    );

                    if (grantSourceUuid) removedSourceUuids.add(grantSourceUuid);
                    else removedPowerKeys.add([
                        String(power.system.pathwayName ?? "").trim().toLocaleLowerCase(),
                        Number(power.system.sequence),
                        String(power.name ?? "").trim().toLocaleLowerCase()
                    ].join("|"));

                    await this.actor.setFlag("Beyond", "removedBeyonderPowerSources", [...removedSourceUuids]);
                    await this.actor.setFlag("Beyond", "removedBeyonderPowerKeys", [...removedPowerKeys]);
                    await this.actor.deleteEmbeddedDocuments("Item", [power.id]);
                    ui.notifications.info(`${power.name} removed from ${this.actor.name}.`);
                } catch (error) {
                    console.error("Beyond | Could not remove Beyonder Power", error);
                    ui.notifications.error("Could not remove this Beyonder Power.");
                }
            });
        });

        this.element.querySelectorAll("[data-open-advantage]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                this.actor.items.get(event.currentTarget.dataset.openAdvantage)?.sheet?.render(true);
            });
        });

        this.element.querySelectorAll("[data-remove-advantage]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                const item = this.actor.items.get(event.currentTarget.dataset.removeAdvantage);
                if (!item || item.type !== "Advantage" || !this.isEditable) return;

                this._saveScrollPosition();
                try {
                    await this.actor.deleteEmbeddedDocuments("Item", [item.id]);
                    ui.notifications.info(`${item.name} removed from ${this.actor.name}.`);
                } catch (error) {
                    console.error("Beyond | Could not remove Advantage / Disadvantage", error);
                    ui.notifications.error("Could not remove this item from the character.");
                }
            });
        });

        this.element.querySelectorAll("[data-open-transgression]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                this.actor.items.get(event.currentTarget.dataset.openTransgression)?.sheet?.render(true);
            });
        });

        this.element.querySelectorAll("[data-remove-transgression]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                const item = this.actor.items.get(event.currentTarget.dataset.removeTransgression);
                if (!item || item.type !== "Transgression" || !this.isEditable) return;

                this._saveScrollPosition();
                try {
                    await this.actor.deleteEmbeddedDocuments("Item", [item.id]);
                    ui.notifications.info(`${item.name} removed from Transgression Marks.`);
                } catch (error) {
                    console.error("Beyond | Could not remove Transgression", error);
                    ui.notifications.error("Could not remove this Transgression mark.");
                }
            });
        });

        this.element.querySelectorAll("[data-open-derangement]").forEach(button => {
            button.addEventListener("click", event => {
                event.preventDefault();
                event.stopPropagation();
                this.actor.items.get(event.currentTarget.dataset.openDerangement)?.sheet?.render(true);
            });
        });

        this.element.querySelectorAll("[data-remove-derangement]").forEach(button => {
            button.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                const item = this.actor.items.get(event.currentTarget.dataset.removeDerangement);
                if (!item || item.type !== "Derangement" || !this.isEditable) return;

                this._saveScrollPosition();
                try {
                    await this.actor.deleteEmbeddedDocuments("Item", [item.id]);
                    ui.notifications.info(`${item.name} removed from Derangements.`);
                } catch (error) {
                    console.error("Beyond | Could not remove Derangement", error);
                    ui.notifications.error("Could not remove this Derangement.");
                }
            });
        });


        /* ============================================
           ATTRIBUTE AND ABILITY ROLLS
        ============================================ */

        this.element.querySelectorAll(
            ".attribute-name[data-roll-type], .ability-name[data-roll-type]"
        ).forEach(element => {
            element.addEventListener("click", async event => {
                event.preventDefault();
                event.stopPropagation();
                await this._pendingFastActorUpdate?.catch(() => {});

                const type = event.currentTarget.dataset.rollType;
                const category = event.currentTarget.dataset.category;
                const name = event.currentTarget.dataset.name;

                const record = type === "attribute"
                    ? this.actor.system.attributes?.[category]?.[name]
                    : this.actor.system.abilities?.[category]?.[name];

                if (!record) {
                    console.warn(`Beyond | Could not find ${type}: ${category}.${name}`);
                    return;
                }

                let basePool = 0;
                let sheetBonus = 0;
                let attributeSelector = null;
                let attributeKey = null;
                let abilityValue = null;
                let relevantPowers = [];
                let untrained = false;
                let baseLabel = "Base Pool";
                let bonusLabel = "Sheet Bonus";
                let label = "";

                if (type === "attribute") {
                    const conditionPenalty = category === "physical"
                        ? getIntegrityPenalty(this.actor)
                        : 0;

                    attributeKey = name;
                    basePool = Number(record.value) || 0;
                    sheetBonus = (Number(record.bonus) || 0) + conditionPenalty;
                    baseLabel = "Attribute";
                    bonusLabel = "Attribute Bonus";
                    label = `${name.charAt(0).toUpperCase() + name.slice(1)} Roll`;

                    const currentSequence = this.actor.system.pathway?.sequence?.number;
                    relevantPowers = this.actor.items
                        .filter(power => power.type === "BeyonderPower")
                        .map(power => ({
                            id:power.id,
                            name:power.name,
                            sourceCategory:"power",
                            abilityModifier:0,
                            attributeModifiers:getBeyonderPowerAttributeModifiers(power.system, currentSequence),
                            integrityRecovery:getEffectiveBeyonderPowerVersion(power.system, currentSequence).integrityRecovery,
                            versionSequence:getEffectivePowerSequence(power.system, currentSequence)
                        }))
                        .filter(power => power.attributeModifiers.some(attribute => attribute.key === attributeKey && (attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice)));
                    relevantPowers.push(...getApplicableAdvantageRollModifiers(this.actor.items, {attributeKey}));

                } else {
                    abilityValue = Number(record.value) || 0;
                    const abilityBonus = Number(record.bonus) || 0;
                    const abilityLabel = name.charAt(0).toUpperCase() + name.slice(1);
                    untrained = abilityValue === 0;

                    const abilityKey = `${category}.${name}`;
                    const currentSequence = this.actor.system.pathway?.sequence?.number;
                    relevantPowers = this.actor.items
                        .filter(power => power.type === "BeyonderPower")
                        .map(power => {
                            const effectiveVersion = getEffectiveBeyonderPowerVersion(power.system, currentSequence);
                            const abilitySetting = getBeyonderPowerAbilityModifiers(power.system, currentSequence)
                                .find(ability => ability.key === abilityKey);
                            const attributeModifiers = getBeyonderPowerAttributeModifiers(power.system, currentSequence);
                            return {
                                id:power.id,
                                name:power.name,
                                sourceCategory:"power",
                                abilityModifier:abilitySetting?.modifier ?? 0,
                                abilityDifficultyReduction:abilitySetting?.difficultyReduction ?? 0,
                                abilityAutomaticSuccesses:abilitySetting?.automaticSuccesses ?? 0,
                                abilityActiveByDefault:abilitySetting?.activeByDefault === true,
                                abilityDescription:abilitySetting?.description ?? "",
                                abilityCategoryChange:effectiveVersion.abilityCategoryChanges?.find(change => change.abilityKey === abilityKey) ?? null,
                                attributeModifiers,
                                integrityRecovery:effectiveVersion.integrityRecovery,
                                versionSequence:getEffectivePowerSequence(power.system, currentSequence)
                            };
                        })
                        .filter(power => power.abilityModifier !== 0 || power.abilityDifficultyReduction !== 0 || power.abilityAutomaticSuccesses !== 0 || power.abilityCategoryChange || power.attributeModifiers.some(attribute => attribute.modifier !== 0 || attribute.difficultyReduction !== 0 || attribute.automaticSuccesses !== 0 || attribute.doubleDice));
                    relevantPowers.push(...getApplicableAdvantageRollModifiers(this.actor.items, {abilityKey}));

                    // Attribute score is a separate pool component.
                    // Attribute bonus is deliberately NOT included.
                    attributeSelector = {
                        selected: "strength",
                        options: ABILITY_ATTRIBUTE_OPTIONS.map(attribute => {
                            const attributeRecord = this.actor.system.attributes?.[
                                attribute.category
                            ]?.[attribute.key];

                            const attributeValue = Number(attributeRecord?.value) || 0;

                            const conditionPenalty = attribute.category === "physical"
                                ? getIntegrityPenalty(this.actor)
                                : 0;

                            return {
                                value: attribute.key,
                                label: attribute.label,
                                attributeValue,
                                sheetBonus: abilityBonus + conditionPenalty
                            };
                        })
                    };

                    const initialAttribute = attributeSelector.options.find(
                        option => option.value === attributeSelector.selected
                    );

                    basePool = abilityValue;
                    sheetBonus = initialAttribute.sheetBonus;
                    baseLabel = "Base Pool";
                    bonusLabel = "Ability Bonus";
                    label = `${abilityLabel} Roll`;
                }

                this._saveScrollPosition();

                await rollD10Pool({
                    basePool,
                    sheetBonus,
                    situational: 0,
                    difficulty: 6,
                    label,
                    actor: this.actor,
                    maxPool: 100,
                    allowDifficultyEdit: true,
                    baseLabel,
                    bonusLabel,
                    attributeSelector,
                    attributeKey,
                    abilityValue,
                    abilityKey:type === "ability" ? `${category}.${name}` : null,
                    untrained,
                    relevantPowers,
                    allowExtendedRoll:true
                });
            });
        });

        this.element.querySelectorAll("[data-favorite-beyonder-power]").forEach(button => {
        button.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();

            const powerId = event.currentTarget.dataset.favoriteBeyonderPower;
            if (!powerId || !this.isEditable) return;

            const favorites = new Set(
                this.actor.getFlag("Beyond", "favoriteBeyonderPowers") ?? []
            );

            if (favorites.has(powerId)) favorites.delete(powerId);
            else favorites.add(powerId);

            try {
                this._saveScrollPosition();
                await this.actor.setFlag(
                    "Beyond",
                    "favoriteBeyonderPowers",
                    [...favorites]
                );
            } catch (error) {
                console.error("Beyond | Could not update Beyonder Power favorite", error);
                ui.notifications.error("Could not update this power's favorite status.");
            }
        });
        });
    }
}
