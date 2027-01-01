import { z } from "zod";

export const MAX_NOTE_LENGTH = 2000;

/**
 * A Note body: plain text, trimmed, at most 2,000 characters. An empty body is
 * allowed; saving one removes the Note (see `saveNote`).
 */
export const noteBodySchema = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH, {
    message: `A note can be at most ${MAX_NOTE_LENGTH.toLocaleString("en")} characters.`,
  });
