import { IInputs } from "../generated/ManifestTypes";
import { getErrorMessage, getOptionalXrm, getPlatformContext, XrmPaneAgent } from "../platform";

/**
 * Maker diagnostics.
 *
 * PCF Agent APIs expose executeEvent and executePrompt only. They use one agent:
 * the app assistant, or Copilot in Dynamics 365 Sales when the app has Lead and Opportunity.
 * There is no API that returns that binding.
 * getCurrentAgent describes the Microsoft Copilot side pane ({ agentId, mode }), not that binding.
 * https://learn.microsoft.com/en-us/power-apps/developer/component-framework/bring-intelligence-using-agent-apis
 */

export const AGENT_API_LEARN_URL =
    "https://learn.microsoft.com/en-us/power-apps/developer/component-framework/bring-intelligence-using-agent-apis";

export const DIAGNOSTIC_NOTE =
    "executeEvent and executePrompt use one agent: the app assistant selected in the app designer, or Copilot in Dynamics 365 Sales when the app includes Lead and Opportunity. This section does not read that binding and cannot change it. The pane agent below is the Microsoft Copilot side pane, which is a different agent.";

/** Active bot rows only. statecode 0 is Active. Capped so the drawer stays small. */
export const ACTIVE_BOTS_QUERY =
    "?$select=botid,name,schemaname,publishedon&$filter=statecode eq 0&$orderby=name asc&$top=25";

export const BOT_SELECT = "?$select=name,schemaname";

export interface AgentApiProbe {
    present: boolean;
    executeEvent: boolean;
    executePrompt: boolean;
}

export interface BotSummary {
    id: string;
    name: string;
    schemaName: string;
    publishedOn: string;
}

export interface PaneDiagnostic {
    enabled: "yes" | "no" | "unknown";
    enabledDetail: string;
    kind: "host-missing" | "disabled" | "unknown" | "mainline" | "agent" | "error";
    agentId: string;
    mode: string;
    name: string;
    schemaName: string;
    lookupDetail: string;
}

export interface DiagnosticSnapshot {
    agentApis: AgentApiProbe;
    pane: PaneDiagnostic;
    note: string;
}

export interface BotListResult {
    agents: BotSummary[];
    message: string;
}

const GUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function probeAgentApis(copilot: { executeEvent?: unknown; executePrompt?: unknown } | null | undefined): AgentApiProbe {
    return {
        present: Boolean(copilot),
        executeEvent: typeof copilot?.executeEvent === "function",
        executePrompt: typeof copilot?.executePrompt === "function",
    };
}

export function isBotGuid(value: string | null | undefined): boolean {
    if (!value) return false;
    return GUID.test(value.trim().replace(/[{}]/g, ""));
}

export function normalizeBotId(value: string): string {
    return value.trim().replace(/[{}]/g, "");
}

export function readBotSummary(record: Record<string, unknown> | null | undefined, fallbackId = ""): BotSummary | null {
    if (!record) return null;
    const rawId = typeof record["botid"] === "string" && record["botid"].trim() ? record["botid"].trim() : fallbackId;
    if (!rawId) return null;
    return {
        id: rawId,
        name: typeof record["name"] === "string" && record["name"].trim() ? record["name"].trim() : "(no name)",
        schemaName: typeof record["schemaname"] === "string" ? record["schemaname"] : "",
        publishedOn: formatPublished(record["publishedon"]),
    };
}

export function readBotList(records: unknown): BotSummary[] {
    if (!Array.isArray(records)) return [];
    const agents: BotSummary[] = [];
    for (const item of records) {
        if (typeof item !== "object" || item === null) continue;
        const summary = readBotSummary(item as Record<string, unknown>);
        if (summary) agents.push(summary);
    }
    return agents;
}

export function describeMode(mode: string | null | undefined): string {
    if (mode === "agentPage") return "Agent page";
    if (mode === "mentioned") return "Mentioned";
    if (mode === null || mode === undefined || mode === "") return "None";
    return mode;
}

export function classifyPaneAgent(input: {
    hostPresent: boolean;
    enabled: boolean | null;
    enabledError?: string;
    agent: XrmPaneAgent | null | undefined;
    agentError?: string;
    bot: BotSummary | null;
    lookupError?: string;
    lookupSkipped?: string;
}): PaneDiagnostic {
    if (!input.hostPresent) {
        return {
            enabled: "unknown",
            enabledDetail: "Microsoft Copilot pane methods are not on this host.",
            kind: "host-missing",
            agentId: "Not available",
            mode: "Not available",
            name: "Not available",
            schemaName: "Not available",
            lookupDetail: "No pane agent to look up.",
        };
    }
    if (input.enabledError) {
        return emptyPane("unknown", input.enabledError, "error", input.enabledError);
    }
    if (input.enabled === false) {
        return emptyPane("no", "Microsoft Copilot is not enabled in this environment.", "disabled", "Pane agent was not requested.");
    }
    if (input.enabled === null) {
        return emptyPane("unknown", "isM365CopilotEnabled is not on this host.", "host-missing", "No pane agent to look up.");
    }
    if (input.agentError) {
        return {
            enabled: "yes",
            enabledDetail: "Microsoft Copilot is enabled.",
            kind: "error",
            agentId: "Not read",
            mode: "Not read",
            name: "Not read",
            schemaName: "Not read",
            lookupDetail: input.agentError,
        };
    }
    if (!input.agent) {
        return {
            enabled: "yes",
            enabledDetail: "Microsoft Copilot is enabled.",
            kind: "unknown",
            agentId: "Not known yet",
            mode: "Not known yet",
            name: "Not known yet",
            schemaName: "Not known yet",
            lookupDetail: "getCurrentAgent returned no agent. The pane state is not known yet.",
        };
    }
    if (!input.agent.agentId) {
        return {
            enabled: "yes",
            enabledDetail: "Microsoft Copilot is enabled.",
            kind: "mainline",
            agentId: "None",
            mode: describeMode(input.agent.mode),
            name: "Mainline Microsoft Copilot",
            schemaName: "None",
            lookupDetail: "No pane agent is active. This is not the Agent API binding.",
        };
    }
    const lookupDetail = input.lookupSkipped
        ?? input.lookupError
        ?? (input.bot ? "Name and schema name were read from the bot table." : "The bot row was not found.");
    return {
        enabled: "yes",
        enabledDetail: "Microsoft Copilot is enabled.",
        kind: "agent",
        agentId: input.agent.agentId,
        mode: describeMode(input.agent.mode),
        name: input.bot?.name ?? "Not resolved",
        schemaName: input.bot?.schemaName || "Not resolved",
        lookupDetail,
    };
}

