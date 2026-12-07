using System.Collections.Generic;
using System.Runtime.Serialization;

namespace yopower_papps_grid_extensions.models.customizers
{
    [DataContract]
    public class _903AnyCopilotExecuteEvent
    {
        [DataMember(Order = 1, Name = "events", IsRequired = false)] public List<_903AnyCopilotExecuteEventOption> Events { get; set; }
        [DataMember(Order = 2, Name = "defaultEvent", IsRequired = false)] public string DefaultEvent { get; set; }
        [DataMember(Order = 3, Name = "autoRunDefaultEvent", IsRequired = false)] public bool? AutoRunDefaultEvent { get; set; }
        [DataMember(Order = 4, Name = "allowFreeText", IsRequired = false)] public bool? AllowFreeText { get; set; }
        [DataMember(Order = 5, Name = "handoffToM365Pane", IsRequired = false)] public bool? HandoffToM365Pane { get; set; }
        [DataMember(Order = 6, Name = "showDiagnostics", IsRequired = false)] public bool? ShowDiagnostics { get; set; }
        [DataMember(Order = 7, Name = "displayMode", IsRequired = false)] public string DisplayMode { get; set; }
    }

    [DataContract]
    public class _903AnyCopilotExecuteEventOption
    {
        [DataMember(Order = 1, Name = "event", IsRequired = true)] public string Event { get; set; }
        [DataMember(Order = 2, Name = "label", IsRequired = true)] public string Label { get; set; }
        [DataMember(Order = 3, Name = "tooltip", IsRequired = false)] public string Tooltip { get; set; }
    }
}
