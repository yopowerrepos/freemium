import { ModifierState } from "./ControlKeyTracker";
import { IInputs } from "./generated/ManifestTypes";
import { ICell, ILookupCellValue } from "./interfaces/ICell";
import { CustomColumnDefinition } from "./models/common/CustomColumnDefinition";
import { NavigateToSize } from "./models/common/NavigateToSize";
import { CustomTimeLineItem } from "./models/customizers/_908AnyCustomTimeline";
import { getXrm } from "./platform";
import { GetEditorParams, GetRendererParams, RowData } from "./types";

/** Record (or value) the filtered customizers are related to (see getFilteredLookupValue) */
export interface FilteredReference {
    table?: string;
    id?: string;
    type?: "Lookup";
    value?: string;
}

/** Parameters of the customizers filtering on the current row or on one of its columns */
export interface FilteredReferenceParams {
    reference: string;
    column: string;
}

export class Helper {
    /**
     * Returns the first matching column definition based on:
     * - Table and column match
     * - Optional modifier key state (Ctrl, Alt, Shift, or none)
     * - Optional conditional logic on a value in the row
     *
     * Matching priority:
     *  1. Try to match definitions with the current modifier key (`shortcut`)
     *  2. If none match, fallback to all definitions (sorted by condition presence)
     *  3. Within matches, evaluate condition logic if present
     *
     * @param definitions List of available column definitions
     * @param table Logical name of the table to match
     * @param column Logical name of the column to match
     * @param rowData The row being rendered (for condition evaluation)
     * @param modifiers Optional current modifier state (Ctrl/Alt/Shift/null)
     * @returns A matching definition or null
     */
    public static getDefinition(
        definitions: CustomColumnDefinition[],
        table: string,
        column: string,
        rowData: RowData,
        modifiers: ModifierState | null = null
    ) {
        // Operator logic mapping (condition.type → comparison function)
        const conditions: Record<number, (value: number, values: number[] | null) => boolean> = {
            1: (value, values) => value === values![0],                         // equals
            2: (value, values) => value !== values![0],                        // not equals
            3: (value, values) => values!.some(k => k === value),             // in
            4: (value, values) => !values!.some(k => k === value),            // not in
            5: (value, values) => value > values![0],                         // greater than
            6: (value, values) => value >= values![0],                        // greater or equal
            7: (value, values) => value < values![0],                         // less than
            8: (value, values) => value <= values![0],                        // less or equal
            9: (value) => value === null || value === undefined,             // is null
            10: (value) => value !== null && value !== undefined,            // is not null
        };

        // Step 1: filter definitions that match the current table and column
        const matches = definitions.filter(f => f.table === table && f.column === column);
        if (matches.length === 0) return null;

        let sortedMatches: CustomColumnDefinition[] = [];

        // Step 2: filter matches that match the active modifier shortcut
        // (using translateModifierState to convert ModifierState to shortcut number)
        sortedMatches = matches.filter(f => f.shortcut === this.translateModifierState(modifiers));

        // Step 3: if no modifier-specific matches found, fallback to full set
        // Sort so definitions with conditions come before unconditional ones
        if (sortedMatches.length !== 0)
            sortedMatches = sortedMatches.sort((a, b) => (a.condition === null ? 1 : b.condition === null ? -1 : 0));
        else
            sortedMatches = matches.filter(f => f.shortcut === -1).sort((a, b) => (a.condition === null ? 1 : b.condition === null ? -1 : 0));

        // Step 4: evaluate each sorted definition’s condition (if present)
        for (const definition of sortedMatches) {
            if (definition.condition !== null) {
                const conditionColumn = definition.condition.column;

                // Try to locate the condition column in rowData (partial match allows for aliased keys)
                const foundColumn = Object.keys(rowData).find(k => k.includes(conditionColumn));

                if (foundColumn !== undefined) {
                    const operator = definition.condition.operator;
                    const rawValue = this.toRecord(rowData)[foundColumn];

                    // Ensure the condition value is valid and numeric
                    if (rawValue !== undefined && rawValue !== null) {
                        const value = Number(rawValue);
                        const conditionValues = definition.condition.values.map(Number);

                        // If the value and all condition values are numbers, evaluate condition
                        if (!isNaN(value) && conditionValues.every(v => !isNaN(v))) {
                            if (conditions[operator]?.(value, conditionValues)) {
                                return definition; // ✅ matching condition
                            }
                        }
                    }
                }
            } else {
                // No condition to evaluate — return immediately as a default match
                return definition;
            }
        }

        // No definition matched after condition evaluation
        return null;
    }

