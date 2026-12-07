import * as React from "react";

/**
 * Returns the same instance while the value is structurally equal (JSON comparison),
 * so objects rebuilt on every render (parsed parameters, references...) can be used as hook dependencies.
 */
export function useStableValue<T>(value: T): T {
    const key = JSON.stringify(value);
    const ref = React.useRef({ key, value });
    if (ref.current.key !== key)
        ref.current = { key, value };
    return ref.current.value;
}
