import { IInputs } from "./generated/ManifestTypes";
import { CopilotResponse } from "./models/common/CopilotResponse";
import { NavigateToSize } from "./models/common/NavigateToSize";

/**
 * Typings for the members of the platform (Xrm and the PCF context) used by the customizers
 * that are available at runtime but not exposed by the official PCF typings.
 */

export interface XrmPageInput {
    pageType: "entityrecord" | "entitylist" | "webresource";
    entityName?: string;
    entityId?: string;
    formId?: string;
    tabName?: string;
    viewId?: string;
    viewType?: string;
    webresourceName?: string;
    data?: string;
}

export interface XrmNavigationOptions {
    target: number;
    position?: number;
    height?: NavigateToSize | number;
    width?: NavigateToSize | number;
}

export interface XrmSidePaneOptions {
    paneId: string;
    canClose: boolean;
    imageSrc: string;
    hideHeader: boolean;
    isSelected?: boolean;
    width: number;
}

export interface XrmSidePane {
    close(): Promise<void>;
    navigate(pageInput: XrmPageInput): Promise<void>;
}

/** Microsoft Copilot side pane. These methods are not the PCF Agent APIs. */
export interface XrmCopilotHost {
    isM365CopilotEnabled?: () => Promise<boolean>;
    /** Resolves to the pane agent, or undefined when that state is not known yet. */
    getCurrentAgent?: () => Promise<XrmPaneAgent | undefined>;
    openM365CopilotPanel?: () => Promise<void>;
    sendPromptToM365Copilot?: (promptText: string, options?: { gptId?: string; autoSubmit?: boolean }) => Promise<void>;
    updateContext?: (context: { entity?: string; extendedContext?: Record<string, unknown>[] }) => Promise<void>;
}

/** Active agent in the Microsoft Copilot pane. `agentId` and `mode` are null on mainline Copilot. */
export interface XrmPaneAgent {
    agentId: string | null;
    mode: string | null;
}

export interface XrmApi {
    Navigation: {
        navigateTo(pageInput: XrmPageInput, navigationOptions?: XrmNavigationOptions): Promise<unknown>;
    };
    App: {
        sidePanes: {
            getPane(paneId: string): XrmSidePane | undefined;
            createPane(options: XrmSidePaneOptions): Promise<XrmSidePane>;
        };
    };
    Copilot?: XrmCopilotHost;
}

/** Request executed through the undocumented webAPI.execute (custom API / action) */
export interface ExecuteRequest {
    getMetadata(): {
        boundParameter: string | null;
        parameterTypes: Record<string, { typeName: string; structuralProperty: number }>;
        operationType: number;
        operationName: string;
    };
    [parameter: string]: unknown;
}

/**
 * Documented PCF Agent APIs (preview): executeEvent(eventName, eventParameters)
 * and executePrompt(promptText). `copilot` is optional because the preview surface
 * is missing when the app has no Copilot Studio / app-assistant agent.
 */
export interface CopilotAgentApi {
    executeEvent(eventName: string, parameters: Record<string, string>): Promise<CopilotResponse[]>;
    executePrompt(promptText: string): Promise<CopilotResponse[]>;
}

/** PCF context including the members available at runtime that are missing on the official typings */
export type PlatformContext = ComponentFramework.Context<IInputs> & {
    page: { getClientUrl(): string };
    factory: ComponentFramework.Factory & { fireEvent(eventName: string, params: unknown): void };
    webAPI: ComponentFramework.WebApi & { execute(request: ExecuteRequest): Promise<Response> };
    utils: ComponentFramework.Utility & { getParentControlName?(): string };
    userSettings: ComponentFramework.UserSettings & { aadObjectId: string };
    copilot?: CopilotAgentApi;
    cards?: { _customControlProperties?: { descriptor?: { Parameters?: { TargetEntityType?: string } } } };
    navigation: ComponentFramework.Navigation & { _customControlProperties?: { contextToken?: { entityTypeName?: string } } };
};

export function getOptionalXrm(): XrmApi | undefined {
    return (window as unknown as { Xrm?: XrmApi }).Xrm;
}

export function getXrm(): XrmApi {
    return getOptionalXrm() as XrmApi;
}

export function getPlatformContext(context: ComponentFramework.Context<IInputs>): PlatformContext {
    return context as PlatformContext;
}

/** Returns the message of anything thrown (Error, Dataverse error object or plain value) */
export function getErrorMessage(error: unknown): string {
    if (typeof error === "object" && error !== null && "message" in error)
        return String((error as { message: unknown }).message);
    return String(error);
}
