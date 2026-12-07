import { IInputs } from "./generated/ManifestTypes";
import { getPlatformContext } from "./platform";
import { _503TextSharePoint } from "./models/customizers/_503TextSharePoint";

export type SharePointMode = "site" | "standard";

export interface SharePointParameters {
    type: SharePointMode;
    idAsFolder: boolean;
}

/** SharePoint Document Location of a row (standard Dataverse document management) */
export interface DocumentLocation {
    id: string;
    name: string;
    absoluteUrl: string;
}

export type FileKind = "folder" | "pdf" | "word" | "excel" | "powerpoint" | "image" | "video" | "text" | "file";

/** Reads the 503 parameters; anything missing or unreadable falls back to a plain "site" */
export function readSharePointParameters(text: string | null | undefined): SharePointParameters {
    let raw: _503TextSharePoint = {};
    try { raw = (text ? JSON.parse(text) as _503TextSharePoint : null) ?? {}; }
    catch { raw = {}; }
    const type = String(raw.type ?? "site").toLowerCase() === "standard" ? "standard" : "site";
    return { type, idAsFolder: raw.idasfolder === true };
}

/** Row id as a folder name: no braces, lower case (00000000-0000-0000-0000-000000000000) */
export function toFolderId(id: string): string {
    return id.replace(/[{}]/g, "").toLowerCase();
}

/**
 * Builds the folder URL of the "site" mode from the cell text.
 * Returns null when the text is not an https URL.
 */
