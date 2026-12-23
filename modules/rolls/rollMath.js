/** Calculate successes using the system's D10 rules. */
export function evaluateSuccesses(roll, difficulty, {mythicExplodingTermIndex = null} = {}) {
    const diceTerms = roll.dice ?? [];
    const getResults = term => (term?.results ?? [])
        .filter(result => result.active !== false && !result.discarded)
        .map(result => result.result);
    const mythicResults = Number.isInteger(mythicExplodingTermIndex)
        ? getResults(diceTerms[mythicExplodingTermIndex])
        : [];
    const regularResults = diceTerms.flatMap((term, index) =>
        index === mythicExplodingTermIndex ? [] : getResults(term)
    );
    const results = [...regularResults, ...mythicResults];

    const ones = results.filter(result => result === 1).length;
    const tens = regularResults.filter(result => result === 10).length;
    const mythicTens = mythicResults.filter(result => result === 10).length;
    const regularSuccesses = results.filter(result =>
        result >= difficulty && result !== 1 && result !== 10
    ).length;
    // At difficulty 10, tens still succeed but are not critical successes.
    const regularTenSuccesses = Number(difficulty) === 10 ? tens : tens * 2;
    const successesBeforeCancellation = regularSuccesses + regularTenSuccesses + mythicTens;
    const cancelledSuccesses = Math.min(ones, successesBeforeCancellation);

    return {
        successes:successesBeforeCancellation - ones,
        regularSuccesses,
        tens,
        mythicTens,
        ones,
        cancelledSuccesses,
        results
    };
}

/** Count successes for rolls that do not need the full breakdown. */
export function countSuccesses(roll, difficulty) {
    return evaluateSuccesses(roll, difficulty).successes;
}
