import {getConditionMovementMultiplier, getInventoryMovementCapMeters} from "../progression/progressionRules.js";

const DEXTERITY_MOVEMENT_METERS = [
    0,
    6,
    9,
    12,
    15,
    18,
    24,
    27,
    30,
    33,
    36
];

const MOVEMENT_WITHIN_LIMIT_COLOR = 0x39b96b;
const MOVEMENT_OVER_LIMIT_COLOR = 0xd84040;

export function getMaxMovementMetersForActor(actor) {
    const dexterity = Number(actor?.system?.attributes?.physical?.dexterity?.value);
    if (!Number.isFinite(dexterity)) return null;

    const score = Math.max(0, Math.min(10, Math.trunc(dexterity)));
    let formMovement = DEXTERITY_MOVEMENT_METERS[score];
    const form = actor?.getFlag?.("Beyond", "mythicalCreatureForm");
    if (form?.active === true) {
        const sequence = Math.trunc(Number(form.sequence));
        if (sequence === 4) formMovement *= 1.5;
        else if (sequence === 3) formMovement *= 2;
        else if (sequence <= 2 && sequence >= 0) formMovement = 100;
    }
    const movement = formMovement * getConditionMovementMultiplier(actor);
    const overloadCap = getInventoryMovementCapMeters(actor);
    return overloadCap === null ? movement : Math.min(movement, overloadCap);
}

function getMaxMovementMeters(token) {
    return getMaxMovementMetersForActor(token?.actor);
}

export function convertSceneDistanceToMeters(distance, units) {
    const numericDistance = Number(distance);
    if (!Number.isFinite(numericDistance)) return null;

    const unit = String(units ?? "").trim().toLowerCase();
    if (["ft", "foot", "feet"].includes(unit)) return numericDistance / 3.280839895;
    if (["yd", "yard", "yards"].includes(unit)) return numericDistance * 0.9144;
    if (["cm", "centimeter", "centimeters", "centimetre", "centimetres"].includes(unit)) return numericDistance / 100;
    if (["km", "kilometer", "kilometers", "kilometre", "kilometres"].includes(unit)) return numericDistance * 1000;
    if (["mi", "mile", "miles"].includes(unit)) return numericDistance * 1609.344;

    // The system's default grid unit is metres; blank and metre labels use that scale.
    return numericDistance;
}

export function measureTokenMovementMeters(token, start, end) {
    if (!canvas?.grid?.measurePath || !token?.scene?.grid) return null;
    const measured = canvas.grid.measurePath([
        {x:Number(start?.x), y:Number(start?.y)},
        {x:Number(end?.x), y:Number(end?.y)}
    ]);
    return convertSceneDistanceToMeters(measured?.distance, token.scene.grid.units ?? game.system?.grid?.units);
}

export class BeyondTokenRuler extends foundry.canvas.placeables.tokens.TokenRuler {
    _getSegmentStyle(waypoint) {
        const style = super._getSegmentStyle(waypoint);
        const maxMovement = getMaxMovementMeters(this.token);
        if (maxMovement === null) return style;

        const units = this.token?.scene?.grid?.units ?? game.system?.grid?.units;
        const distanceMeters = convertSceneDistanceToMeters(waypoint?.measurement?.distance, units);
        if (distanceMeters === null) return style;

        return {
            ...style,
            color:distanceMeters > maxMovement
                ? MOVEMENT_OVER_LIMIT_COLOR
                : MOVEMENT_WITHIN_LIMIT_COLOR
        };
    }
}
