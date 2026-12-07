import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { FilteredReference, Helper } from "../helper";
import { useStableValue } from "../hooks";
import { IInputs } from "../generated/ManifestTypes";
import { TimelineItem } from "../models/common/TimelineItem";
import { FontIcon } from "../fluent";
import { _908AnyCustomTimeline, CustomTimeLineItemRule } from "../models/customizers/_908AnyCustomTimeline";

export const AnyCustomTimeline: React.FC<ICell> = (cell) => {
    const params = useStableValue(JSON.parse(cell.definition.parameters) as _908AnyCustomTimeline);
    const [values, setValues] = React.useState<TimelineItem[]>([]);
    const reference = useStableValue(Helper.getFilteredLookupValue(params, cell.table, cell.params));

    React.useEffect(() => {
        if (reference === null) return;
        getItems(cell.context, reference, params)
            .then((items) => {
                setValues(items.sort((a, b) => (a.order < b.order ? -1 : 1)));
                return;
            })
            .catch(() => {
                setValues([]);
            });
    }, [cell.context, reference, params]);

    return (
        <div
            style={{
                padding: "4px 8px",
                borderRadius: 2,
                textAlign: "left",
                justifyContent: "left",
                alignItems: "flex-start",
                lineHeight: "20px",
                display: "flex",
                margin: "4px",
                fontWeight: "bold",
                gap: "8px",
            }}
            onKeyDown={(e) => { e.preventDefault() }}
        >
            {values.map((v) => (
                <div key={`${v.table}_${v.id}`}>
                    <FontIcon
                        title={v.title + (v.description ? " - " + v.description : "")}
                        iconName={v.status?.icon || "Record2"}
                        style={{
                            color: v.status?.color || "#000000",
                            cursor: "pointer"
                        }}
                        onClick={() => { void Helper.navigateToRecordModal(1, v.table, v.id, "00000000-0000-0000-0000-000000000000", undefined, { value: 75, unit: '%' }, { value: 75, unit: '%' }) }}
                    />
                </div>
            ))}
        </div>
    );
}

export async function getItems(
    context: ComponentFramework.Context<IInputs>,
    reference: FilteredReference | null,
    params: _908AnyCustomTimeline
): Promise<TimelineItem[]> {
    if (reference === null) return [];

    const items = params.items || [];
    if (items.length === 0) return [];

    // create requests for each rule
    const requests = items.map(i =>
        context.webAPI
            .retrieveMultipleRecords(i.table, "?fetchXml=" + Helper.buildTimelineQuery(i, reference))
            .then(res => ({ item: i, entities: res.entities }))
    );

    // run all requests in parallel and handle failures per-request
    const settled = await Promise.allSettled(requests);

    const values: TimelineItem[] = [];

    settled.forEach(result => {
        if (result.status === "fulfilled" && result.value && result.value.entities && result.value.entities.length > 0) {
            const { item, entities } = result.value;
            entities.forEach(r => {
                let value = {
                    sort: null,
                    order: r[item.orderby],
                    table: item.table,
                    id: r[item.id],
                    title: r[item.title],
                    description: item.description ? r[item.description] : undefined,
                    status: {
                        value: r[item.optionset] ?? null,
                        label: r[`${item.optionset}@OData.Community.Display.V1.FormattedValue`] ?? null,
                    }
                } as TimelineItem;
                const rule = matchRule(item.rules, value.status.value);
                if (rule !== null) {
                    value = { ...value, status: { ...value.status, icon: rule.icon, color: rule.color } };
                }
                values.push(value);
            });
        } else if (result.status === "rejected") {
            console.warn("retrieveMultipleRecords failed for a rule:", result.reason);
        }
    });

    return values;
}

export function matchRule(rules: CustomTimeLineItemRule[] | null, value: number | null): { icon: string; color: string } | null {
    if (rules !== null && value !== null) {
        const match = rules.filter(r => r.value === value);
        if (match !== null && match.length === 1)
            return { icon: match[0].icon, color: match[0].color };
    }
    return null;
}