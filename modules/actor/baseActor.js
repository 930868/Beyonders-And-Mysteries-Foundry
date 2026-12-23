import {AttributesDM,HealthDM,ConditionsDM,DeterminationDM,AbilitiesDM,PathwayDM} 
from "../models/baseFeatures.js";

export class BaseActor extends foundry.abstract.TypeDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;

        return {
            attributes: new fields.EmbeddedDataField(AttributesDM),
            health: new fields.EmbeddedDataField(HealthDM),
            conditions: new fields.EmbeddedDataField(ConditionsDM),
            determination: new fields.EmbeddedDataField(DeterminationDM),
            abilities: new fields.EmbeddedDataField(AbilitiesDM),
            pathway: new fields.EmbeddedDataField(PathwayDM),
            combatRules: new fields.SchemaField({
                advantageousSequences: new fields.BooleanField({required:true, initial:false}),
                averageEnemySequence: new fields.NumberField({required:true, nullable:true, integer:true, initial:null, min:0, max:9})
            }),
            inventory: new fields.SchemaField({
                socialSuitability: new fields.NumberField({required:true, integer:true, min:-3, max:3, initial:0}),
                wallet: new fields.SchemaField({
                    balancePence: new fields.NumberField({required:true, integer:true, initial:0}),
                    ledger: new fields.ArrayField(
                        new fields.SchemaField({
                            type: new fields.StringField({required:true, initial:"gain"}),
                            amountPence: new fields.NumberField({required:true, integer:true, min:1, initial:1}),
                            balanceBeforePence: new fields.NumberField({required:true, integer:true, initial:0}),
                            balanceAfterPence: new fields.NumberField({required:true, integer:true, initial:0}),
                            description: new fields.StringField({required:true, blank:true, initial:""}),
                            timestamp: new fields.NumberField({required:true, integer:true, min:0, initial:0})
                        }),
                        {initial: []}
                    )
                })
            }),
            details: new fields.SchemaField({
                playerName: new fields.StringField({initial: ""}),
                archetype: new fields.StringField({initial: ""}),
                organization: new fields.StringField({initial: ""}),
                honorificName: new fields.StringField({initial: ""}),
                totalExperience: new fields.NumberField({required: true, integer: true, initial: 0, min: 0})
            })
        };
    }

    static validateJoint(data) {
    const sequence = data.pathway?.sequence?.number ?? 9;
    const knowledges = data.abilities?.knowledges;

    if (!knowledges) return;

    for (const name of ["Cosmology", "Mysticism", "Occult"]) {
        const ability = knowledges[name];
        if (!ability) continue;

        const limit = sequence > 5 ? 3 : ability.max;

        if (ability.value > limit) {
            // Sequence changes can leave a dangerous Knowledge above its new
            // cap. Normalize it during validation so legacy actors still load.
            ability.value = limit;
        }
    }
    }

    prepareDerivedData() {
        for (const categoryName of ["physical", "social", "mental"]) {
            const category = this.attributes?.[categoryName];
            if (!category) continue;

            for (const [attributeName, attribute] of Object.entries(category)) {
                if (attributeName === "importance" || !attribute) continue;

                const advancement = attribute.advancements;
                const normalLevels = advancement?.active
                    ? Number(advancement.levelsGained ?? 0)
                    : 0;
                const pathwayCeiling = advancement?.pathwayCeiling;
                const cap = pathwayCeiling !== null && pathwayCeiling !== undefined
                    ? Math.min(10, Number(pathwayCeiling))
                    : Math.min(10, Number(attribute.baseCap ?? 0) + normalLevels);

                attribute.cap = cap;
            }
        }
    }
}
