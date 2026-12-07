using Asp.Versioning;
using SampleRack.Api.Services;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace SampleRack.Api.Controllers.V1;

/// <summary>Conversational AI assistant for helping users work the app.</summary>
[ApiVersion("1.0")]
[Route("api/v{version:apiVersion}/ai")]
[Authorize]
public sealed class AiController : ApiControllerBase
{
    private readonly IAiChatService _ai;

    public AiController(ISender sender, IAiChatService ai) : base(sender)
    {
        _ai = ai;
    }

    public sealed record ChatTurn(string Role, string Content);
    public sealed record ChatRequestDto(List<ChatTurn> Messages);
    public sealed record ChatResponseDto(string Reply, bool Configured);

    [HttpPost("chat")]
    public async Task<IActionResult> Chat([FromBody] ChatRequestDto request, CancellationToken cancellationToken)
    {
        if (request?.Messages is null || request.Messages.Count == 0)
            return BadRequest(new { error = "Message is required." });

        var messages = request.Messages
            .Where(m => m is not null && !string.IsNullOrWhiteSpace(m.Content))
            .Select(m => new AiChatMessage(m.Role ?? "user", m.Content))
            .ToList();

        if (messages.Count == 0)
            return BadRequest(new { error = "Message is required." });

        var result = await _ai.ChatAsync(messages, cancellationToken);
        return Ok(new ChatResponseDto(result.Reply, result.Configured));
    }
}
