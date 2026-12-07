import * as React from "react";
import { ICell } from "../interfaces/ICell";
import { IInputs } from "../generated/ManifestTypes";
import { Spinner } from "@fluentui/react-components";
import { CommandMenuButton, CommandMenuItem } from "../fluent";
import mime from 'mime';
import { _600FileManagement } from "../models/customizers/_600FileManagement";
import { getErrorMessage, getPlatformContext } from "../platform";

const fileCellClassName = "page-file-cell";

/** Raw value of a file cell */
interface FileValue {
    fileUrl: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
}

interface FileOperationResult {
    success: boolean;
    message: string;
    url?: string;
}

export const FileManagement: React.FC<ICell> = (cell) => {

    // Workaround for a bug when the file cell is empty
    const checkElements = () => {
        // Check for elements by class name
        const bugWhenFileIsEmpty = document.getElementsByClassName("ms-Shimmer-shimmerWrapper");
        if (bugWhenFileIsEmpty && bugWhenFileIsEmpty.length > 0) {
            for (let i = 0; i < bugWhenFileIsEmpty.length; i++) {
                (bugWhenFileIsEmpty[i] as HTMLElement).style.display = "none";
            }
        }

        // Check for elements by name
        const fileCells = document.getElementsByClassName(fileCellClassName);
        if (fileCells && fileCells.length > 0) {
            for (let i = 0; i < fileCells.length; i++) {
                (fileCells[i] as HTMLElement).parentElement!.parentElement!.style.display = "contents";
            }
        }

        // Stop interval if both conditions are satisfied
        if (bugWhenFileIsEmpty.length > 0 && fileCells.length > 0) {
            clearInterval(intervalId);
        }
    };

    // Run the combined function every 500ms
    const intervalId = setInterval(checkElements, 500);

    const params = JSON.parse(cell.definition.parameters) as _600FileManagement;
    const readOnly = params.readOnly;
    const [propsValue, setPropsValue] = React.useState<FileValue>(cell.props.value as FileValue);
    const [loading, setLoading] = React.useState<boolean>(false);

    const items: CommandMenuItem[] = [];

    if (propsValue.fileUrl !== "") {
        items.push({
            key: "view",
            text: "Visualize",
            iconName: "View",
            onClick: () => {
                setLoading(true);
                handleFileDownload(cell.context, propsValue.fileUrl)
                    .then((content) => {
                        if (!content) return;
                        return cell.context.navigation.openFile(
                            {
                                fileContent: content,
                                fileName: propsValue.fileName,
                                fileSize: propsValue.fileSize,
                                mimeType: propsValue.mimeType || (mime.getType(propsValue.fileName) ?? "application/octet-stream"),
                            },
                            {
                                openMode: 1
                            });
                    })
                    .finally(() => setLoading(false))
                    .catch((error: unknown) => console.error("Error opening file:", error));
            },
        });

        items.push({
            key: "download",
            text: "Download",
            iconName: "Download",
            onClick: () => {
                open(propsValue.fileUrl);
            }
        });
    }

    if (!readOnly) {
        items.push({
            key: "upload",
            text: "Upload / Replace",
            iconName: "Upload",
            onClick: () => {
                setLoading(true);
                handleFileUpload(cell.context, params, cell.table, cell.id, cell.col.name, setPropsValue)
                    .finally(() => setLoading(false))
                    .catch((error: unknown) => console.error("Error uploading file:", error));
            },
        });
    }

    if (propsValue.fileUrl !== "" && !readOnly) {
        items.push({
            key: "delete",
            text: "Delete",
            iconName: "Delete",
            onClick: () => {
                setLoading(true);
                handleFileDelete(cell.context, cell.table, cell.id, cell.col.name, setPropsValue)
                    .finally(() => setLoading(false))
                    .catch((error: unknown) => console.error("Error deleting file:", error));
            },
        });
    }

    return (
        <div className={fileCellClassName}>
            {
                loading
                    ? (<Spinner size="extra-small" />)
                    : (
                        <CommandMenuButton
                            text={propsValue.fileName}
                            items={items}
                            checked
                            fullWidth
                            onDoubleClick={(e) => e.preventDefault()}
                        />
                    )}
        </div>
    );

};

