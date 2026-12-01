using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace SampleRack.Infrastructure.FileStorage;

public sealed class AttachmentBlobConfiguration : IEntityTypeConfiguration<AttachmentBlob>
{
    public void Configure(EntityTypeBuilder<AttachmentBlob> builder)
    {
        builder.ToTable("attachment_blobs", "sample_tracking");
        builder.HasKey(x => new { x.Bucket, x.StorageKey });
        builder.Property(x => x.Bucket).HasColumnName("bucket").HasMaxLength(100);
        builder.Property(x => x.StorageKey).HasColumnName("storage_key").HasMaxLength(500);
        builder.Property(x => x.Content).HasColumnName("content").HasColumnType("bytea");
        builder.Property(x => x.ContentType).HasColumnName("content_type").HasMaxLength(150);
        builder.Property(x => x.SizeBytes).HasColumnName("size_bytes");
        builder.Property(x => x.CreatedAt).HasColumnName("created_at");
    }
}
