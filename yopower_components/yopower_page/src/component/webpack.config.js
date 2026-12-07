/* eslint-env node */
"use strict";

// pcf-scripts externalizes `react` (Reactv16) and `@fluentui/react-components`
// (FluentUIReactv940) from the manifest platform libraries. It does not
// externalize `react-dom`. The same PlatformLibraryVersions table names that
// host global ReactDOMv16, so keep ReactDOM out of the control bundle.
module.exports = {
    externals: [
        ({ request }, callback) => {
            if (request === "react-dom" || (typeof request === "string" && request.indexOf("react-dom/") === 0)) {
                return callback(undefined, "ReactDOMv16");
            }
            callback();
        },
    ],
};
