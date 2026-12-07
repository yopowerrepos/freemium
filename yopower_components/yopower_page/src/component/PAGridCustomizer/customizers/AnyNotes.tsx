import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { IInputs } from "../generated/ManifestTypes";
import { FilteredReference, Helper } from "../helper";
import { useStableValue } from "../hooks";
import { Icon, Text } from "../fluent";
import { DrawerBody, FluentProvider, IdPrefixProvider, OverlayDrawer, Popover, PopoverSurface, PopoverTrigger, webLightTheme } from "@fluentui/react-components";
import { _906AnyNotes } from "../models/customizers/_906AnyNotes";
import { getErrorMessage } from "../platform";

/** Columns of the annotation (note) records retrieved by the default / configured fetchXml */
interface Note {
    subject?: string;
    notetext?: string;
    createdon?: string;
    modifiedon?: string;
    isdocument?: boolean;
    "_createdby_value@OData.Community.Display.V1.FormattedValue"?: string;
    "_modifiedby_value@OData.Community.Display.V1.FormattedValue"?: string;
}

export const AnyNotes: React.FC<ICell> = (cell) => {
    const params = useStableValue(JSON.parse(cell.definition.parameters) as _906AnyNotes);
    const reference = useStableValue(Helper.getFilteredLookupValue(params, cell.table, cell.params));

    const [value, setValue] = React.useState("0");

    const [isModalOpen, setModalOpen] = React.useState(false);
    const [notes, setNotes] = React.useState<Note[]>([]);

    React.useEffect(() => {
        if (!reference) return;
        executeAggregate(cell.context, reference, params.fetchXmlAggregate)
            .then((res) => {
                const val = (res?.entities[0]?.count as number | undefined)?.toString() ?? "0";
                setValue(val);
                return;
            })
            .catch((e: unknown) => setValue(getErrorMessage(e)));
    }, [cell.context, reference, params.fetchXmlAggregate]);

    React.useEffect(() => {
        if (!params.popUpLastModified) return;
        if (!reference) return;
        if (value === "0") return;

        executeQuery(cell.context, reference, params.fetchXml)
            .then((res) => setNotes((res?.entities ?? []) as Note[]))
            .catch(console.error);
    }, [cell.context, value, reference, params.popUpLastModified, params.fetchXml]);

    React.useEffect(() => {
        if (isModalOpen && reference !== null) {
            executeQuery(cell.context, reference, params.fetchXml)
                .then((res) => {
                    setNotes((res?.entities ?? []) as Note[]);
                    return;
                })
                .catch((error: unknown) => {
                    console.error("Error fetching notes:", error);
                });
        }
    }, [cell.context, isModalOpen, reference, params.fetchXml]);

    return (
        params.popUpLastModified
            ? (<div
                style={{
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    paddingLeft: "5px"
                }}
            >
                <IdPrefixProvider value={cell.table + cell.id + cell.col.colId}>
                    <FluentProvider theme={webLightTheme}>
                        <Popover withArrow>
                            <PopoverTrigger disableButtonEnhancement>
                                <div style={{ background: "transparent", width: 0 }}>
                                    {
                                        new DOMParser()
                                            .parseFromString(notes !== null && notes.length > 0 ? notes[0].notetext ?? "" : "", "text/html")
                                            .body.textContent
                                    }
                                </div>
                            </PopoverTrigger>
                            <PopoverSurface tabIndex={-1}>
                                <div
                                    style={{ marginTop: 0 }}
                                    dangerouslySetInnerHTML={{ __html: notes !== null && notes.length > 0 ? notes[0].notetext ?? "" : "" }}
                                />
                            </PopoverSurface>
                        </Popover>
                    </FluentProvider>
                </IdPrefixProvider>
            </div>)
            : (
                <div
                    style={{
                        padding: "4px 8px",
                        borderRadius: 2,
                        textAlign: "center",
                        justifyContent: "center",
                        alignItems: "center",
                        background: "transparent",
                        color: "#000000",
                        lineHeight: "20px",
                        display: "flex",
                        margin: "4px",
                        fontWeight: "bold",
                        cursor: "pointer"
                    }}
                    onKeyDown={(e) => { e.preventDefault(); }}
                    onClick={() => { if (value !== "0") setModalOpen(true); }}>
                    <Icon iconName={"AddNotes"} style={{ marginRight: 3 }} />
                    <div style={{ height: 20 }}>{value}</div>

                    <IdPrefixProvider value={cell.table + cell.id + cell.col.colId + "-notes"}>
                        <FluentProvider theme={webLightTheme}>
                            <OverlayDrawer
                                open={isModalOpen}
                                position="end"
                                size="medium"
                                modalType="modal"
                                onOpenChange={(_event, data) => setModalOpen(data.open)}
                            >
                                <DrawerBody style={{ padding: 20, overflowY: "auto" }}>
                                    {notes.map((note_, index) => (
                                        <div key={index} style={{ display: "flex", flexDirection: "column", gap: 8, border: "1px solid #ddd", marginTop: 10, padding: 10 }}>
                                            <Text variant="large">{note_.subject}</Text>
                                            <div dangerouslySetInnerHTML={{ __html: note_.notetext ?? "" }} />
                                            <Text>{`Created On: ${note_.createdon} | Created By: ${note_["_createdby_value@OData.Community.Display.V1.FormattedValue"]}`}</Text>
                                            <Text>{`Modified On: ${note_.modifiedon} | Modified By: ${note_["_modifiedby_value@OData.Community.Display.V1.FormattedValue"]}`}</Text>
                                            {note_.isdocument && <Icon iconName="Attach" />}
                                        </div>
                                    ))}
                                </DrawerBody>
                            </OverlayDrawer>
                        </FluentProvider>
                    </IdPrefixProvider>
                </div>)
    );
};

