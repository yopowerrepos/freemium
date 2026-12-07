import * as React from "react";
import { CellRendererOverrides, CellRendererProps, ColumnDataType, ColumnDefinition, GetRendererParams } from "../types";
import { IInputs } from "../generated/ManifestTypes";
import { CustomColumnDefinition } from "../models/common/CustomColumnDefinition";
import { _904AnyDependentColors } from "../models/customizers/_904AnyDependentColors";
import { ICell, ICellProps } from "../interfaces/ICell";
import { ModifierState } from "../ControlKeyTracker";
import { Helper } from "../helper";
import { getAnyNavigationTo } from "./AnyNavigateTo";
import { getAnyReadOnly } from "./AnyReadOnly";
import { AnyRelatedRecords } from "./AnyRelatedRecords";
import { getColors } from "./Colors";
import { getAnyNewRelatedRecord } from "./AnyNewRelatedRecord";
import { AnyNotes } from "./AnyNotes";
import { AnyAuditHistory } from "./AnyAuditHistory";
import { AnyCustomTimeline } from "./AnyCustomTimeline";
import { getLookupNavigateTo } from "./LookupNavigateButtonsCell";
import { getNumbersProgressBar } from "./NumbersProgressBar";
import { FileManagement } from "./FileManagement";
import { RichTextPopoverComponent } from "./TextRichTextPopover";
import { TextQRCodeComponent } from "./TextQRCode";
import { TextBarCodeComponent } from "./TextBarCode";
import { _909AnyColorByHex } from "../models/customizers/_909AnyColorByHex";
import { getAnyColorByHex } from "./AnyColorByHex";
import { RelatedTeamChat } from "./RelatedTeamChat";
import { AnyCopilotExecuteEventv2 } from "./AnyCopilotExecuteEventv2";
import { CopilotSessionStore } from "../copilot/session";
import { AnyQueueItem } from "./AnyQueueItem";
import { getHiddenValue, isHidden } from "./HiddenValue";
import { OptionSetSelector } from "./OptionSetSelector";
import { TextSharePoint } from "./TextSharePoint";

export function cellRendererOverrides(
	subgrid: string,
	tableLogicalName: string,
	context: ComponentFramework.Context<IInputs>,
	modifiers: ModifierState,
	copilotStore: CopilotSessionStore): CellRendererOverrides {
	const schema = localStorage.getItem(subgrid);
	let definitions = new Array<CustomColumnDefinition>();
	if (schema !== null)
		definitions = JSON.parse(JSON.parse(schema).value).definitions as CustomColumnDefinition[];

	const supportedDataTypes: ColumnDataType[] = ["Text", "Email", "Phone", "Ticker", "URL", "TextArea", "Lookup", "Customer", "Owner", "MultiSelectPicklist", "OptionSet", "TwoOptions", "Duration", "Language", "Multiple", "TimeZone", "Integer", "Currency", "Decimal", "FloatingPoint", "AutoNumber", "DateOnly", "DateAndTime", "Image", "File", "Persona", "RichText", "UniqueIdentifier"];

	// Dynamically create the CellRendererOverrides object
	const overrides: CellRendererOverrides = supportedDataTypes.reduce((acc, dataType) => {
		// Create a function for each data type that returns the appropriate component
		// The function will receive the parameters needed to render the cell
		// and will call getComponent with the correct parameters
		acc[dataType] = (props, col) =>
			getComponent(
				context,
				modifiers,
				col,
				props,
				definitions,
				tableLogicalName,
				col.colDefs[col.columnIndex].name,
				subgrid,
				copilotStore);
		return acc;
	}, {} as CellRendererOverrides);

	return overrides;
}

export function getComponent(
	context: ComponentFramework.Context<IInputs>,
	modifiers: ModifierState,
	col: GetRendererParams,
	props: CellRendererProps,
	definitions: CustomColumnDefinition[],
	table: string,
	column: string,
	subgrid: string,
	copilotStore: CopilotSessionStore
): React.ReactElement | null | undefined {
	const definition = Helper.getDefinition(definitions, table, column, col.rowData!, modifiers);
	if (definition !== null) {

		// Show / hide toggle (CTRL pressed twice) masks the customizer entirely
		const hidden = isHidden(definition, modifiers);

		// Additional Settings
		if (definition.settings !== null) {
			// Editable (a masked cell is never editable)
			// (editable / pinMenuItem are grid column settings that are not part of the ColumnDefinition typings)
			const colDef = col.colDefs[col.columnIndex] as ColumnDefinition & { editable?: boolean; pinMenuItem?: string };
			colDef.editable = hidden ? false : definition.settings.editable;

			// Allow Pin
			if (definition.settings.allowPin)
				colDef.pinMenuItem = 'show';
			else
				colDef.pinMenuItem = 'hide';

			// Rename Columns
			// if(definition.settings.renameColumn)
			// 	(col.colDefs[col.columnIndex] as any).displayName = definition.settings.renameColumn;
		}

		if (hidden)
			return getHiddenValue();

		const cell: ICell = {
			context: context,
			params: col,
			props: { ...props } as ICellProps,
			definition: definition,
			modifiers: modifiers,
			table: table,
			id: col.rowData!.__rec_id,
			subgrid: subgrid,
			col: col.colDefs[col.columnIndex],
			overrideFormattedValue: props.formattedValue !== null && props.formattedValue !== "" ? props.formattedValue ?? "" : ""
		};

		switch (definition.type) {
			case 900: return getAnyNavigationTo(cell); break;
			case 901: return getAnyReadOnly(cell); break;
			case 902: return <AnyRelatedRecords {...cell} />; break;
			case 903: return <AnyCopilotExecuteEventv2 {...cell} store={copilotStore} />; break;
			case 904: return getColors(cell); break;
			case 905: return getAnyNewRelatedRecord(cell); break;
			case 906: return <AnyNotes {...cell} />; break;
			case 907: return <AnyAuditHistory {...cell} />; break;
			case 908: return <AnyCustomTimeline {...cell} />; break;
			case 909: {
				const params = JSON.parse(definition.parameters) as _909AnyColorByHex;
				const column = Object.keys(col.rowData!).find(k => k.includes(params.column));
				if (column !== undefined) {
					cell.col = col.colDefs.filter(f => f.name === column)[0];
					cell.props = {
						value: Helper.toRecord(col.rowData)[column],
						formattedValue: cell.props.formattedValue
					}
					return getAnyColorByHex(cell);
				}
				else
					return null;
			}
				break;
			case 910: return <RelatedTeamChat {...cell} />; break;
			case 911: return <AnyQueueItem {...cell} />; break;
			case 800: return getLookupNavigateTo(cell); break;
			case 700: return getColors(cell); break;
			case 701: return getNumbersProgressBar(cell); break;
			case 600: if (cell.props.value === undefined && cell.props.value !== null)
				cell.props.value = { fileUrl: "", fileName: "--", fileSize: 0, mimeType: "" };
				return <FileManagement {...cell} />;
				break;
			case 500: return <RichTextPopoverComponent {...cell} />; break;
			case 501: return <TextQRCodeComponent {...cell} />; break;
			case 502: return <TextBarCodeComponent {...cell} />; break;
			case 503: return <TextSharePoint {...cell} />; break;
			case 400: {
				// Columns of related tables are rendered by default
				if (cell.col.name.includes(".")) return;
				// Changes only go through the selector, so the grid editor cannot offer hidden options or skip transitions
				(col.colDefs[col.columnIndex] as ColumnDefinition & { editable?: boolean }).editable = false;
				return <OptionSetSelector {...cell} />;
			}
		}
	}
	return;
}