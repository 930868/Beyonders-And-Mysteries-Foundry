export const RITUAL_MAGIC_FLAG = "ritualMagic";
export const RITUAL_OPEN_STABILITY_PENALTY_FLAG = "ritualOpenStabilityPenalty";

export const RITUAL_TARGET_OPTIONS = Object.freeze([
    {value:"orthodox", label:"Orthodox deity", requirements:"Align the date and hour with the domain and purpose; use the proper sanctified metal and honorific name.", failure:"The prayer is heard and refused. The practitioner loses access to rituals addressed to that deity for one week of fiction."},
    {value:"hidden", label:"Hidden being or entity of the Astral World", requirements:"Draw the symbol without error and make an offering related to the entity's domain.", failure:"The entity answers and sets a price of its own; the Narrator declares it."},
    {value:"demon", label:"Demon or Outer Deity", requirements:"A sacrifice and an intact Spirituality Wall are mandatory.", failure:"The wrong thing arrives: gain 1 Transgression and make an immediate Stability roll."},
    {value:"self", label:"The practitioner themself", requirements:"Describe yourself in three to five lines as a Spirit World creature, without claiming an Authority you do not have.", failure:"The ritual closes in on the caster, who suffers the intended effect at the intensity achieved."}
]);

export const RITUAL_HONORIFIC_OPTIONS = Object.freeze([
    {value:"1", label:"One name or symbol", dice:0, stabilityAtEnd:false},
    {value:"2", label:"Two Names (+2 Incantation dice; target learns who called)", dice:2, stabilityAtEnd:false},
    {value:"3", label:"Three names (+4 Incantation dice; Stability roll at end)", dice:4, stabilityAtEnd:true}
]);

export const RITUAL_SACRIFICE_OPTIONS = Object.freeze([
    {value:"none", label:"No sacrifice", automaticSuccesses:0, transgressions:0, stability:0},
    {value:"valuable", label:"Valuable object, blood, or a year of memory (+1 success)", automaticSuccesses:1, transgressions:0, stability:0},
    {value:"animal", label:"Animal (+1 success)", automaticSuccesses:1, transgressions:0, stability:0},
    {value:"human", label:"Living ordinary human (+1 success, +1 Transgression, +1 Stability)", automaticSuccesses:1, transgressions:1, stability:1},
    {value:"characteristic", label:"Beyonder characteristic bearer (+3 successes, +1 Transgression, +1 Stability)", automaticSuccesses:3, transgressions:1, stability:1},
    {value:"demigod", label:"Demigod, Sequence 4 or above (+5 successes, +1 Transgression, +1 Stability)", automaticSuccesses:5, transgressions:1, stability:1},
    {value:"souls", label:"Souls, 100 at a time (up to your Sequence Points)", automaticSuccesses:0, transgressions:0, stability:0, perHundred:true}
]);

export const RITUAL_STEPS = Object.freeze([
    {key:"requirements", label:"Requirements", poolLabel:"Intelligence + Enigmas / Wisdom + Occult", description:"Gather components, extracts, oils, powders, and the correct altar metal. Each missing component imposes -1 die on all following steps.", rollLabel:"Requirements", options:[
        {attribute:"intelligence", ability:"knowledges.Enigmas"},
        {attribute:"wisdom", ability:"knowledges.Occult"}
    ]},
    {key:"altar", label:"Altar", poolLabel:"Wisdom + Mysticism / Occult", description:"Prepare a spiritually clean environment and light the candles to enter Cogitation. Failure requires a Stability roll at the end, regardless of Gap.", rollLabel:"Altar", options:[
        {attribute:"wisdom", ability:"knowledges.Mysticism"},
        {attribute:"wisdom", ability:"knowledges.Occult"}
    ]},
    {key:"wall", label:"Spirituality Wall", poolLabel:"Wisdom + Occult", description:"Build a cage of sanctified items around the altar. On failure, the Narrator chooses what comes through.", rollLabel:"Spirituality Wall", options:[
        {attribute:"wisdom", ability:"knowledges.Occult"}
    ]},
    {key:"symbol", label:"Symbol", poolLabel:"Dexterity + Expression", description:"Draw the wish's symbol on paper, to be burned at the end. On failure, the Narrator changes one detail of the effect.", rollLabel:"Symbol", options:[
        {attribute:"dexterity", ability:"talents.Expression"}
    ]},
    {key:"incantation", label:"Incantation", poolLabel:"Presence + Linguistics", description:"Recite the prayer in Hermes with the honorific names and request. This roll decides the ritual.", rollLabel:"Incantation", options:[
        {attribute:"presence", ability:"knowledges.linguistics"}
    ]},
    {key:"closing", label:"Closing", poolLabel:"No roll", description:"Drip oil on every candle, burn the paper, give thanks, then extinguish candles in reverse order. Leaving the ritual open adds +1 difficulty to Stability rolls until a Long Rest.", rollLabel:"Closing", options:[]}
]);

