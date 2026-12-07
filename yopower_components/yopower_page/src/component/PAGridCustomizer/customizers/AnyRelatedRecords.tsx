import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { FilteredReference, Helper } from "../helper";
import { useStableValue } from "../hooks";
import { getErrorMessage } from "../platform";
import { IInputs } from "../generated/ManifestTypes";
import { Icon } from "../fluent";
import { _902AnyRelatedRecords } from "../models/customizers/_902AnyRelatedRecords";

export const AnyRelatedRecords: React.FC<ICell> = (cell) => {
    const params = useStableValue(JSON.parse(cell.definition.parameters) as _902AnyRelatedRecords);
    const rules = params.rules;

    const reference = useStableValue(Helper.getFilteredLookupValue(params, cell.table, cell.params));

    const [value, setValue] = React.useState("0");
    const [background, setBackground] = React.useState("transparent");
    const [color, setColor] = React.useState("transparent");
    const [icon, setIcon] = React.useState<string | undefined>(undefined);

    React.useEffect(() => {
        if (reference === null) return;
        executeAggregate(cell.context, params.table, reference, params.fetchXmlAggregate)
            .then((res) => {
                const val = (res?.entities[0]?.value as number | undefined)?.toString() ?? "0";
                setValue(val);
                const numVal = +val;
                const matchedRule = rules.find(r => {
                    const group = r.group ?? "or";
                    const results = r.conditions.map(c => {
                        if (c.criteria === 'is-not-null') return true;
                        if (c.criteria === 'is-null') return false;
                        return c.min! <= numVal && c.max! >= numVal;
                    });
                    return group === "and" ? results.every(Boolean) : results.some(Boolean);
                });
                setBackground(matchedRule?.output.background ?? "transparent");
                setColor(matchedRule?.output.color ?? "transparent");
                setIcon(matchedRule?.output.icon);
                return;
            })
            .catch((error: unknown) => {
                setValue(getErrorMessage(error));
                setBackground("transparent");
                setColor("transparent");
                setIcon(undefined); // reset icon on error
            });
    }, [cell.context, params.table, reference, params.fetchXmlAggregate, rules]);

    return (
        <div
            style={{
                padding: "4px 8px",
                borderRadius: 2,
                textAlign: "center",
                justifyContent: "center",
                alignItems: "center",
                background: background,
                color: color,
                lineHeight: "20px",
                display: "flex",
                margin: "4px",
                fontWeight: "bold",
                cursor: "pointer"
            }}
            onKeyDown={(e) => { e.preventDefault() }}
            onClick={() => { void upsertPageManagedUserQuery(cell.context, params.viewName, params.table, reference, params.fetchXml, params.layoutXml) }}>
            <Icon iconName={icon} style={{ marginRight: 3 }} />
            <div style={{ height: 20 }}>
                {value}
            </div>
        </div>
    );
}

export function executeAggregate(
    context: ComponentFramework.Context<IInputs>,
    table: string,
    reference: FilteredReference | null,
    fetchXmlAggregate: string
): Promise<ComponentFramework.WebApi.RetrieveMultipleResponse | null> {
    if (reference !== null) {
        fetchXmlAggregate = "?fetchXml=" + Helper.buildFilter(fetchXmlAggregate, reference);
        return context.webAPI.retrieveMultipleRecords(table, fetchXmlAggregate);
    } else {
        return Promise.resolve(null);
    }
}

export async function upsertPageManagedUserQuery(context: ComponentFramework.Context<IInputs>, name: string, table: string, reference: FilteredReference | null, fetchXml: string, layoutXml: string): Promise<void> {
    if (reference === null) return;
    const tag = "[Managed PAGE " + table + "]";
    fetchXml = Helper.buildFilter(fetchXml, reference);
    const views = await context.webAPI.retrieveMultipleRecords("userquery", "?$select=userqueryid&$filter=description eq '" + tag + "'");
    let viewId: string;
    if (views.entities.length >= 1) {
        viewId = views.entities[0]["userqueryid"] as string;
        await updateView(context, name, viewId, fetchXml, layoutXml);
    }
    else
        viewId = await createView(context, name, tag, table, fetchXml, layoutXml);
    await Helper.navigateToViewModal(table, viewId);
}

export async function createView(context: ComponentFramework.Context<IInputs>, name: string, tag: string, table: string, fetchXml: string, layoutXml: string): Promise<string> {
    const columns: ComponentFramework.WebApi.Entity = {};
    columns["name"] = name;
    columns["description"] = tag;
    columns["querytype"] = 0;
    columns["returnedtypecode"] = table;
    columns["fetchxml"] = fetchXml;
    columns["layoutxml"] = layoutXml;
    return await context.webAPI.createRecord("userquery", columns).then((r: ComponentFramework.LookupValue) => {
        return r.id;
    });
}

export async function updateView(context: ComponentFramework.Context<IInputs>, name: string, id: string, fetchXml: string, layoutXml: string): Promise<void> {
    const columns: ComponentFramework.WebApi.Entity = {};
    columns["name"] = name;
    columns["fetchxml"] = fetchXml;
    columns["layoutxml"] = layoutXml;
    await context.webAPI.updateRecord("userquery", id, columns);
}