export async function loadCopilotDiagnostics(context: ComponentFramework.Context<IInputs>): Promise<DiagnosticSnapshot> {
    const copilot = getPlatformContext(context).copilot;
    const host = getOptionalXrm()?.Copilot;
    let enabled: boolean | null = null;
    let enabledError: string | undefined;
    if (!host || typeof host.isM365CopilotEnabled !== "function") {
        enabled = null;
    } else {
        try {
            enabled = await host.isM365CopilotEnabled();
        } catch (error) {
            enabledError = getErrorMessage(error);
        }
    }

    let agent: XrmPaneAgent | null | undefined;
    let agentError: string | undefined;
    if (enabled === true && host && typeof host.getCurrentAgent === "function") {
        try {
            agent = await host.getCurrentAgent();
        } catch (error) {
            agentError = getErrorMessage(error);
        }
    } else if (enabled === true && (!host || typeof host.getCurrentAgent !== "function")) {
        agentError = "getCurrentAgent is not on this host.";
    }

    let bot: BotSummary | null = null;
    let lookupError: string | undefined;
    let lookupSkipped: string | undefined;
    const agentId = agent?.agentId;
    if (agentId && !agentError) {
        if (!isBotGuid(agentId)) {
            lookupSkipped = "This pane agent id is not a Dataverse bot guid, so the bot table was not queried.";
        } else {
            const looked = await lookupBot(context, agentId);
            bot = looked.bot;
            lookupError = looked.error;
        }
    }

    return {
        agentApis: probeAgentApis(copilot),
        pane: classifyPaneAgent({
            hostPresent: Boolean(host),
            enabled,
            ...(enabledError ? { enabledError } : {}),
            agent: agent ?? null,
            ...(agentError ? { agentError } : {}),
            bot,
            ...(lookupError ? { lookupError } : {}),
            ...(lookupSkipped ? { lookupSkipped } : {}),
        }),
        note: DIAGNOSTIC_NOTE,
    };
}

export async function listEnvironmentAgents(context: ComponentFramework.Context<IInputs>): Promise<BotListResult> {
    if (typeof context.webAPI?.retrieveMultipleRecords !== "function") {
        return { agents: [], message: "Web API is not available in this host." };
    }
    try {
        const response = await context.webAPI.retrieveMultipleRecords("bot", ACTIVE_BOTS_QUERY);
        const agents = readBotList(response?.entities);
        const message = agents.length === 0
            ? "No active agents were returned. This list is the environment bot table, not the app binding."
            : agents.length >= 25
                ? "Showing 25 active agents from the bot table. There may be more. This is not the app binding."
                : `Showing ${agents.length} active agent${agents.length === 1 ? "" : "s"} from the bot table. This is not the app binding.`;
        return { agents, message };
    } catch (error) {
        return { agents: [], message: botReadError(error) };
    }
}

async function lookupBot(context: ComponentFramework.Context<IInputs>, agentId: string): Promise<{ bot: BotSummary | null; error?: string }> {
    if (typeof context.webAPI?.retrieveRecord !== "function") {
        return { bot: null, error: "Web API is not available, so the pane agent was not resolved." };
    }
    try {
        const record = await context.webAPI.retrieveRecord("bot", normalizeBotId(agentId), BOT_SELECT);
        const bot = readBotSummary(record as Record<string, unknown>, normalizeBotId(agentId));
        return { bot };
    } catch (error) {
        return { bot: null, error: botReadError(error) };
    }
}

export function botReadError(error: unknown): string {
    const message = getErrorMessage(error);
    if (/prvReadbot|privilege|permission|0x80040220|0x80048d19/i.test(message)) {
        return `The bot table is not readable for this user. ${message}`;
    }
    return `The bot table could not be read. ${message}`;
}

function formatPublished(value: unknown): string {
    if (typeof value !== "string" || value.trim() === "") return "Not published";
    const parsed = Date.parse(value);
    if (Number.isNaN(parsed)) return value;
    return new Date(parsed).toISOString();
}

function emptyPane(enabled: PaneDiagnostic["enabled"], detail: string, kind: PaneDiagnostic["kind"], lookupDetail: string): PaneDiagnostic {
    return {
        enabled,
        enabledDetail: detail,
        kind,
        agentId: "Not available",
        mode: "Not available",
        name: "Not available",
        schemaName: "Not available",
        lookupDetail,
    };
}
