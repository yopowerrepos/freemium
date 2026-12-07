import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { Helper } from "../helper";
import { CommandMenuButton, CommandMenuItem } from "../fluent";
import { _900AnyNavigateTo } from "../models/customizers/_900AnyNavigateTo";

export function getAnyNavigationTo(cell: ICell): React.ReactElement | null | undefined {

    let items = new Array<CommandMenuItem>();
    const params = JSON.parse(cell.definition.parameters) as _900AnyNavigateTo;
    const modal = params.modal;
    const sidePane = params.sidePane;
    if (modal !== null && modal.length > 0) {
        items = items.concat(modal.map(m => {
            return {
                key: m.label,
                text: m.label,
                onClick: () => {
                    void Helper.navigateToRecordModal(m.position, cell.table, cell.id, m.formId, m.tabName, m.height, m.width)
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
                    void Helper.navigateToPane(cell.table, cell.id, m.formId, m.imageSrc, m.paneId, m.canClose, m.hideHeader, m.width)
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