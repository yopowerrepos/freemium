import * as React from "react";
import {
    Button,
    Caption1,
    DrawerBody,
    DrawerHeader,
    DrawerHeaderTitle,
    Field,
    FluentProvider,
    IdPrefixProvider,
    MessageBar,
    MessageBarActions,
    MessageBarBody,
    OverlayDrawer,
    Portal,
    Spinner,
    Subtitle2,
    Text,
    Textarea,
    tokens,
} from "@fluentui/react-components";
import { IInputs } from "../generated/ManifestTypes";
import { AdaptiveCardView } from "./AdaptiveCardView";
import { CopilotDiagnostics } from "./CopilotDiagnostics";
import { contextChipLabel, hasAttachableContext } from "./context";
import { ClearGlyph, CloseGlyph, CopilotGlyph, DockGlyph, ErrorGlyph, ExpandGlyph, MinimizeGlyph, PaneGlyph, ShieldGlyph } from "./icons";
import { MarkdownView } from "./MarkdownView";
import { readM365CopilotPane } from "./m365Pane";
import { CopilotSessionState, CopilotSessionStore } from "./session";
import { measureTextSize, resolveHarnessTheme } from "./theme";
import { ChatMessage, COPILOT_PREVIEW_NOTE } from "./types";
import { CopilotActions, transcriptOf, useCopilotController, useCopilotSession } from "./useCopilotController";

export const CopilotExperience: React.FC<{
    context: ComponentFramework.Context<IInputs>;
    store: CopilotSessionStore;
    active: boolean;
}> = ({ context, store, active }) => {
    const actions = useCopilotController(store, context, active);
    const state = useCopilotSession(store);
    if (!active || !state.open || !state.record) return null;
    const prefix = state.ownerId ?? "yp-copilot-drawer";
    return (
        <IdPrefixProvider value={prefix}>
            <FluentProvider theme={resolveHarnessTheme(context)} style={{ background: "transparent" }}>
                <CopilotHarnessDrawer context={context} state={state} store={store} actions={actions} />
            </FluentProvider>
        </IdPrefixProvider>
    );
};

