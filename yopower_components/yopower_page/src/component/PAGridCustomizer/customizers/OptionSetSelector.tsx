import * as React from "react";
import { FluentProvider, IdPrefixProvider, Popover, PopoverSurface, PopoverTrigger, Spinner, makeStyles, mergeClasses, webLightTheme } from "@fluentui/react-components";
import { ICell } from "../interfaces/ICell";
import { Icon } from "../fluent";
import { getErrorMessage } from "../platform";
import { getOldValues } from "./AnyAuditHistory";
import { _400OptionSetSelector } from "../models/customizers/_400OptionSetSelector";
import {
    SelectorMetadata,
    SelectorOption,
    TimelineStep,
    buildTimeline,
    buildTransitionTree,
    buildUpdate,
    canSelect,
    formatDuration,
    getSelectorMetadata,
    getVisibleOptions,
    usesTransitionTree
} from "../optionSetApi";

const NEUTRAL = "#8a8886";

function toOptionValue(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return isNaN(number) ? null : number;
}

function readParameters(text: string): _400OptionSetSelector {
    try { return text ? JSON.parse(text) as _400OptionSetSelector : {}; }
    catch { return {}; }
}

/** Refreshes the hosting subgrid when the grid runs on a form; on a view the cell keeps the new value locally */
function refreshSubgrid(name: string): void {
    try {
        const xrm = (window as unknown as { Xrm?: { Page?: { getControl?(n: string): { refresh?(): void } | null } } }).Xrm;
        xrm?.Page?.getControl?.(name)?.refresh?.();
    } catch { /* not on a form */ }
}

