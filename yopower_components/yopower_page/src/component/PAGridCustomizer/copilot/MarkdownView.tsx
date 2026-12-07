import * as React from "react";
import { Link } from "@fluentui/react-components";

interface MarkdownProps {
    source: string;
}

/** Renders a small markdown subset as React nodes. Agent text is never injected as HTML. */
export const MarkdownView: React.FC<MarkdownProps> = ({ source }) => {
    return <div>{renderBlocks(source)}</div>;
};

function renderBlocks(source: string): React.ReactNode[] {
    const lines = source.replace(/\r\n/g, "\n").split("\n");
    const blocks: React.ReactNode[] = [];
    let index = 0;
    let key = 0;

    while (index < lines.length) {
        const line = lines[index];
        if (line.trim().startsWith("```")) {
            const collected: string[] = [];
            index += 1;
            while (index < lines.length && !lines[index].trim().startsWith("```")) {
                collected.push(lines[index]);
                index += 1;
            }
            index += 1;
            blocks.push(<pre key={key}><code>{collected.join("\n")}</code></pre>);
            key += 1;
            continue;
        }

        if (isTableRow(line) && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
            const rows = [line];
            index += 2;
            while (index < lines.length && isTableRow(lines[index])) {
                rows.push(lines[index]);
                index += 1;
            }
            blocks.push(renderTable(rows, key));
            key += 1;
            continue;
        }

        const heading = /^(#{1,3})\s+(.+)$/.exec(line);
        if (heading) {
            const level = heading[1].length;
            const content = renderInline(heading[2], `${key}`);
            if (level === 1) blocks.push(<h3 key={key}>{content}</h3>);
            else if (level === 2) blocks.push(<h4 key={key}>{content}</h4>);
            else blocks.push(<h5 key={key}>{content}</h5>);
            key += 1;
            index += 1;
            continue;
        }

        if (/^[-*]\s+/.test(line)) {
            const items: React.ReactNode[] = [];
            while (index < lines.length && /^[-*]\s+/.test(lines[index])) {
                items.push(<li key={`${key}-${items.length}`}>{renderInline(lines[index].replace(/^[-*]\s+/, ""), `${key}-${items.length}`)}</li>);
                index += 1;
            }
            blocks.push(<ul key={key}>{items}</ul>);
            key += 1;
            continue;
        }

        if (/^\d+\.\s+/.test(line)) {
            const items: React.ReactNode[] = [];
            while (index < lines.length && /^\d+\.\s+/.test(lines[index])) {
                items.push(<li key={`${key}-${items.length}`}>{renderInline(lines[index].replace(/^\d+\.\s+/, ""), `${key}-${items.length}`)}</li>);
                index += 1;
            }
            blocks.push(<ol key={key}>{items}</ol>);
            key += 1;
            continue;
        }

        if (line.trim() === "") {
            index += 1;
            continue;
        }

        const paragraph: string[] = [line];
        index += 1;
        while (index < lines.length && lines[index].trim() !== "" && !isBlockStart(lines[index])) {
            paragraph.push(lines[index]);
            index += 1;
        }
        blocks.push(<p key={key}>{renderInline(paragraph.join(" "), `${key}`)}</p>);
        key += 1;
    }

    return blocks;
}

function isBlockStart(line: string): boolean {
    return line.trim().startsWith("```") || /^(#{1,3})\s+/.test(line) || /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line) || isTableRow(line);
}

function isTableRow(line: string): boolean {
    const trimmed = line.trim();
    return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.includes("|");
}

function isTableSeparator(line: string): boolean {
    return /^\|?[\s|:-]+\|?$/.test(line.trim()) && line.includes("-");
}

function renderTable(rows: string[], key: number): React.ReactElement {
    return (
        <table key={key}>
            <tbody>
                {rows.map((row, rowIndex) => (
                    <tr key={`${key}-${rowIndex}`}>
                        {splitRow(row).map((cell, cellIndex) =>
                            rowIndex === 0
                                ? <th key={`${key}-${rowIndex}-${cellIndex}`}>{renderInline(cell, `${key}-${rowIndex}-${cellIndex}`)}</th>
                                : <td key={`${key}-${rowIndex}-${cellIndex}`}>{renderInline(cell, `${key}-${rowIndex}-${cellIndex}`)}</td>
                        )}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function splitRow(row: string): string[] {
    return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
    const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)\s]+\))/g;
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    let match: RegExpExecArray | null;
    let part = 0;
    while ((match = pattern.exec(text)) !== null) {
        if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
        const token = match[0];
        const key = `${keyPrefix}-${part}`;
        part += 1;
        if (token.startsWith("`")) nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
        else if (token.startsWith("**")) nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
        else if (token.startsWith("*")) nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
        else nodes.push(renderLink(token, key));
        cursor = match.index + token.length;
    }
    if (cursor < text.length) nodes.push(text.slice(cursor));
    return nodes;
}

function renderLink(token: string, key: string): React.ReactNode {
    const match = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
    if (!match) return token;
    const href = safeHttpUrl(match[2]);
    if (!href) return match[1];
    return <Link key={key} href={href} target="_blank" rel="noreferrer">{match[1]}</Link>;
}

function safeHttpUrl(value: string): string | null {
    try {
        const url = new URL(value);
        if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
    } catch {
        return null;
    }
    return null;
}
