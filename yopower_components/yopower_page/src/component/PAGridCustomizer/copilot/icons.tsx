import * as React from "react";

interface IconProps {
    title?: string;
}

function Svg(props: IconProps & { children: React.ReactNode }): JSX.Element {
    return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden={props.title ? undefined : true} role={props.title ? "img" : undefined} style={{ display: "block" }}>
            {props.title ? <title>{props.title}</title> : null}
            {props.children}
        </svg>
    );
}

export const CopilotGlyph: React.FC = () => (
    <Svg>
        <path d="M8 1.2l1.1 3.2L12.4 5.5 9.1 6.6 8 9.8 6.9 6.6 3.6 5.5l3.3-1.1L8 1.2z" fill="currentColor" />
        <path d="M12.2 8.4l.6 1.6 1.7.5-1.7.6-.6 1.6-.6-1.6-1.6-.6 1.6-.5.6-1.6z" fill="currentColor" />
    </Svg>
);

export const CloseGlyph: React.FC = () => (
    <Svg>
        <path d="M3.2 3.2l9.6 9.6M12.8 3.2l-9.6 9.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
);

export const ClearGlyph: React.FC = () => (
    <Svg>
        <path d="M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8.2h5.9l.6-8.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
);

export const PaneGlyph: React.FC = () => (
    <Svg>
        <rect x="2" y="2.5" width="12" height="11" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
        <path d="M9 2.5v11" stroke="currentColor" strokeWidth="1.3" />
    </Svg>
);

export const ErrorGlyph: React.FC = () => (
    <Svg>
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 4.8v3.6M8 10.8v.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
);

export const MinimizeGlyph: React.FC = () => (
    <Svg>
        <path d="M3 12.5h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
);

export const ExpandGlyph: React.FC = () => (
    <Svg>
        <path d="M6 3H3v3M10 3h3v3M6 13H3v-3M10 13h3v-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
);

export const DockGlyph: React.FC = () => (
    <Svg>
        <rect x="3" y="3" width="10" height="10" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
        <path d="M3 10h10" stroke="currentColor" strokeWidth="1.3" />
    </Svg>
);

export const ShieldGlyph: React.FC = () => (
    <Svg>
        <path d="M8 1.8l4.5 1.6v3.7c0 2.8-1.8 4.7-4.5 6.1C5.3 11.8 3.5 9.9 3.5 7.1V3.4L8 1.8z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </Svg>
);
