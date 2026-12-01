using SampleRack.Application.Interfaces;
using SampleRack.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace SampleRack.Infrastructure.FileStorage;

/// <summary>
/// Stores attachment bytes in the database (sample_tracking.attachment_blobs) so
/// files are durable across restarts/redeploys, included in database backups, and
/// move with the database. Implements the same contract as the local-disk store,
/// so callers are unchanged.
/// </summary>
public sealed class DatabaseFileStorageService : IFileStorageService
{
    private readonly SampleRackDbContext _db;
    private readonly IClockService _clock;

    public DatabaseFileStorageService(SampleRackDbContext db, IClockService clock)
    {
        _db = db;
        _clock = clock;
    }

    public async Task<string> UploadAsync(string bucket, string fileName, Stream content, string contentType, CancellationToken ct)
    {
        using var ms = new MemoryStream();
        await content.CopyToAsync(ms, ct);
        var bytes = ms.ToArray();

        var existing = await _db.Set<AttachmentBlob>().FindAsync([bucket, fileName], ct);
        if (existing is null)
        {
            _db.Set<AttachmentBlob>().Add(new AttachmentBlob
            {
                Bucket = bucket,
                StorageKey = fileName,
                Content = bytes,
                ContentType = contentType,
                SizeBytes = bytes.LongLength,
                CreatedAt = _clock.UtcNow,
            });
        }
        else
        {
            existing.Content = bytes;
            existing.ContentType = contentType;
            existing.SizeBytes = bytes.LongLength;
        }

        await _db.SaveChangesAsync(ct);
        return fileName;
    }

    public async Task<Stream> DownloadAsync(string bucket, string fileName, CancellationToken ct)
    {
        var blob = await _db.Set<AttachmentBlob>()
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Bucket == bucket && x.StorageKey == fileName, ct);

        if (blob is null)
            throw new FileNotFoundException("Stored file not found.", fileName);

        return new MemoryStream(blob.Content, writable: false);
    }

    public async Task DeleteAsync(string bucket, string fileName, CancellationToken ct)
    {
        var blob = await _db.Set<AttachmentBlob>().FindAsync([bucket, fileName], ct);
        if (blob is not null)
        {
            _db.Set<AttachmentBlob>().Remove(blob);
            await _db.SaveChangesAsync(ct);
        }
    }
}
