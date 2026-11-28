/*
 * The proof strip on the home page. Fill these in from real runs; until a value is set, the page
 * shows it as "Measuring". Never put a number here that wasn't measured.
 *
 * - plantedFound: `npm run eval -- <fixture repo url> <answer key>` → "Finds N of 10 planted issues"
 * - minutesPerRun: wall time of a live run on the fixture repo (the report's durationMs / 60,000)
 * - costPerRunUsd: model cost of that run, from your LiteLLM spend logs
 */
export const PROOF = {
  plantedFound: null as number | null,
  plantedTotal: 10,
  minutesPerRun: null as number | null,
  costPerRunUsd: null as number | null,
};