export function executeAggregate(
    context: ComponentFramework.Context<IInputs>,
    reference: FilteredReference | null,
    fetchXmlAggregate: string | null
): Promise<ComponentFramework.WebApi.RetrieveMultipleResponse | null> {
    if (reference !== null) {

        if (fetchXmlAggregate === null || fetchXmlAggregate === "")
            fetchXmlAggregate = "?fetchXml=<fetch version='1.0' output-format='xml-platform' mapping='logical' distinct='false' aggregate='true'><entity name='annotation'><attribute name='annotationid' aggregate='count' alias='count'/><filter type='and'><condition attribute='objectid' operator='eq' uitype='" + reference.table + "' value='" + reference.id + "'/></filter></entity></fetch>";
        else
            fetchXmlAggregate = "?fetchXml=" + Helper.buildFilter(fetchXmlAggregate, reference);

        return context.webAPI.retrieveMultipleRecords("annotation", fetchXmlAggregate);
    } else {
        return Promise.resolve(null);
    }
}

export function executeQuery(
    context: ComponentFramework.Context<IInputs>,
    reference: FilteredReference | null,
    fetchXml: string | null
): Promise<ComponentFramework.WebApi.RetrieveMultipleResponse | null> {
    if (reference !== null) {

        if (fetchXml === null || fetchXml === "")
            fetchXml = "?fetchXml=<fetch version='1.0' output-format='xml-platform' mapping='logical' distinct='false'><entity name='annotation'><attribute name='annotationid'/><attribute name='subject'/><attribute name='notetext'/><attribute name='createdon'/><attribute name='createdby'/><attribute name='modifiedon'/><attribute name='modifiedby'/><attribute name='isdocument'/><attribute name='filename'/><order attribute='modifiedon' descending='true' /><filter type='and'><condition attribute='objectid' operator='eq' uitype='" + reference.table + "' value='" + reference.id + "'/></filter></entity></fetch>";
        else
            fetchXml = "?fetchXml=" + Helper.buildFilter(fetchXml, reference);

        return context.webAPI.retrieveMultipleRecords("annotation", fetchXml);
    } else {
        return Promise.resolve(null);
    }
}