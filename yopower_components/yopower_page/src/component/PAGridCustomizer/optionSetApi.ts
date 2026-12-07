import { IInputs } from "./generated/ManifestTypes";
import { getPlatformContext } from "./platform";
import { AuditDetail } from "./models/common/AuditDetail";

/** One option of a Choice or Status Reason column, as returned by the metadata Web API */
export interface SelectorOption {
    value: number;
    label: string;
    color: string | null;
    /** Hidden by the standard Dataverse option setting */
    isHidden: boolean;
    /** Status Reason only: the Status (statecode) the option belongs to */
    state: number | null;
    /** Status Reason only: allowed next status reasons, null when none are defined */
    transitions: number[] | null;
}

export interface SelectorState {
    value: number;
    label: string;
}

export interface SelectorMetadata {
    isStatusReason: boolean;
    options: SelectorOption[];
    /** Status Reason only: labels of the Status (statecode) values, used to group the options */
    states: SelectorState[];
    /** Table setting "Enable status reason transitions" */
    enforceTransitions: boolean;
    /** Organization, table and column auditing are all on */
    auditEnabled: boolean;
}

/** One step of the Status Reason timeline: who set which value and how long it stayed */
export interface TimelineStep {
    value: number | null;
    label: string;
    color: string | null;
    user: string | null;
    /** null when the value was set before the audit history starts */
    setOn: Date | null;
    /** Milliseconds the value stayed (until the next change, or until now for the current value) */
    durationMs: number | null;
    isCurrent: boolean;
}

interface ODataOption {
    Value: number;
    Color?: string | null;
    IsHidden?: boolean | null;
    State?: number | null;
    TransitionData?: string | null;
    Label?: { UserLocalizedLabel?: { Label?: string } | null };
}

interface ODataAttribute {
    IsAuditEnabled?: { Value?: boolean } | null;
    OptionSet?: { Options?: ODataOption[] } | null;
    GlobalOptionSet?: { Options?: ODataOption[] } | null;
}

interface ODataEntity {
    EnforceStateTransitions?: boolean;
    IsAuditEnabled?: { Value?: boolean } | null;
}

export const STATUS_REASON_COLUMN = "statuscode";

const metadataCache = new Map<string, Promise<SelectorMetadata>>();

/** Reads the option metadata of a Choice or Status Reason column (cached per table and column for the session) */
export function getSelectorMetadata(context: ComponentFramework.Context<IInputs>, table: string, column: string): Promise<SelectorMetadata> {
    const key = `${table}|${column}`;
    let cached = metadataCache.get(key);
    if (!cached) {
        cached = loadSelectorMetadata(context, table, column);
        // A failed read is not cached, so the next open tries again
        cached.catch(() => metadataCache.delete(key));
        metadataCache.set(key, cached);
    }
    return cached;
}

async function loadSelectorMetadata(context: ComponentFramework.Context<IInputs>, table: string, column: string): Promise<SelectorMetadata> {
    const base = `${getPlatformContext(context).page.getClientUrl()}/api/data/v9.2`;
    const entity = `${base}/EntityDefinitions(LogicalName='${encodeURIComponent(table)}')`;
    const isStatusReason = column === STATUS_REASON_COLUMN;

    if (!isStatusReason) {
        const attribute = await getJson<ODataAttribute>(
            `${entity}/Attributes(LogicalName='${encodeURIComponent(column)}')/Microsoft.Dynamics.CRM.PicklistAttributeMetadata?$select=LogicalName&$expand=OptionSet,GlobalOptionSet`);
        const options = attribute.OptionSet?.Options ?? attribute.GlobalOptionSet?.Options ?? [];
        return {
            isStatusReason: false,
            options: options.map(toSelectorOption),
            states: [],
            enforceTransitions: false,
            auditEnabled: false
        };
    }

    const [entityMetadata, status, state, organization] = await Promise.all([
        getJson<ODataEntity>(`${entity}?$select=EnforceStateTransitions,IsAuditEnabled`),
        getJson<ODataAttribute>(`${entity}/Attributes(LogicalName='statuscode')/Microsoft.Dynamics.CRM.StatusAttributeMetadata?$select=LogicalName,IsAuditEnabled&$expand=OptionSet`),
        getJson<ODataAttribute>(`${entity}/Attributes(LogicalName='statecode')/Microsoft.Dynamics.CRM.StateAttributeMetadata?$select=LogicalName&$expand=OptionSet`),
        getJson<{ value?: { isauditenabled?: boolean }[] }>(`${base}/organizations?$select=isauditenabled`).catch(() => ({ value: [] }))
    ]);

    return {
        isStatusReason: true,
        options: (status.OptionSet?.Options ?? []).map(toSelectorOption),
        states: (state.OptionSet?.Options ?? []).map(o => ({ value: o.Value, label: getLabel(o) })),
        enforceTransitions: entityMetadata.EnforceStateTransitions === true,
        auditEnabled: organization.value?.[0]?.isauditenabled === true
            && entityMetadata.IsAuditEnabled?.Value === true
            && status.IsAuditEnabled?.Value === true
    };
}

