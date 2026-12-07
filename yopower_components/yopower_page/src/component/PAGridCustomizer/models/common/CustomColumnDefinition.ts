export interface CustomColumnDefinition {
    id: string;
    name: string;
    type: number;
    shortcut: number;
    showhide: boolean;
    subgrid: string;
    table: string;
    column: string;
    settings: {
        allowPin: boolean;
        editable: boolean;
        renameColumn: string;
    }
    /** JSON serialized parameters of the customizer type */
    parameters: string;
    condition: {
        column: string;
        operator: number;
        values: string[];
    }
}