export interface CopilotSuggestedAction {
    type?: string;
    title?: string;
    text?: string;
    value?: unknown;
}

/**
 * Subset of MCSResponse used by customizer 903.
 * Learn: only `type` is guaranteed. Other properties are optional.
 */
export interface CopilotResponse {
    type?: string;
    textFormat?: string;
    replyToId?: string;
    attachments?: CopilotAttachment[];
    text?: string;
    name?: string;
    id?: string;
    timestamp?: string;
    value?: unknown;
    suggestedActions?: { actions?: CopilotSuggestedAction[] };
}

export interface CopilotAttachment {
    contentType: string;
    content?: AdaptiveCard;
}

/** Subset of the Adaptive Card schema rendered by the customizers */
export interface AdaptiveCard {
    body?: AdaptiveCardElement[];
    actions?: AdaptiveCardAction[];
}

export interface AdaptiveCardElement {
    type: string;
    text?: string;
    size?: string;
    weight?: string;
    color?: string;
    spacing?: string;
    wrap?: boolean;
    url?: string;
    altText?: string;
    height?: string;
    width?: string;
    items?: AdaptiveCardElement[];
    columns?: AdaptiveCardElement[];
    facts?: { title: string; value: string }[];
    actions?: AdaptiveCardAction[];
    inlines?: (string | AdaptiveCardInline)[];
}

export interface AdaptiveCardInline {
    type: string;
    text?: string;
    weight?: string;
    italic?: boolean;
}

export interface AdaptiveCardAction {
    type: string;
    title?: string;
    url?: string;
    style?: string;
}
