import {BaseActor} from "./baseActor.js";
import {BackgroundsDM} from "../../models/baseFeatures.js";

export class BeyonderData extends BaseActor {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            ...super.defineSchema(),
            backgrounds: new fields.EmbeddedDataField(BackgroundsDM),
            mysticism:new fields.SchemaField({
                convergence:new fields.SchemaField({
                    looseCharacteristics:new fields.NumberField({required:true, integer:true, min:0, initial:0}),
                    bearingUniqueness:new fields.BooleanField({required:true, initial:false}),
                    bearingSefirah:new fields.BooleanField({required:true, initial:false})
                })
            })
        };
    }
}