const CopilotHarnessDrawer: React.FC<{
    context: ComponentFramework.Context<IInputs>;
    state: CopilotSessionState;
    store: CopilotSessionStore;
    actions: CopilotActions;
}> = ({ context, state, store, actions }) => {
    const record = state.record;
    const messages = transcriptOf(state);
    const [draft, setDraft] = React.useState("");
    const endRef = React.useRef<HTMLDivElement | null>(null);
    const titleId = `${state.ownerId ?? "copilot"}-title`;

    React.useEffect(() => {
        setDraft("");
    }, [state.anchorKey]);

    React.useEffect(() => {
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
        endRef.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
    }, [messages.length, state.sending]);

    if (!record) return null;

    const fontSize = state.textSizePx ? `${state.textSizePx}px` : undefined;
    const handoffConfigured = state.config.handoffToM365Pane;
    const handoffReady = handoffConfigured && readM365CopilotPane() !== null;
    const extraFields = record.keyFields.filter((field) => field.value !== record.primaryText);
    const chip = contextChipLabel(record);
    const showContext = state.includeRecordContext && hasAttachableContext(record);
    const canRestoreContext = !state.includeRecordContext && hasAttachableContext(record);

    const submitDraft = (): void => {
        const text = draft.trim();
        if (!text) return;
        setDraft("");
        actions.sendPrompt(text);
    };

    const recordTitle = record.primaryText || record.tableLabel || "Copilot";
    const expanded = state.presentation === "drawer";
    const minimized = state.presentation === "minimized";
    const dockEdge = state.rtl ? { left: 16, right: "auto" as const } : { right: 16, left: "auto" as const };

    const headerButtons = (
        <div style={{ display: "flex", gap: 2 }}>
            {minimized ? (
                <Button appearance="subtle" aria-label="Restore Copilot" icon={<ExpandGlyph />} onClick={(event) => { event.stopPropagation(); store.restoreChat(); }} />
            ) : (
                <Button appearance="subtle" aria-label="Minimize Copilot" icon={<MinimizeGlyph />} onClick={() => store.minimizeChat()} />
            )}
            {expanded ? (
                <Button appearance="subtle" aria-label="Dock Copilot" icon={<DockGlyph />} onClick={() => store.dockChat()} />
            ) : (
                <Button appearance="subtle" aria-label="Expand Copilot" icon={<ExpandGlyph />} onClick={(event) => { event.stopPropagation(); store.expandChat(); }} />
            )}
            <Button appearance="subtle" aria-label="Close Copilot" icon={<CloseGlyph />} onClick={(event) => { event.stopPropagation(); store.close(); }} />
        </div>
    );

    const title = (
        <span id={titleId} style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <CopilotGlyph />
                <Subtitle2>Copilot</Subtitle2>
            </span>
            <Caption1 style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{recordTitle}</Caption1>
        </span>
    );

    if (minimized) {
        return (
            <Portal>
                <div
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby={titleId}
                    onClick={() => store.restoreChat()}
                    style={{
                        position: "fixed",
                        bottom: 16,
                        ...dockEdge,
                        zIndex: 1000000,
                        width: "min(320px, calc(100vw - 24px))",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "8px 8px 8px 12px",
                        background: tokens.colorNeutralBackground1,
                        color: tokens.colorNeutralForeground1,
                        border: `1px solid ${tokens.colorNeutralStroke1}`,
                        borderRadius: 12,
                        boxShadow: "0 8px 28px rgba(0, 0, 0, 0.28)",
                        cursor: "pointer",
                        fontSize,
                    }}
                >
                    {title}
                    {headerButtons}
                </div>
            </Portal>
        );
    }

    const panel = (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize, minHeight: 0, flex: 1 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <Button
                        appearance="outline"
                        icon={<ClearGlyph />}
                        onClick={() => store.clearActive()}
                        disabled={messages.length === 0 && !state.banner}
                    >
                        Clear
                    </Button>
                    {handoffConfigured ? (
                        <Button
                            appearance="outline"
                            icon={<PaneGlyph />}
                            disabled={!handoffReady || state.sending || !record.id}
                            title={handoffReady ? "Open this record in the Microsoft Copilot pane" : "The Microsoft Copilot pane APIs are not available in this app."}
                            onClick={() => actions.handoff()}
                        >
                            Open in Copilot pane
                        </Button>
                    ) : null}
                </div>

                {state.config.showDiagnostics ? (
                    <CopilotDiagnostics context={context} idPrefix={state.ownerId ?? "copilot"} />
                ) : null}

                {showContext ? (
                    <div role="group" aria-label="Record context" style={{ display: "flex", flexDirection: "column", gap: 6, padding: 8, border: `1px solid ${tokens.colorNeutralStroke1}`, borderRadius: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                            <Text weight="semibold" size={200}>{chip || record.tableLabel || "Record"}</Text>
                            <Button appearance="subtle" aria-label="Remove record context" onClick={() => store.setIncludeRecordContext(false)}>
                                Remove
                            </Button>
                        </div>
                        <Caption1>Shown for this row. Messages are sent as typed so a topic trigger still matches. Events still use this row.</Caption1>
                        {extraFields.length > 0 ? (
                            <dl style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: 0 }}>
                                {extraFields.map((field) => (
                                    <div key={`${field.label}\u001f${field.value}`}>
                                        <dt style={{ display: "inline", fontWeight: 600 }}>{field.label}: </dt>
                                        <dd style={{ display: "inline", margin: 0 }}>{field.value}</dd>
                                    </div>
                                ))}
                            </dl>
                        ) : null}
                    </div>
                ) : canRestoreContext ? (
                    <div>
                        <Button appearance="subtle" onClick={() => store.setIncludeRecordContext(true)}>
                            Include record context
                        </Button>
                    </div>
                ) : null}

                {state.config.events.length > 0 ? (
                    <div role="group" aria-label="Copilot events" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {state.config.events.map((event) => (
                            <Button
                                key={event.event}
                                size="small"
                                appearance="outline"
                                disabled={state.sending || !record.id}
                                title={event.tooltip || event.label}
                                onClick={() => actions.runEvent(event.event, event.label)}
                            >
                                {event.label}
                            </Button>
                        ))}
                    </div>
                ) : null}

                {state.banner ? (
                    <MessageBar intent={state.bannerIntent}>
                        <MessageBarBody>{state.banner}</MessageBarBody>
                        <MessageBarActions>
                            <Button appearance="subtle" aria-label="Dismiss message" onClick={() => store.setBanner(null)}>Dismiss</Button>
                        </MessageBarActions>
                    </MessageBar>
                ) : null}

                <div role="log" aria-live="polite" aria-relevant="additions" aria-busy={state.sending} style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
                    {messages.length === 0 && !state.sending ? (
                        <Text size={200}>{emptyHint(state)}</Text>
                    ) : null}
                    {messages.map((message) => (
                        <MessageBubble
                            key={message.id}
                            message={message}
                            disabled={state.sending}
                            onConsent={actions.respondToConsent}
                            onSuggested={actions.sendAgentReply}
                        />
                    ))}
                    {state.sending ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }} role="status">
                            <Spinner size="tiny" label="Copilot is responding" />
                        </div>
                    ) : null}
                    <div ref={endRef} />
                </div>

                {state.config.allowFreeText ? (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            submitDraft();
                        }}
                        style={{ display: "flex", flexDirection: "column", gap: 8 }}
                    >
                        <Field label="Message">
                            <Textarea
                                value={draft}
                                placeholder={showContext ? "Ask about this record" : "Message Copilot"}
                                aria-label="Message to Copilot"
                                disabled={state.sending}
                                resize="vertical"
                                onChange={(_event, data) => setDraft(data.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" && !event.shiftKey) {
                                        event.preventDefault();
                                        submitDraft();
                                    }
                                }}
                            />
                        </Field>
                        <Button appearance="primary" type="submit" disabled={state.sending || draft.trim() === ""}>
                            Send
                        </Button>
                    </form>
                ) : (
                    <Caption1>Free-text prompts are turned off for this column.</Caption1>
                )}
            </div>
    );

    if (!expanded) {
        return (
            <Portal>
                <div
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby={titleId}
                    onKeyDown={(event) => {
                        if (event.key === "Escape") {
                            event.stopPropagation();
                            store.close();
                        }
                    }}
                    style={{
                        position: "fixed",
                        bottom: 16,
                        ...dockEdge,
                        zIndex: 1000000,
                        width: "min(380px, calc(100vw - 24px))",
                        height: "min(500px, calc(100vh - 24px))",
                        display: "flex",
                        flexDirection: "column",
                        background: tokens.colorNeutralBackground1,
                        color: tokens.colorNeutralForeground1,
                        border: `1px solid ${tokens.colorNeutralStroke1}`,
                        borderRadius: 12,
                        boxShadow: "0 8px 28px rgba(0, 0, 0, 0.28)",
                        overflow: "hidden",
                        fontSize,
                    }}
                >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "10px 8px 0 12px" }}>
                        {title}
                        {headerButtons}
                    </div>
                    <Caption1 style={{ padding: "0 12px" }}>{COPILOT_PREVIEW_NOTE}</Caption1>
                    <div style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1, overflow: "auto", padding: 12 }}>
                        {panel}
                    </div>
                </div>
            </Portal>
        );
    }

    return (
        <OverlayDrawer
            open
            position={state.rtl ? "start" : "end"}
            size="medium"
            modalType="non-modal"
            inertTrapFocus={false}
            aria-labelledby={titleId}
            style={{ fontSize }}
            onOpenChange={(_event, data) => {
                if (!data.open) store.close();
            }}
        >
            <DrawerHeader>
                <DrawerHeaderTitle action={headerButtons}>
                    {title}
                </DrawerHeaderTitle>
                <Caption1>{COPILOT_PREVIEW_NOTE}</Caption1>
            </DrawerHeader>
            <DrawerBody style={{ display: "flex", flexDirection: "column", gap: 12, fontSize }}>
                {panel}
            </DrawerBody>
        </OverlayDrawer>
    );
};

