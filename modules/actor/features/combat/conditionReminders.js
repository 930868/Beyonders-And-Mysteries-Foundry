import {escapeHTML as escape} from "../../../utils.js";

const CONDITION_END_TEXT = Object.freeze({
    // Physical Conditions, Table 8.13
    prone:"A move action to Stand Up",
    grappled:"Strength + Athletics or Dexterity + Dodge roll against the grappler, at the start of the turn",
    immobilized:"Strength + Athletics roll against the effect's difficulty, or destroy what holds them",
    stunned:"On its own, at the end of the next turn",
    slowed:"With the effect's duration",
    blinded:"With the duration, or healing that treats the cause",
    deafened:"With the duration, or healing that treats the cause",
    silenced:"With the duration",
    paralyzed:"Stamina roll against the effect's difficulty, one per turn",
    petrified:"Only an effect that reverses petrification, or the end of the declared duration",
    exhausted:"Each short rest removes 1 level; a long rest removes all of them",
    offGuard:"After that attack",
    flanked:"When one of the attackers leaves the position",

    // Mental Conditions, Table 8.15
    frightened:"Maximum Determination roll at the start of each turn, or losing sight of the source",
    confused:"Maximum Determination roll at the start of each turn",
    apathetic:"Damage suffered, or an ally spending an action to shake them",
    asleep:"Damage, a loud noise, or an ally spending an action. Mystical sleep may require a maximum Determination roll",
    charmed:"Maximum Determination roll when receiving an order contrary to their own values, or at the end of the duration",
    dominated:"Maximum Determination roll at the end of each scene, or the death of the source",
    possessed:"Maximum Determination roll per scene against the invader's Sequence, or expulsion by a third party's effect",
    maddened:"End of the scene, plus 1 Stability roll. Repetitions become permanent trauma",

    // Persistent States, Table 8.16
    bleeding:"Healing damage equal to the step, or a Dexterity + Medicine roll against difficulty 6",
    burning:"An action to put it out, immersion in water, or the will of whoever cast it, in the case of a mystical flame",
    poisoned:"Antidote, a Stamina roll per round against the poison's difficulty, or the end of the duration",
    sick:"Treatment with Medicine, or the natural course declared by the Narrator",
    cursed:"Breaking the curse through ritual, through the condition the curse itself declares, or by whoever cast it",
    corrupted:"Purification, per Stability and Chapter 9: Transgressions",

    // Social Conditions, Table 8.23
    pinned:"Shakes it off by winning a defense roll by 2 or more net successes, or by spending 1 point of temporary Determination",
    exposed:"Shakes it off at the end of the scene or by producing material proof to the contrary",
    discredited:"Shakes it off with an extended Appearance + Etiquette roll, difficulty 6 and a target of 3 successes, in another scene",
    captivated:"Shakes it off with a success on Control Feelings against a difficulty equal to the attacker's Manipulation or Appearance",
    subjugated:"Lasts until the end of the scene or until the attacker fails publicly or becomes Discredited",
    outraged:"Shakes it off with a success on Control Feelings against difficulty 6 at the start of their own turn, or with an ally's Calm Emotions"
});

const CONDITION_KEY_ALIASES = Object.freeze({
    grapple:"grappled",
    bleedingLevel:"bleeding",
    burningMystical:"burning",
    sickMystical:"sick"
});
const CONDITION_LABELS = Object.freeze({offGuard:"Off-Guard"});

export async function postConditionReminder(actor, conditionKey) {
    if (!actor || !game.combat?.started) return false;
    const rawKey = String(conditionKey ?? "").split(".").at(-1);
    const key = CONDITION_KEY_ALIASES[rawKey] ?? rawKey;
    const howItEnds = CONDITION_END_TEXT[key];
    if (!howItEnds) return false;
    const label = CONDITION_LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, char => char.toUpperCase());
    const whisper = Array.from(game.users ?? []).filter(user => user.isGM).map(user => user.id);
    if (!whisper.length) return false;
    await ChatMessage.create({
        whisper,
        blind:true,
        content:`<div class="combat-condition-reminder"><h3>${escape(label)}</h3><p><strong>How to end:</strong> ${escape(howItEnds)}</p></div>`
    });
    return true;
}
