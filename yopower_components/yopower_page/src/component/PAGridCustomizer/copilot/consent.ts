/**
 * Consent continuation.
 *
 * Learn documents `context.copilot.executePrompt(promptText: string)` only.
 * Connector and AI prompt consent cards are returned as adaptive-card activities
 * (`connectors/consentCard`, `aiPrompt/consentCard`) and the in-product harness
 * continues an Allow choice with the fixed activity value Copilot Studio expects:
 * `{ action: "Allow", id: "submit", shouldAwaitUserInput: true }` plus `replyToId`.
 * Cancel is local: it does not call the preview API.
 * The payload is never built from card JSON, so a topic cannot inject extra fields.
 */

export type ConsentChoice = "Allow" | "Cancel";

export interface CopilotConsentContinuation {
    replyToId: string;
    actionData: {
        action: "Allow";
        id: "submit";
        shouldAwaitUserInput: true;
    };
}

const CHOICES = new Set<ConsentChoice>(["Allow", "Cancel"]);

export function parseConsentChoice(value: unknown): ConsentChoice | null {
    if (typeof value !== "string") return null;
    const normalized = value.trim().toLowerCase();
    if (normalized === "allow") return "Allow";
    if (normalized === "cancel" || normalized === "deny") return "Cancel";
    return null;
}

/** Returns the Allow continuation, or null when the choice must not call the API. */
export function buildConsentContinuation(replyToId: unknown, choice: unknown): CopilotConsentContinuation | null {
    const parsed = parseConsentChoice(choice);
    if (parsed !== "Allow") return null;
    if (typeof replyToId !== "string" || replyToId.trim() === "") return null;
    return {
        replyToId: replyToId.trim(),
        actionData: {
            action: "Allow",
            id: "submit",
            shouldAwaitUserInput: true,
        },
    };
}

export function isConsentChoice(value: string): value is ConsentChoice {
    return CHOICES.has(value as ConsentChoice);
}
