import { Theme, webLightTheme } from "@fluentui/react-components";
import { IInputs } from "../generated/ManifestTypes";

/** Uses the model-driven app Fluent theme when the host provides one. */
export function resolveHarnessTheme(context: ComponentFramework.Context<IInputs>): Theme {
    const hostTheme = context.fluentDesignLanguage?.tokenTheme;
    if (hostTheme) return hostTheme;
    return webLightTheme;
}

export function measureTextSize(element: HTMLElement): number | null {
    const px = Number.parseFloat(window.getComputedStyle(element).fontSize);
    if (!Number.isFinite(px) || px <= 0) return null;
    return px;
}