export function getRitualParameters(practitionerSequence, effectSequence, honorific = "1", sacrifice = "none", soulHundreds = 1) {
    const practitioner = Number(practitionerSequence);
    const effect = Number(effectSequence);
    const gap = Number.isInteger(practitioner) && practitioner >= 0 && practitioner <= 9 &&
        Number.isInteger(effect) && effect >= 0 && effect <= 9
        ? Math.max(0, practitioner - effect)
        : 0;
    const gapRules = gap === 0
        ? {difficulty:6, target:3, dicePenalty:0, spiritualityCost:1, stabilityAtEnd:false, transgressions:0}
        : gap === 1
            ? {difficulty:6, target:6, dicePenalty:1, spiritualityCost:3, stabilityAtEnd:false, transgressions:0}
            : gap === 2
                ? {difficulty:8, target:9, dicePenalty:2, spiritualityCost:5, stabilityAtEnd:false, transgressions:0}
                : gap === 3
                    ? {difficulty:8, target:12, dicePenalty:3, spiritualityCost:7, stabilityAtEnd:true, transgressions:0}
                    : {difficulty:10, target:15, dicePenalty:4, spiritualityCost:10, stabilityAtEnd:true, transgressions:1};
    const honorificRule = RITUAL_HONORIFIC_OPTIONS.find(option => option.value === String(honorific)) ?? RITUAL_HONORIFIC_OPTIONS[0];
    const sacrificeRule = RITUAL_SACRIFICE_OPTIONS.find(option => option.value === String(sacrifice)) ?? RITUAL_SACRIFICE_OPTIONS[0];
    const maximumSoulHundreds = Math.max(1, 10 - (Number.isInteger(practitioner) ? practitioner : 9));
    const soulAmount = sacrificeRule.perHundred
        ? Math.min(maximumSoulHundreds, Math.max(1, Math.trunc(Number(soulHundreds) || 1)))
        : 0;
    return {
        gap,
        ...gapRules,
        timeLabel:gap > 0 ? `${gap} fiction hour${gap === 1 ? "" : "s"}` : "At least 2 combat turns",
        honorificDice:honorificRule.dice,
        honorificStabilityAtEnd:honorificRule.stabilityAtEnd,
        sacrificeSuccesses:sacrificeRule.perHundred ? soulAmount : sacrificeRule.automaticSuccesses,
        sacrificeTransgressions:sacrificeRule.perHundred ? soulAmount : sacrificeRule.transgressions,
        sacrificeStability:sacrificeRule.perHundred ? soulAmount : sacrificeRule.stability,
        soulHundreds:soulAmount || 1,
        stabilityAtEnd:gapRules.stabilityAtEnd || honorificRule.stabilityAtEnd
    };
}

function safeRitualSettings(settings, practitionerSequence) {
    const rawPractitionerSequence = practitionerSequence;
    practitionerSequence = rawPractitionerSequence === null || rawPractitionerSequence === undefined || rawPractitionerSequence === ""
        ? Number.NaN
        : Number(rawPractitionerSequence);
    const effectSequence = Number(settings?.effectSequence);
    const sequence = Number.isInteger(effectSequence) && effectSequence >= 0 && effectSequence <= 9
        ? effectSequence
        : Number.isInteger(Number(practitionerSequence)) ? Number(practitionerSequence) : 9;
    const targetType = RITUAL_TARGET_OPTIONS.some(option => option.value === settings?.targetType)
        ? settings.targetType
        : "orthodox";
    const honorific = RITUAL_HONORIFIC_OPTIONS.some(option => option.value === String(settings?.honorific))
        ? String(settings.honorific)
        : "1";
    const sacrifice = RITUAL_SACRIFICE_OPTIONS.some(option => option.value === settings?.sacrifice)
        ? settings.sacrifice
        : "none";
    const maximumSoulHundreds = Math.max(1, 10 - (Number.isInteger(Number(practitionerSequence)) ? Number(practitionerSequence) : 9));
    const soulHundreds = Math.max(1, Math.min(maximumSoulHundreds, Math.trunc(Number(settings?.soulHundreds) || 1)));
    return {
        effectSequence:sequence,
        targetType,
        targetName:String(settings?.targetName ?? "").slice(0, 120),
        honorific,
        sacrifice,
        soulHundreds
    };
}

