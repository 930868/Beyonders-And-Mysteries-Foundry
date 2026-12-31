import {AttributesDM,HealthDM,ConditionsDM,DeterminationDM,AbilitiesDM,PathwayDM} 
from "../../models/baseFeatures.js";
import {getAttributeCapIncreases} from "../features/attributes/attributeCaps.js";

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
                spiritualCombat: new fields.BooleanField({required:true, initial:false}),
                averageEnemySequence: new fields.NumberField({required:true, nullable:true, integer:true, initial:null, min:0, max:9})
            }),
            socialCombat: new fields.SchemaField({
                active: new fields.BooleanField({required:true, initial:false}),
                round: new fields.NumberField({required:true, integer:true, initial:0, min:0, max:1000000}),
                mainActionUsed: new fields.BooleanField({required:true, initial:false}),
                reactionUsed: new fields.BooleanField({required:true, initial:false}),
                backgroundModifiers: new fields.SchemaField({
                    contacts:new fields.BooleanField({required:true, initial:false}),
                    influence:new fields.BooleanField({required:true, initial:false}),
                    resources:new fields.BooleanField({required:true, initial:false}),
                    beyonderOrganization:new fields.BooleanField({required:true, initial:false})
                }),
                strain: new fields.NumberField({required:true, integer:true, initial:0, min:0, max:20}),
                ground: new fields.StringField({required:true, initial:"neutral", choices:{home:"home", neutral:"neutral", intruder:"intruder"}}),
                audience: new fields.StringField({required:true, initial:"neutral", choices:{neutral:"neutral", favorable:"favorable", hostile:"hostile", numerous:"numerous"}}),
                initiativeAttribute: new fields.StringField({required:true, initial:"presence", choices:{presence:"presence", manipulation:"manipulation"}}),
                initiativeAbility: new fields.StringField({required:true, initial:"skills.Etiquette", choices:{"skills.Etiquette":"skills.Etiquette", "talents.Subterfuge":"talents.Subterfuge"}}),
                attackVector: new fields.StringField({required:true, initial:"coercion"}),
                attackPool: new fields.NumberField({required:true, integer:true, initial:0, min:0, max:10}),
                maneuver: new fields.StringField({required:true, initial:""}),
                initiativeSuccesses: new fields.NumberField({required:true, integer:true, nullable:true, initial:null, min:0}),
                initiativePresence: new fields.NumberField({required:true, integer:true, nullable:true, initial:null, min:0, max:10}),
                captivatedBy: new fields.StringField({required:true, initial:""}),
                nextDefensePenalty: new fields.NumberField({required:true, integer:true, initial:0, min:0, max:100}),
                nextAttackTargetUuid: new fields.StringField({required:true, initial:""}),
                nextAttackDifficultyReduction: new fields.NumberField({required:true, integer:true, initial:0, min:0, max:3})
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
        const attributeCapIncreases = getAttributeCapIncreases(this.parent);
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
                const baseCap = pathwayCeiling !== null && pathwayCeiling !== undefined
                    ? Math.min(10, Number(pathwayCeiling))
                    : Math.min(10, Number(attribute.baseCap ?? 0) + normalLevels);
                attribute.cap = Math.min(10, baseCap + (attributeCapIncreases[attributeName] ?? 0));
            }
        }
    }
}