    /**
     * Translates the current modifier key state into a numeric code.
     * Returns:
     *   1 → Ctrl pressed exclusively
     *   2 → Alt pressed exclusively
     *   3 → Shift pressed exclusively
     *  -1 → No modifier or multiple modifiers pressed
     *
     * @param state The current ModifierState or null
     * @returns A numeric representation of the active modifier
     */
    private static translateModifierState(state: ModifierState | null): number {
        // If no state provided, treat as no modifier
        if (!state) return -1;

        const { ctrl, shift } = state;

        // Count how many modifiers are active (true)
        const active = [ctrl, shift].filter(Boolean).length;

        // If more than one key is pressed, return -1 (unsupported combination)
        if (active > 1) return -1;

        // Map single active modifier to numeric code
        if (ctrl) return 1;
        if (shift) return 2;

        // No modifier pressed
        return -1;
    }


    public static getValue(rowData: RowData, column: string): string {
        let foundColumn: string | undefined;
        if (!column.includes("."))
            foundColumn = Object.keys(rowData).find(k => k === column);
        else
            foundColumn = Object.keys(rowData).find(k => k.includes(column));

        if (foundColumn !== undefined) {
            return this.toRecord(rowData)[foundColumn] as string;
        }

        return "";
    }

    /** Gives access to the row columns by name (RowData only declares the record id) */
    public static toRecord(rowData: RowData | undefined): Record<string, unknown> {
        return (rowData ?? {}) as unknown as Record<string, unknown>;
    }

    /** Returns the record id of a lookup cell value (the grid provides it either as a string or as { guid }) */
    public static getLookupId(value: ILookupCellValue): string {
        return typeof value.id === "string" ? value.id : value.id.guid;
    }

    /** Starts editing the cell when the definition allows it, otherwise cancels the event */
    public static startEditingOrPrevent(cell: ICell, e: { preventDefault(): void }): void {
        if (cell.definition.settings.editable)
            cell.props.startEditing?.();
        else
            e.preventDefault();
    }

    public static getFilteredLookupValue(params: FilteredReferenceParams, table: string, col: GetEditorParams | GetRendererParams): FilteredReference | null {
        if (params.reference === "row") {
            return {
                table: table,
                id: col.rowData!.__rec_id,
                type: 'Lookup'
            }
        }
        else if (params.reference === "column") {
            let columns;
            if (params.column.includes("."))
                columns = col.colDefs.filter(f => f.name.includes(params.column));
            else
                columns = col.colDefs.filter(f => f.name === params.column);

            if (columns.length === 1) {
                const column = columns[0];
                switch (column.dataType) {
                    case "Lookup":
                    case "Customer":
                    case "Persona": {
                        const lookup = this.toRecord(col.rowData)[column.name] as ILookupCellValue | undefined;
                        if (lookup)
                            return {
                                table: lookup.etn,
                                id: this.getLookupId(lookup),
                                type: 'Lookup'
                            }
                        else
                            return null;
                    }

                    default:
                        return {
                            value: this.toRecord(col.rowData)[column.name] as string
                        };
                }
            }
        }
        return null;
    }

    public static buildFilter(filter: string, reference: FilteredReference): string {
        if (reference.type === 'Lookup')
            filter = filter.replace("#valuetype#", reference.table ?? "");
        return filter.replace("#value#", reference.id ?? reference.value ?? "");
    }