export function getRitualMagicPageContext(actor, editable = true) {
    const stored = actor?.getFlag?.("Beyond", RITUAL_MAGIC_FLAG) ?? {};
    const rawPractitionerSequence = actor?.system?.pathway?.sequence?.number;
    const practitionerSequence = rawPractitionerSequence === null || rawPractitionerSequence === undefined || rawPractitionerSequence === ""
        ? Number.NaN
        : Number(rawPractitionerSequence);
    const settings = safeRitualSettings(stored.settings, practitionerSequence);
    const storedCurrent = stored.current && typeof stored.current === "object" ? stored.current : null;
    const current = storedCurrent && ["active", "suspended"].includes(storedCurrent.status) ? storedCurrent : null;
    const activeSettings = current ? safeRitualSettings(current, current.practitionerSequence) : settings;
    const rules = getRitualParameters(
        current?.practitionerSequence ?? practitionerSequence,
        activeSettings.effectSequence,
        activeSettings.honorific,
        activeSettings.sacrifice,
        activeSettings.soulHundreds
    );
    const currentSteps = Array.isArray(current?.steps) ? current.steps : [];
    const stepsByKey = new Map(currentSteps.map(step => [step.key, step]));
    const active = Boolean(current && ["active", "suspended"].includes(current.status));
    const suspended = current?.status === "suspended";
    const now = Number(globalThis.game?.time?.worldTime);
    const suspendedAt = Number(current?.suspendedAtWorldTime);
    const suspensionExpired = suspended && Number.isFinite(now) && Number.isFinite(suspendedAt) && now - suspendedAt > 86400;
    const target = RITUAL_TARGET_OPTIONS.find(option => option.value === activeSettings.targetType) ?? RITUAL_TARGET_OPTIONS[0];
    const honorific = RITUAL_HONORIFIC_OPTIONS.find(option => option.value === activeSettings.honorific) ?? RITUAL_HONORIFIC_OPTIONS[0];
    const sacrifice = RITUAL_SACRIFICE_OPTIONS.find(option => option.value === activeSettings.sacrifice) ?? RITUAL_SACRIFICE_OPTIONS[0];
    const stepIndex = Math.max(0, Math.min(RITUAL_STEPS.length, Number(current?.nextStep) || 0));
    const history = Array.isArray(stored.history) ? stored.history.slice(-5).reverse() : [];

    return {
        editable,
        active,
        suspended,
        suspensionExpired,
        hasCurrent:!!current,
        settingsDisabled:active,
        settings:activeSettings,
        effectSequenceOptions:Array.from({length:10}, (_, index) => {
            const sequence = 9 - index;
            return {value:sequence, label:`Sequence ${sequence}`, selected:activeSettings.effectSequence === sequence};
        }),
        targetOptions:RITUAL_TARGET_OPTIONS.map(option => ({...option, selected:option.value === activeSettings.targetType})),
        honorificOptions:RITUAL_HONORIFIC_OPTIONS.map(option => ({...option, selected:option.value === activeSettings.honorific})),
        sacrificeOptions:RITUAL_SACRIFICE_OPTIONS.map(option => ({...option, selected:option.value === activeSettings.sacrifice})),
        showSoulAmount:activeSettings.sacrifice === "souls",
        maxSoulHundreds:Math.max(1, 10 - (Number.isInteger(Number(current?.practitionerSequence ?? practitionerSequence)) ? Number(current?.practitionerSequence ?? practitionerSequence) : 9)),
        targetFailure:target.failure,
        targetRequirements:target.requirements,
        honorificDice:honorific.dice,
        sacrificeSuccesses:rules.sacrificeSuccesses,
        rules,
        stabilityAtEnd:current?.stabilityAtEnd === true || rules.stabilityAtEnd,
        totalSuccesses:Math.max(0, Math.trunc(Number(current?.totalSuccesses) || 0)),
        missingComponents:Math.max(0, Math.trunc(Number(current?.missingComponents) || 0)),
        currentStepLabel:RITUAL_STEPS[stepIndex]?.label ?? "Ritual complete",
        steps:RITUAL_STEPS.map((step, index) => {
            const result = stepsByKey.get(step.key);
            return {
                ...step,
                index,
                completed:!!result,
                successes:Math.max(0, Math.trunc(Number(result?.successes) || 0)),
                isCurrent:active && !suspended && index === stepIndex,
                disabled:!editable || suspended || !active && index > 0 || active && index !== stepIndex,
                showMissingComponents:step.key === "requirements" && !!result && active,
                missingComponentsDisabled:!editable || suspended,
                isClosing:step.key === "closing"
            };
        }),
        canSuspend:editable && active && !suspended,
        canCancel:editable && active,
        canResume:editable && suspended,
        history:history.map(entry => ({
            ...entry,
            spiritualityCost:Math.max(0, Math.trunc(Number(entry.spiritualityCost) || 0)),
            timestampLabel:Number.isFinite(Number(entry.timestamp)) ? new Date(Number(entry.timestamp)).toLocaleString() : ""
        }))
    };
}
