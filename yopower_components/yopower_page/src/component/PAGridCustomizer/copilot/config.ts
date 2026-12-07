import { CopilotColumnConfig, CopilotEventOption } from "./types";

export interface ParsedCopilotConfig {
    config: CopilotColumnConfig;
    issues: string[];
}

const EMPTY: CopilotColumnConfig = {
    events: [],
    autoRunDefaultEvent: false,
    allowFreeText: false,
    handoffToM365Pane: false,
    showDiagnostics: false,
    displayMode: "dock",
};

/**
 * Reads customizer 903 parameters.
 * Invalid JSON or unknown shapes do not throw: the drawer shows `issues` and stays usable.
 */
export function parseCopilotConfig(parameters: string | null | undefined): ParsedCopilotConfig {
    if (parameters === null || parameters === undefined || parameters.trim() === "") {
        return { config: { ...EMPTY }, issues: ["Column parameters are empty. Add at least one event, or set allowFreeText to true."] };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(parameters) as unknown;
    } catch (error) {
        const detail = error instanceof Error ? error.message : "Invalid JSON";
        return { config: { ...EMPTY }, issues: [`Column parameters are not valid JSON (${detail}).`] };
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return { config: { ...EMPTY }, issues: ["Column parameters must be a JSON object."] };
    }

    const record = parsed as Record<string, unknown>;
    const issues: string[] = [];
    const events = readEvents(record["events"], issues);
    const allowFreeText = readBoolean(record, "allowFreeText", issues);
    const handoffToM365Pane = readBoolean(record, "handoffToM365Pane", issues);
    const autoRunDefaultEvent = readBoolean(record, "autoRunDefaultEvent", issues);
    const showDiagnostics = readBoolean(record, "showDiagnostics", issues);
    const displayMode = readDisplayMode(record["displayMode"], issues);
    const defaultEvent = readDefaultEvent(record["defaultEvent"], events, issues);

    if (events.length === 0 && !allowFreeText) {
        issues.push("Add at least one event, or set allowFreeText to true.");
    }
    if (autoRunDefaultEvent && !defaultEvent) {
        issues.push("autoRunDefaultEvent requires defaultEvent.");
    }

    return {
        config: {
            events,
            autoRunDefaultEvent: Boolean(autoRunDefaultEvent && defaultEvent),
            allowFreeText,
            handoffToM365Pane,
            showDiagnostics,
            displayMode,
            ...(defaultEvent ? { defaultEvent } : {}),
        },
        issues,
    };
}

function readEvents(value: unknown, issues: string[]): CopilotEventOption[] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
        issues.push("events must be an array.");
        return [];
    }

    const events: CopilotEventOption[] = [];
    const seen = new Set<string>();
    value.forEach((item, index) => {
        if (typeof item !== "object" || item === null) {
            issues.push(`events[${index}] must be an object.`);
            return;
        }
        const row = item as Record<string, unknown>;
        const eventName = typeof row["event"] === "string" ? row["event"].trim() : "";
        const label = typeof row["label"] === "string" ? row["label"].trim() : "";
        const tooltip = typeof row["tooltip"] === "string" ? row["tooltip"] : undefined;
        if (!eventName || !label) {
            issues.push(`events[${index}] needs an event name and a label.`);
            return;
        }
        if (seen.has(eventName)) {
            issues.push(`events[${index}] repeats event '${eventName}'.`);
            return;
        }
        seen.add(eventName);
        events.push(tooltip !== undefined ? { event: eventName, label, tooltip } : { event: eventName, label });
    });
    return events;
}

function readBoolean(record: Record<string, unknown>, key: string, issues: string[]): boolean {
    if (!(key in record) || record[key] === undefined || record[key] === null) return false;
    if (typeof record[key] === "boolean") return record[key] as boolean;
    issues.push(`${key} must be true or false.`);
    return false;
}

function readDisplayMode(value: unknown, issues: string[]): "dock" | "drawer" {
    if (value === undefined || value === null || value === "") return "dock";
    if (value === "dock" || value === "drawer") return value;
    issues.push("displayMode must be dock or drawer.");
    return "dock";
}

function readDefaultEvent(value: unknown, events: CopilotEventOption[], issues: string[]): string | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value !== "string") {
        issues.push("defaultEvent must be a string.");
        return undefined;
    }
    const name = value.trim();
    if (!name) return undefined;
    if (!events.some((item) => item.event === name)) {
        issues.push(`defaultEvent '${name}' is not one of the configured events.`);
        return undefined;
    }
    return name;
}
