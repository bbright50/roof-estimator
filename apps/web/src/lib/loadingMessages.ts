/**
 * Cycling messages shown in place of the material picker while a roof estimate
 * is being generated. Edit freely — the loader picks them up automatically and
 * rotates through them every few seconds.
 *
 * Style guide: short (≤60 chars), present-tense, slightly absurd. Not too long
 * because the cycle is ~2 seconds per message.
 */
export const LOADING_MESSAGES: string[] = [
  "Climbing onto your roof…",
  "Counting your shingles by hand…",
  "Asking three different contractors for opinions…",
  "Negotiating with the AI for a fair price…",
  "Yelling 'NAILS!' at no one in particular…",
  "Pretending to use a tape measure…",
  "Trying not to fall off…",
  "Comparing notes with the squirrels…",
  "Checking the weather forecast for next Tuesday…",
  "Triple-checking the math…",
  "Bringing in a second opinion from the LLM…",
  "Avoiding the wasps' nest…",
  "Almost there, polishing the numbers…",
  "Just one more spreadsheet…",
];

/** Time between message changes, in ms. */
export const LOADING_MESSAGE_INTERVAL_MS = 2000;
