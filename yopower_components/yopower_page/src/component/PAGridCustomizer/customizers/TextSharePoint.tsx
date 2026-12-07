import * as React from "react";
import {
    Button,
    Dialog,
    DialogBody,
    DialogSurface,
    FluentProvider,
    IdPrefixProvider,
    Input,
    Popover,
    PopoverSurface,
    PopoverTrigger,
    Spinner,
    Tooltip,
    webLightTheme,
} from "@fluentui/react-components";
import { BackIcon, ChevronRightIcon, DismissIcon, DocumentIcon, EditIcon, EyeIcon, FolderIcon, ImageIcon, OpenIcon, SearchIcon, VideoIcon } from "./SharePointIcons";
import { ICell } from "../interfaces/ICell";
import { GraphApiClient, SharePointItem, SharePointPreview } from "../graphApi";
import { getErrorMessage } from "../platform";
import {
    DocumentLocation,
    FileKind,
    buildSiteUrl,
    formatFileSize,
    getDocumentLocations,
    getFileKind,
    getFolderLabel,
    getOfficeEditUrl,
    isDocumentManagementEnabled,
    isWithinFolder,
    readSharePointParameters,
    relativeFolder,
} from "../sharePointApi";

const ACCENT = "#0f6cbd";
/** Graph preview URLs are short-lived: reuse one for a few minutes only */
const PREVIEW_TTL_MS = 5 * 60 * 1000;

interface CachedPreview {
    preview: SharePointPreview | null;
    at: number;
}

/**
 * Embedded preview: getUrl goes straight into the iframe; postUrl (Word, some Office files) is
 * opened by POSTing postParameters into the iframe with a hidden form.
 */