export const OptionSetSelector: React.FC<ICell> = (cell) => {
    const column = cell.col.name;
    const params = React.useMemo(() => readParameters(cell.definition.parameters), [cell.definition.parameters]);
    // "Editable" setting of the definition (default no): without it the selector only shows the options and history
    const canEdit = cell.definition.settings?.editable === true;

    const [current, setCurrent] = React.useState<number | null>(toOptionValue(cell.props.value));
    const [metadata, setMetadata] = React.useState<SelectorMetadata | null>(null);
    const [timeline, setTimeline] = React.useState<TimelineStep[] | null>(null);
    const [loadingTimeline, setLoadingTimeline] = React.useState(false);
    const [saving, setSaving] = React.useState<number | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [open, setOpen] = React.useState(false);

    React.useEffect(() => { setCurrent(toOptionValue(cell.props.value)); }, [cell.props.value]);

    React.useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const m = await getSelectorMetadata(cell.context, cell.table, column);
                if (active) setMetadata(m);
            } catch (e: unknown) {
                if (active) setError(getErrorMessage(e));
            }
        };
        void load();
        return () => { active = false; };
    }, [cell.context, cell.table, column]);

    const loadTimeline = React.useCallback(async (meta: SelectorMetadata, value: number | null) => {
        if (!meta.isStatusReason || !meta.auditEnabled) return;
        setLoadingTimeline(true);
        const audit = await getOldValues(cell.context, cell.table, cell.id, column);
        setTimeline(buildTimeline(audit, meta.options, value));
        setLoadingTimeline(false);
    }, [cell.context, cell.table, cell.id, column]);

    const handleOpenChange = (isOpen: boolean) => {
        setOpen(isOpen);
        if (isOpen) setTimeline(null);
    };

    // Timeline is read each time the popover opens (or when the metadata arrives after it opened)
    React.useEffect(() => {
        if (open && metadata && timeline === null && !loadingTimeline) void loadTimeline(metadata, current);
    }, [open, metadata]); // eslint-disable-line react-hooks/exhaustive-deps

    const select = async (option: SelectorOption) => {
        if (!metadata || saving !== null) return;
        setSaving(option.value);
        try {
            await cell.context.webAPI.updateRecord(cell.table, cell.id, buildUpdate(metadata, column, current, option.value));
            setCurrent(option.value);
            setOpen(false);
            setTimeline(null);
            refreshSubgrid(cell.subgrid);
        } catch (e: unknown) {
            // Dataverse error as is (invalid transition, special messages, privileges, plug-ins...)
            setOpen(false);
            const errorCode = (e as { errorCode?: unknown } | null)?.errorCode;
            void cell.context.navigation.openErrorDialog({
                message: getErrorMessage(e),
                errorCode: typeof errorCode === "number" ? errorCode : undefined
            });
        } finally {
            setSaving(null);
        }
    };

    const currentOption = metadata?.options.find(o => o.value === current);
    const label = currentOption?.label ?? (current === toOptionValue(cell.props.value) ? cell.props.formattedValue : String(current ?? "")) ?? "";
    const color = currentOption?.color ?? NEUTRAL;
    const tree = metadata !== null && current !== null && usesTransitionTree(metadata, current);

    return (
        <IdPrefixProvider value={`page-400-${cell.table}-${cell.id}-${column}`}>
            <FluentProvider theme={webLightTheme} style={{ background: "transparent" }}>
                <Popover withArrow open={open} onOpenChange={(_, data) => handleOpenChange(data.open)} positioning="below-start">
                    <PopoverTrigger disableButtonEnhancement>
                        <div
                            title={label}
                            style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 6px", margin: 4, cursor: "pointer", lineHeight: "20px", minWidth: 0 }}>
                            {current !== null && <span style={{ width: 10, height: 10, borderRadius: "50%", background: color, flex: "0 0 auto" }} />}
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{label || "---"}</span>
                            <Icon iconName="ChevronDown" style={{ fontSize: 10, opacity: 0.7 }} />
                        </div>
                    </PopoverTrigger>
                    <PopoverSurface tabIndex={-1} style={{ background: "#ffffff", width: tree ? "auto" : 340, minWidth: 340, maxWidth: 720, maxHeight: 520, overflow: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                        {error && (
                            <div role="alert" style={{ background: "#fde7e9", color: "#a4262c", borderRadius: 4, padding: "6px 8px", fontSize: 12 }}>
                                {error}
                            </div>
                        )}
                        {!metadata ? (
                            !error && <Spinner size="tiny" label="Loading options..." />
                        ) : (
                            <>
                                {tree ? (
                                    <TransitionTree
                                        metadata={metadata}
                                        options={getVisibleOptions(metadata.options, params.hide, current)}
                                        current={current}
                                        canEdit={canEdit}
                                        saving={saving}
                                        onSelect={(o) => { void select(o); }} />
                                ) : (
                                    <OptionList
                                        metadata={metadata}
                                        options={getVisibleOptions(metadata.options, params.hide, current)}
                                        current={current}
                                        canEdit={canEdit}
                                        saving={saving}
                                        onSelect={(o) => { void select(o); }} />
                                )}
                                {metadata.isStatusReason && (
                                    <Timeline auditEnabled={metadata.auditEnabled} loading={loadingTimeline} steps={timeline} />
                                )}
                            </>
                        )}
                    </PopoverSurface>
                </Popover>
            </FluentProvider>
        </IdPrefixProvider>
    );
};

interface OptionListProps {
    metadata: SelectorMetadata;
    options: SelectorOption[];
    current: number | null;
    canEdit: boolean;
    saving: number | null;
    onSelect(option: SelectorOption): void;
}

const OptionList: React.FC<OptionListProps> = ({ metadata, options, current, canEdit, saving, onSelect }) => {
    // Status Reason options are grouped by Status, in the Status order
    const groups: { title: string | null; options: SelectorOption[] }[] = metadata.isStatusReason
        ? metadata.states
            .map(s => ({ title: s.label, options: options.filter(o => o.state === s.value) }))
            .filter(g => g.options.length > 0)
        : [{ title: null, options }];

    const currentLabel = metadata.options.find(o => o.value === current)?.label ?? "";

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {groups.map((group, index) => (
                <div key={index} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {group.title && <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#605e5c", padding: "0 4px 2px" }}>{group.title}</div>}
                    {group.options.map(option => {
                        const isCurrent = option.value === current;
                        const allowed = canSelect(metadata, current, option.value);
                        const enabled = canEdit && allowed && saving === null;
                        const tooltip = isCurrent ? "Current value"
                            : !canEdit ? "Read-only"
                                : !allowed ? `Not an allowed transition from ${currentLabel}` : `Change to ${option.label}`;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                title={tooltip}
                                disabled={!enabled}
                                aria-current={isCurrent}
                                onClick={() => onSelect(option)}
                                style={{
                                    display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                                    padding: "6px 8px", borderRadius: 4, fontSize: 13, fontFamily: "inherit",
                                    border: isCurrent ? `1px solid ${option.color ?? NEUTRAL}` : "1px solid transparent",
                                    background: isCurrent ? "#f3f2f1" : "transparent",
                                    color: isCurrent || enabled ? "#201f1e" : "#a19f9d",
                                    fontWeight: isCurrent ? 600 : 400,
                                    cursor: isCurrent ? "default" : enabled ? "pointer" : "not-allowed"
                                }}
                                onMouseEnter={(e) => { if (enabled) e.currentTarget.style.background = "#edebe9"; }}
                                onMouseLeave={(e) => { if (enabled) e.currentTarget.style.background = "transparent"; }}>
                                <span style={{ width: 10, height: 10, borderRadius: "50%", flex: "0 0 auto", background: option.color ?? NEUTRAL, opacity: isCurrent || enabled ? 1 : 0.4 }} />
                                <span style={{ flex: 1 }}>{option.label}</span>
                                {saving === option.value && <Spinner size="extra-tiny" />}
                                {isCurrent && <Icon iconName="CheckMark" style={{ fontSize: 12 }} />}
                                {!isCurrent && !allowed && <Icon iconName="Lock" style={{ fontSize: 11, color: "#a19f9d" }} />}
                            </button>
                        );
                    })}
                </div>
            ))}
        </div>
    );
};

