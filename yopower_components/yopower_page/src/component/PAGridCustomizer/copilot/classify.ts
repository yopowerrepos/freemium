import { AdaptiveCard, AdaptiveCardElement, CopilotResponse } from "../models/common/CopilotResponse";
import { ChatMessage } from "./types";

export type ClassifiedResponse =
    | { kind: "skip" }
    | { kind: "error"; message: string; code: string }
    | { kind: "consent"; message: string; replyToId: string }
    | { kind: "adaptiveCard"; card: AdaptiveCard; text?: string; textFormat?: "plain" | "markdown" | "xml"; suggestedActions?: string[] }
    | { kind: "text"; text: string; textFormat: "plain" | "markdown" | "xml"; suggestedActions?: string[] }
    | { kind: "structured"; title: string; fields: { label: string; value: string }[]; suggestedActions?: string[] }
    | { kind: "relay"; name: string }
    | { kind: "notice"; message: string };

const ADAPTIVE_CARD = "application/vnd.microsoft.card.adaptive";

export function classifyResponse(response: CopilotResponse): ClassifiedResponse {
    if (isEmptyMessage(response)) return { kind: "skip" };
    if (isErrorEvent(response)) {
        const error = getErrorDetails(response);
        return { kind: "error", message: error.message, code: error.code };
    }
    if (isConsentCard(response)) {
        return {
            kind: "consent",
            message: getConsentMessage(response),
            replyToId: typeof response.replyToId === "string" ? response.replyToId.trim() : "",
        };
    }

    const card = getAdaptiveCard(response);
    const suggestedActions = readSuggestedActions(response);
    const text = getResponseText(response);
    const textFormat = readTextFormat(response.textFormat);

    if (card) {
        return {
            kind: "adaptiveCard",
            card,
            ...(text ? { text, textFormat } : {}),
            ...(suggestedActions.length ? { suggestedActions } : {}),
        };
    }

    if (text) {
        return {
            kind: "text",
            text,
            textFormat,
            ...(suggestedActions.length ? { suggestedActions } : {}),
        };
    }

    if (isInternalRelay(response)) {
        const nested = answerFromRelayValue(response.value);
        if (nested) {
            return {
                kind: "text",
                text: nested,
                textFormat: "plain",
                ...(suggestedActions.length ? { suggestedActions } : {}),
            };
        }
        return { kind: "relay", name: response.name?.trim() || "activity" };
    }

    const fields = structuredFieldsFromValue(response.value);
    if (fields.length > 0 || suggestedActions.length > 0) {
        return {
            kind: "structured",
            title: response.name?.trim() || "Response",
            fields,
            ...(suggestedActions.length ? { suggestedActions } : {}),
        };
    }

    return { kind: "skip" };
}

export function responsesToMessages(responses: unknown, now: number, createId: () => string): ChatMessage[] {
    const classified = asResponseList(responses).map(classifyResponse);
    const primary = classified.filter((item) => item.kind !== "skip" && item.kind !== "relay");
    const chosen = primary.length > 0
        ? primary
        : classified.filter((item): item is { kind: "relay"; name: string } => item.kind === "relay").slice(0, 1).map((item) => ({
            kind: "notice" as const,
            message: relayNotice(item.name),
        }));
    const messages: ChatMessage[] = [];
    for (const item of chosen) {
        const message = messageFromClassified(item, now, createId);
        if (message) messages.push(message);
    }
    return messages;
}

/** Shown when the platform returns an internal activity and no message text. */
export function relayNotice(name: string): string {
    return `No agent message came back. The platform returned ${name}, an internal activity, instead of a reply. executePrompt matches a topic trigger phrase. It does not take a conversation id, so each prompt is a new call.`;
}