async function getJson<T>(url: string): Promise<T> {
    const response = await fetch(url, {
        headers: {
            "OData-MaxVersion": "4.0",
            "OData-Version": "4.0",
            "Accept": "application/json",
            "Prefer": "odata.include-annotations=\"*\""
        }
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: { message?: string } };
        throw new Error(error?.error?.message || `HTTP ${response.status}`);
    }
    return response.json() as Promise<T>;
}

function getLabel(option: ODataOption): string {
    return option.Label?.UserLocalizedLabel?.Label ?? String(option.Value);
}

export function toSelectorOption(option: ODataOption): SelectorOption {
    return {
        value: option.Value,
        label: getLabel(option),
        color: option.Color ? option.Color : null,
        isHidden: option.IsHidden === true,
        state: option.State ?? null,
        transitions: parseTransitionData(option.TransitionData)
    };
}

/**
 * Reads the allowed next status reasons from the TransitionData XML of a Status Reason option, e.g.
 * <allowedtransitions><allowedtransition sourcestatusid="1" tostatusid="2" /></allowedtransitions>.
 * Returns null when no transitions are defined.
 */
export function parseTransitionData(transitionData: string | null | undefined): number[] | null {
    if (!transitionData) return null;
    const targets: number[] = [];
    const pattern = /tostatusid\s*=\s*["'](-?\d+)["']/gi;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(transitionData)) !== null)
        targets.push(Number(match[1]));
    return targets.length > 0 ? targets : null;
}

/** Options shown in the selector: not hidden by Dataverse or by the "hide" parameter. The current value is always kept. */
export function getVisibleOptions(options: SelectorOption[], hide: number[] | null | undefined, current: number | null): SelectorOption[] {
    const hidden = new Set(hide ?? []);
    return options.filter(o => o.value === current || (!o.isHidden && !hidden.has(o.value)));
}

/**
 * Whether the user can move from the current value to the target value.
 * When the table enforces status reason transitions, only the transitions defined on the current
 * status reason are allowed; when the current status reason defines none, Dataverse decides.
 */
export function canSelect(metadata: SelectorMetadata, current: number | null, target: number): boolean {
    if (target === current) return false;
    if (!metadata.isStatusReason || !metadata.enforceTransitions || current === null) return true;
    const transitions = metadata.options.find(o => o.value === current)?.transitions ?? null;
    return transitions === null || transitions.includes(target);
}

/** A branch of the transition tree: an allowed next value and the values allowed after it */
export interface TransitionBranch {
    option: SelectorOption;
    next: SelectorOption[];
}

/** Whether the selector shows the transition tree: a Status Reason, transitions enforced and defined for the current value */
export function usesTransitionTree(metadata: SelectorMetadata, current: number | null): boolean {
    if (!metadata.isStatusReason || !metadata.enforceTransitions || current === null) return false;
    return (metadata.options.find(o => o.value === current)?.transitions ?? null) !== null;
}

/**
 * Two levels of the transition tree from the current value, limited to the visible options:
 * the allowed next values and, for each of them, the values allowed after it.
 */
export function buildTransitionTree(metadata: SelectorMetadata, visible: SelectorOption[], current: number): TransitionBranch[] {
    const nextOf = (value: number): SelectorOption[] => {
        const transitions = metadata.options.find(o => o.value === value)?.transitions ?? [];
        return visible.filter(o => o.value !== value && transitions.includes(o.value));
    };
    return nextOf(current).map(option => ({ option, next: nextOf(option.value) }));
}

/** Record update for the new value; a Status Reason of another Status also sends the Status (statecode) */
export function buildUpdate(metadata: SelectorMetadata, column: string, current: number | null, target: number): Record<string, number> {
    const record: Record<string, number> = { [column]: target };
    if (metadata.isStatusReason) {
        const targetState = metadata.options.find(o => o.value === target)?.state ?? null;
        const currentState = current !== null ? metadata.options.find(o => o.value === current)?.state ?? null : null;
        if (targetState !== null && targetState !== currentState)
            record.statecode = targetState;
    }
    return record;
}

/** Parses the "MM-dd-yyyy hh:mm tt" UTC date written by the yp_get_column_audit_history custom API */
export function parseAuditDate(text: string): Date | null {
    const match = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}) ?(AM|PM)?$/i.exec(text?.trim() ?? "");
    if (!match) return null;
    const meridiem = match[6]?.toUpperCase();
    let hours = Number(match[4]);
    if (meridiem) hours = (hours % 12) + (meridiem === "PM" ? 12 : 0);
    return new Date(Date.UTC(Number(match[3]), Number(match[1]) - 1, Number(match[2]), hours, Number(match[5])));
}

