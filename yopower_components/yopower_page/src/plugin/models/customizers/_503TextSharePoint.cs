using System.Runtime.Serialization;

namespace yopower_papps_grid_extensions.models.customizers
{
    [DataContract]
    public class _503TextSharePoint
    {
        /// <summary>"site" (the text is the folder URL) or "standard" (SharePoint Document Locations of the row)</summary>
        [DataMember(Name = "type", Order = 1, IsRequired = false)] public string Type { get; set; }

        /// <summary>"site" only: appends the row id as a subfolder of the URL</summary>
        [DataMember(Name = "idasfolder", Order = 2, IsRequired = false)] public bool? IdAsFolder { get; set; }
    }
}