    public static buildTimelineQuery(item: CustomTimeLineItem, reference: FilteredReference): string {

        return `<fetch version='1.0' output-format='xml-platform' mapping='logical' distinct='false'>
                        <entity name='${item.table}'>
                            <attribute name='${item.id}' />
                            <attribute name='${item.title}' />
                            <attribute name='${item.description}' />
                            <attribute name='${item.optionset}' />
                            <attribute name='${item.orderby}' />
                            <filter type='and'>
                            <condition attribute='${item.lookup}' operator='eq' uitype='${reference.table}' value='${reference.id}'/>
                            </filter>
                        </entity>
                        </fetch>`;
    }

    public static navigateToRecordModal(position: number, tableLogicalName: string, id: string, formId: string, tabName: string | undefined, height: NavigateToSize, width: NavigateToSize): Promise<unknown> {
        return getXrm().Navigation.navigateTo(
            {
                pageType: "entityrecord",
                entityName: tableLogicalName,
                entityId: id,
                formId: formId,
                tabName: tabName
            },
            {
                target: 2,
                height: height,
                width: width,
                position: position,
            }
        );
    }

    public static navigateToViewModal(tableLogicalName: string, viewId: string): Promise<unknown> {
        return getXrm().Navigation.navigateTo(
            {
                pageType: "entitylist",
                entityName: tableLogicalName,
                viewId: viewId,
                viewType: "userquery"
            },
            {
                target: 2,
                position: 1,
            }
        );
    }

    public static async navigateToPane(tableLogicalName: string, id: string, formId: string, imageSrc: string, paneId: string, canClose: boolean, hideHeader: boolean, width: number): Promise<void> {

        const existing = getXrm().App.sidePanes.getPane(paneId);
        if (existing)
            await existing.close();

        const pane = await getXrm().App.sidePanes.createPane({
            paneId: paneId,
            canClose: canClose,
            imageSrc: imageSrc,
            hideHeader: hideHeader,
            isSelected: true,
            width: width
        });
        await pane.navigate({
            pageType: "entityrecord",
            entityName: tableLogicalName,
            entityId: id,
            formId: formId
        });
    }

    public static async newRecord(context: ComponentFramework.Context<IInputs>, source: { entityType: string; id: string }, targetTableLogicalName: string, formId: string, useQuickCreateForm: boolean, height?: NavigateToSize, width?: NavigateToSize): Promise<void> {
        // height / width are given as { value, unit } which the platform accepts although the typings only declare numbers
        const entityFormOptions = {
            entityName: targetTableLogicalName,
            useQuickCreateForm: useQuickCreateForm,
            openInNewWindow: true,
            navbar: "entity",
            formId: formId,
            createFromEntity: {
                entityType: source.entityType,
                id: source.id
            },
            height: height,
            width: width
        } as unknown as ComponentFramework.NavigationApi.EntityFormOptions;

        try {
            await context.navigation.openForm(entityFormOptions, {});
        } catch {
            // The form was dismissed or could not be opened, nothing else to do
        }
    }

    public static async goToDefinitions(id: string): Promise<void> {
        await getXrm().Navigation.navigateTo(
            {
                pageType: "entityrecord",
                entityName: "yp_pagridextd_column_definition",
                entityId: id,
            },
            {
                target: 2,
                height: {
                    value: 80,
                    unit: "%"
                },
                width: {
                    value: 70,
                    unit: "%"
                },
                position: 1,
            }
        );
        window.location.reload();
    }

    public static async saveRichText(
        context: ComponentFramework.Context<IInputs>,
        table: string,
        id: string,
        column: string,
        newValue: string
    ): Promise<boolean> {
        const record: ComponentFramework.WebApi.Entity = {};
        record[column] = newValue;
        return context.webAPI.updateRecord(table, id, record).then(
            () => true,
            () => {
                context.navigation.openAlertDialog({ text: "Failed to save the rich text value." });
                return false;
            }
        );
    }
}
