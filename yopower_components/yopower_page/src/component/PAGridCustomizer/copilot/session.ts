import { responsesToMessages } from "./classify";
import { threadKey } from "./context";
import { ParsedCopilotConfig } from "./config";
import { ChatMessage, CopilotColumnConfig, COPILOT_HOST_ID, RecordContext } from "./types";

export interface ThreadState {
    messages: ChatMessage[];
    autoRan: boolean;
    primaryLoading: boolean;
    primaryLoaded: boolean;
    /** When false, free-text prompts for this thread omit the record chip. */
    includeRecordContext: boolean;
}

export interface CopilotSessionState {
    open: boolean;
    anchorKey: string | null;
    table: string;
    id: string;
    subgrid: string;
    rtl: boolean;
    sending: boolean;
    banner: string | null;
    bannerIntent: "info" | "warning" | "error";
    config: CopilotColumnConfig;
    record: RecordContext | null;
    threads: Record<string, ThreadState>;
    textSizePx: number | null;
    hostMounted: boolean;
    ownerId: string | null;
    pendingAutoEvent: { event: string; label: string } | null;
    /** Bumped by Clear so a response that arrives afterwards is not appended. */
    epoch: number;
    includeRecordContext: boolean;
    /** dock, the full-height drawer, or a minimized bar. One window for the grid. */
    presentation: "dock" | "drawer" | "minimized";
    /** Where minimize returns. Switching rows does not open a second window. */
    restorePresentation: "dock" | "drawer";
}

export interface OpenCopilotRequest {
    table: string;
    id: string;
    subgrid: string;
    rtl: boolean;
    parsed: ParsedCopilotConfig;
    record: RecordContext;
    ownerId: string;
}

export interface CopilotSessionStore {
    getState(): CopilotSessionState;
    subscribe(listener: () => void): () => void;
    openFor(request: OpenCopilotRequest): void;
    close(): void;
    clearActive(): void;
    setTextSize(px: number): void;
    setHostMounted(mounted: boolean): void;
    registerRenderer(id: string): void;
    unregisterRenderer(id: string): void;
    setReturnFocus(focus: (() => void) | null): void;
    restoreFocus(): void;
    consumePendingAutoEvent(): { event: string; label: string } | null;
    setSending(sending: boolean): void;
    setBanner(message: string | null, intent?: CopilotSessionState["bannerIntent"]): void;
    setIncludeRecordContext(included: boolean): void;
    minimizeChat(): void;
    expandChat(): void;
    dockChat(): void;
    restoreChat(): void;
    append(key: string, message: ChatMessage): void;
    appendMany(key: string, messages: ChatMessage[]): void;
    updateConsent(key: string, messageId: string, consent: NonNullable<ChatMessage["consent"]>): void;
    markPrimaryLoading(key: string): void;
    setPrimary(key: string, primary: { primaryText?: string; tableLabel?: string }): void;
    nextId(): string;
    now(): number;
    dispose(): void;
}

const EMPTY_CONFIG: CopilotColumnConfig = {
    events: [],
    autoRunDefaultEvent: false,
    allowFreeText: false,
    handoffToM365Pane: false,
    showDiagnostics: false,
    displayMode: "dock",
};

