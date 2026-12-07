import * as React from "react";
import { Button, FluentProvider, IdPrefixProvider, Spinner } from "@fluentui/react-components";
import { IInputs } from "../generated/ManifestTypes";
import { ICell } from "../interfaces/ICell";
import { GetRendererParams } from "../types";
import { Helper } from "../helper";
import { parseCopilotConfig } from "../copilot/config";
import { buildRecordContext, threadKey } from "../copilot/context";
import { CopilotExperience, useMeasuredTextSize } from "../copilot/CopilotHarnessDrawer";
import { CopilotGlyph } from "../copilot/icons";
import { CopilotSessionStore } from "../copilot/session";
import { useCopilotSession } from "../copilot/useCopilotController";
import { resolveHarnessTheme } from "../copilot/theme";
import { COPILOT_HOST_ID } from "../copilot/types";

let mountSequence = 0;

function useMountId(): string {
    const ref = React.useRef("");
    if (!ref.current) {
        mountSequence += 1;
        ref.current = `yp-copilot-cell-${mountSequence}`;
    }
    return ref.current;
}

export const CopilotHarnessHost: React.FC<{
    context: ComponentFramework.Context<IInputs>;
    store: CopilotSessionStore;
}> = ({ context, store }) => {
    const state = useCopilotSession(store);
    React.useEffect(() => {
        store.setHostMounted(true);
        return () => store.setHostMounted(false);
    }, [store]);
    return (
        <CopilotExperience
            context={context}
            store={store}
            active={state.open && state.ownerId === COPILOT_HOST_ID}
        />
    );
};

export const AnyCopilotExecuteEventv2: React.FC<ICell & { store: CopilotSessionStore }> = (cell) => {
    const store = cell.store;
    const state = useCopilotSession(store);
    const mountId = useMountId();
    const measure = useMeasuredTextSize(store);
    const buttonRef = React.useRef<HTMLElement | null>(null);
    const parsed = React.useMemo(() => parseCopilotConfig(cell.definition.parameters), [cell.definition.parameters]);
    const anchorKey = threadKey(cell.table, cell.id);
    const openHere = state.open && state.anchorKey === anchorKey;
    const ownsDrawer = state.open && state.ownerId === mountId;

    React.useEffect(() => {
        store.registerRenderer(mountId);
        return () => store.unregisterRenderer(mountId);
    }, [store, mountId]);

    const openDrawer = (): void => {
        const params = cell.params as GetRendererParams;
        const rtl = Boolean((cell.props as { isRTLMode?: boolean }).isRTLMode);
        const formatted = cell.props.formattedValue?.trim();
        const record = buildRecordContext({
            table: cell.table,
            id: cell.id,
            subgrid: cell.subgrid,
            columns: params.colDefs?.map((column) => ({
                name: column.name,
                displayName: column.displayName,
                isPrimary: column.isPrimary,
            })),
            row: Helper.toRecord(params.rowData),
            ...(formatted ? { cellField: { label: cell.col.displayName || cell.col.name, value: formatted } } : {}),
        });
        store.setReturnFocus(() => buttonRef.current?.focus());
        store.openFor({
            table: cell.table,
            id: cell.id,
            subgrid: cell.subgrid,
            rtl,
            parsed,
            record,
            ownerId: mountId,
        });
    };

    const label = parsed.config.events.length === 1
        ? parsed.config.events[0].label
        : parsed.config.events.length === 0
            ? "Copilot"
            : (cell.props.formattedValue || "Copilot");

    return (
        <IdPrefixProvider value={mountId}>
            <FluentProvider theme={resolveHarnessTheme(cell.context)} style={{ background: "transparent" }}>
                <Button
                    ref={(element) => {
                        buttonRef.current = element;
                        measure(element);
                    }}
                    size="small"
                    appearance={openHere ? "primary" : "subtle"}
                    aria-haspopup="dialog"
                    aria-expanded={openHere}
                    aria-label={`Copilot for ${cell.table} ${cell.id || "unsaved row"}`}
                    icon={state.sending && openHere ? <Spinner size="tiny" /> : <CopilotGlyph />}
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        openDrawer();
                    }}
                    onDoubleClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                    }}
                >
                    {label}
                </Button>
                {ownsDrawer ? <CopilotExperience context={cell.context} store={store} active /> : null}
            </FluentProvider>
        </IdPrefixProvider>
    );
};