const LINE = "#c8c6c4";
const connector = { content: '""', position: "absolute", left: 0, top: "50%", width: "20px", borderTopWidth: "1px", borderTopStyle: "solid", borderTopColor: LINE } as const;

/** CSS horizontal tree: each level is a column, joined to its parent by elbow lines */
const useTreeStyles = makeStyles({
    tree: { display: "flex", alignItems: "center", paddingTop: "4px", paddingBottom: "4px" },
    children: { position: "relative", display: "flex", flexDirection: "column", paddingLeft: "20px", "::before": connector },
    child: {
        position: "relative", display: "flex", alignItems: "center", paddingLeft: "20px", paddingTop: "3px", paddingBottom: "3px",
        "::before": connector,
        "::after": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, borderLeftWidth: "1px", borderLeftStyle: "solid", borderLeftColor: LINE },
        ":first-child::after": { top: "50%" },
        ":last-child::after": { bottom: "50%" },
        ":only-child::after": { display: "none" }
    },
    node: {
        display: "flex", alignItems: "center", columnGap: "6px", whiteSpace: "nowrap",
        paddingTop: "4px", paddingBottom: "4px", paddingLeft: "10px", paddingRight: "10px",
        borderTopLeftRadius: "14px", borderTopRightRadius: "14px", borderBottomLeftRadius: "14px", borderBottomRightRadius: "14px",
        borderTopWidth: "1px", borderRightWidth: "1px", borderBottomWidth: "1px", borderLeftWidth: "1px",
        borderTopStyle: "solid", borderRightStyle: "solid", borderBottomStyle: "solid", borderLeftStyle: "solid",
        borderTopColor: LINE, borderRightColor: LINE, borderBottomColor: LINE, borderLeftColor: LINE,
        backgroundColor: "#ffffff", color: "#201f1e", fontSize: "13px", fontFamily: "inherit", textAlign: "left", lineHeight: "18px"
    },
    current: { fontWeight: 600, backgroundColor: "#f3f2f1", cursor: "default" },
    next: { cursor: "pointer", ":hover": { backgroundColor: "#edebe9" } },
    later: {
        fontSize: "12px", color: "#a19f9d", cursor: "not-allowed",
        borderTopStyle: "dashed", borderRightStyle: "dashed", borderBottomStyle: "dashed", borderLeftStyle: "dashed"
    },
    blocked: { color: "#a19f9d", cursor: "not-allowed" },
    state: { fontSize: "10px", color: "#605e5c", fontWeight: 400, textTransform: "uppercase" },
    section: { fontSize: "11px", fontWeight: 600, textTransform: "uppercase", color: "#605e5c", paddingLeft: "4px", paddingBottom: "4px" },
    chips: { display: "flex", flexWrap: "wrap", columnGap: "6px", rowGap: "6px", paddingLeft: "4px" }
});

