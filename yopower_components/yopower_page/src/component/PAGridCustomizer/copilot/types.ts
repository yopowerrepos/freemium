import { AdaptiveCard } from "../models/common/CopilotResponse";

/** One turn kept in the in-memory session transcript. */
export interface ChatMessage {
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    createdAt: number;
    kind: "text" | "error" | "consent" | "adaptiveCard" | "structured" | "notice";
    textFormat?: "plain" | "markdown" | "xml";
    adaptiveCard?: AdaptiveCard;
    /** Agent-offered replies. The visible title is what would be sent back. */
    suggestedActions?: string[];
    structuredFields?: { label: string; value: string }[];
    consent?: {
        replyToId: string;
        state: "open" | "pending" | "allowed" | "cancelled" | "failed";
        choice?: "Allow" | "Cancel";
    };
}

export interface CopilotEventOption {
    event: string;
    label: string;
    tooltip?: string;
}

/** Column Definition parameters for customizer 903, after validation. */
export interface CopilotColumnConfig {
    events: CopilotEventOption[];
    /** Named event used only when `autoRunDefaultEvent` is true. */
    defaultEvent?: string;
    /**
     * When true, `defaultEvent` runs once as the drawer opens on an empty transcript.
     * Omitted or false leaves the composer idle so the user can chat first.
     */
    autoRunDefaultEvent: boolean;
    allowFreeText: boolean;
    handoffToM365Pane: boolean;
    /** Maker-only diagnostics. Hidden unless this is true. */
    showDiagnostics: boolean;
    /** dock is the compact bottom-right window. drawer is the full-height panel. */
    displayMode: "dock" | "drawer";
}

export interface RecordKeyField {
    label: string;
    value: string;
}

/** What the drawer shows, and what executeEvent is grounded on. */
export interface RecordContext {
    table: string;
    id: string;
    subgrid: string;
    /** Logical name, or the metadata display name when the platform returns one. */
    tableLabel: string;
    primaryText?: string;
    keyFields: RecordKeyField[];
}

export interface ContextColumn {
    name: string;
    displayName?: string;
    isPrimary?: boolean;
}

export const COPILOT_HOST_ID = "yp-copilot-host";

export const COPILOT_UNAVAILABLE_MESSAGE =
    "Copilot Agent APIs are not available in this app. They are a preview platform feature and need an app assistant or Copilot Studio agent bound to the model-driven app.";

export const COPILOT_PREVIEW_NOTE = "Preview. Agent APIs are not for production use.";

export const CONSENT_CONTINUATION_UNSUPPORTED =
    "Copilot did not accept the consent continuation. Allow was not applied. The published Agent API only documents executePrompt with a text prompt.";
