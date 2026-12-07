import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { Helper } from "../helper";
import { CommandMenuButton, CommandMenuItem } from "../fluent";
import { _905AnyNewRelatedRecord } from "../models/customizers/_905AnyNewRelatedRecord";

export function getAnyNewRelatedRecord(cell: ICell): React.ReactElement | null | undefined {
    let items = new Array<CommandMenuItem>();
    const params = JSON.parse(cell.definition.parameters) as _905AnyNewRelatedRecord;
    const options = params.options;
    if (options !== null && options.length > 0) {
        items = items.concat(options.map(o => {
            return {
                iconName: o.icon!,
                key: o.label,
                text: o.label,
                onClick: () => {
                    void Helper.newRecord(cell.context, { entityType: cell.table, id: cell.id }, o.targetTableLogicalName, o.formId, o.useQuickCreateForm, o.height, o.width);
                }
            };
        }));
    }

    return (
        <CommandMenuButton
            text={cell.props.formattedValue}
            items={items}
            iconName="Add"
            onKeyDown={(e) => Helper.startEditingOrPrevent(cell, e)}
            onDoubleClick={(e) => Helper.startEditingOrPrevent(cell, e)} />
    );
}
