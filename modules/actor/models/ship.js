const fields = foundry.data.fields;

export const SHIP_ROLE_DEFINITIONS = Object.freeze([
    {
        key:"helmsman",
        label:"Helmsman",
        abilityKey:"skills.Drive",
        abilityLabel:"Drive",
        attributes:["dexterity", "intelligence"],
        defaultAttribute:"dexterity",
        description:"Rolls naval initiative and executes maneuvers."
    },
    {
        key:"gunner",
        label:"Gunner",
        abilityKey:"skills.Firearms",
        abilityLabel:"Firearms",
        attributes:["dexterity"],
        defaultAttribute:"dexterity",
        description:"Fires batteries and assigns crew to reload cannons."
    },
    {
        key:"navigator",
        label:"Navigator",
        abilityKey:"skills.Drive",
        abilityLabel:"Drive",
        attributes:["intelligence", "wisdom"],
        defaultAttribute:"intelligence",
        description:"One success grants the Helmsman +1 die; 3+ successes lower maneuver difficulty next naval round."
    },
    {
        key:"boatswain",
        label:"Boatswain",
        abilityKey:"talents.Leadership",
        abilityLabel:"Leadership",
        attributes:["presence"],
        defaultAttribute:"presence",
        description:"Distributes bonus dice among roles or recovers panicked crew."
    },
    {
        key:"lookout",
        label:"Lookout",
        abilityKey:"talents.Initiative",
        abilityLabel:"Initiative",
        attributes:["perception"],
        defaultAttribute:"perception",
        description:"Spots threats; successes reveal more detail and can warn the vessel before engagement."
    },
    {
        key:"engineer",
        label:"Engineer",
        abilityKey:"skills.Machinery",
        abilityLabel:"Machinery",
        attributes:["intelligence"],
        defaultAttribute:"intelligence",
        description:"Operates the boiler and leads flooding and fire repairs."
    },
    {
        key:"shipsMystic",
        label:"Ship’s Mystic",
        abilityKey:"knowledges.Occult",
        abilityLabel:"Occult",
        attributes:["wisdom"],
        defaultAttribute:"wisdom",
        description:"Maintains seals and amulets, and identifies spiritual disturbances."
    }
]);

const ATTRIBUTE_LABELS = Object.freeze({
    strength:"Strength",
    dexterity:"Dexterity",
    stamina:"Stamina",
    presence:"Presence",
    manipulation:"Manipulation",
    appearance:"Appearance",
    perception:"Perception",
    intelligence:"Intelligence",
    wisdom:"Wisdom"
});

function makeCrewRole(role) {
    const attributeChoices = Object.fromEntries(role.attributes.map(key => [key, ATTRIBUTE_LABELS[key]]));
    return new fields.SchemaField({
        source:new fields.StringField({required:true, initial:"narrator", choices:{
            narrator:"Narrator crew",
            linked:"Linked actor",
            manual:"Manual dice pool"
        }}),
        actorId:new fields.StringField({required:true, blank:true, initial:""}),
        attributeKey:new fields.StringField({required:true, initial:role.defaultAttribute, choices:attributeChoices}),
        manualPool:new fields.NumberField({required:true, integer:true, initial:2, min:0, max:100}),
        veteranCrew:new fields.BooleanField({required:true, initial:false})
    });
}

export class ShipData extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        return {
            ship:new fields.SchemaField({
                vesselClass:new fields.StringField({required:true, blank:true, initial:""}),
                description:new fields.StringField({required:true, blank:true, initial:"", maxLength:2000}),
                maximumIntegrity:new fields.NumberField({required:true, integer:true, initial:8, min:1, max:500}),
                damage:new fields.SchemaField({
                    bashing:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:500}),
                    lethal:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:500}),
                    aggravated:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:500})
                }),
                hull:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:100}),
                minimumCrew:new fields.NumberField({required:true, integer:true, initial:1, min:0, max:100000}),
                currentCrew:new fields.NumberField({required:true, integer:true, initial:1, min:0, max:100000}),
                speedKnots:new fields.NumberField({required:true, initial:4, min:0, max:1000}),
                currentKnots:new fields.NumberField({required:true, initial:4, min:0, max:1000}),
                cargoSlots:new fields.NumberField({required:true, integer:true, initial:20, min:0, max:100000}),
                seaCondition:new fields.StringField({required:true, initial:"calm", choices:{calm:"Calm", rough:"Rough seas", storm:"Storm"}}),
                fog:new fields.BooleanField({required:true, initial:false}),
                night:new fields.BooleanField({required:true, initial:false}),
                flooding:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:4}),
                fire:new fields.BooleanField({required:true, initial:false}),
                panickedCrew:new fields.NumberField({required:true, integer:true, initial:0, min:0, max:100000}),
                crew:new fields.SchemaField(Object.fromEntries(SHIP_ROLE_DEFINITIONS.map(role => [role.key, makeCrewRole(role)])))
            })
        };
    }
}
