export interface _903AnyCopilotExecuteEvent {
    events?: CopilotExecuteEventOption[];
    /** Event name from `events`. It runs on open only when `autoRunDefaultEvent` is true. */
    defaultEvent?: string;
    /** When true, `defaultEvent` runs once as an empty transcript opens. Default false. */
    autoRunDefaultEvent?: boolean;
    /** Shows the composer. Suggested replies from the agent are separate from this flag. */
    allowFreeText?: boolean;
    /** Shows "Open in Copilot pane" when the host has the GA Microsoft Copilot pane APIs. */
    handoffToM365Pane?: boolean;
    /** Shows the maker diagnostics section. Default false. Does not select an agent. */
    showDiagnostics?: boolean;
    /** dock is the bottom-right chat. drawer is the full-height panel. Default dock. */
    displayMode?: "dock" | "drawer";
}

export interface CopilotExecuteEventOption {
    event: string;
    label: string;
    tooltip?: string;
}
