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
                    bearingSefirah:new fields.BooleanField({required:true, initial:false}),
                    rollUsed:new fields.BooleanField({required:true, initial:false}),
                    ritualBonusHistory:new fields.ArrayField(
                        new fields.NumberField({required:true, integer:true, min:0, initial:0}),
                        {initial:[]}
                    )
                }),
                divination:new fields.SchemaField({
                    method:new fields.StringField({
                        required:true,
                        initial:"medium",
                        choices:{medium:"Divination Medium", dream:"Dream Divination"}
                    }),
                    question:new fields.StringField({required:true, initial:"touched"}),
                    lawOfSimilarity:new fields.BooleanField({required:true, initial:false}),
                    resultAvailable:new fields.BooleanField({required:true, initial:false}),
                    resultSuccesses:new fields.NumberField({required:true, integer:true, initial:0}),
                    resultDescription:new fields.StringField({required:true, initial:""}),
                    resultQuestion:new fields.StringField({required:true, initial:""}),
                    resultMethod:new fields.StringField({required:true, initial:""}),
                    resultTimestamp:new fields.NumberField({required:true, initial:0, min:0}),
                    history:new fields.ArrayField(new fields.SchemaField({
                        id:new fields.StringField({required:true, initial:""}),
                        method:new fields.StringField({required:true, initial:""}),
                        question:new fields.StringField({required:true, initial:""}),
                        successes:new fields.NumberField({required:true, integer:true, initial:0}),
                        description:new fields.StringField({required:true, initial:""}),
                        timestamp:new fields.NumberField({required:true, integer:true, min:0, initial:0})
                    }), {initial:[]})
                })
            })
        };
    }
}