const MessageBubble: React.FC<{
    message: ChatMessage;
    disabled: boolean;
    onConsent: CopilotActions["respondToConsent"];
    onSuggested: CopilotActions["sendAgentReply"];
}> = ({ message, disabled, onConsent, onSuggested }) => {
    const mine = message.role === "user";
    const isError = message.kind === "error";
    const isConsent = message.kind === "consent" && message.consent;
    const isNotice = message.kind === "notice";
    const background = mine
        ? tokens.colorBrandBackground
        : isError
            ? tokens.colorStatusDangerBackground1
            : isConsent
                ? tokens.colorStatusWarningBackground1
                : tokens.colorNeutralBackground3;
    const color = mine ? tokens.colorNeutralForegroundOnBrand : tokens.colorNeutralForeground1;
    const locked = Boolean(isConsent && message.consent && message.consent.state !== "open" && message.consent.state !== "failed");

    return (
        <div style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start" }}>
            <div style={{ maxWidth: "90%", background, color, borderRadius: 12, padding: "8px 12px" }}>
                {isError ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                        <ErrorGlyph />
                        <span>Error</span>
                    </div>
                ) : null}
                {isConsent ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                        <ShieldGlyph />
                        <span>Permission required</span>
                    </div>
                ) : null}
                {isNotice ? <Text size={200} weight="semibold">No reply</Text> : null}
                {!mine && !isError && !isConsent && !isNotice ? <Text size={200} weight="semibold">Copilot</Text> : null}
                <MessageBody message={message} disabled={disabled || locked} onSuggested={onSuggested} />
                {isConsent && message.consent ? (
                    message.consent.state === "pending" ? (
                        <Text size={200}>Waiting for Copilot…</Text>
                    ) : message.consent.choice && message.consent.state !== "open" ? (
                        <Text size={200}>You chose {message.consent.choice}.</Text>
                    ) : (
                        <div role="group" aria-label="Consent" style={{ display: "flex", gap: 8, marginTop: 8 }}>
                            <Button
                                appearance="primary"
                                disabled={disabled || !message.consent.replyToId}
                                aria-label="Allow the agent to continue"
                                onClick={() => onConsent(message.id, "Allow")}
                            >
                                Allow
                            </Button>
                            <Button
                                appearance="outline"
                                disabled={disabled}
                                aria-label="Cancel the request"
                                onClick={() => onConsent(message.id, "Cancel")}
                            >
                                Cancel
                            </Button>
                        </div>
                    )
                ) : null}
                {!message.consent?.replyToId && isConsent ? (
                    <Caption1>Allow is unavailable because this card has no reply id.</Caption1>
                ) : null}
                <Caption1 style={{ display: "block", textAlign: "end" }}>
                    {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </Caption1>
            </div>
        </div>
    );
};

