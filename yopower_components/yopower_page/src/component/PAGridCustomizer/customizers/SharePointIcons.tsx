import * as React from "react";

/**
 * Small inline icons for 503 Text [SharePoint].
 * @fluentui/react-icons cannot be bundled next to the Fluent platform library (griffel / react jsx-runtime),
 * so the few glyphs needed are drawn here (24px grid, stroke follows the current color).
 */
export interface SvgIconProps {
    size?: number;
    color?: string;
    style?: React.CSSProperties;
}

const Svg: React.FC<SvgIconProps & { children: React.ReactNode }> = ({ size = 16, color = "currentColor", style, children }) => (
    <svg
        width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, display: "block", ...style }}>
        {children}
    </svg>
);

export const FolderIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2h8.6A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /></Svg>
);

export const DocumentIcon: React.FC<SvgIconProps & { label?: string }> = ({ label, ...p }) => (
    <Svg {...p}>
        <path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
        <path d="M14 3v4h4" />
        {label
            ? <text x="11.5" y="17" fontSize="6" fontWeight="700" textAnchor="middle" fill={p.color ?? "currentColor"} stroke="none" fontFamily="Segoe UI, sans-serif">{label}</text>
            : <path d="M8.5 12h7M8.5 15h7M8.5 18h4" />}
    </Svg>
);

export const ImageIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="1.5" /><circle cx="8.5" cy="10" r="1.5" /><path d="M21 16l-5-5-8 8" /></Svg>
);

export const VideoIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><rect x="3" y="6" width="13" height="12" rx="1.5" /><path d="M16 10.5l5-3v9l-5-3z" /></Svg>
);

export const SearchIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></Svg>
);

export const BackIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Svg>
);

export const ChevronRightIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M9 6l6 6-6 6" /></Svg>
);

export const DismissIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>
);

export const OpenIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Svg>
);

export const EyeIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></Svg>
);

export const EditIcon: React.FC<SvgIconProps> = (p) => (
    <Svg {...p}><path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></Svg>
);
