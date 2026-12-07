using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Metadata;
using Microsoft.Xrm.Sdk.PluginTelemetry;
using Microsoft.Xrm.Sdk.Query;
using Newtonsoft.Json;
using System;
using System.Collections.Generic;
using System.Drawing.Imaging;
using System.Linq;
using System.Runtime;
using System.Text;
using System.Threading.Tasks;
using yopower_papps_grid_extensions.earlybound;
using yopower_papps_grid_extensions.extensions;
using yopower_papps_grid_extensions.language;
using yopower_papps_grid_extensions.models;
using yopower_papps_grid_extensions.models.customizers;

namespace yopower_papps_grid_extensions.business
{
    public class ColumnDefinitionBO : BaseBusiness
    {
        private static readonly string[] QRCodeLayouts = new[] { "PIX", "EPC", "SWISS_QR" };
        private static readonly string[] BarCodeLayouts = new[] { "BR_BOLETO", "BR_ARRECADACAO", "GTIN", "ITF14", "ISBN", "GS1_128" };
        private static readonly string[] BarCodeFormats = new[] { "CODE128", "CODE128A", "CODE128B", "CODE128C", "CODE39", "EAN13", "EAN8", "EAN5", "EAN2", "UPC", "UPCE", "ITF", "ITF14", "MSI", "MSI10", "MSI11", "MSI1010", "MSI1110", "pharmacode", "codabar" };
        private static readonly Dictionary<string, string[]> BarCodeLayoutFormats = new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            { "BR_BOLETO", new[] { "ITF" } },
            { "BR_ARRECADACAO", new[] { "ITF" } },
            { "GTIN", new[] { "EAN13", "UPC", "EAN8", "ITF14" } },
            { "ITF14", new[] { "ITF14" } },
            { "ISBN", new[] { "EAN13" } },
            { "GS1_128", new[] { "CODE128" } },
        };

        public ColumnDefinitionBO(IOrganizationService service, IOrganizationService serviceAdmin, IServiceEndpointNotificationService notificationService, ITracingService tracingService, ILogger logger, List<Resx> messages = null) : base(service, serviceAdmin, notificationService, tracingService, logger, messages)
        {
        }