async function handleFileDownload(
    context: ComponentFramework.Context<IInputs>,
    fileUrl: string,
): Promise<string | null> {
    if (!fileUrl.includes("https://"))
        fileUrl = `${getPlatformContext(context).page.getClientUrl()}${fileUrl}`;

    try {
        const response = await fetch(fileUrl, {
            method: "GET",
            headers: {
                "OData-MaxVersion": "4.0",
                "OData-Version": "4.0",
                "Accept": "application/octet-stream"
            }
        });

        if (response.ok) {
            const blob = await response.blob();
            const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
                reader.onerror = () => reject("Failed to convert file to Base64.");
                reader.readAsDataURL(blob);
            });

            return base64;
        } else {
            const errorText = await response.text();
            throw new Error(errorText);
        }
    } catch (error) {
        console.error("Error downloading file:", error);
        return null;
    }
}

async function handleFileUpload(
    context: ComponentFramework.Context<IInputs>,
    params: _600FileManagement,
    table: string,
    id: string,
    column: string,
    setPropsValue: React.Dispatch<React.SetStateAction<FileValue>>
) {
    const clientUrl = getPlatformContext(context).page.getClientUrl();
    const collectionLogicalName = await context.utils.getEntityMetadata(table).then((metadata) => { return metadata._entitySetName as string });

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = params.allowedTypes.map((type) => `.${type}`).join(",");

    fileInput.onchange = (event: Event) => {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (file) {
            // Get allowed extensions
            const fileExtension = file.name.split('.').pop()?.toLowerCase() ?? "";
            if (!params.allowedTypes.includes(fileExtension)) {

                // Warning invalid file type
                void context.navigation.openErrorDialog({ message: `Invalid file type.Allowed ${params.allowedTypes.join(", ")}` });
                return;
            }

            const reader = new FileReader();
            reader.readAsArrayBuffer(file);
            reader.onloadend = async () => {
                if (reader.result) {
                    const uploadResponse = await uploadFile(
                        clientUrl,
                        collectionLogicalName,
                        id,
                        column,
                        file,
                        reader.result
                    );

                    if (uploadResponse.success) {
                        setPropsValue(
                            {
                                fileUrl: uploadResponse.url ?? "",
                                fileName: file.name,
                                fileSize: file.size,
                                mimeType: file.type
                            });
                    } else {
                        console.error("Upload failed:", uploadResponse.message);
                    }
                }
            };
        }
    }
    fileInput.click();
}

async function handleFileDelete(
    context: ComponentFramework.Context<IInputs>,
    table: string,
    id: string,
    column: string,
    setPropsValue: React.Dispatch<React.SetStateAction<FileValue>>
) {
    const collectionLogicalName = await context.utils.getEntityMetadata(table).then((metadata) => { return metadata._entitySetName as string });

    const deleteResponse = await deleteFile(
        getPlatformContext(context).page.getClientUrl(),
        collectionLogicalName,
        id,
        column
    );

    if (deleteResponse.success) {
        setPropsValue({
            fileUrl: "",
            fileName: "--",
            fileSize: 0,
            mimeType: ""
        });
    } else {
        console.error("Error deleting file:", deleteResponse.message);
    }
}

async function uploadFile(baseUrl: string, table: string, id: string, column: string, file: File, fileContent: string | ArrayBuffer): Promise<FileOperationResult> {
    const fileName = encodeURIComponent(file.name);
    const apiUrl = `${baseUrl}/api/data/v9.2/${table}(${id})/${column}?x-ms-file-name=${fileName}`;
    try {
        const response = await fetch(apiUrl, {
            method: "PATCH",
            headers: {
                "OData-MaxVersion": "4.0",
                "OData-Version": "4.0",
                "Content-Type": "application/octet-stream",
                Accept: "application/json",
            },
            body: fileContent,
        });

        if (response.status === 204) {
            const url = response.url.split("?")[0];
            return {
                success: true,
                message: "",
                url: `${url}/$value`
            };
        } else {
            const error = await response.text();
            return {
                success: false,
                message: error,
                url: ""
            };
        }
    } catch (error) {
        return {
            success: false,
            message: getErrorMessage(error),
            url: ""
        };
    }
}

async function deleteFile(baseUrl: string, table: string, id: string, column: string): Promise<FileOperationResult> {
    const apiUrl = `${baseUrl}/api/data/v9.2/${table}(${id})/${column}`;
    try {
        const response = await fetch(apiUrl, {
            method: "DELETE",
            headers: {
                "OData-MaxVersion": "4.0",
                "OData-Version": "4.0",
                "Content-Type": "application/json; charset=utf-8",
                "Accept": "application/json"
            }
        });

        if (response.ok) {
            return {
                success: true,
                message: ""
            };
        } else {
            const error = await response.json() as { error: { message?: string } };
            return {
                success: false,
                message: error.error.message || "Unknown error"
            };
        }
    } catch (error) {
        return {
            success: false,
            message: getErrorMessage(error)
        };
    }
}