const PreviewFrame: React.FC<{ preview: SharePointPreview; title: string }> = ({ preview, title }) => {
    const name = React.useMemo(() => `page-503-preview-${Math.random().toString(36).slice(2)}`, []);
    const usePost = !preview.getUrl && !!preview.postUrl;

    React.useEffect(() => {
        if (!usePost) return;
        const form = document.createElement("form");
        form.method = "POST";
        form.action = preview.postUrl!;
        form.target = name;
        form.style.display = "none";
        new URLSearchParams(preview.postParameters ?? "").forEach((value, key) => {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = key;
            input.value = value;
            form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
        form.remove();
    }, [usePost, preview.postUrl, preview.postParameters, name]);

    return (
        <iframe
            name={name}
            src={usePost ? "about:blank" : preview.getUrl}
            title={title}
            allowFullScreen
            style={{ border: "none", width: "100%", height: "100%", display: "block", background: "#fff" }} />
    );
};

const KIND_COLORS: Record<FileKind, string> = {
    folder: "#e8a33b",
    pdf: "#d13438",
    word: "#185abd",
    excel: "#107c41",
    powerpoint: "#c43e1c",
    image: "#8764b8",
    video: "#8764b8",
    text: "#605e5c",
    file: "#605e5c",
};

const ItemIcon: React.FC<{ item: SharePointItem; size?: number }> = ({ item, size = 16 }) => {
    const kind = getFileKind(item.name, item.file?.mimeType, !!item.folder);
    const color = KIND_COLORS[kind];
    switch (kind) {
        case "folder": return <FolderIcon size={size} color={color} />;
        case "pdf": return <DocumentIcon size={size} color={color} label="PDF" />;
        case "word": return <DocumentIcon size={size} color={color} label="W" />;
        case "excel": return <DocumentIcon size={size} color={color} label="X" />;
        case "powerpoint": return <DocumentIcon size={size} color={color} label="P" />;
        case "image": return <ImageIcon size={size} color={color} />;
        case "video": return <VideoIcon size={size} color={color} />;
        default: return <DocumentIcon size={size} color={color} />;
    }
};

type LoadState =
    | { status: "idle" }
    | { status: "loading" }
    | { status: "ready" }
    | { status: "empty"; message: string };

interface Viewer {
    item: SharePointItem;
    preview: SharePointPreview;
}

const sortItems = (items: SharePointItem[]): SharePointItem[] =>
    [...items].sort((a, b) => (!!a.folder !== !!b.folder) ? (a.folder ? -1 : 1) : a.name.localeCompare(b.name));

const formatDate = (iso: string | undefined): string => {
    if (!iso) return "";
    const date = new Date(iso);
    return isNaN(date.getTime()) ? "" : date.toLocaleString();
};

export const TextSharePoint: React.FC<ICell> = (cell) => {
    const params = React.useMemo(() => readSharePointParameters(cell.definition.parameters), [cell.definition.parameters]);
    const text = typeof cell.props.value === "string" ? cell.props.value : "";
    const siteUrl = React.useMemo(
        () => params.type === "site" ? buildSiteUrl(text, cell.id, params.idAsFolder) : null,
        [params, text, cell.id]);

    const graph = React.useMemo(() => new GraphApiClient(cell.context), [cell.context]);

    const [open, setOpen] = React.useState(false);
    const [state, setState] = React.useState<LoadState>({ status: "idle" });
    const [locations, setLocations] = React.useState<DocumentLocation[]>([]);
    const [locationIndex, setLocationIndex] = React.useState(0);
    const [stack, setStack] = React.useState<SharePointItem[]>([]);
    const [items, setItems] = React.useState<SharePointItem[]>([]);
    const [loadingItems, setLoadingItems] = React.useState(false);
    const [search, setSearch] = React.useState("");
    const [results, setResults] = React.useState<SharePointItem[]>([]);
    const [searching, setSearching] = React.useState(false);
    const [selected, setSelected] = React.useState<SharePointItem | null>(null);
    /** Embeddable preview URL per file (null = no preview for this file type) */
    const [previews, setPreviews] = React.useState<Record<string, CachedPreview>>({});
    const [viewer, setViewer] = React.useState<Viewer | null>(null);
    const [openingViewer, setOpeningViewer] = React.useState(false);

    const root = stack.length > 0 ? stack[0] : null;
    const current = stack.length > 0 ? stack[stack.length - 1] : null;
    const isSearch = search.trim().length >= 2;
    const visible = isSearch ? results : items;

    // Cell text changed (or other row recycled into this cell): start over on the next open
    React.useEffect(() => {
        setState({ status: "idle" });
        setStack([]);
        setItems([]);
        setSelected(null);
        setSearch("");
    }, [siteUrl, cell.id]);

    const loadChildren = React.useCallback(async (folder: SharePointItem) => {
        setLoadingItems(true);
        setSelected(null);
        setSearch("");
        try {
            const children = await graph.getSharePointChildren(folder.parentReference?.driveId ?? "", folder.id);
            setItems(sortItems(children));
        } catch (e) {
            setItems([]);
            setState({ status: "empty", message: getErrorMessage(e) });
        } finally {
            setLoadingItems(false);
        }
    }, [graph]);

    const openFolderUrl = React.useCallback(async (url: string) => {
        setState({ status: "loading" });
        const folder = await graph.resolveSharePointFolder(url);
        if (!folder || !folder.parentReference?.driveId) {
            setStack([]);
            setItems([]);
            setState({
                status: "empty",
                message: params.idAsFolder
                    ? "This row has no SharePoint folder yet, or you do not have access to it."
                    : "The SharePoint folder was not found, or you do not have access to it.",
            });
            return;
        }
        setStack([folder]);
        setState({ status: "ready" });
        await loadChildren(folder);
    }, [graph, loadChildren, params.idAsFolder]);

    const initialize = React.useCallback(async () => {
        try {
            if (params.type === "site") {
                if (!siteUrl) {
                    setState({ status: "empty", message: "The text is not a valid SharePoint URL (https://...)." });
                    return;
                }
                await openFolderUrl(siteUrl);
                return;
            }

            setState({ status: "loading" });
            if (!await isDocumentManagementEnabled(cell.context, cell.table)) {
                setState({ status: "empty", message: `SharePoint document management is not enabled for the '${cell.table}' table.` });
                return;
            }
            const found = await getDocumentLocations(cell.context, cell.id);
            setLocations(found);
            setLocationIndex(0);
            if (found.length === 0) {
                setState({ status: "empty", message: "This row has no SharePoint document location yet. Open the Documents tab of the record to create it." });
                return;
            }
            await openFolderUrl(found[0].absoluteUrl);
        } catch (e) {
            setState({ status: "empty", message: getErrorMessage(e) });
        }
    }, [params.type, siteUrl, cell.context, cell.table, cell.id, openFolderUrl]);

    const handleOpenChange = (isOpen: boolean) => {
        setOpen(isOpen);
        if (isOpen && state.status === "idle") void initialize();
    };

    const changeLocation = (index: number) => {
        setLocationIndex(index);
        void openFolderUrl(locations[index].absoluteUrl);
    };

    const navigateInto = (folder: SharePointItem) => {
        setStack(prev => [...prev, folder]);
        void loadChildren(folder);
    };

    const navigateTo = (index: number) => {
        if (index >= stack.length - 1) return;
        const trail = stack.slice(0, index + 1);
        setStack(trail);
        void loadChildren(trail[trail.length - 1]);
    };

    // Search the library, keeping only what is inside the root folder
    React.useEffect(() => {
        if (!isSearch || !root?.parentReference?.driveId) {
            setResults([]);
            setSearching(false);
            return;
        }
        let active = true;
        setSearching(true);
        const run = async () => {
            try {
                const found = await graph.searchSharePointDrive(root.parentReference!.driveId, search.trim());
                if (active) setResults(sortItems(found.filter(i => isWithinFolder(i.webUrl, root.webUrl))));
            } catch {
                if (active) setResults([]);
            } finally {
                if (active) setSearching(false);
            }
        };
        const timer = setTimeout(() => { void run(); }, 400);
        return () => { active = false; clearTimeout(timer); };
    }, [search, isSearch, root, graph]);

    /** Preview of the file, reused while fresh (Graph preview URLs are short-lived) */
    const getPreview = React.useCallback(async (item: SharePointItem): Promise<SharePointPreview | null> => {
        const cached = previews[item.id];
        if (cached && Date.now() - cached.at < PREVIEW_TTL_MS) return cached.preview;
        const driveId = item.parentReference?.driveId;
        const preview = driveId ? await graph.getSharePointPreview(driveId, item.id) : null;
        setPreviews(prev => ({ ...prev, [item.id]: { preview, at: Date.now() } }));
        return preview;
    }, [previews, graph]);

    // Inline preview of the selected file
    React.useEffect(() => {
        if (!selected?.file) return;
        const cached = previews[selected.id];
        if (cached && Date.now() - cached.at < PREVIEW_TTL_MS) return;
        void getPreview(selected);
    }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

    /** Opens the modal viewer (read-only; editing happens in Office for the web, in a new tab) */
    const openViewer = async (item: SharePointItem) => {
        setOpeningViewer(true);
        try {
            const preview = await getPreview(item);
            if (preview) {
                setOpen(false);
                setViewer({ item, preview });
            } else {
                window.open(item.webUrl, "_blank", "noreferrer");
            }
        } finally {
            setOpeningViewer(false);
        }
    };

    const closeViewer = () => {
        setViewer(null);
        setOpen(true);
    };

    // ── cell ─────────────────────────────────────────────────────────────────────

    if (params.type === "site" && !text.trim()) return null;

    const label = params.type === "standard"
        ? (text.trim() ? getFolderLabel(text.trim()) : "Documents")
        : (siteUrl ? getFolderLabel(text.trim()) : text);
    const tooltip = params.type === "standard" ? "SharePoint documents of this row" : (siteUrl ?? text);

    // ── panels ───────────────────────────────────────────────────────────────────

    const leftPanel = (
        <div style={{ display: "flex", flexDirection: "column", width: 300, borderRight: "1px solid #edebe9", minHeight: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 2, padding: "6px 8px", borderBottom: "1px solid #edebe9", background: "#faf9f8", minHeight: 34, overflow: "hidden" }}>
                {stack.length > 1 && (
                    <Button size="small" appearance="subtle" icon={<BackIcon />} aria-label="Back" onClick={() => navigateTo(stack.length - 2)} style={{ minWidth: 0 }} />
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 2, overflow: "hidden", whiteSpace: "nowrap", fontSize: 12 }}>
                    {stack.map((folder, index) => (
                        <React.Fragment key={folder.id}>
                            {index > 0 && <ChevronRightIcon size={10} color="#a19f9d" />}
                            <span
                                onClick={() => navigateTo(index)}
                                title={folder.name}
                                style={{
                                    cursor: index < stack.length - 1 ? "pointer" : "default",
                                    fontWeight: index === stack.length - 1 ? 600 : 400,
                                    color: index < stack.length - 1 ? ACCENT : "#323130",
                                    overflow: "hidden", textOverflow: "ellipsis", maxWidth: 120,
                                }}>
                                {index === 0 ? getFolderLabel(folder.webUrl) || folder.name : folder.name}
                            </span>
                        </React.Fragment>
                    ))}
                </div>
            </div>

            <div style={{ padding: "6px 8px", borderBottom: "1px solid #edebe9" }}>
                <Input
                    size="small"
                    placeholder="Search files..."
                    value={search}
                    onChange={(_, d) => setSearch(d.value)}
                    contentBefore={<SearchIcon size={14} color="#a19f9d" />}
                    style={{ width: "100%" }} />
            </div>

            <div style={{ overflowY: "auto", flex: 1 }}>
                {(loadingItems || searching) ? (
                    <div style={{ display: "flex", justifyContent: "center", padding: 32 }}><Spinner size="small" /></div>
                ) : visible.length === 0 ? (
                    <div style={{ padding: "20px 10px", textAlign: "center", color: "#a19f9d", fontSize: 12 }}>
                        {isSearch ? `No results for "${search}"` : "This folder is empty"}
                    </div>
                ) : visible.map(item => {
                    const isSelected = selected?.id === item.id;
                    const path = isSearch && root ? relativeFolder(item.webUrl, root.webUrl) : "";
                    return (
                        <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            title={item.name}
                            onClick={() => item.folder ? navigateInto(item) : setSelected(item)}
                            onDoubleClick={() => { if (item.file) void openViewer(item); }}
                            onKeyDown={e => { if (e.key === "Enter") { if (item.folder) navigateInto(item); else setSelected(item); } }}
                            style={{
                                display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", cursor: "pointer",
                                borderBottom: "1px solid #f3f2f1",
                                background: isSelected ? "#ebf3fc" : undefined,
                                borderLeft: isSelected ? `3px solid ${ACCENT}` : "3px solid transparent",
                            }}>
                            <ItemIcon item={item} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#201f1e" }}>{item.name}</div>
                                {path && <div style={{ fontSize: 10, color: "#a19f9d", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{path}</div>}
                            </div>
                            {item.folder
                                ? <ChevronRightIcon size={12} color="#a19f9d" />
                                : <span style={{ fontSize: 10, color: "#a19f9d", flexShrink: 0 }}>{formatFileSize(item.size)}</span>}
                        </div>
                    );
                })}
            </div>

            {!loadingItems && !searching && (
                <div style={{ padding: "4px 10px", borderTop: "1px solid #edebe9", background: "#faf9f8", fontSize: 10, color: "#a19f9d" }}>
                    {visible.length} {isSearch ? "result" : "item"}{visible.length !== 1 ? "s" : ""}
                </div>
            )}
        </div>
    );

    const preview = selected ? previews[selected.id] : undefined;
    const editUrl = selected ? getOfficeEditUrl(selected.webUrl, selected.name) : null;
    const rightPanel = (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
            {selected ? (
                <>
                    <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#faf9f8", overflow: "hidden" }}>
                        {preview === undefined ? (
                            <Spinner size="small" label="Loading preview..." />
                        ) : preview.preview ? (
                            <PreviewFrame key={selected.id} preview={preview.preview} title={selected.name} />
                        ) : (
                            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, color: "#a19f9d", fontSize: 12 }}>
                                <ItemIcon item={selected} size={48} />
                                No preview available for this file
                            </div>
                        )}
                    </div>
                    <div style={{ borderTop: "1px solid #edebe9", padding: "8px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={selected.name}>{selected.name}</div>
                        <div style={{ fontSize: 11, color: "#605e5c" }}>
                            {[formatFileSize(selected.size), formatDate(selected.lastModifiedDateTime), selected.lastModifiedBy?.user?.displayName].filter(Boolean).join(" · ")}
                        </div>
                        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                            <Button size="small" appearance="primary" icon={openingViewer ? <Spinner size="extra-tiny" /> : <EyeIcon />} disabled={openingViewer || preview?.preview === null} onClick={() => void openViewer(selected)}>Expand</Button>
                            {editUrl && (
                                <Tooltip content="Edit in Office for the web (new tab)" relationship="label">
                                    <Button size="small" icon={<EditIcon />} onClick={() => window.open(editUrl, "_blank", "noreferrer")}>Edit</Button>
                                </Tooltip>
                            )}
                            <Button size="small" icon={<OpenIcon />} onClick={() => window.open(selected.webUrl, "_blank", "noreferrer")}>Open in SharePoint</Button>
                        </div>
                    </div>
                </>
            ) : (
                <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: "#a19f9d", fontSize: 12 }}>
                    <EyeIcon size={32} color="#c8c6c4" />
                    Select a file to preview it
                    <span style={{ fontSize: 11 }}>Double-click expands the preview</span>
                </div>
            )}
        </div>
    );

    // ── render ───────────────────────────────────────────────────────────────────

    return (
        <IdPrefixProvider value={`page-503-${cell.table}-${cell.id}-${cell.col.name}`}>
            <FluentProvider theme={webLightTheme} style={{ background: "transparent", height: "100%", display: "flex", alignItems: "center", minWidth: 0 }}>
                <Popover open={open} onOpenChange={(_, d) => handleOpenChange(d.open)} positioning="below-start" withArrow>
                    <PopoverTrigger disableButtonEnhancement>
                        <div
                            title={tooltip}
                            style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 6px", margin: 4, cursor: "pointer", minWidth: 0, lineHeight: "20px" }}>
                            <FolderIcon size={16} color={KIND_COLORS.folder} />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: ACCENT }}>{label}</span>
                        </div>
                    </PopoverTrigger>
                    <PopoverSurface tabIndex={-1} style={{ padding: 0, width: "min(720px, 95vw)", height: 480, display: "flex", flexDirection: "column", overflow: "hidden", background: "#fff" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderBottom: `2px solid ${ACCENT}`, background: "#f5f9fd" }}>
                            <FolderIcon size={18} color={KIND_COLORS.folder} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 11, color: "#605e5c" }}>SharePoint</div>
                                {locations.length > 1 ? (
                                    <select value={locationIndex} onChange={e => changeLocation(Number(e.target.value))} style={{ fontSize: 13, fontWeight: 600, border: "none", background: "transparent", maxWidth: "100%" }}>
                                        {locations.map((l, i) => <option key={l.id} value={i}>{l.name}</option>)}
                                    </select>
                                ) : (
                                    <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={current?.webUrl}>
                                        {root ? getFolderLabel(root.webUrl) : label}
                                    </div>
                                )}
                            </div>
                            {current && (
                                <Tooltip content="Open folder in SharePoint" relationship="label">
                                    <Button size="small" appearance="subtle" icon={<OpenIcon />} onClick={() => window.open(current.webUrl, "_blank", "noreferrer")} />
                                </Tooltip>
                            )}
                            <Button size="small" appearance="subtle" icon={<DismissIcon />} aria-label="Close" onClick={() => setOpen(false)} />
                        </div>
                        {state.status === "ready" ? (
                            <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
                                {leftPanel}
                                {rightPanel}
                            </div>
                        ) : (
                            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: 24, textAlign: "center", color: "#605e5c", fontSize: 13 }}>
                                {state.status === "empty" ? (
                                    <>
                                        <FolderIcon size={40} color="#c8c6c4" />
                                        <span>{state.message}</span>
                                        {siteUrl && <span style={{ fontSize: 11, color: "#a19f9d", wordBreak: "break-all" }}>{decodeURI(siteUrl)}</span>}
                                        <Button size="small" onClick={() => void initialize()}>Try again</Button>
                                    </>
                                ) : <Spinner size="small" label="Connecting to SharePoint..." />}
                            </div>
                        )}
                    </PopoverSurface>
                </Popover>

                {viewer && (
                    <Dialog open onOpenChange={(_, d) => { if (!d.open) closeViewer(); }}>
                        <DialogSurface style={{ padding: 0, width: 1000, maxWidth: "95vw", height: "90vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
                            <DialogBody style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, padding: 0, gap: 0, overflow: "hidden" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderBottom: `2px solid ${ACCENT}`, background: "#f5f9fd" }}>
                                    <span style={{ fontSize: 13, fontWeight: 600, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{viewer.item.name}</span>
                                    <Tooltip content="Open in SharePoint" relationship="label">
                                        <Button size="small" appearance="subtle" icon={<OpenIcon />} onClick={() => window.open(viewer.item.webUrl, "_blank", "noreferrer")} />
                                    </Tooltip>
                                    <Button size="small" appearance="subtle" icon={<DismissIcon />} aria-label="Close" onClick={closeViewer} />
                                </div>
                                <div style={{ flex: 1, minHeight: 0 }}>
                                    <PreviewFrame key={viewer.item.id} preview={viewer.preview} title={viewer.item.name} />
                                </div>
                            </DialogBody>
                        </DialogSurface>
                    </Dialog>
                )}
            </FluentProvider>
        </IdPrefixProvider>
    );
};
