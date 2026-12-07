using System.Runtime.Serialization;

namespace yopower_papps_grid_extensions.models.customizers
{
    [DataContract]
    public class _400OptionSetSelector
    {
        [DataMember(Name = "hide", Order = 1, IsRequired = false)] public int[] Hide { get; set; }
    }
}
