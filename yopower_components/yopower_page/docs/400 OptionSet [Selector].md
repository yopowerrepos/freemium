# OptionSet (Selector)

- ✅ Choice (single) and Status Reason (`statuscode`) columns of the grid table
- ⚠️ Columns of related tables (`.column`) keep the default rendering
- ⚠️ Parameters are optional, an empty json `{}` offers every visible option
- The cell shows the current value with its option color. Click it to open the selector:
  - Lists every option except the ones hidden by the standard Dataverse setting and the ones in `hide`. The current value is always shown and highlighted.
  - **Status Reason**: options are grouped by Status (Active / Inactive...). Choosing a status reason of another Status also changes the Status.
  - **Status Reason with transitions**: when the table has **status reason transitions** enabled and the current value has transitions defined, the options are shown as a horizontal tree: current value → **Next possibilities** (clickable) → values allowed after each of them (dashed, preview only). The other options are listed under **Not available from {current value}**.
  - Options that can't be selected show the 🚫 (not-allowed) cursor and a tooltip with the reason.
  - **Status Reason**: shows a **History** timeline with who set each value, when, and how long it stayed. It needs auditing on for the organization, the table and the column; otherwise the timeline says so.
- Changes are saved immediately. Set the **Editable** setting to **Yes** to allow them; otherwise the selector is view-only.
- The grid's own editor is disabled for this column, so changes always go through the selector and can't offer hidden options or skip transitions.
- Errors from Dataverse (invalid transition, statuses that need a special message such as resolving a case, privileges, plug-ins) are shown inside the selector.

## Parameters

```json
{
  "hide": [1, 2, 3]
}
```

| **Property** | **Required** | **Description**                                                                                     |
| ------------ | ------------ | --------------------------------------------------------------------------------------------------- |
| `hide`       | No           | Option values never offered by the selector. The current value is still shown when it is one of them. |

The plugin validates the json when the Column Definition is saved: the column must be a Choice or Status Reason, unknown properties are rejected, and each `hide` value must be an option of the column.
