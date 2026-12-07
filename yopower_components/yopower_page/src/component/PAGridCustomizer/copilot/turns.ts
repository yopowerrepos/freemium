/**
 * A typed follow-up.
 *
 * Learn documents `executePrompt(promptText: string)` only. There is no conversation
 * id, session id, or history argument. Each call starts a topic from a trigger phrase.
 * The text is sent unchanged so a trigger still matches on the second and third turn.
 */
export interface PlannedPrompt {
    api: "executePrompt";
    promptText: string;
}

export function planFollowUpPrompt(text: string): PlannedPrompt {
    return { api: "executePrompt", promptText: text.trim() };
}
