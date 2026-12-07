/**
 * Microsoft Copilot pane handoff.
 *
 * Learn documents these as generally available Client API methods:
 * isM365CopilotEnabled, openM365CopilotPanel, sendPromptToM365Copilot, updateContext.
 * They are not part of the PCF typings. The host object is read through getOptionalXrm.
 * If the methods are missing, the handoff stays disabled.
 */

import { getOptionalXrm } from "../platform";

export interface M365CopilotPane {
    isM365CopilotEnabled(): Promise<boolean>;
    openM365CopilotPanel(): Promise<void>;
    sendPromptToM365Copilot(promptText: string, options?: M365PromptOptions): Promise<void>;
    updateContext?(context: M365PaneContext): Promise<void>;
}

export interface M365PromptOptions {
    gptId?: string;
    autoSubmit?: boolean;
}

export interface M365PaneContext {
    entity?: string;
    extendedContext?: Record<string, unknown>[];
}

export function readM365CopilotPane(): M365CopilotPane | null {
    const copilot = getOptionalXrm()?.Copilot;
    if (!copilot) return null;
    if (typeof copilot.isM365CopilotEnabled !== "function") return null;
    if (typeof copilot.openM365CopilotPanel !== "function") return null;
    if (typeof copilot.sendPromptToM365Copilot !== "function") return null;
    return copilot as M365CopilotPane;
}

export const PANE_UNAVAILABLE_MESSAGE =
    "The Microsoft Copilot pane is not available in this app. The pane APIs are not on the current host.";

export const PANE_DISABLED_MESSAGE =
    "Microsoft Copilot is not enabled in this environment, so the pane was not opened.";
