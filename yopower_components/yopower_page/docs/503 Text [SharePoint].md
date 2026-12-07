# Text (SharePoint)

- ✅ Single Line of Text and Multiple Lines of Text (Memo)
- ⚠️ Parameters are optional, an empty json `{}` uses the `site` type: the text of the column is the folder URL
- The cell shows a folder icon and the folder name. Click it to open the SharePoint browser:
  - **Left**: the files and folders, with breadcrumb navigation, a back button and search (results are limited to the opened folder).
  - **Right**: preview of the selected file with size, last modified date and author.
  - **Expand** (or a double click on the file) opens the file in a viewer (Office, PDF, images...) without leaving the app.
  - **Edit** (Office files) opens the file in Office for the web, in a new tab.
  - **Open in SharePoint** opens the file in a new tab. The header also opens the whole folder in SharePoint.
- Display and preview only: no upload, rename or delete yet.
- Uses Microsoft Graph with the signed-in user, so each user only sees what they can access in SharePoint.

## Parameters

```json
{
  "type": "site",
  "idasfolder": true
}
```

| **Property** | **Required** | **Description**                                                                                                         |
| ------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `type`       | No           | `site` (default) or `standard`, see below.                                                                              |
| `idasfolder` | No           | `site` only. `true` appends the row id as a subfolder of the URL: `<text>/00000000-0000-0000-0000-000000000000`. Default `false`. |

The plugin validates the json when the Column Definition is saved: the column must be a text column, unknown properties are rejected, `type` must be `site` or `standard`, and `standard` needs SharePoint document management enabled on the table.

### site

The text of the column is the SharePoint folder URL (site, library or any folder inside it):

| **Text**                                                                                  | **Folder opened** (`idasfolder: true`)   |
| ----------------------------------------------------------------------------------------- | ---------------------------------------- |
| `https://contoso.sharepoint.com/sites/yopower/Documentos%20Compartilhados/`               | `.../Documentos Compartilhados/<row id>` |
| `https://contoso.sharepoint.com/sites/yopower/Documentos%20Compartilhados/Geral`          | `.../Geral/<row id>`                     |
| `https://contoso.sharepoint.com/sites/yopower/Documentos%20Compartilhados/Geral/account/` | `.../Geral/account/<row id>`             |

- Without `idasfolder`, the URL itself is opened.
- The row id is lower case, without braces. A trailing `/`, query string or `#` of the text are ignored.
- Empty cells render nothing. Text that is not an `https://` URL shows a message on the popover.
- When the folder does not exist (i.e. no folder was created for the row yet) the popover says so; it is not created.

### standard

Uses the standard Dataverse SharePoint integration: the **SharePoint Document Locations** of the row, the same folders shown on the **Documents** tab of the form.

- Allowed only when the table has **Setting up SharePoint document management** enabled (*Edit table > Make this table an option when*).
- The text of the column is not used to find the folder; it is only shown as the cell label (empty shows **Documents**).
- When the row has more than one active document location, the popover header lets the user switch between them.
- When the row has no document location yet, the popover asks to open the **Documents** tab of the record, which creates it.

## Notes

- Search uses the library search of Microsoft Graph and keeps only the results inside the opened folder.
- Previews depend on SharePoint generating them; files without one show their icon, **Expand** is disabled, and a double click opens the file in SharePoint instead.
- Graph preview links are short-lived, so they are reused for 5 minutes and then requested again.