const MessageBody: React.FC<{
    message: ChatMessage;
    disabled: boolean;
    onSuggested: (title: string) => void;
}> = ({ message, disabled, onSuggested }) => {
    return (
        <div>
            {message.kind === "adaptiveCard" && message.adaptiveCard ? (
                <div>
                    {message.content ? <MarkdownView source={message.content} /> : null}
                    <AdaptiveCardView card={message.adaptiveCard} disabled={disabled} onSubmit={onSuggested} />
                </div>
            ) : message.kind === "structured" ? (
                <div>
                    <Text weight="semibold">{message.content}</Text>
                    {message.structuredFields?.map((field) => (
                        <div key={`${field.label}\u001f${field.value}`}>
                            <span style={{ fontWeight: 600 }}>{field.label}: </span>
                            <span>{field.value}</span>
                        </div>
                    ))}
                </div>
            ) : message.textFormat === "markdown" ? (
                <MarkdownView source={message.content} />
            ) : message.textFormat === "xml" ? (
                <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{message.content}</pre>
            ) : (
                <Text size={200} style={{ whiteSpace: "pre-wrap", display: "block" }}>{message.content}</Text>
            )}
            {message.suggestedActions && message.suggestedActions.length > 0 ? (
                <div role="group" aria-label="Suggested replies" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                    {message.suggestedActions.map((title) => (
                        <Button key={title} size="small" appearance="outline" disabled={disabled} onClick={() => onSuggested(title)}>
                            {title}
                        </Button>
                    ))}
                </div>
            ) : null}
        </div>
    );
};

function emptyHint(state: CopilotSessionState): string {
    if (state.config.allowFreeText && state.config.events.length === 0) {
        return "Type a message to start. No event is required.";
    }
    if (state.config.allowFreeText) {
        return "Type a message, or choose an event.";
    }
    return "Choose an event to start.";
}

export function useMeasuredTextSize(store: CopilotSessionStore): (element: HTMLElement | null) => void {
    return React.useCallback((element: HTMLElement | null) => {
        if (!element) return;
        const px = measureTextSize(element);
        if (px) store.setTextSize(px);
    }, [store]);
}
