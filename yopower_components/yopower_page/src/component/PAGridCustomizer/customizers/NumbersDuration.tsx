import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { SpinButton } from "@fluentui/react-components";
import { GetEditorParams } from "../types";
import { _702NumbersDuration } from "../models/customizers/_702NumbersDuration";

export const NumbersDuration: React.FC<ICell> = (cell) => {
    if (cell.col.dataType === "Duration") {
        const params = JSON.parse(cell.definition.parameters) as _702NumbersDuration;

        return (
            <div
                style={{
                    padding: "4px 8px",
                    borderRadius: 2,
                    textAlign: "center",
                    lineHeight: "20px",
                    display: "flex",
                    margin: "4px",
                    gap: 6,
                    alignItems: "center",
                    justifyContent: "center"
                }}
                tabIndex={-1}>
                <SpinButton
                    size="small"
                    defaultValue={toHours(cell.props.value)}
                    min={params.min}
                    max={params.max}
                    step={params.step}
                    precision={4}
                    style={{ width: 72, minWidth: 50, flex: 1 }}
                    onChange={(_event, data) => {
                        const editor = cell.params as GetEditorParams;
                        const hours = commitHours(data.displayValue, data.value, params.min, params.max);
                        editor.onCellValueChanged(hours * 60);
                    }}
                    onKeyDownCapture={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            e.stopPropagation();
                            const editor = cell.params as GetEditorParams;
                            const hours = commitHours((e.target as HTMLInputElement).value, undefined, params.min, params.max);
                            editor.onCellValueChanged(hours * 60);
                            editor.stopEditing();
                        }
                    }}
                    onBlur={() => handleBlur(cell.params as GetEditorParams)}
                />
            </div>
        );
    }
    else
        return null;
}

function toHours(value: unknown): number | null {
    const hours = Number(value) / 60;
    return Number.isFinite(hours) ? hours : null;
}

function commitHours(displayValue: string | undefined, numericValue: number | null | undefined, min: number, max: number): number {
    const parsed = displayValue != null && displayValue !== "" ? getNumericPart(displayValue) : undefined;
    let hours = parsed !== undefined ? parsed : (numericValue ?? 0);
    if (!Number.isFinite(hours)) hours = 0;
    hours = Math.min(hours, max);
    hours = Math.max(hours, min);
    return hours;
}

export function getNumericPart(value: string): number | undefined {
    const normalizedValue = value.replace(',', '.');
    const valueRegex = /^(\d+(\.\d+)?).*/;
    if (valueRegex.test(normalizedValue)) {
        const numericValue = Number(normalizedValue.replace(valueRegex, "$1"));
        return isNaN(numericValue) ? undefined : numericValue;
    }
    return undefined;
}

export function handleBlur(editor: GetEditorParams): void {
    editor.stopEditing();
}