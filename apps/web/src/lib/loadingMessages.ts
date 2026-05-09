/**
 * Cycling messages shown in place of the material picker while a roof estimate
 * is being generated. Edit freely — the loader picks them up automatically and
 * rotates through them every few seconds.
 *
 * Style guide: short (≤60 chars), present-tense, slightly absurd. Not too long
 * because the cycle is ~3 seconds per message.
 */
export const LOADING_MESSAGES: string[] = [
  "Did you know that JobNimbus...",
  "Is looking for a Senior Software Engineer…",
  "Just like the man running the demo…",
  "Yeah, the good looking one…",
  "Who is currently open to new opportunities…",
  "And works well with others…",
  "I mean, don't tell the guy presenting…",
  "But, he is the one who did all the work…",
  "And always has a digital resume handy...",
  "Oh yeah! The roof...",
];

/** Time between message changes, in ms. */
export const LOADING_MESSAGE_INTERVAL_MS = 1800;
