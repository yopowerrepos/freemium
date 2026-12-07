import * as React from "react";
import { IInputs } from "../generated/ManifestTypes";
import { getErrorMessage } from "../platform";
import { executeConsent, loadPrimaryName, readCopilotAgent, copilotUnavailableMessage } from "./client";
import { buildConsentContinuation, ConsentChoice } from "./consent";
import { CONSENT_CONTINUATION_UNSUPPORTED } from "./types";
import { buildEventParameters, buildHandoffPrompt, buildPaneContext } from "./context";
import { planFollowUpPrompt } from "./turns";
import { PANE_DISABLED_MESSAGE, PANE_UNAVAILABLE_MESSAGE, readM365CopilotPane } from "./m365Pane";
import { activeMessages, CopilotSessionState, CopilotSessionStore, messagesFromResponses } from "./session";
import { ChatMessage } from "./types";

export interface CopilotActions {
    runEvent: (eventName: string, label: string) => void;
    sendPrompt: (text: string) => void;
    sendAgentReply: (title: string) => void;
    respondToConsent: (messageId: string, choice: ConsentChoice) => void;
    handoff: () => void;
}

export function useCopilotSession(store: CopilotSessionStore): CopilotSessionState {
    const [state, setState] = React.useState<CopilotSessionState>(store.getState());
    React.useEffect(() => {
        setState(store.getState());
        return store.subscribe(() => setState(store.getState()));
    }, [store]);
    return state;
}

/**
 * Side effects for the single drawer owner. Inactive renderers pass `active` false
 * so two grids, or the cell fallback and the control host, do not both call Copilot.
 */