export function createCopilotSessionStore(options?: { createId?: () => string; now?: () => number }): CopilotSessionStore {
    let sequence = 0;
    const createId = options?.createId ?? (() => {
        sequence += 1;
        return `yp-copilot-msg-${sequence}`;
    });
    const now = options?.now ?? (() => Date.now());
    let state = emptyState();
    const listeners = new Set<() => void>();
    let renderers: string[] = [];
    let preferredOwner: string | null = null;
    let returnFocus: (() => void) | null = null;

    const publish = (next: CopilotSessionState): void => {
        state = next;
        listeners.forEach((listener) => listener());
    };

    const withOwner = (next: CopilotSessionState): CopilotSessionState => ({
        ...next,
        ownerId: resolveOwner(next.hostMounted, preferredOwner, renderers, next.open),
    });

    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        openFor(request) {
            const key = threadKey(request.table, request.id);
            const existing = state.threads[key] ?? emptyThread();
            const defaultEvent = request.parsed.config.defaultEvent;
            const option = defaultEvent ? request.parsed.config.events.find((item) => item.event === defaultEvent) : undefined;
            const scheduleAuto = Boolean(option)
                && request.parsed.config.autoRunDefaultEvent
                && existing.messages.length === 0
                && !existing.autoRan;
            const wasOpen = state.open;
            const displayMode = request.parsed.config.displayMode;
            preferredOwner = request.ownerId;
            const threads = {
                ...state.threads,
                [key]: scheduleAuto ? { ...existing, autoRan: true } : existing,
            };
            publish(withOwner({
                ...state,
                open: true,
                anchorKey: key,
                table: request.table,
                id: request.id,
                subgrid: request.subgrid,
                rtl: request.rtl,
                config: request.parsed.config,
                record: request.record,
                threads,
                includeRecordContext: existing.includeRecordContext,
                presentation: wasOpen ? state.presentation : displayMode,
                restorePresentation: wasOpen ? state.restorePresentation : displayMode,
                banner: request.parsed.issues.length ? request.parsed.issues.join(" ") : null,
                bannerIntent: "warning",
                pendingAutoEvent: scheduleAuto && option ? { event: option.event, label: option.label } : null,
            }));
        },
        close() {
            publish({ ...state, open: false, pendingAutoEvent: null, ownerId: null });
            const focus = returnFocus;
            returnFocus = null;
            focus?.();
        },
        clearActive() {
            const key = state.anchorKey;
            if (!key) {
                publish({ ...state, banner: null });
                return;
            }
            publish({
                ...state,
                banner: null,
                sending: false,
                pendingAutoEvent: null,
                includeRecordContext: true,
                epoch: state.epoch + 1,
                threads: {
                    ...state.threads,
                    [key]: { ...emptyThread(), primaryLoaded: state.threads[key]?.primaryLoaded ?? false, primaryLoading: false },
                },
            });
        },
        setTextSize(px) {
            if (state.textSizePx === px) return;
            publish({ ...state, textSizePx: px });
        },
        setHostMounted(mounted) {
            if (state.hostMounted === mounted) return;
            publish(withOwner({ ...state, hostMounted: mounted }));
        },
        registerRenderer(id) {
            if (renderers.includes(id)) return;
            renderers = [...renderers, id];
            if (state.open) publish(withOwner(state));
        },
        unregisterRenderer(id) {
            if (!renderers.includes(id)) return;
            renderers = renderers.filter((item) => item !== id);
            if (preferredOwner === id) preferredOwner = null;
            if (state.open) publish(withOwner(state));
        },
        setReturnFocus(focus) {
            returnFocus = focus;
        },
        restoreFocus() {
            returnFocus?.();
        },
        consumePendingAutoEvent() {
            const pending = state.pendingAutoEvent;
            if (!pending) return null;
            publish({ ...state, pendingAutoEvent: null });
            return pending;
        },
        setSending(sending) {
            if (state.sending === sending) return;
            publish({ ...state, sending });
        },
        setBanner(message, intent = "error") {
            publish({ ...state, banner: message, bannerIntent: intent });
        },
        minimizeChat() {
            if (!state.open || state.presentation === "minimized") return;
            publish({
                ...state,
                presentation: "minimized",
                restorePresentation: state.presentation === "drawer" ? "drawer" : "dock",
            });
        },
        expandChat() {
            if (!state.open) return;
            publish({ ...state, presentation: "drawer", restorePresentation: "drawer" });
        },
        dockChat() {
            if (!state.open) return;
            publish({ ...state, presentation: "dock", restorePresentation: "dock" });
        },
        restoreChat() {
            if (!state.open || state.presentation !== "minimized") return;
            publish({ ...state, presentation: state.restorePresentation });
        },
        setIncludeRecordContext(included) {
            const key = state.anchorKey;
            if (!key) {
                publish({ ...state, includeRecordContext: included });
                return;
            }
            const thread = state.threads[key] ?? emptyThread();
            publish({
                ...state,
                includeRecordContext: included,
                threads: { ...state.threads, [key]: { ...thread, includeRecordContext: included } },
            });
        },
        append(key, message) {
            const thread = state.threads[key] ?? emptyThread();
            publish({
                ...state,
                threads: { ...state.threads, [key]: { ...thread, messages: [...thread.messages, message] } },
            });
        },
        appendMany(key, messages) {
            if (messages.length === 0) return;
            const thread = state.threads[key] ?? emptyThread();
            publish({
                ...state,
                threads: { ...state.threads, [key]: { ...thread, messages: [...thread.messages, ...messages] } },
            });
        },
        updateConsent(key, messageId, consent) {
            const thread = state.threads[key];
            if (!thread) return;
            publish({
                ...state,
                threads: {
                    ...state.threads,
                    [key]: {
                        ...thread,
                        messages: thread.messages.map((message) => message.id === messageId ? { ...message, consent } : message),
                    },
                },
            });
        },
        markPrimaryLoading(key) {
            const thread = state.threads[key] ?? emptyThread();
            if (thread.primaryLoading || thread.primaryLoaded) return;
            publish({
                ...state,
                threads: { ...state.threads, [key]: { ...thread, primaryLoading: true } },
            });
        },
        setPrimary(key, primary) {
            const thread = state.threads[key] ?? emptyThread();
            const record = state.anchorKey === key && state.record
                ? {
                    ...state.record,
                    ...(primary.primaryText ? { primaryText: primary.primaryText } : {}),
                    ...(primary.tableLabel ? { tableLabel: primary.tableLabel } : {}),
                }
                : state.record;
            publish({
                ...state,
                record,
                threads: {
                    ...state.threads,
                    [key]: { ...thread, primaryLoading: false, primaryLoaded: true },
                },
            });
        },
        nextId: () => createId(),
        now,
        dispose() {
            listeners.clear();
            renderers = [];
            state = emptyState();
        },
    };
}

export function activeMessages(state: CopilotSessionState): ChatMessage[] {
    if (!state.anchorKey) return [];
    return state.threads[state.anchorKey]?.messages ?? [];
}

export function messagesFromResponses(responses: unknown, store: CopilotSessionStore): ChatMessage[] {
    return responsesToMessages(responses, store.now(), () => store.nextId());
}

function resolveOwner(hostMounted: boolean, preferred: string | null, renderers: string[], open: boolean): string | null {
    if (!open) return null;
    if (hostMounted) return COPILOT_HOST_ID;
    if (preferred && renderers.includes(preferred)) return preferred;
    return renderers[0] ?? null;
}

function emptyThread(): ThreadState {
    return { messages: [], autoRan: false, primaryLoading: false, primaryLoaded: false, includeRecordContext: true };
}

function emptyState(): CopilotSessionState {
    return {
        open: false,
        anchorKey: null,
        table: "",
        id: "",
        subgrid: "",
        rtl: false,
        sending: false,
        banner: null,
        bannerIntent: "info",
        config: EMPTY_CONFIG,
        record: null,
        threads: {},
        textSizePx: null,
        hostMounted: false,
        ownerId: null,
        pendingAutoEvent: null,
        epoch: 0,
        includeRecordContext: true,
        presentation: "dock",
        restorePresentation: "dock",
    };
}
