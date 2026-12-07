import { IInputs } from "../generated/ManifestTypes";
import { ModifierState } from "../ControlKeyTracker";
import { CustomColumnDefinition } from "../models/common/CustomColumnDefinition";
import { ColumnDefinition, GetEditorParams, GetRendererParams } from "../types";

/** Props received from the grid by the cell renderer / editor overrides */
export interface ICellProps {
    value: unknown;
    formattedValue?: string;
    startEditing?: (editorInitValue?: unknown) => void;
}

/** Raw value of a lookup cell */
export interface ILookupCellValue {
    etn: string;
    id: string | { guid: string };
    name?: string;
}

export interface ICell {
    context: ComponentFramework.Context<IInputs>;
    params: GetRendererParams | GetEditorParams;
    col: ColumnDefinition;
    props: ICellProps;
    definition: CustomColumnDefinition;
    modifiers: ModifierState;
    table: string;
    id: string;
    subgrid: string;
    overrideFormattedValue: string | null;
}