export function messageFromClassified(classified: ClassifiedResponse, now: number, createId: () => string): ChatMessage | null {
    switch (classified.kind) {
        case "skip":
            return null;
        case "error":
            return {
                id: createId(),
                role: "system",
                kind: "error",
                content: `${classified.code}: ${classified.message}`,
                createdAt: now,
            };
        case "consent":
            return {
                id: createId(),
                role: "assistant",
                kind: "consent",
                content: classified.message,
                createdAt: now,
                consent: { replyToId: classified.replyToId, state: "open" },
            };
        case "adaptiveCard":
            return {
                id: createId(),
                role: "assistant",
                kind: "adaptiveCard",
                content: classified.text ?? "",
                textFormat: classified.textFormat,
                adaptiveCard: classified.card,
                suggestedActions: classified.suggestedActions,
                createdAt: now,
            };
        case "text":
            return {
                id: createId(),
                role: "assistant",
                kind: "text",
                content: classified.text,
                textFormat: classified.textFormat,
                suggestedActions: classified.suggestedActions,
                createdAt: now,
            };
        case "structured":
            return {
                id: createId(),
                role: "assistant",
                kind: "structured",
                content: classified.title,
                structuredFields: classified.fields,
                suggestedActions: classified.suggestedActions,
                createdAt: now,
            };
        case "notice":
            return {
                id: createId(),
                role: "system",
                kind: "notice",
                content: classified.message,
                textFormat: "plain",
                createdAt: now,
            };
        case "relay":
            return null;
        default:
            return null;
    }
}

export function asResponseList(response: unknown): CopilotResponse[] {
    if (Array.isArray(response)) return response.filter(isCopilotResponse);
    if (isCopilotResponse(response)) return [response];
    return [];
}

export function isEmptyMessage(response: CopilotResponse): boolean {
    const text = typeof response.text === "string" ? response.text.trim() : "";
    const attachments = response.attachments ?? [];
    const actions = readSuggestedActions(response);
    const hasValue = response.value !== undefined && response.value !== null && !isEmptyValue(response.value);
    return (response.type === "message" || response.type === undefined) && text === "" && attachments.length === 0 && actions.length === 0 && !hasValue && !response.name;
}

export function isErrorEvent(response: CopilotResponse): boolean {
    return response.type === "event" && response.name === "MS.PA.PVAError";
}

/** Platform bookkeeping such as MS.PA.DVCopilot. Not an answer to show as a card. */
export function isInternalRelay(response: CopilotResponse): boolean {
    const name = response.name?.trim();
    if (!name || !name.startsWith("MS.PA.")) return false;
    if (name === "MS.PA.PVAError") return false;
    if (isConsentName(name)) return false;
    return true;
}

const RELAY_ANSWER_KEYS = ["text", "message", "answer", "response", "output", "content", "reply"];

function answerFromRelayValue(value: unknown): string | undefined {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
    const record = value as Record<string, unknown>;
    for (const key of RELAY_ANSWER_KEYS) {
        const entry = record[key];
        if (typeof entry === "string" && entry.trim()) return entry.trim();
    }
    return undefined;
}

export function isConsentCard(response: CopilotResponse): boolean {
    return isConsentName(response.name) && Boolean(getAdaptiveCard(response));
}

export function isConsentName(name: string | undefined): boolean {
    if (!name) return false;
    return name === "aiPrompt/consentCard" || name === "connectors/consentCard" || name.endsWith("/consentCard");
}

export function getErrorDetails(response: CopilotResponse): { message: string; code: string } {
    try {
        const value = typeof response.value === "string" ? JSON.parse(response.value) as unknown : response.value;
        if (typeof value === "object" && value !== null) {
            const record = value as Record<string, unknown>;
            const message = typeof record["ErrorMessage"] === "string" && record["ErrorMessage"].trim()
                ? record["ErrorMessage"]
                : "An unknown error occurred";
            const code = typeof record["ErrorCode"] === "string" && record["ErrorCode"].trim()
                ? record["ErrorCode"]
                : "UnknownError";
            return { message, code };
        }
    } catch {
        return { message: "Failed to parse error details", code: "ParseError" };
    }
    return { message: "An unknown error occurred", code: "UnknownError" };
}

