import * as React from "react";
import { ColumnDefinition, GetEditorParams } from "../types";
import { Helper } from "../helper";
import { IInputs } from "../generated/ManifestTypes";
import { ICell, ICellProps, ILookupCellValue } from "../interfaces/ICell";
import { _801LookupFilteredLookup } from "../models/customizers/_801LookupFilteredLookup";

export function getLookupFilteredLookup(cell: ICell): React.ReactElement | null | undefined {
    if (cell.col.dataType === "Lookup"
        || cell.col.dataType === "Customer") {
        const params = JSON.parse(cell.definition.parameters) as _801LookupFilteredLookup;
        openLookup(params, cell.table, cell.props, cell.params as GetEditorParams, cell.context);
        return <div
            style={{
                padding: 5,
                borderRadius: 5,
                textAlign: "center",
            }}>
            {cell.props.formattedValue}
        </div>
    }
}

/** Editor params including the members available at runtime that are missing on the GetEditorParams typings */
type LookupEditorParams = GetEditorParams & { eGridCell: HTMLElement };
type LookupColumnDefinition = ColumnDefinition & { customizerParams: { targets: string[] } };
/** Lookup options including the filters supported at runtime but missing on the LookupOptions typings */
type FilteredLookupOptions = ComponentFramework.UtilityApi.LookupOptions & { filters: { filterXml: string; entityLogicalName: string }[] };

export function openLookup(params: _801LookupFilteredLookup, table: string, props: ICellProps, col: GetEditorParams, context: ComponentFramework.Context<IInputs>) {
    // Get Referece Column
    const reference = Helper.getFilteredLookupValue(params, table, col);

    if (reference !== null) {
        // Build Filter
        const filter = Helper.buildFilter(params.filter, reference);

        // Get Table (Manage Polymorphic)
        let tables: string[] = new Array<string>();
        const lookup = props.value as ILookupCellValue | null | undefined;
        if (lookup)
            tables = [lookup.etn];
        else
            tables = (col.colDefs[col.columnIndex] as LookupColumnDefinition).customizerParams.targets;

        // Open Lookup
        const options: FilteredLookupOptions = {
            allowMultiSelect: false,
            entityTypes: tables,
            filters: [{ filterXml: filter, entityLogicalName: tables[0] }]
        };

        if (params.viewId !== null && params.viewId !== "00000000-0000-0000-0000-000000000000") {
            options.viewIds = [params.viewId];
            options.defaultViewId = params.viewId;
        }

        context.utils.lookupObjects(options)
            .then((records: ComponentFramework.LookupValue[]) => {
                const record = records[0];
                if (record) {
                    col.onCellValueChanged(
                        {
                            etn: record.entityType,
                            id: { guid: record.id },
                            name: record.name
                        });
                }
                col.stopEditing();
                return;
            })
            .catch(() => { col.stopEditing(); });

        (col as LookupEditorParams).eGridCell.blur();

        const checkForElement = () => {
            const lookupDialog = window.document.getElementById("lookupDialogRoot");
            if (lookupDialog)
                lookupDialog.style.zIndex = "1";
            else
                clearInterval(intervalId);
        };

        // Check every 500 milliseconds
        const intervalId = setInterval(checkForElement, 500);
    }
    else
        col.stopEditing();
}