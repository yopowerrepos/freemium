import * as React from "react";
import { Button, Caption1, Link, Spinner, Text } from "@fluentui/react-components";
import { IInputs } from "../generated/ManifestTypes";
import {
    AGENT_API_LEARN_URL,
    BotListResult,
    DiagnosticSnapshot,
    listEnvironmentAgents,
    loadCopilotDiagnostics,
} from "./diagnostics";

export const CopilotDiagnostics: React.FC<{
    context: ComponentFramework.Context<IInputs>;
    idPrefix: string;
}> = ({ context, idPrefix }) => {
    const contextRef = React.useRef(context);
    contextRef.current = context;
    const [open, setOpen] = React.useState(false);
    const [phase, setPhase] = React.useState<"idle" | "loading" | "ready">("idle");
    const [snapshot, setSnapshot] = React.useState<DiagnosticSnapshot | null>(null);
    const [listPhase, setListPhase] = React.useState<"idle" | "loading" | "ready">("idle");
    const [listed, setListed] = React.useState<BotListResult | null>(null);
    const panelId = `${idPrefix}-diagnostics`;

    React.useEffect(() => {
        if (!open) return undefined;
        let cancelled = false;
        setPhase("loading");
        start((async () => {
            const snapshot = await loadCopilotDiagnostics(contextRef.current);
            if (!cancelled) {
                setSnapshot(snapshot);
                setPhase("ready");
            }
        })());
        return () => {
            cancelled = true;
        };
    }, [open]);

    const loadList = (): void => {
        setListPhase("loading");
        start((async () => {
            const agents = await listEnvironmentAgents(contextRef.current);
            setListed(agents);
            setListPhase("ready");
        })());
    };

    return (
        <div>
            <Button
                appearance="subtle"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((current) => !current)}
            >
                Diagnostics
            </Button>
            {open ? (
                <div id={panelId} role="region" aria-label="Copilot diagnostics" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                    <Caption1>
                        {snapshot?.note ?? "Checking the host."}{" "}
                        <Link href={AGENT_API_LEARN_URL} target="_blank" rel="noopener noreferrer">Agent APIs (preview)</Link>
                    </Caption1>
                    {phase === "loading" || !snapshot ? (
                        <Spinner size="tiny" label="Reading Copilot diagnostics" />
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <Text weight="semibold" size={200}>Agent APIs</Text>
                            <dl style={{ margin: 0 }}>
                                <DiagnosticRow label="context.copilot" value={snapshot.agentApis.present ? "Yes" : "No"} />
                                <DiagnosticRow label="executeEvent" value={snapshot.agentApis.executeEvent ? "Yes" : "No"} />
                                <DiagnosticRow label="executePrompt" value={snapshot.agentApis.executePrompt ? "Yes" : "No"} />
                            </dl>
                            <Text weight="semibold" size={200}>Microsoft Copilot pane</Text>
                            <Caption1>This is not the agent used by executeEvent or executePrompt.</Caption1>
                            <dl style={{ margin: 0 }}>
                                <DiagnosticRow label="Enabled" value={enabledLabel(snapshot.pane.enabled)} />
                                <DiagnosticRow label="Detail" value={snapshot.pane.enabledDetail} />
                                <DiagnosticRow label="Pane agent id" value={snapshot.pane.agentId} />
                                <DiagnosticRow label="Mode" value={snapshot.pane.mode} />
                                <DiagnosticRow label="Name" value={snapshot.pane.name} />
                                <DiagnosticRow label="Schema name" value={snapshot.pane.schemaName} />
                                <DiagnosticRow label="Lookup" value={snapshot.pane.lookupDetail} />
                            </dl>
                            <div>
                                <Button appearance="outline" disabled={listPhase === "loading"} onClick={loadList}>
                                    List environment agents
                                </Button>
                            </div>
                            {listPhase === "loading" ? <Spinner size="tiny" label="Reading the bot table" /> : null}
                            {listed ? (
                                <div>
                                    <Caption1>{listed.message}</Caption1>
                                    {listed.agents.length > 0 ? (
                                        <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                                            {listed.agents.map((agent) => (
                                                <li key={agent.id}>
                                                    <Text size={200}>{agent.name}</Text>
                                                    <Caption1 style={{ display: "block" }}>
                                                        {agent.schemaName || "No schema name"} · {agent.publishedOn}
                                                    </Caption1>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : null}
                                </div>
                            ) : null}
                        </div>
                    )}
                </div>
            ) : null}
        </div>
    );
};

const DiagnosticRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
        <dt style={{ minWidth: 140, fontWeight: 600 }}>{label}</dt>
        <dd style={{ margin: 0 }}>{value}</dd>
    </div>
);

function enabledLabel(value: "yes" | "no" | "unknown"): string {
    if (value === "yes") return "Yes";
    if (value === "no") return "No";
    return "Unknown";
}

function start(task: Promise<unknown>): void {
    task.catch(() => undefined);
}
