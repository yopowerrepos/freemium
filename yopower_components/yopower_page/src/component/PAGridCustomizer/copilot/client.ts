import { IInputs } from "../generated/ManifestTypes";
import { CopilotAgentApi, getPlatformContext } from "../platform";
import { CopilotConsentContinuation } from "./consent";
import { COPILOT_UNAVAILABLE_MESSAGE } from "./types";

export function readCopilotAgent(context: ComponentFramework.Context<IInputs>): CopilotAgentApi | null {
    const copilot = getPlatformContext(context).copilot;
    if (!copilot) return null;
    if (typeof copilot.executeEvent !== "function" || typeof copilot.executePrompt !== "function") return null;
    return copilot;
}

export function copilotUnavailableMessage(): string {
    return COPILOT_UNAVAILABLE_MESSAGE;
}

/**
 * Continues an Allow choice. Public Learn types `executePrompt` as a string, so this
 * call is the fixed consent activity the running harness already used. Callers must
 * catch failures and tell the user the preview API rejected it.
 */
export function executeConsent(api: CopilotAgentApi, continuation: CopilotConsentContinuation): Promise<unknown> {
    const executePrompt = api.executePrompt as (input: string | CopilotConsentContinuation) => Promise<unknown>;
    return executePrompt(continuation);
}

export interface PrimaryNameResult {
    primaryText?: string;
    tableLabel?: string;
}

/** One Web API read of the primary name. Failures degrade to the grid columns already on the chip. */
export async function loadPrimaryName(
    context: ComponentFramework.Context<IInputs>,
    table: string,
    id: string,
): Promise<PrimaryNameResult> {
    const normalizedId = id.replace(/[{}]/g, "").trim();
    if (!table.trim() || !normalizedId) return {};

    let attribute: { name: string; tableLabel?: string } | undefined;
    try {
        attribute = await readPrimaryAttribute(context, table);
    } catch {
        return {};
    }
    if (!attribute) return {};

    const described: PrimaryNameResult = attribute.tableLabel ? { tableLabel: attribute.tableLabel } : {};
    if (typeof context.webAPI.retrieveRecord !== "function") return described;

    try {
        const record = await context.webAPI.retrieveRecord(table, normalizedId, `?$select=${attribute.name}`);
        const raw = record[attribute.name];
        const primaryText = typeof raw === "string" ? raw.trim() : "";
        return primaryText ? { ...described, primaryText } : described;
    } catch {
        return described;
    }
}

async function readPrimaryAttribute(
    context: ComponentFramework.Context<IInputs>,
    table: string,
): Promise<{ name: string; tableLabel?: string } | undefined> {
    if (typeof context.utils.getEntityMetadata !== "function") return undefined;
    const metadata = await context.utils.getEntityMetadata(table);
    const name = metadata["PrimaryNameAttribute"];
    if (typeof name !== "string" || name.trim() === "") return undefined;
    return { name: name.trim(), tableLabel: readTableLabel(metadata) };
}

function readTableLabel(metadata: ComponentFramework.PropertyHelper.EntityMetadata): string | undefined {
    const display = metadata["DisplayName"];
    if (typeof display === "string" && display.trim()) return display.trim();
    if (typeof display === "object" && display !== null && "UserLocalizedLabel" in display) {
        const label = (display as { UserLocalizedLabel?: { Label?: unknown } }).UserLocalizedLabel?.Label;
        if (typeof label === "string" && label.trim()) return label.trim();
    }
    return undefined;
}