/** Status Reason with transitions: current value -> allowed next values -> values allowed after them */
const TransitionTree: React.FC<OptionListProps> = ({ metadata, options, current, canEdit, saving, onSelect }) => {
    const styles = useTreeStyles();
    const root = metadata.options.find(o => o.value === current);
    if (!root || current === null) return null;

    const branches = buildTransitionTree(metadata, options, current);
    const reachable = new Set(branches.map(b => b.option.value));
    const unavailable = options.filter(o => o.value !== current && !reachable.has(o.value));
    const enabled = canEdit && saving === null;
    const stateLabel = (option: SelectorOption) => option.state !== root.state
        ? metadata.states.find(s => s.value === option.state)?.label ?? null
        : null;

    const content = (option: SelectorOption, faded = false) => (
        <>
            <span style={{ width: 10, height: 10, borderRadius: "50%", flex: "0 0 auto", background: option.color ?? NEUTRAL, opacity: faded ? 0.4 : 1 }} />
            <span>{option.label}</span>
            {stateLabel(option) && <span className={styles.state}>{stateLabel(option)}</span>}
            {saving === option.value && <Spinner size="extra-tiny" />}
        </>
    );

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
                <div className={styles.section}>Next possibilities</div>
                <div className={styles.tree}>
                    <div className={mergeClasses(styles.node, styles.current)} title="Current value" style={{ borderColor: root.color ?? NEUTRAL }}>
                        {content(root)}
                    </div>
                    {branches.length > 0 ? (
                        <div className={styles.children}>
                            {branches.map(branch => (
                                <div key={branch.option.value} className={styles.child}>
                                    <button
                                        type="button"
                                        disabled={!enabled}
                                        title={canEdit ? `Change to ${branch.option.label}` : "Read-only"}
                                        className={mergeClasses(styles.node, enabled ? styles.next : styles.blocked)}
                                        onClick={() => onSelect(branch.option)}>
                                        {content(branch.option)}
                                    </button>
                                    {branch.next.length > 0 && (
                                        <div className={styles.children}>
                                            {branch.next.map(later => (
                                                <div key={later.value} className={styles.child}>
                                                    <div className={mergeClasses(styles.node, styles.later)} title={`Available after ${branch.option.label}`}>
                                                        {content(later, true)}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <span style={{ fontSize: 12, color: "#605e5c", marginLeft: 12 }}>No transitions allowed from {root.label}.</span>
                    )}
                </div>
            </div>
            {unavailable.length > 0 && (
                <div>
                    <div className={styles.section}>Not available from {root.label}</div>
                    <div className={styles.chips}>
                        {unavailable.map(option => (
                            <div key={option.value} className={mergeClasses(styles.node, styles.later)} title={`Not an allowed transition from ${root.label}`}>
                                {content(option, true)}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

interface TimelineProps {
    auditEnabled: boolean;
    loading: boolean;
    steps: TimelineStep[] | null;
}

const Timeline: React.FC<TimelineProps> = ({ auditEnabled, loading, steps }) => (
    <div style={{ borderTop: "1px solid #edebe9", paddingTop: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#605e5c", padding: "0 4px 6px" }}>
            <Icon iconName="History" style={{ fontSize: 11, marginRight: 4 }} />History
        </div>
        {!auditEnabled ? (
            <div style={{ fontSize: 12, color: "#605e5c", padding: "0 4px" }}>Auditing is not enabled for this column.</div>
        ) : loading || steps === null ? (
            <Spinner size="tiny" />
        ) : steps.length === 0 ? (
            <div style={{ fontSize: 12, color: "#605e5c", padding: "0 4px" }}>No changes recorded.</div>
        ) : (
            <ol style={{ listStyle: "none", margin: 0, padding: "0 4px" }}>
                {steps.map((step, index) => (
                    <li key={index} style={{ display: "flex", gap: 10, position: "relative", paddingBottom: index === steps.length - 1 ? 0 : 12 }}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "0 0 auto" }}>
                            <span style={{ width: 10, height: 10, marginTop: 4, borderRadius: "50%", background: step.color ?? NEUTRAL, boxShadow: step.isCurrent ? `0 0 0 3px ${step.color ?? NEUTRAL}33` : undefined }} />
                            {index < steps.length - 1 && <span style={{ flex: 1, width: 2, background: "#edebe9", marginTop: 2 }} />}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", fontSize: 12, minWidth: 0 }}>
                            <span style={{ fontWeight: 600, color: "#201f1e" }}>
                                {step.label}
                                {step.durationMs !== null && (
                                    <span style={{ fontWeight: 400, color: "#605e5c" }}> · {formatDuration(step.durationMs)}{step.isCurrent ? " so far" : ""}</span>
                                )}
                            </span>
                            <span style={{ color: "#605e5c" }}>
                                {step.setOn
                                    ? <>{step.user ?? "Unknown user"} · {step.setOn.toLocaleString()}</>
                                    : "Before the audit history"}
                            </span>
                        </div>
                    </li>
                ))}
            </ol>
        )}
    </div>
);