/**
 * Builds the timeline, newest first, from the column audit history.
 * Each audit entry holds the value *before* the change and who changed it, so the value set by an entry
 * is the old value of the next entry, and the last entry set the current value.
 */
export function buildTimeline(audit: AuditDetail[], options: SelectorOption[], current: number | null, now: Date = new Date()): TimelineStep[] {
    const describe = (value: number | null) => {
        const option = value !== null ? options.find(o => o.value === value) : undefined;
        return { label: option?.label ?? (value !== null ? String(value) : "--"), color: option?.color ?? null };
    };
    const toValue = (text: string): number | null => text === "" || text === null || text === undefined || isNaN(Number(text)) ? null : Number(text);

    const entries = audit.map(a => ({ old: toValue(a.value), user: a.user, on: parseAuditDate(a.modifiedOn) }));
    // The custom API returns the newest change first (dates only have minutes, so the order is kept as is)
    const first = entries[0]?.on, last = entries[entries.length - 1]?.on;
    if (!(first && last && first.getTime() < last.getTime())) entries.reverse();

    const steps: TimelineStep[] = [];

    // Value the record had before the first audited change
    if (entries.length > 0 && entries[0].old !== null) {
        steps.push({
            value: entries[0].old, ...describe(entries[0].old),
            user: null, setOn: null,
            durationMs: null, isCurrent: false
        });
    }

    entries.forEach((entry, index) => {
        const isLast = index === entries.length - 1;
        const value = isLast ? current : entries[index + 1].old;
        const end = isLast ? now : entries[index + 1].on;
        steps.push({
            value, ...describe(value),
            user: entry.user && entry.user !== "--" ? entry.user : null,
            setOn: entry.on,
            durationMs: entry.on && end ? Math.max(0, end.getTime() - entry.on.getTime()) : null,
            isCurrent: isLast
        });
    });

    return steps.reverse();
}

/** Short duration label: 45m, 3h 10m, 2d 4h */
export function formatDuration(ms: number | null): string {
    if (ms === null) return "";
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return "<1m";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return minutes % 60 > 0 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
    const days = Math.floor(hours / 24);
    return hours % 24 > 0 ? `${days}d ${hours % 24}h` : `${days}d`;
}