export function getConsentMessage(response: CopilotResponse): string {
    const card = getAdaptiveCard(response);
    const texts = textBlocks(card?.body).map((block) => block.text).filter((text): text is string => Boolean(text && text.trim()));
    if (texts.length > 0) return texts.join("\n");
    if (typeof response.text === "string" && response.text.trim()) return response.text.trim();
    return "The agent needs your permission to continue.";
}

export function getAdaptiveCard(response: CopilotResponse): AdaptiveCard | null {
    const attachment = response.attachments?.find((item) => item.contentType === ADAPTIVE_CARD);
    if (!attachment || !isAdaptiveCard(attachment.content)) return null;
    return attachment.content;
}

/** One level of primitive fields, plus a count when the payload is an OData collection. */
export function structuredFieldsFromValue(value: unknown): { label: string; value: string }[] {
    if (typeof value === "string") {
        const text = value.trim();
        return text ? [{ label: "Value", value: text }] : [];
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) return [];

    const record = value as Record<string, unknown>;
    const fields: { label: string; value: string }[] = [];
    const nested = record["value"];
    if (Array.isArray(nested)) {
        fields.push({ label: "Records", value: String(nested.length) });
        nested.slice(0, 3).forEach((item, index) => {
            const label = recordLabel(item);
            if (label) fields.push({ label: `Record ${index + 1}`, value: label });
        });
    }

    for (const [key, entry] of Object.entries(record)) {
        if (key.startsWith("@") || key === "value") continue;
        if (typeof entry === "string" && entry.trim()) fields.push({ label: key, value: entry.trim() });
        else if (typeof entry === "number" && Number.isFinite(entry)) fields.push({ label: key, value: String(entry) });
        else if (typeof entry === "boolean") fields.push({ label: key, value: entry ? "Yes" : "No" });
        if (fields.length >= 8) break;
    }
    return fields;
}

function recordLabel(item: unknown): string | undefined {
    if (typeof item !== "object" || item === null) return undefined;
    const record = item as Record<string, unknown>;
    for (const key of ["subject", "name", "fullname", "title"]) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) return value.trim();
    }
    return undefined;
}

function readSuggestedActions(response: CopilotResponse): string[] {
    const actions = response.suggestedActions?.actions ?? [];
    const titles: string[] = [];
    for (const action of actions) {
        const title = action?.title?.trim() || action?.text?.trim();
        if (title && !titles.includes(title)) titles.push(title);
    }
    return titles;
}

function getResponseText(response: CopilotResponse): string {
    if (typeof response.text === "string" && response.text.trim()) return response.text;
    const card = getAdaptiveCard(response);
    const texts = textBlocks(card?.body).map((block) => block.text).filter((text): text is string => Boolean(text));
    return texts.join("\n");
}

function textBlocks(body: AdaptiveCardElement[] | undefined): AdaptiveCardElement[] {
    if (!body) return [];
    return body.filter((block) => block.type === "TextBlock" && typeof block.text === "string");
}

function readTextFormat(value: string | undefined): "plain" | "markdown" | "xml" {
    if (value === "plain" || value === "xml" || value === "markdown") return value;
    return "markdown";
}

function isCopilotResponse(value: unknown): value is CopilotResponse {
    return typeof value === "object" && value !== null;
}

function isAdaptiveCard(content: unknown): content is AdaptiveCard {
    if (typeof content !== "object" || content === null) return false;
    const record = content as Record<string, unknown>;
    if (record["body"] !== undefined && !Array.isArray(record["body"])) return false;
    if (record["actions"] !== undefined && !Array.isArray(record["actions"])) return false;
    return record["body"] !== undefined || record["actions"] !== undefined;
}

function isEmptyValue(value: unknown): boolean {
    if (typeof value === "string") return value.trim() === "";
    if (Array.isArray(value)) return value.length === 0;
    if (typeof value === "object" && value !== null) return Object.keys(value as Record<string, unknown>).length === 0;
    return false;
}