        /// <summary>
        /// Validate Definition
        /// </summary>
        /// <param name="target">Column Definition</param>
        /// <param name="image">Column Definition = Image</param>
        /// <exception cref="InvalidPluginExecutionException"></exception>
        public void ValidateColumnDefinition(yp_pagridextd_column_definition target, yp_pagridextd_column_definition image = null)
        {
            if (image == null)
                image = new yp_pagridextd_column_definition();

            var type = this.GetAttribute<OptionSetValue>(target, yp_pagridextd_column_definition.Fields.yp_type, image);
            var table = this.GetAttribute<string>(target, yp_pagridextd_column_definition.Fields.yp_subgrid_table, image);
            var column = this.GetAttribute<string>(target, yp_pagridextd_column_definition.Fields.yp_subgrid_column, image);
            var parameters = this.GetAttribute<string>(target, yp_pagridextd_column_definition.Fields.yp_parameters, image);

            var metadataBO = new MetadataBO(this.Service, this.ServiceAdmin, this.NotificationService, this.TracingService, this.Logger, this.Messages);

            var matchTable = metadataBO.GetTable(table);
            var matchColumn = matchTable.Columns.Where(w => w.LogicalName == column).FirstOrDefault();

            if (matchColumn != null)
            {
                var settings = new JsonSerializerSettings { MissingMemberHandling = MissingMemberHandling.Error };

                switch ((yp_gbl_column_definition_type)type.Value)
                {
                    case yp_gbl_column_definition_type._400OptionSetSelector: Ensure400OptionSetSelector(parameters, table, matchColumn, metadataBO, settings); break;
                    case yp_gbl_column_definition_type._500TextRichTextPopover: Ensure500RichTextPopover(matchColumn); break;
                    case yp_gbl_column_definition_type._501TextQRCode: Ensure501TextQRCode(matchColumn, parameters); break;
                    case yp_gbl_column_definition_type._502TextBarcode: Ensure502Barcode(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._503TextSharePoint: Ensure503TextSharePoint(parameters, matchTable, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._600FileManagement: Ensure600FileManagement(parameters, settings); break;
                    case yp_gbl_column_definition_type._700NumbersDateColors: Ensure700NumbersDateColors(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._701NumbersProgressBar: Ensure701NumbersProgressBar(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._702NumbersDuration: Ensure702NumbersDuration(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._800LookupNavigateTo: Ensure800LookupNavigateTo(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._801LookupFilteredLookup: Ensure801LookupFilteredLookup(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._900AnyNavigateTo: Ensure900AnyNavigateTo(parameters, settings); break;
                    case yp_gbl_column_definition_type._901AnyReadOnly: target.yp_parameters = string.Empty; break;
                    case yp_gbl_column_definition_type._902AnyRelatedRecords: Ensure902AnyRelatedRecords(parameters, matchColumn, settings); break;
                    case yp_gbl_column_definition_type._903AnyCopilotExecuteEvent: Ensure903AnyCopilotExecuteEvent(parameters, settings); break;
                    case yp_gbl_column_definition_type._904AnyDependentColors: Ensure904AnyDependentColors(parameters, settings); break;
                    case yp_gbl_column_definition_type._905AnyNewRelatedRecord: Ensure905AnyNewRelatedRecord(parameters, settings); break;
                    case yp_gbl_column_definition_type._906AnyNotes: Ensure906AnyNotes(parameters, settings); break;
                    case yp_gbl_column_definition_type._907AnyAuditHistory: target.yp_parameters = string.Empty; break;
                    case yp_gbl_column_definition_type._908AnyCustomTimeline: Ensure908AnyCustomTimeline(parameters, metadataBO, settings); break;
                    case yp_gbl_column_definition_type._909AnyColorbyHex: Ensure909AnyColorByHex(parameters, settings); break;
                    case yp_gbl_column_definition_type._910AnyRelatedTeamChat: target.yp_parameters = string.Empty; break;
                    case yp_gbl_column_definition_type._911AnyQueueItem: Ensure911AnyQueueItem(parameters, settings); break;
                    default: throw new InvalidPluginExecutionException($"❌Type not implemented!");
                }
            }
            else
                throw new InvalidPluginExecutionException($"Column '{column}' not found on '{table}' table.");


        }

        /// <summary>
        /// Get Column Definition Response
        /// </summary>
        /// <returns></returns>
        public GetDefinitionsResponse GetDefinitions(Guid initialUserId, string subgrid)
        {
            return new GetDefinitionsResponse(this.GetColumnDefinitions(initialUserId, subgrid));
        }

        /// <summary>
        /// Get Active Column Definitions
        /// </summary>
        /// <returns>List Column Definitions</returns>
        private List<yp_pagridextd_column_definition> GetColumnDefinitions(Guid initialUserId, string subgrid)
        {
            var userBO = new UserBO(this.Service, this.ServiceAdmin, this.NotificationService, this.TracingService, this.Logger, this.Messages);

            using (var orgContext = new CrmServiceContext(this.ServiceAdmin))
            {
                var roles = userBO.GetSecurityRoles(initialUserId);

                var definitions = orgContext.yp_pagridextd_column_definitionSet
                    .Where(w => w.statuscode == yp_pagridextd_column_definition_statuscode.Active
                        && w.yp_subgrid_name == subgrid)
                    .Select(s => new yp_pagridextd_column_definition()
                    {
                        Id = s.Id,
                        yp_name = s.yp_name,
                        yp_type = s.yp_type,
                        yp_shortcut = s.yp_shortcut,
                        yp_subgrid_name = s.yp_subgrid_name,
                        yp_subgrid_table = s.yp_subgrid_table,
                        yp_subgrid_column = s.yp_subgrid_column,
                        yp_elegible_for_security_roles = s.yp_elegible_for_security_roles,
                        yp_parameters = s.yp_parameters,
                        yp_based_on_optionset_column = s.yp_based_on_optionset_column,
                        yp_optionset_criteria = s.yp_optionset_criteria,
                        yp_optionset_values = s.yp_optionset_values,
                        yp_editable = s.yp_editable,
                        yp_allow_pin = s.yp_allow_pin,
                        yp_allow_show_hide = s.yp_allow_show_hide,
                        yp_rename_column = s.yp_rename_column
                    })
                    .ToList();

                var openDefinitions = new List<yp_pagridextd_column_definition>();
                if (definitions != null && definitions.Count > 0)
                    openDefinitions = definitions
                    .Where(w => w.yp_elegible_for_security_roles == null
                        || w.yp_elegible_for_security_roles == "")
                    .ToList();

                var roleDefinitions = new List<yp_pagridextd_column_definition>();
                if (definitions != null && definitions.Count > 0 && roles.Count > 0)
                {
                    roleDefinitions = definitions
                        .Where(w => !string.IsNullOrEmpty(w.yp_elegible_for_security_roles)
                            && w.yp_elegible_for_security_roles
                                .Split(',')
                                .Intersect(roles.Select(r => r.Name))
                                .Any())
                        .ToList();
                }

                var elegibleDefinitions = new List<yp_pagridextd_column_definition>();
                elegibleDefinitions.AddRange(openDefinitions);
                elegibleDefinitions.AddRange(roleDefinitions);

                return elegibleDefinitions;
            }
        }

        #region Customizers
        private void Ensure911AnyQueueItem(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_911AnyQueueItem>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure909AnyColorByHex(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_909AnyColorByHex>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure908AnyCustomTimeline(string parameters, MetadataBO metadataBO, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_908AnyCustomTimeline>(parameters, settings);
                foreach (var item_ in model.Items)
                    item_.EnsureStructure(metadataBO.GetTable(item_.Table));
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure906AnyNotes(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_906AnyNotes>(parameters, settings);
                if (!string.IsNullOrEmpty(model.FetchXmlAggregate))
                {
                    var fetchxml = model.FetchXmlAggregate.Replace("#valuetype#", "account").Replace("#value#", Guid.Empty.ToString());
                    var query = ((FetchXmlToQueryExpressionResponse)this.ServiceAdmin.Execute(new FetchXmlToQueryExpressionRequest() { FetchXml = fetchxml })).Query;
                    _906AnyNotes.EnsureFetchXmlAggregateQuery(query);
                }
                if (!string.IsNullOrEmpty(model.FetchXml))
                {
                    var fetchxml = model.FetchXmlAggregate.Replace("#valuetype#", "account").Replace("#value#", Guid.Empty.ToString());
                    var query = ((FetchXmlToQueryExpressionResponse)this.ServiceAdmin.Execute(new FetchXmlToQueryExpressionRequest() { FetchXml = fetchxml })).Query;
                    _906AnyNotes.EnsureFetchXmlQuery(query);
                }
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure905AnyNewRelatedRecord(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_905AnyNewRelatedRecord>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure904AnyDependentColors(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_904AnyDependentColors>(parameters, settings);

                // Validate each rule's conditions - validate criteria but NOT the column logical name
                if (model.Rules != null)
                {
                    foreach (var rule in model.Rules)
                    {
                        rule.ValidateCriteriaOnly();
                    }
                }
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure903AnyCopilotExecuteEvent(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_903AnyCopilotExecuteEvent>(parameters, settings);
                if (model == null)
                    throw new InvalidPluginExecutionException("Parameters are empty.");

                if (model.Events == null)
                    model.Events = new List<_903AnyCopilotExecuteEventOption>();

                var names = new HashSet<string>(StringComparer.Ordinal);
                foreach (var option in model.Events)
                {
                    if (option == null || string.IsNullOrWhiteSpace(option.Event) || string.IsNullOrWhiteSpace(option.Label))
                        throw new InvalidPluginExecutionException("Each event needs an event name and a label.");
                    var eventName = option.Event.Trim();
                    if (!names.Add(eventName))
                        throw new InvalidPluginExecutionException($"Event '{eventName}' is listed more than once.");
                }

                if (!string.IsNullOrWhiteSpace(model.DefaultEvent) && !names.Contains(model.DefaultEvent.Trim()))
                    throw new InvalidPluginExecutionException($"defaultEvent '{model.DefaultEvent}' is not one of the configured events.");

                var autoRun = model.AutoRunDefaultEvent.HasValue && model.AutoRunDefaultEvent.Value;
                if (autoRun && string.IsNullOrWhiteSpace(model.DefaultEvent))
                    throw new InvalidPluginExecutionException("autoRunDefaultEvent requires defaultEvent.");

                if (!string.IsNullOrWhiteSpace(model.DisplayMode))
                {
                    var mode = model.DisplayMode.Trim();
                    if (mode != "dock" && mode != "drawer")
                        throw new InvalidPluginExecutionException("displayMode must be dock or drawer.");
                }

                var allowFreeText = model.AllowFreeText.HasValue && model.AllowFreeText.Value;
                if (model.Events.Count == 0 && !allowFreeText)
                    throw new InvalidPluginExecutionException("Add at least one event, or set allowFreeText to true.");
            }
            catch (InvalidPluginExecutionException)
            {
                throw;
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure902AnyRelatedRecords(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_902AnyRelatedRecords>(parameters, settings);

                // Validate each rule's conditions
                if (model.Rules != null)
                {
                    foreach (var rule in model.Rules)
                    {
                        rule.ValidateConditions(matchColumn.LogicalName);
                    }
                }
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure900AnyNavigateTo(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_900AnyNavigateTo>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure801LookupFilteredLookup(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.Customer.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Lookup.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Owner.GetHashCode())
            {
                try
                {
                    var model = JsonConvert.DeserializeObject<_801LookupFilteredLookup>(parameters, settings);
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }
            else
                throw new InvalidPluginExecutionException($"The option Lookup [Filtered Lookup] is available just for Lookup columns");
        }
        private void Ensure800LookupNavigateTo(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.Customer.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Lookup.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Owner.GetHashCode())
            {
                try
                {
                    var model = JsonConvert.DeserializeObject<_800LookupNavigateTo>(parameters, settings);
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }
            else
                throw new InvalidPluginExecutionException($"The option Lookup [Navigate Buttons] is available just for Lookup columns");
        }
        private void Ensure702NumbersDuration(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.Integer.GetHashCode())
            {
                try
                {
                    var model = JsonConvert.DeserializeObject<_702NumbersDuration>(parameters, settings);
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }
            else
                throw new InvalidPluginExecutionException($"⚠️The option 'Numbers [Duration]' is available for Integer, Decimal and Double columns");
        }
        private void Ensure701NumbersProgressBar(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.Integer.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Decimal.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Double.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.BigInt.GetHashCode())
            {
                try
                {
                    var model = JsonConvert.DeserializeObject<_701NumbersProgressBar>(parameters, settings);

                    // Validate each rule's conditions
                    if (model.Rules != null)
                    {
                        foreach (var rule in model.Rules)
                        {
                            rule.ValidateConditions(matchColumn.LogicalName);
                        }
                    }
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }
            else
                throw new InvalidPluginExecutionException($"⚠️The option 'Numbers [Progress Indicator]' is available for Integer, Decimal and Double columns");
        }
        private void Ensure700NumbersDateColors(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.DateTime.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Integer.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Decimal.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Double.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.BigInt.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.Money.GetHashCode())
            {
                try
                {
                    var model = JsonConvert.DeserializeObject<_700NumbersNDateTimeColors>(parameters, settings);

                    // Validate each rule's conditions
                    if (model.Rules != null)
                    {
                        foreach (var rule in model.Rules)
                        {
                            rule.ValidateConditions(matchColumn.LogicalName);
                        }
                    }
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }
            else
                throw new InvalidPluginExecutionException($"⚠️The option 'Numbers & Date [Colorful Cel]' is available for Date Only, Date Time, Integer, Decimal and Double columns");
        }
        private void Ensure600FileManagement(string parameters, JsonSerializerSettings settings)
        {
            try
            {
                var model = JsonConvert.DeserializeObject<_600FileManagement>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }
        }
        private void Ensure400OptionSetSelector(string parameters, string table, models.metadata.ColumnModel matchColumn, MetadataBO metadataBO, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value != AttributeTypeCode.Picklist.GetHashCode()
                && matchColumn.Type.Value != AttributeTypeCode.Status.GetHashCode())
                throw new InvalidPluginExecutionException($"⚠️The option 'OptionSet [Selector]' is available for Choice (single) and Status Reason columns");

            if (string.IsNullOrWhiteSpace(parameters))
                return;

            _400OptionSetSelector model;
            try
            {
                model = JsonConvert.DeserializeObject<_400OptionSetSelector>(parameters, settings);
            }
            catch (Exception jse)
            {
                throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
            }

            if (model?.Hide != null && model.Hide.Length > 0)
            {
                var values = metadataBO.ParseOptions(table, matchColumn.LogicalName).Select(s => s.Value).ToList();
                var unknown = model.Hide.Where(w => !values.Contains(w)).ToList();
                if (unknown.Count > 0)
                    throw new InvalidPluginExecutionException($"❌Check the parameters: the 'hide' values {string.Join(", ", unknown)} are not options of '{matchColumn.LogicalName}'.");
            }
        }

        private void Ensure503TextSharePoint(string parameters, models.metadata.TableModel matchTable, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value != AttributeTypeCode.Memo.GetHashCode()
                && matchColumn.Type.Value != AttributeTypeCode.String.GetHashCode())
                throw new InvalidPluginExecutionException($"⚠️The option 'Text [SharePoint]' is available for String and Memo columns");

            _503TextSharePoint model = null;
            if (!string.IsNullOrWhiteSpace(parameters))
            {
                try
                {
                    model = JsonConvert.DeserializeObject<_503TextSharePoint>(parameters, settings);
                }
                catch (Exception jse)
                {
                    throw new InvalidPluginExecutionException($"❌Check the parameters: {jse.Message}.");
                }
            }

            var type = string.IsNullOrWhiteSpace(model?.Type) ? "site" : model.Type.Trim().ToLowerInvariant();
            if (type != "site" && type != "standard")
                throw new InvalidPluginExecutionException($"❌Check the parameters: 'type' must be 'site' or 'standard'.");

            if (type == "standard" && !matchTable.IsDocumentManagementEnabled)
                throw new InvalidPluginExecutionException($"⚠️The type 'standard' needs SharePoint document management enabled on '{matchTable.LogicalName}' (Edit table > Setting up SharePoint document management).");
        }

        private void Ensure500RichTextPopover(models.metadata.ColumnModel matchColumn)
        {
            if (matchColumn.Type.Value != AttributeTypeCode.Memo.GetHashCode()
                && matchColumn.Type.Value != AttributeTypeCode.String.GetHashCode())
            {
                throw new InvalidPluginExecutionException($"⚠️The option 'Text [RichText]' is available for String and Memo columns");
            }
        }

        private void Ensure501TextQRCode(models.metadata.ColumnModel matchColumn, string parameters = null)
        {
            if (matchColumn.Type.Value != AttributeTypeCode.Memo.GetHashCode()
                && matchColumn.Type.Value != AttributeTypeCode.String.GetHashCode())
            {
                throw new InvalidPluginExecutionException($"⚠️The option 'Text [QRCode]' is available for String and Memo columns");
            }
            ValidateQRCodeParameters(parameters);
        }

        private void Ensure502Barcode(string parameters, models.metadata.ColumnModel matchColumn, JsonSerializerSettings settings)
        {
            if (matchColumn.Type.Value == AttributeTypeCode.Memo.GetHashCode()
                || matchColumn.Type.Value == AttributeTypeCode.String.GetHashCode())
            {
                ValidateBarCodeParameters(parameters);
            }
            else
                throw new InvalidPluginExecutionException($"⚠️The option 'Text [Barcode]' is available for String and Memo columns");
        }
        #endregion

        private void ValidateQRCodeParameters(string parameters)
        {
            if (string.IsNullOrWhiteSpace(parameters)) return;
            object obj;
            try { obj = JsonConvert.DeserializeObject<Dictionary<string, object>>(parameters); }
            catch (Exception ex) { throw new InvalidPluginExecutionException($"❌Invalid JSON: {ex.Message}"); }
            if (obj == null) return;
            var dict = obj as Dictionary<string, object>;
            if (dict.Count == 0) return;
            foreach (var key in dict.Keys)
            {
                if (!string.Equals(key, "layout", StringComparison.OrdinalIgnoreCase))
                    throw new InvalidPluginExecutionException($"❌Unknown property '{key}' in QRCode parameters.");
            }
            if (dict.TryGetValue("layout", out var layoutObj) && layoutObj != null)
            {
                var layout = layoutObj.ToString().ToUpperInvariant();
                if (!QRCodeLayouts.Contains(layout))
                    throw new InvalidPluginExecutionException($"❌Invalid QRCode layout '{layout}'. Allowed: PIX, EPC, SWISS_QR.");
            }
        }

        private void ValidateBarCodeParameters(string parameters)
        {
            if (string.IsNullOrWhiteSpace(parameters)) return;
            object obj;
            try { obj = JsonConvert.DeserializeObject<Dictionary<string, object>>(parameters); }
            catch (Exception ex) { throw new InvalidPluginExecutionException($"❌Invalid JSON: {ex.Message}"); }
            if (obj == null) return;
            var dict = obj as Dictionary<string, object>;
            if (dict.Count == 0) return;
            foreach (var key in dict.Keys)
            {
                if (!string.Equals(key, "layout", StringComparison.OrdinalIgnoreCase) && !string.Equals(key, "format", StringComparison.Ordinal))
                    throw new InvalidPluginExecutionException($"❌Unknown property '{key}' in Barcode parameters.");
            }
            string layout = null;
            string format = null;
            if (dict.TryGetValue("layout", out var layoutObj) && layoutObj != null)
            {
                layout = layoutObj.ToString().ToUpperInvariant();
                if (!BarCodeLayouts.Contains(layout))
                    throw new InvalidPluginExecutionException($"❌Invalid Barcode layout '{layout}'. Allowed: {string.Join(", ", BarCodeLayouts)}.");
            }
            if (dict.TryGetValue("format", out var formatObj) && formatObj != null)
            {
                format = formatObj.ToString();
                if (!BarCodeFormats.Contains(format))
                    throw new InvalidPluginExecutionException($"❌Invalid Barcode format '{format}'. Allowed: {string.Join(", ", BarCodeFormats)}.");
            }
            // If both present, check compatibility
            if (!string.IsNullOrEmpty(layout) && !string.IsNullOrEmpty(format))
            {
                if (BarCodeLayoutFormats.TryGetValue(layout, out var allowedFormats))
                {
                    if (!allowedFormats.Contains(format))
                        throw new InvalidPluginExecutionException($"❌Format '{format}' is not allowed for layout '{layout}'. Allowed: {string.Join(", ", allowedFormats)}.");
                }
            }
        }
    }
}
