import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { ProgressBar } from "@fluentui/react-components";
import { Icon } from "../fluent";
import { RuleCondition } from "../models/common/RuleColor";
import { GetRendererParams } from "../types";
import { Helper } from "../helper";
import { _0701NumbersProgressBar } from "../models/customizers/_701NumbersProgressBar";

export function getNumbersProgressBar(cell: ICell): React.ReactElement | null | undefined {
    const { type, rules } = JSON.parse(cell.definition.parameters) as _0701NumbersProgressBar;
    let ownValue: number | null = null;
    if (cell.col.dataType === "Decimal"
        || cell.col.dataType === "Integer"
        || cell.col.dataType === "FloatingPoint") {
        ownValue = cell.props.value as number | null;
        const rowData = (cell.params as GetRendererParams).rowData;
        const rule = rules.find(r => {
            const group = r.group ?? "or";
            const results = r.conditions.map((condition: RuleCondition) => {
                let value: number | null;
                if (condition.column == cell.col.name) {
                    value = ownValue;
                } else {
                    const colKey = Object.keys(rowData!).find(k => k.includes(condition.column!));
                    const raw = colKey ? Helper.toRecord(rowData)[colKey] : null;
                    if (raw !== null && raw !== undefined && !isNaN(Number(raw)))
                        value = Number(raw);
                    else
                        value = null;
                }
                if (condition.criteria === null || condition.criteria === undefined || condition.criteria === 'range')
                    return value !== null && condition.min! <= value && condition.max! >= value;
                if (condition.criteria === 'is-null')
                    return value === null;
                if (condition.criteria === 'is-not-null')
                    return value !== null;
                return false;
            });
            return group === "and" ? results.every(Boolean) : results.some(Boolean);
        }) ?? null;

        if (rule !== null) {
            if (ownValue !== null && ownValue !== undefined) {
                if (type === "*") ownValue = ownValue * 100;
                else if (type === "/") ownValue = ownValue / 100;
            }
            const background = rule.output.background ?? "transparent";
            const color = rule.output.color ?? "transparent";
            return (
                <div
                    title={rule.output.label ?? ""}
                    style={{
                        borderRadius: 2,
                        textAlign: "center",
                        lineHeight: "20px",
                        display: "flex"
                    }}
                    onKeyDown={(e) => Helper.startEditingOrPrevent(cell, e)}
                    onClick={(e) => Helper.startEditingOrPrevent(cell, e)}>
                    <Icon iconName={rule.output.icon} styles={{ root: { color: background, marginRight: 3 } }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <ProgressBar
                            value={ownValue ?? 0}
                            thickness="large"
                            style={{
                                width: "100%",
                                height: 5,
                                ["--colorCompoundBrandBackground" as string]: background
                            }}
                        />
                        <div style={{ color, textAlign: "center", fontSize: 12, lineHeight: "16px" }}>
                            {cell.props.formattedValue ?? ""}
                        </div>
                    </div>
                </div>
            );
        }
    }
}