using SampleRack.Application.Abstractions.Messaging;
using SampleRack.Application.Interfaces;
using SampleRack.Domain.SampleTracking.Repositories;
using SampleRack.SharedKernel.Results;
using FluentValidation;

namespace SampleRack.Application.SampleTracking.Commands.RemoveSampleAttachment;

public sealed record RemoveSampleAttachmentCommand(Guid SampleId, Guid AttachmentId) : ICommand;

public sealed class RemoveSampleAttachmentCommandValidator : AbstractValidator<RemoveSampleAttachmentCommand>
{
    public RemoveSampleAttachmentCommandValidator()
    {
        RuleFor(x => x.SampleId).NotEmpty();
        RuleFor(x => x.AttachmentId).NotEmpty();
    }
}

internal sealed class RemoveSampleAttachmentCommandHandler : ICommandHandler<RemoveSampleAttachmentCommand>
{
    private readonly ISampleRepository _samples;
    private readonly IFileStorageService _fileStorage;

    public RemoveSampleAttachmentCommandHandler(ISampleRepository samples, IFileStorageService fileStorage)
    {
        _samples = samples;
        _fileStorage = fileStorage;
    }

    public async Task<Result> Handle(RemoveSampleAttachmentCommand request, CancellationToken cancellationToken)
    {
        var sample = await _samples.GetFullDetailAsync(request.SampleId, cancellationToken);
        if (sample is null)
            return Result.Failure(SampleTrackingErrors.SampleNotFound);

        var fileRef = sample.Attachments.FirstOrDefault(a => a.Id == request.AttachmentId)?.FileRef;

        sample.RemoveAttachment(request.AttachmentId);
        await _samples.UpdateAsync(sample, cancellationToken);

        // Also remove the stored bytes so deleted files don't linger in storage.
        if (!string.IsNullOrEmpty(fileRef))
            await _fileStorage.DeleteAsync(AttachmentStorage.Bucket, fileRef, cancellationToken);

        return Result.Success();
    }
}
