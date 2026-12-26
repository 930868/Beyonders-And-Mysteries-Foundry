import {BeyonderData} from "./beyonder.js";
import {AttributesDM} from "../../models/baseFeatures.js";
import {INVENTORY_DAMAGE_TYPES} from "../../models/inventoryItems.js";

const fields = foundry.data.fields;

const ANTAGONIST_ATTRIBUTE_CATEGORIES = {
    physical:["strength", "dexterity", "stamina"],
    social:["presence", "manipulation", "appearance"],
    mental:["perception", "intelligence", "wisdom"]
};

function makeAntagonistAttribute() {
    return new fields.SchemaField({
        value:new fields.NumberField({required:true, integer:true, initial:1, min:0, max:10}),
        bonus:new fields.NumberField({required:true, integer:true, initial:0}),
        max:new fields.NumberField({required:true, integer:true, initial:10, min:0, max:10}),
        baseCap:new fields.NumberField({required:true, integer:true, initial:10, min:0, max:10}),
        cap:new fields.NumberField({required:true, integer:true, initial:10, min:0, max:10}),
        advancements:new fields.SchemaField({
            active:new fields.BooleanField({required:true, initial:false}),
            originSequence:new fields.NumberField({required:true, integer:true, initial:9, min:0, max:9}),
            levelsGained:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:10}),
            pathwayLevels:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:10}),
            pathwayScoreLevels:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:10}),
            pathwayCeiling:new fields.NumberField({required:true, nullable:true, integer:true, initial:10, min:1, max:10})
        })
    });
}

class AntagonistAttributesDM extends AttributesDM {
    static defineSchema() {
        const categorySchema = attributes => new fields.SchemaField({
            importance:new fields.StringField({required:true, blank:true, initial:""}),
            ...Object.fromEntries(attributes.map(name => [name, makeAntagonistAttribute()]))
        });

        return {
            physical:categorySchema(ANTAGONIST_ATTRIBUTE_CATEGORIES.physical),
            social:categorySchema(ANTAGONIST_ATTRIBUTE_CATEGORIES.social),
            mental:categorySchema(ANTAGONIST_ATTRIBUTE_CATEGORIES.mental),
            locked:new fields.BooleanField({required:true, initial:false})
        };
    }

    static validateJoint(data) {
        for (const [category, attributes] of Object.entries(ANTAGONIST_ATTRIBUTE_CATEGORIES)) {
            for (const name of attributes) {
                const score = Number(data?.[category]?.[name]?.value) || 0;
                if (score < 0 || score > 10) throw new Error(`${name} must be between 0 and 10`);
            }
        }
    }
}

function makeDefinedRollSchema() {
    return new fields.SchemaField({
        id:new fields.StringField({required:true, initial:""}),
        name:new fields.StringField({required:true, initial:"New Roll"}),
        kind:new fields.StringField({required:true, initial:"ability", choices:{ability:"Ability", other:"Other"}}),
        abilityKey:new fields.StringField({required:true, initial:"talents.Initiative"}),
        attributeKey:new fields.StringField({required:true, initial:"strength"}),
        pool:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:100}),
        difficulty:new fields.NumberField({required:true, integer:true, initial:6, min:3, max:10})
    });
}

function makeAttackRollSchema() {
    return new fields.SchemaField({
        id:new fields.StringField({required:true, initial:""}),
        name:new fields.StringField({required:true, initial:"New Weapon"}),
        weaponType:new fields.StringField({required:true, initial:"melee", choices:{melee:"Melee", ranged:"Ranged"}}),
        meleeAttribute:new fields.StringField({required:true, initial:"strength", choices:{strength:"Strength", dexterity:"Dexterity"}}),
        range:new fields.StringField({required:true, blank:true, initial:""}),
        damageModifier:new fields.NumberField({required:true, integer:true, min:-100, max:100, initial:0}),
        damageType:new fields.StringField({required:true, initial:"bashing", choices:INVENTORY_DAMAGE_TYPES}),
        description:new fields.StringField({required:true, blank:true, initial:""}),
        shots:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
        shotsRemaining:new fields.NumberField({required:true, integer:true, min:0, max:100, initial:1}),
        reloadTurns:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
        reloadActionType:new fields.StringField({required:true, initial:"main", choices:{main:"Main", move:"Move"}}),
        reloadActions:new fields.NumberField({required:true, integer:true, min:1, max:100, initial:1}),
        reloadPeople:new fields.NumberField({required:true, nullable:true, integer:true, min:1, max:100, initial:null}),
        reloadSingleUse:new fields.BooleanField({required:true, initial:false}),
        properties:new fields.SchemaField({
            fast:new fields.BooleanField({required:true, initial:false}),
            piercing:new fields.BooleanField({required:true, initial:false}),
            concealable:new fields.BooleanField({required:true, initial:false}),
            throwable:new fields.BooleanField({required:true, initial:false}),
            nonlethal:new fields.BooleanField({required:true, initial:false}),
            entangling:new fields.BooleanField({required:true, initial:false}),
            twoHanded:new fields.BooleanField({required:true, initial:false}),
            improvised:new fields.BooleanField({required:true, initial:false})
        }),
        // Retained for older saved antagonist attack entries; weapon rolls use the fields above.
        abilityKey:new fields.StringField({required:true, initial:"skills.Melee"}),
        attributeKey:new fields.StringField({required:true, initial:"strength"}),
        difficulty:new fields.NumberField({required:true, integer:true, initial:6, min:3, max:10})
    });
}

export class AntagonistData extends BeyonderData {
    static defineSchema() {
        const schema = super.defineSchema();
        return {
            ...schema,
            attributes:new fields.EmbeddedDataField(AntagonistAttributesDM),
            antagonist:new fields.SchemaField({
                namedThreat:new fields.BooleanField({required:true, initial:true}),
                attacks:new fields.ArrayField(makeAttackRollSchema(), {initial:[]}),
                rolls:new fields.ArrayField(makeDefinedRollSchema(), {initial:[]}),
                blockDefenseDice:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:100})
            })
        };
    }

    static validateJoint(data) {
        // Antagonists do not use the Beyonder sequence restriction on Knowledge scores.
        return true;
    }

    prepareDerivedData() {
        super.prepareDerivedData();
        for (const [category, names] of Object.entries(ANTAGONIST_ATTRIBUTE_CATEGORIES)) {
            for (const name of names) {
                const attribute = this.attributes?.[category]?.[name];
                if (!attribute) continue;
                attribute.max = 10;
                attribute.baseCap = 10;
                attribute.cap = 10;
            }
        }
    }
}
