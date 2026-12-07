import * as React from "react";
import {
    Menu,
    MenuButton,
    MenuItem,
    MenuList,
    MenuPopover,
    MenuTrigger,
    Text as FluentText,
} from "@fluentui/react-components";

/**
 * Maker-configured icon names are Fluent UI v8 / MDL2 names (see the README icon list).
 * Fluent UI v9 has no dynamic icon-font component, and `@fluentui/react-icons` uses a
 * different name set, so these render with the model-driven shell's `ms-Icon` classes.
 * That keeps the same glyphs without bundling Fluent UI v8.
 */
export type FabricIconProps = {
    iconName?: string;
    imageProps?: { src?: string; style?: React.CSSProperties };
    style?: React.CSSProperties;
    styles?: { root?: React.CSSProperties };
    title?: string;
    className?: string;
    onClick?: React.MouseEventHandler<HTMLElement>;
};

export const Icon: React.FC<FabricIconProps> = ({ iconName, imageProps, style, styles, title, className, onClick }) => {
    const rootStyle: React.CSSProperties = { ...styles?.root, ...style };
    if (imageProps?.src) {
        return (
            <img
                alt=""
                src={imageProps.src}
                title={title}
                className={className}
                onClick={onClick}
                style={{ ...imageProps.style, ...rootStyle }}
            />
        );
    }
    if (!iconName) {
        return <i aria-hidden="true" className={className} style={{ display: "inline-block", width: "1em", ...rootStyle }} />;
    }
    const iconClass = ["ms-Icon", `ms-Icon--${iconName}`, className].filter(Boolean).join(" ");
    return (
        <i
            aria-hidden="true"
            data-icon-name={iconName}
            title={title}
            className={iconClass}
            onClick={onClick}
            style={{ display: "inline-block", lineHeight: 1, ...rootStyle }}
        />
    );
};

export const FontIcon = Icon;

type LegacyTextVariant = "tiny" | "xSmall" | "small" | "smallPlus" | "medium" | "mediumPlus" | "large" | "xLarge";

const TEXT_SIZE: Record<LegacyTextVariant, 100 | 200 | 300 | 400 | 500> = {
    tiny: 100,
    xSmall: 100,
    small: 200,
    smallPlus: 200,
    medium: 300,
    mediumPlus: 400,
    // v8 "large" is 18px. v9 has 16px (400) and 20px (500); the style below pins 18px.
    large: 400,
    xLarge: 500,
};

const TEXT_FONT_SIZE: Partial<Record<LegacyTextVariant, number>> = {
    large: 18,
};

type LegacyTextProps = {
    variant?: LegacyTextVariant;
    style?: React.CSSProperties;
    className?: string;
    children?: React.ReactNode;
};

export const Text: React.FC<LegacyTextProps> = ({ variant, style, className, children }) => {
    const fontSize = variant ? TEXT_FONT_SIZE[variant] : undefined;
    return (
        <FluentText className={className} size={variant ? TEXT_SIZE[variant] : undefined} style={fontSize !== undefined ? { fontSize, ...style } : style}>
            {children}
        </FluentText>
    );
};

export type CommandMenuItem = {
    key: string;
    text?: string;
    title?: string;
    iconName?: string;
    onClick?: () => void;
};

type CommandMenuButtonProps = {
    text?: string | null;
    iconName?: string;
    imageSrc?: string;
    imageStyle?: React.CSSProperties;
    checked?: boolean;
    items: CommandMenuItem[];
    fullWidth?: boolean;
    onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
    onDoubleClick?: React.MouseEventHandler<HTMLButtonElement>;
};

/** Fluent v8 CommandButton + contextual menu, rendered with the v9 menu button. */
export const CommandMenuButton: React.FC<CommandMenuButtonProps> = ({
    text,
    iconName,
    imageSrc,
    imageStyle,
    checked,
    items,
    fullWidth,
    onKeyDown,
    onDoubleClick,
}) => {
    const icon = imageSrc
        ? <Icon imageProps={{ src: imageSrc, style: imageStyle }} />
        : iconName
            ? <Icon iconName={iconName} />
            : undefined;

    return (
        <Menu>
            <MenuTrigger disableButtonEnhancement>
                <MenuButton
                    appearance={checked ? "subtle" : "transparent"}
                    size="medium"
                    icon={icon}
                    style={fullWidth ? { width: "100%", maxWidth: "100%", justifyContent: "flex-start" } : undefined}
                    onKeyDown={onKeyDown}
                    onDoubleClick={onDoubleClick}
                >
                    {text}
                </MenuButton>
            </MenuTrigger>
            <MenuPopover>
                <MenuList>
                    {items.map((item) => (
                        <MenuItem
                            key={item.key}
                            icon={item.iconName ? <Icon iconName={item.iconName} /> : undefined}
                            onClick={() => item.onClick?.()}
                        >
                            <span title={item.title}>{item.text}</span>
                        </MenuItem>
                    ))}
                </MenuList>
            </MenuPopover>
        </Menu>
    );
};
