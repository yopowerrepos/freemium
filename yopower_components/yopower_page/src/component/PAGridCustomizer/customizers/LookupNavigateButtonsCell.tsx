import * as React from "react";
import { ICell, ILookupCellValue } from "../interfaces/ICell";
import { Helper } from "../helper";
import { CommandMenuButton, CommandMenuItem } from "../fluent";
import { _800LookupNavigateTo } from "../models/customizers/_800LookupNavigateTo";

export function getLookupNavigateTo(cell: ICell): React.ReactElement | null | undefined {
    if (cell.col.dataType === "Lookup"
        || cell.col.dataType === "Customer") {

        const params = JSON.parse(cell.definition.parameters) as _800LookupNavigateTo;
        let items = new Array<CommandMenuItem>();
        const modal = params.modal;
        const sidePane = params.sidePane;

        // Get Table (Manage Polymorphic)
        const lookup = cell.props.value as ILookupCellValue | null | undefined;
        if (lookup) {
            if (modal !== null && modal.length > 0) {
                items = items.concat(modal.map(m => {
                    return {
                        key: m.label,
                        text: m.label,
                        onClick: () => {
                            void Helper.navigateToRecordModal(m.position, lookup.etn, Helper.getLookupId(lookup), m.formId, m.tabName, m.height, m.width)
                        }
                    };
                }));
            }
            if (sidePane !== null && sidePane.length > 0) {
                items = items.concat(sidePane.map(m => {
                    return {
                        key: m.label,
                        text: m.label,
                        onClick: () => {
                            void Helper.navigateToPane(lookup.etn, Helper.getLookupId(lookup), m.formId, m.imageSrc, m.paneId, m.canClose, m.hideHeader, m.width)
                        }
                    };
                }));
            }

            if (items.length === 1) {
                const item = items[0];
                return <div
                    style={{
                        padding: "4px 8px",
                        borderRadius: 2,
                        textAlign: "left",
                        background: "transparent",
                        color: "#115EA3",
                        lineHeight: "20px",
                        display: "flex",
                        margin: "4px",
                        cursor: "pointer"
                    }}
                    onKeyDown={(e) => Helper.startEditingOrPrevent(cell, e)}
                    onClick={() => item.onClick?.()}>
                    <div style={{ height: 20 }}>
                        {cell.props.formattedValue}
                    </div>
                </div>;
            }
            else {
                return (
                    <CommandMenuButton
                        text={cell.props.formattedValue}
                        items={items}
                        iconName="View"
                        onKeyDown={(e) => Helper.startEditingOrPrevent(cell, e)}
                        onDoubleClick={(e) => Helper.startEditingOrPrevent(cell, e)} />
                );
            }
        }
    }
}