export function buildSiteUrl(text: string | null | undefined, id: string, idAsFolder: boolean): string | null {
    const value = (text ?? "").trim();
    if (!value) return null;
    let url: URL;
    try { url = new URL(value); }
    catch { return null; }
    if (url.protocol !== "https:") return null;
    const base = value.replace(/[?#].*$/, "").replace(/\/+$/, "");
    return idAsFolder && id ? `${base}/${toFolderId(id)}` : base;
}

/** Last readable segment of a SharePoint URL, used as the cell label */
export function getFolderLabel(url: string): string {
    try {
        const parts = new URL(url).pathname.split("/").filter(p => p.length > 0);
        return parts.length > 0 ? decodeURIComponent(parts[parts.length - 1]) : new URL(url).hostname;
    } catch {
        return url;
    }
}

/** Graph share id of a URL: "u!" + base64url, see https://learn.microsoft.com/graph/api/shares-get */
export function toShareId(url: string): string {
    // UTF-8 bytes as a binary string (btoa only takes Latin-1)
    const binary = encodeURIComponent(url).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    return "u!" + btoa(binary).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
}

/** Splits https://host/sites/{site}/{library}/{folders...} (also /teams/) */
export function parseSharePointUrl(url: string): { hostname: string; sitePath: string; libraryName: string; folderPath: string } | null {
    let parsed: URL;
    try { parsed = new URL(url); }
    catch { return null; }
    const parts = parsed.pathname.split("/").filter(p => p.length > 0).map(p => decodeURIComponent(p));
    if (parts.length >= 2 && (parts[0] === "sites" || parts[0] === "teams")) {
        return {
            hostname: parsed.hostname,
            sitePath: `/${parts[0]}/${parts[1]}`,
            libraryName: parts[2] ?? "",
            folderPath: parts.slice(3).join("/"),
        };
    }
    return { hostname: parsed.hostname, sitePath: "", libraryName: parts[0] ?? "", folderPath: parts.slice(1).join("/") };
}

function normalizeUrl(url: string): string {
    let value = url;
    try { value = decodeURIComponent(url); } catch { /* keep as is */ }
    return value.replace(/\/+$/, "").toLowerCase();
}

/** True when the item (by its webUrl) is somewhere inside the root folder */
export function isWithinFolder(itemWebUrl: string | undefined, rootWebUrl: string): boolean {
    if (!itemWebUrl || !rootWebUrl) return false;
    return normalizeUrl(itemWebUrl).startsWith(normalizeUrl(rootWebUrl) + "/");
}

/** Folder of the item relative to the root folder, empty when it is directly inside it */
export function relativeFolder(itemWebUrl: string | undefined, rootWebUrl: string): string {
    if (!isWithinFolder(itemWebUrl, rootWebUrl)) return "";
    let item = itemWebUrl!;
    let root = rootWebUrl;
    try { item = decodeURIComponent(item); root = decodeURIComponent(root); } catch { /* keep as is */ }
    const parts = item.replace(/\/+$/, "").substring(root.replace(/\/+$/, "").length + 1).split("/");
    return parts.slice(0, -1).join("/");
}

export function getFileKind(name: string, mimeType?: string, isFolder = false): FileKind {
    if (isFolder) return "folder";
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    const m = (mimeType ?? "").toLowerCase();
    if (m.includes("pdf") || ext === "pdf") return "pdf";
    if (m.includes("word") || ["doc", "docx", "rtf", "odt"].includes(ext)) return "word";
    if (m.includes("spreadsheet") || m.includes("excel") || ["xls", "xlsx", "xlsm", "csv", "ods"].includes(ext)) return "excel";
    if (m.includes("presentation") || m.includes("powerpoint") || ["ppt", "pptx", "odp"].includes(ext)) return "powerpoint";
    if (m.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "tif", "tiff"].includes(ext)) return "image";
    if (m.startsWith("video/") || ["mp4", "mov", "avi", "wmv", "webm"].includes(ext)) return "video";
    if (m.startsWith("text/") || ["txt", "md", "json", "xml", "log"].includes(ext)) return "text";
    return "file";
}

const OFFICE_EXTENSIONS = ["doc", "docx", "docm", "dot", "dotx", "rtf", "odt", "xls", "xlsx", "xlsm", "xlsb", "ods", "csv", "ppt", "pptx", "pptm", "pps", "ppsx", "odp"];

/**
 * Office for the web URL that opens the file in edit mode, null for non-Office files.
 * SharePoint returns Office files as _layouts/15/Doc.aspx?...&action=default; other URLs get ?web=1 (opens in the browser).
 */
export function getOfficeEditUrl(webUrl: string | undefined, name: string): string | null {
    if (!webUrl) return null;
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    if (!OFFICE_EXTENSIONS.includes(ext)) return null;
    let url: URL;
    try { url = new URL(webUrl); }
    catch { return null; }
    if (/\/_layouts\/15\/(Doc|WopiFrame)\.aspx$/i.test(url.pathname)) {
        url.searchParams.set("action", "edit");
        return url.toString();
    }
    url.searchParams.set("web", "1");
    return url.toString();
}

export function formatFileSize(bytes: number | undefined): string {
    if (bytes === undefined || bytes === null || isNaN(bytes)) return "";
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let value = bytes / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
    return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

// ── Standard Dataverse document management ────────────────────────────────────

const documentManagementCache = new Map<string, Promise<boolean>>();

/** Table setting "Setting up SharePoint document management" (cached per table for the session) */
export function isDocumentManagementEnabled(context: ComponentFramework.Context<IInputs>, table: string): Promise<boolean> {
    let cached = documentManagementCache.get(table);
    if (!cached) {
        const url = `${getPlatformContext(context).page.getClientUrl()}/api/data/v9.2/EntityDefinitions(LogicalName='${table}')?$select=IsDocumentManagementEnabled`;
        cached = fetch(url, { headers: odataHeaders() })
            .then(async r => {
                if (!r.ok) throw new Error(`Could not read the metadata of '${table}' (${r.status}).`);
                const json = await r.json() as { IsDocumentManagementEnabled?: boolean };
                return json.IsDocumentManagementEnabled === true;
            });
        cached.catch(() => documentManagementCache.delete(table));
        documentManagementCache.set(table, cached);
    }
    return cached;
}

/** Active SharePoint Document Locations of the row, with their absolute URL */
export async function getDocumentLocations(context: ComponentFramework.Context<IInputs>, id: string): Promise<DocumentLocation[]> {
    const rowId = toFolderId(id);
    const result = await context.webAPI.retrieveMultipleRecords(
        "sharepointdocumentlocation",
        `?$select=sharepointdocumentlocationid,name,absoluteurl&$filter=_regardingobjectid_value eq ${rowId} and statecode eq 0&$orderby=createdon asc`);

    const baseUrl = `${getPlatformContext(context).page.getClientUrl()}/api/data/v9.2`;
    const locations = await Promise.all(result.entities.map(async (e): Promise<DocumentLocation | null> => {
        const locationId = e.sharepointdocumentlocationid as string;
        let absoluteUrl = (e.absoluteurl as string | null) ?? "";
        if (!absoluteUrl) {
            const response = await fetch(`${baseUrl}/sharepointdocumentlocations(${locationId})/Microsoft.Dynamics.CRM.RetrieveAbsoluteAndSiteCollectionUrl()`, { headers: odataHeaders() });
            if (response.ok) absoluteUrl = ((await response.json()) as { AbsoluteUrl?: string }).AbsoluteUrl ?? "";
        }
        return absoluteUrl ? { id: locationId, name: (e.name as string | null) ?? getFolderLabel(absoluteUrl), absoluteUrl } : null;
    }));
    return locations.filter((l): l is DocumentLocation => l !== null);
}

function odataHeaders(): Record<string, string> {
    return {
        "Accept": "application/json",
        "OData-MaxVersion": "4.0",
        "OData-Version": "4.0",
    };
}
