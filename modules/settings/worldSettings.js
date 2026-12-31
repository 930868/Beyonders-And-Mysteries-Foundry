const SYSTEM_ID = "Beyond";

/** World-wide campaign settings. Defaults preserve the current recommended rules. */
export const WORLD_SETTING_DEFINITIONS = Object.freeze({
    advantageousSequences: {
        name:"Rules · Advantageous Sequences available",
        hint:"Allows the Advantageous Sequence checkbox in roll dialogs. The checkbox remains off by default on each roll.",
        type:Boolean,
        default:true
    },
    advantageousSequenceAverageFallback: {
        name:"Rules · Use average enemy Sequence as fallback",
        hint:"When a roll has no specific opposing Actor, use the average enemy Sequence entered on the character sheet.",
        type:Boolean,
        default:true
    },
    automaticDamage: {
        name:"Combat · Apply direct damage automatically",
        hint:"When off, weapon, effect, and other direct damage is reported for manual entry instead of changing the target's tracks.",
        type:Boolean,
        default:true
    },
    automaticLastingDamage: {
        name:"Combat · Apply lasting damage at round end",
        hint:"When on, Bleeding, Burning, and Poisoned damage is applied at the end of each combat round. Off keeps the current chat-card reminder workflow.",
        type:Boolean,
        default:false
    },
    conditionRollPenalties: {
        name:"Combat · Apply condition penalties to rolls",
        hint:"Applies penalties and automatic failures caused by conditions and load when a roll is made.",
        type:Boolean,
        default:true
    },
    conditionReminders: {
        name:"Combat · Send condition reminders to the GM",
        hint:"Whispers the condition's 'How to end' text to the GM when a condition is applied during combat.",
        type:Boolean,
        default:true
    },
    socialCombatTracker: {
        name:"Social Combat · Enable turn tracking",
        hint:"Enables the social combat turn bar and tracks its per-turn actions after Social Initiative is rolled.",
        type:Boolean,
        default:true
    },
    characterCreationPrompt: {
        name:"Character Creation · Show Interlude creation prompt",
        hint:"Offers the character creation wizard the first time an owner opens Interlude for an unanswered character.",
        type:Boolean,
        default:true
    },
    digestionAdvanceThreshold: {
        name:"Advancement · Digestion required to advance",
        hint:"Minimum Digestion needed to advance a Sequence. The book default is 60.",
        type:Number,
        default:60,
        range:{min:0, max:10000, step:1}
    },
    lowDigestionTransgression: {
        name:"Advancement · Add Transgressions below full Digestion",
        hint:"Adds one Transgression for each full 10 points below 100 Digestion when advancing.",
        type:Boolean,
        default:true
    },
    autoGrantPathwayPowers: {
        name:"Advancement · Auto-grant eligible Pathway Powers",
        hint:"Automatically grants eligible Pathway Powers when a Pathway is assigned or a character advances.",
        type:Boolean,
        default:true
    },
    removeHigherSequencePowers: {
        name:"Advancement · Remove ineligible auto-granted Powers",
        hint:"Removes auto-granted Pathway Powers when a Sequence change makes them ineligible. Manually owned Powers are kept.",
        type:Boolean,
        default:true
    },
    xpOwnerEditing: {
        name:"Advancement · Let character owners edit XP",
        hint:"XP is still awarded manually. When off, only a GM can change the XP total; owners can still spend XP through Interlude if permitted by ownership.",
        type:Boolean,
        default:true
    },
    mythicalFormSceneReminders: {
        name:"Mythical Form · Send scene-end reminders",
        hint:"Posts the scene-end Transgression and Loss of Control difficulty reminder while a character remains in Mythical Creature Form.",
        type:Boolean,
        default:true
    },
    convergenceOncePerInterlude: {
        name:"Mysticism · Limit Convergence to once per Interlude",
        hint:"When enabled, a character can make one Convergence roll per Interlude.",
        type:Boolean,
        default:true
    },
    convergenceRitualWindowDays: {
        name:"Mysticism · Ritual bonus window for Convergence (days)",
        hint:"How long a qualifying completed ritual adds its Convergence bonus. Set to 0 to disable the time limit.",
        type:Number,
        default:7,
        range:{min:0, max:3650, step:1}
    },
    antiDivination: {
        name:"Mysticism · Allow GM anti-divination adjustments",
        hint:"Gives the GM a private prompt to increase Divination difficulty or force failure.",
        type:Boolean,
        default:true
    },
    revealAntiDivination: {
        name:"Mysticism · Reveal anti-divination adjustment to players",
        hint:"When enabled, the Divination result card states the GM's hidden adjustment. Off keeps it secret as recommended.",
        type:Boolean,
        default:false
    },
    narrativeReminders: {
        name:"Narrator Tools · Show narrative consequence reminders",
        hint:"Shows ritual, Mythical Form, and Sealed Artifact reminders for rules whose outcomes remain decided by the Narrator. This does not resolve narrative consequences automatically.",
        type:Boolean,
        default:true
    },
    newSceneTokenVision: {
        name:"Scenes · Enable Token Vision on new scenes",
        hint:"Sets Token Vision for newly created scenes. Existing scenes are unchanged.",
        type:Boolean,
        default:false
    },
    newSceneGridUnits: {
        name:"Scenes · Grid units for new scenes",
        hint:"Sets the grid unit label on newly created scenes. Existing scenes are unchanged.",
        type:String,
        default:"M",
        choices:{M:"Metres", ft:"Feet", yd:"Yards", km:"Kilometres"}
    },
    newSceneGridDistance: {
        name:"Scenes · Grid distance for new scenes",
        hint:"World distance represented by one grid square on newly created scenes. Existing scenes are unchanged.",
        type:Number,
        default:1.5,
        range:{min:0.01, max:100000, step:0.01}
    },
    compactChatCards: {
        name:"Presentation · Use compact Beyond chat cards",
        hint:"Uses the compact layout for Beyond roll, damage, and reminder cards.",
        type:Boolean,
        default:true
    },
    activeRollModifierDetails: {
        name:"Presentation · Show only active modifiers on roll cards",
        hint:"Keeps roll-card modifier breakdowns focused on modifiers selected for that roll.",
        type:Boolean,
        default:true
    },
    preserveSheetViewState: {
        name:"Presentation · Preserve sheet scroll and fold state after edits",
        hint:"Restores scroll position and expanded or folded sections after a sheet edit.",
        type:Boolean,
        default:true
    }
});

export function registerWorldSettings() {
    for (const [key, definition] of Object.entries(WORLD_SETTING_DEFINITIONS)) {
        game.settings.register(SYSTEM_ID, key, {
            name:definition.name,
            hint:definition.hint,
            scope:"world",
            config:true,
            type:definition.type,
            default:definition.default,
            ...(definition.choices ? {choices:definition.choices} : {}),
            ...(definition.range ? {range:definition.range} : {})
        });
    }
}

export function getWorldSetting(key) {
    const definition = WORLD_SETTING_DEFINITIONS[key];
    if (!definition) return undefined;
    try {
        return game.settings.get(SYSTEM_ID, key);
    } catch {
        return definition.default;
    }
}
