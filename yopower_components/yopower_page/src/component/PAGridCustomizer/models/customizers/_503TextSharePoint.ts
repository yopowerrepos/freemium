export interface _503TextSharePoint {
    /** "site": the cell text is the SharePoint folder URL; "standard": the row's SharePoint Document Locations */
    type?: "site" | "standard" | string;
    /** "site" only: appends the row id as a subfolder of the URL */
    idasfolder?: boolean;
}