export function useCopilotController(
    store: CopilotSessionStore,
    context: ComponentFramework.Context<IInputs>,
    active: boolean,
): CopilotActions {
    const contextRef = React.useRef(context);
    contextRef.current = context;
    const state = useCopilotSession(store);

    const runEvent = React.useCallback((eventName: string, label: string) => {
        const current = store.getState();
        const key = current.anchorKey;
        if (!key || current.sending) return;
        if (!current.id.trim()) {
            store.setBanner("This row does not have a record id yet, so the event was not sent.");
            return;
        }
        const api = readCopilotAgent(contextRef.current);
        if (!api) {
            store.setBanner(copilotUnavailableMessage());
            return;
        }
        const parameters = buildEventParameters({ table: current.table, id: current.id, subgrid: current.subgrid });
        store.setSending(true);
        start(runTurn(store, key, label, () => api.executeEvent(eventName, parameters)));
    }, [store]);

    const sendText = React.useCallback((text: string, requireFreeText: boolean) => {
        const current = store.getState();
        const key = current.anchorKey;
        const trimmed = text.trim();
        if (!key || current.sending || !trimmed) return;
        if (requireFreeText && !current.config.allowFreeText) return;
        const api = readCopilotAgent(contextRef.current);
        if (!api) {
            store.setBanner(copilotUnavailableMessage());
            return;
        }
        const planned = planFollowUpPrompt(trimmed);
        store.setSending(true);
        start(runTurn(store, key, planned.promptText, () => api.executePrompt(planned.promptText)));
    }, [store]);

    const sendPrompt = React.useCallback((text: string) => sendText(text, true), [sendText]);
    const sendAgentReply = React.useCallback((title: string) => sendText(title, false), [sendText]);

    const respondToConsent = React.useCallback((messageId: string, choice: ConsentChoice) => {
        const state = store.getState();
        const key = state.anchorKey;
        if (!key || state.sending) return;
        const message = state.threads[key]?.messages.find((item) => item.id === messageId);
        if (!message?.consent) return;
        if (message.consent.state === "pending" || message.consent.state === "allowed" || message.consent.state === "cancelled") return;

        if (choice === "Cancel") {
            store.updateConsent(key, messageId, { ...message.consent, state: "cancelled", choice: "Cancel" });
            store.append(key, note(store, "You cancelled the request."));
            return;
        }

        const continuation = buildConsentContinuation(message.consent.replyToId, "Allow");
        if (!continuation) {
            store.updateConsent(key, messageId, { ...message.consent, state: "failed" });
            store.setBanner("This consent card has no reply id, so Allow was not sent.");
            return;
        }

        const api = readCopilotAgent(contextRef.current);
        if (!api) {
            store.setBanner(copilotUnavailableMessage());
            return;
        }

        store.updateConsent(key, messageId, { ...message.consent, state: "pending", choice: "Allow" });
        store.setSending(true);
        const epoch = store.getState().epoch;
        start((async () => {
            try {
                const response = await executeConsent(api, continuation);
                if (store.getState().epoch !== epoch) return;
                const messages = messagesFromResponses(response, store);
                store.updateConsent(key, messageId, { replyToId: continuation.replyToId, state: "allowed", choice: "Allow" });
                if (messages.length === 0) store.append(key, note(store, "Copilot returned no response."));
                else store.appendMany(key, messages);
            } catch (error) {
                store.updateConsent(key, messageId, { replyToId: continuation.replyToId, state: "open" });
                store.setBanner(`${CONSENT_CONTINUATION_UNSUPPORTED} ${getErrorMessage(error)}`);
            } finally {
                store.setSending(false);
            }
        })());
    }, [store]);

    const handoff = React.useCallback(() => {
        const state = store.getState();
        if (!state.record || state.sending) return;
        const pane = readM365CopilotPane();
        if (!pane) {
            store.setBanner(PANE_UNAVAILABLE_MESSAGE);
            return;
        }
        const record = state.record;
        store.setSending(true);
        start((async () => {
            try {
                const enabled = await pane.isM365CopilotEnabled();
                if (!enabled) {
                    store.setBanner(PANE_DISABLED_MESSAGE, "warning");
                    return;
                }
                if (typeof pane.updateContext === "function") {
                    try {
                        await pane.updateContext(buildPaneContext(record));
                    } catch (error) {
                        store.setBanner(`Record context was not applied to the Copilot pane. ${getErrorMessage(error)}`);
                    }
                }
                await pane.openM365CopilotPanel();
                await pane.sendPromptToM365Copilot(buildHandoffPrompt(record), { autoSubmit: true });
            } catch (error) {
                store.setBanner(getErrorMessage(error));
            } finally {
                store.setSending(false);
            }
        })());
    }, [store]);

    React.useEffect(() => {
        if (!active) return;
        const pending = store.consumePendingAutoEvent();
        if (!pending) return;
        runEvent(pending.event, pending.label);
    }, [active, store, runEvent, state.pendingAutoEvent]);

    React.useEffect(() => {
        if (!active) return;
        const current = store.getState();
        const key = current.anchorKey;
        if (!key || !current.table || !current.id) return;
        const thread = current.threads[key];
        if (!thread || thread.primaryLoaded || thread.primaryLoading) return;
        store.markPrimaryLoading(key);
        const table = current.table;
        const id = current.id;
        start((async () => {
            const loaded = await loadPrimaryName(contextRef.current, table, id);
            store.setPrimary(key, loaded);
        })());
    }, [active, store, state.anchorKey]);

    return { runEvent, sendPrompt, sendAgentReply, respondToConsent, handoff };
}

async function runTurn(store: CopilotSessionStore, key: string, userText: string, call: () => Promise<unknown>): Promise<void> {
    const epoch = store.getState().epoch;
    store.setSending(true);
    store.append(key, {
        id: store.nextId(),
        role: "user",
        kind: "text",
        content: userText,
        textFormat: "plain",
        createdAt: store.now(),
    });
    try {
        const response = await call();
        if (store.getState().epoch !== epoch) return;
        const messages = messagesFromResponses(response, store);
        if (messages.length === 0) store.append(key, note(store, "Copilot returned no response."));
        else store.appendMany(key, messages);
    } catch (error) {
        if (store.getState().epoch !== epoch) return;
        store.append(key, {
            id: store.nextId(),
            role: "system",
            kind: "error",
            content: getErrorMessage(error),
            textFormat: "plain",
            createdAt: store.now(),
        });
    } finally {
        store.setSending(false);
    }
}

function note(store: CopilotSessionStore, content: string): ChatMessage {
    return {
        id: store.nextId(),
        role: "system",
        kind: "text",
        content,
        textFormat: "plain",
        createdAt: store.now(),
    };
}

function start(task: Promise<unknown>): void {
    task.catch(() => undefined);
}

export function transcriptOf(state: CopilotSessionState): ChatMessage[] {
    return activeMessages(state);
}
