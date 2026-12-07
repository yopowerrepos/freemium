import * as React from "react";
import { Button } from "@fluentui/react-components";
import { AdaptiveCard, AdaptiveCardElement } from "../models/common/CopilotResponse";

interface AdaptiveCardViewProps {
    card: AdaptiveCard;
    disabled?: boolean;
    /** Visible title of Action.Submit. Hidden card data is not forwarded. */
    onSubmit?: (title: string) => void;
}

export const AdaptiveCardView: React.FC<AdaptiveCardViewProps> = ({ card, disabled, onSubmit }) => {
    return (
        <div>
            {card.body?.map((element, index) => renderElement(element, `body-${index}`, disabled, onSubmit))}
            {card.actions && card.actions.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                    {card.actions.map((action, index) => renderAction(action, `action-${index}`, disabled, onSubmit))}
                </div>
            ) : null}
        </div>
    );
};

function renderElement(
    element: AdaptiveCardElement | undefined,
    key: string,
    disabled: boolean | undefined,
    onSubmit: ((title: string) => void) | undefined,
): React.ReactNode {
    if (!element) return null;
    switch (element.type) {
        case "TextBlock":
            return (
                <div key={key} style={{ fontWeight: element.weight === "bolder" ? 600 : 400, marginBottom: 8, whiteSpace: "pre-wrap" }}>
                    {element.text}
                </div>
            );
        case "Image":
            return element.url ? <img key={key} src={element.url} alt={element.altText || ""} style={{ maxWidth: "100%", borderRadius: 4, marginBottom: 8 }} /> : null;
        case "Container":
            return <div key={key}>{element.items?.map((item, index) => renderElement(item, `${key}-${index}`, disabled, onSubmit))}</div>;
        case "ColumnSet":
            return (
                <div key={key} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                    {element.columns?.map((column, index) => (
                        <div key={`${key}-${index}`} style={{ flex: column.width === "auto" ? "0 0 auto" : 1 }}>
                            {column.items?.map((item, itemIndex) => renderElement(item, `${key}-${index}-${itemIndex}`, disabled, onSubmit))}
                        </div>
                    ))}
                </div>
            );
        case "FactSet":
            return (
                <div key={key}>
                    {element.facts?.map((fact, index) => (
                        <div key={`${key}-${index}`} style={{ display: "flex", gap: 8, marginBottom: 4 }}>
                            <span style={{ fontWeight: 600 }}>{fact.title}</span>
                            <span>{fact.value}</span>
                        </div>
                    ))}
                </div>
            );
        case "ActionSet":
            return (
                <div key={key} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                    {element.actions?.map((action, index) => renderAction(action, `${key}-${index}`, disabled, onSubmit))}
                </div>
            );
        default:
            return null;
    }
}

function renderAction(
    action: { type: string; title?: string; url?: string; style?: string },
    key: string,
    disabled: boolean | undefined,
    onSubmit: ((title: string) => void) | undefined,
): React.ReactNode {
    const title = action.title?.trim();
    if (!title) return null;
    const openUrl = action.type === "Action.OpenUrl" ? safeHttpUrl(action.url) : null;
    return (
        <Button
            key={key}
            size="small"
            appearance={action.style === "positive" ? "primary" : "outline"}
            disabled={disabled || (action.type === "Action.Submit" && !onSubmit)}
            onClick={() => {
                if (openUrl) window.open(openUrl, "_blank", "noopener,noreferrer");
                else if (action.type === "Action.Submit") onSubmit?.(title);
            }}
        >
            {title}
        </Button>
    );
}

function safeHttpUrl(value: string | undefined): string | null {
    if (!value) return null;
    try {
        const url = new URL(value);
        if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
    } catch {
        return null;
    }
    return null;
}
