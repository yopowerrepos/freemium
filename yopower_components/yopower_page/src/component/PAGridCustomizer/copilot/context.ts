import { ContextColumn, RecordContext, RecordKeyField } from "./types";

export interface RecordContextInput {
    table: string;
    id: string;
    subgrid: string;
    columns?: ContextColumn[];
    row?: Record<string, unknown>;
    /** Formatted value of the cell that opened the drawer. */
    cellField?: RecordKeyField;
    /** Primary name returned by Web API, when metadata lookup succeeded. */
    primaryText?: string;
    tableLabel?: string;
}

const NAME_HINTS = ["name", "fullname", "subject", "title", "yp_name"];
const MAX_KEY_FIELDS = 4;
const MAX_VALUE_LENGTH = 80;

/** Parameters passed to `executeEvent`. Kept to the original table / id / from contract. */
export function buildEventParameters(input: { table: string; id: string; subgrid: string }): Record<string, string> {
    return {
        table: input.table,
        id: input.id,
        from: input.subgrid,
    };
}

export function buildRecordContext(input: RecordContextInput): RecordContext {
    const table = input.table.trim();
    const id = input.id.trim();
    const fields = collectKeyFields(input);
    const primaryText = firstNonEmpty(input.primaryText, primaryFromFields(input, fields));
    return {
        table,
        id,
        subgrid: input.subgrid,
        tableLabel: firstNonEmpty(input.tableLabel, table) ?? table,
        ...(primaryText ? { primaryText } : {}),
        keyFields: fields,
    };
}

/** True when the chip has a table, id, name, or key field worth attaching. */
export function hasAttachableContext(context: RecordContext | null): boolean {
    if (!context) return false;
    return Boolean(
        context.table.trim()
        || context.id.trim()
        || context.primaryText?.trim()
        || context.keyFields.length > 0,
    );
}

/**
 * Free-text prompt sent to `executePrompt`.
 * The user's words stay first. Record lines are appended only while the chip is included.
 * `executePrompt` documents a single string, so this is the attachment.
 */
export function composePrompt(text: string, context: RecordContext | null, includeContext: boolean): string {
    if (!includeContext || !context) return text;
    const lines: string[] = [];
    if (context.tableLabel.trim()) lines.push(`Table: ${context.tableLabel.trim()}`);
    if (context.id.trim()) lines.push(`Id: ${context.id.trim()}`);
    const primary = context.primaryText?.trim();
    if (primary) lines.push(`Name: ${primary}`);
    for (const field of context.keyFields) {
        if (primary && field.value === primary) continue;
        lines.push(`${field.label}: ${field.value}`);
    }
    if (lines.length === 0) return text;
    return `${text}\n\nRecord context:\n${lines.join("\n")}`;
}

/** Visible chip text: table · id · primary name. */
export function contextChipLabel(context: RecordContext): string {
    return [context.tableLabel, context.id, context.primaryText].filter((part) => part && part.trim() !== "").join(" · ");
}

/**
 * Prompt handed to the Microsoft Copilot pane.
 * Uses only values already shown on the context chip.
 */
export function buildHandoffPrompt(context: RecordContext): string {
    const who = context.primaryText
        ? `${context.tableLabel} "${context.primaryText}" (${context.id || "no id"})`
        : `${context.tableLabel} ${context.id || "no id"}`;
    const fields = context.keyFields.map((field) => `${field.label}: ${field.value}`).join("; ");
    const detail = fields ? ` Key fields: ${fields}.` : "";
    return `Help me with ${who}.${detail}`;
}

/** Documented `updateContext` payload. `extendedContext` is the arbitrary pair list from Learn. */
export function buildPaneContext(context: RecordContext): { entity?: string; extendedContext: Record<string, unknown>[] } {
    return {
        ...(context.table ? { entity: context.table } : {}),
        extendedContext: [{
            table: context.table,
            recordId: context.id,
            subgrid: context.subgrid,
            primaryText: context.primaryText ?? "",
        }],
    };
}

export function threadKey(table: string, id: string): string {
    return `${table}\u001f${id}`;
}

export function formatCellValue(value: unknown): string | undefined {
    if (typeof value === "string") return nonEmpty(value);
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "object" && value !== null) {
        const record = value as Record<string, unknown>;
        if (typeof record["name"] === "string") return nonEmpty(record["name"]);
    }
    return undefined;
}

export function summarizeValue(value: string, max: number = MAX_VALUE_LENGTH): string {
    const trimmed = value.trim();
    if (trimmed.length <= max) return trimmed;
    return `${trimmed.slice(0, max - 1)}…`;
}

function collectKeyFields(input: RecordContextInput): RecordKeyField[] {
    const row = input.row ?? {};
    const columns = [...(input.columns ?? [])];
    columns.sort((left, right) => rankColumn(left) - rankColumn(right));

    const fields: RecordKeyField[] = [];
    const seen = new Set<string>();
    const push = (label: string, value: string | undefined): void => {
        if (!value) return;
        const shown = summarizeValue(value);
        const key = `${label}\u001f${shown}`;
        if (seen.has(key) || fields.length >= MAX_KEY_FIELDS) return;
        seen.add(key);
        fields.push({ label, value: shown });
    };

    for (const column of columns) {
        if (!column.name || column.name === "__rec_id") continue;
        push(column.displayName?.trim() || column.name, formatCellValue(row[column.name]));
    }

    if (input.cellField) push(input.cellField.label, input.cellField.value);
    return fields;
}

function rankColumn(column: ContextColumn): number {
    if (column.isPrimary) return 0;
    const name = column.name.toLowerCase();
    if (NAME_HINTS.some((hint) => name === hint || name.endsWith(hint))) return 1;
    return 2;
}

function primaryFromFields(input: RecordContextInput, fields: RecordKeyField[]): string | undefined {
    const primaryColumn = (input.columns ?? []).find((column) => column.isPrimary);
    if (primaryColumn) {
        const match = fields.find((field) => field.label === (primaryColumn.displayName?.trim() || primaryColumn.name));
        if (match) return match.value;
    }
    const hinted = (input.columns ?? []).find((column) => NAME_HINTS.some((hint) => column.name.toLowerCase().endsWith(hint)));
    if (hinted) {
        const match = fields.find((field) => field.label === (hinted.displayName?.trim() || hinted.name));
        if (match) return match.value;
    }
    return undefined;
}

function firstNonEmpty(...values: (string | undefined)[]): string | undefined {
    for (const value of values) {
        const text = value?.trim();
        if (text) return text;
    }
    return undefined;
}

function nonEmpty(value: string): string | undefined {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
}
