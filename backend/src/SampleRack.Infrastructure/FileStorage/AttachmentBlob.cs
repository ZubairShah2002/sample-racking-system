namespace SampleRack.Infrastructure.FileStorage;

/// <summary>
/// Durable storage row for an attachment's bytes, kept in the database so files
/// survive container restarts/redeploys (the local disk is ephemeral on most PaaS
/// hosts). Identified by the same (bucket, key) pair the file-storage abstraction
/// uses, so it is a drop-in backing store for <see cref="DatabaseFileStorageService"/>.
/// </summary>
public sealed class AttachmentBlob
{
    public string Bucket { get; set; } = default!;
    public string StorageKey { get; set; } = default!;
    public byte[] Content { get; set; } = default!;
    public string? ContentType { get; set; }
    public long SizeBytes { get; set; }
    public DateTime CreatedAt { get; set; }
}
