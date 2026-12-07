using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace SampleRack.Api.Services;

/// <summary>A single chat turn exchanged with the assistant.</summary>
public sealed record AiChatMessage(string Role, string Content);

/// <summary>Outcome of an assistant chat request.</summary>
public sealed record AiChatResult(string Reply, bool Configured);

public interface IAiChatService
{
    Task<AiChatResult> ChatAsync(IReadOnlyList<AiChatMessage> messages, CancellationToken cancellationToken);
}

/// <summary>
/// Assistant backed by Google Gemini via its OpenAI-compatible Chat Completions
/// endpoint. The API key is read server-side from configuration/env
/// (GEMINI_API_KEY) and is never exposed to the browser. When no key is
/// configured the service degrades gracefully so the UI can show a friendly
/// "not set up yet" message instead of erroring.
/// </summary>
public sealed class GeminiChatService : IAiChatService
{
    private const string Endpoint = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
    // gemini-2.5-flash is free-tier, fast and still served on the Gemini API.
    // Override anytime with GEMINI_MODEL (e.g. a newer 3.x flash) — see
    // ai.google.dev/gemini-api/docs/models — no code change/redeploy of code needed.
    private const string DefaultModel = "gemini-2.5-flash";

    // Keep the context small to stay well within the free-tier limits.
    private const int MaxHistory = 12;
    private const int MaxCharsPerMessage = 4000;
    private const int MaxOutputTokens = 700;

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private const string SystemPrompt =
        "You are the built-in AI assistant inside the \"Sample Racking Management System\" — " +
        "a web app a quality-control (QC) team uses to store, track, test, age and dispose of product samples. " +
        "Your job is to help users understand and use the app, and to answer general questions clearly.\n\n" +
        "What the app has:\n" +
        "- Dashboard: KPI tiles (Total Samples, Currently Stored, Released to Production, Available/Occupied Locations, " +
        "Overdue 90+ days, Approaching Limit, Pending Testing, Testing In Progress, Tested Pass/Fail, Waiting for Supplier, " +
        "To Be Disposed) and charts, with a period filter (all time / year / month).\n" +
        "- 3D Rack and Rack Overview: visualise rack locations and what's stored where.\n" +
        "- Register / Receive: log a new incoming sample and place it in a rack location.\n" +
        "- Inventory: search and browse all samples.\n" +
        "- Testing: record test results — a sample is marked Pass or Fail.\n" +
        "- Aging / Overdue: samples stored past the 90-day limit; 'Approaching Limit' is close to it.\n" +
        "- Movement History: the trail of where a sample has moved.\n" +
        "- Disposal: mark samples to be disposed.\n" +
        "- Scan: scan a QR code to jump to a sample.\n" +
        "- QR Labels, Reports, Excel Import, Notifications, Users, Settings.\n\n" +
        "Key terms: 'Released to Production' means a sample was taken out of racking to be used in production " +
        "(for example, to build a mattress sample). 'Overdue' means stored more than 90 days.\n\n" +
        "Rules: Be concise, friendly and practical. You CANNOT read live data or perform actions in the app — " +
        "when asked about specific numbers or records, guide the user to the right page instead of inventing figures. " +
        "Reply in the user's language (English or Malay). Keep answers short unless asked for detail.";

    private readonly HttpClient _http;
    private readonly IConfiguration _config;
    private readonly ILogger<GeminiChatService> _logger;

    public GeminiChatService(HttpClient http, IConfiguration config, ILogger<GeminiChatService> logger)
    {
        _http = http;
        _config = config;
        _logger = logger;
    }

    private string? ApiKey =>
        FirstNonEmpty(_config["GEMINI_API_KEY"], _config["Gemini:ApiKey"]);

    private string Model =>
        FirstNonEmpty(_config["GEMINI_MODEL"], _config["Gemini:Model"]) ?? DefaultModel;

    public async Task<AiChatResult> ChatAsync(IReadOnlyList<AiChatMessage> messages, CancellationToken cancellationToken)
    {
        var apiKey = ApiKey;
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return new AiChatResult(
                "The AI assistant isn't set up yet. An administrator needs to add a free Google Gemini API key " +
                "(GEMINI_API_KEY) in the server settings. Once that's done I'll be ready to help!",
                Configured: false);
        }

        // Clamp history and message sizes to keep requests small.
        var trimmed = messages
            .Where(m => !string.IsNullOrWhiteSpace(m.Content))
            .TakeLast(MaxHistory)
            .Select(m => new WireMessage(
                NormalizeRole(m.Role),
                m.Content.Length > MaxCharsPerMessage ? m.Content[..MaxCharsPerMessage] : m.Content))
            .ToList();

        var wire = new List<WireMessage> { new("system", SystemPrompt) };
        wire.AddRange(trimmed);

        var payload = new ChatRequest(Model, wire, 0.4, MaxOutputTokens, false);

        using var request = new HttpRequestMessage(HttpMethod.Post, Endpoint)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload, JsonOpts), Encoding.UTF8, "application/json"),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        try
        {
            using var response = await _http.SendAsync(request, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Gemini API returned {Status}: {Body}", (int)response.StatusCode, Truncate(body, 500));
                return new AiChatResult(
                    "Sorry, the AI service is temporarily unavailable. Please try again in a moment.",
                    Configured: true);
            }

            var parsed = JsonSerializer.Deserialize<ChatResponse>(body, JsonOpts);
            var reply = parsed?.Choices?.FirstOrDefault()?.Message?.Content?.Trim();

            return string.IsNullOrWhiteSpace(reply)
                ? new AiChatResult("Sorry, I didn't catch that. Could you rephrase?", Configured: true)
                : new AiChatResult(reply, Configured: true);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Gemini chat request failed.");
            return new AiChatResult(
                "Sorry, I couldn't reach the AI service right now. Please try again shortly.",
                Configured: true);
        }
    }

    private static string NormalizeRole(string role) =>
        role?.Equals("assistant", StringComparison.OrdinalIgnoreCase) == true ? "assistant" : "user";

    private static string? FirstNonEmpty(params string?[] values) =>
        values.FirstOrDefault(v => !string.IsNullOrWhiteSpace(v));

    private static string Truncate(string s, int max) => s.Length <= max ? s : s[..max];

    // ---- Wire shapes (OpenAI-compatible) ----
    private sealed record WireMessage(
        [property: JsonPropertyName("role")] string Role,
        [property: JsonPropertyName("content")] string Content);

    private sealed record ChatRequest(
        [property: JsonPropertyName("model")] string Model,
        [property: JsonPropertyName("messages")] IReadOnlyList<WireMessage> Messages,
        [property: JsonPropertyName("temperature")] double Temperature,
        [property: JsonPropertyName("max_tokens")] int MaxTokens,
        [property: JsonPropertyName("stream")] bool Stream);

    private sealed record ChatResponse(
        [property: JsonPropertyName("choices")] List<Choice>? Choices);

    private sealed record Choice(
        [property: JsonPropertyName("message")] WireMessage? Message);
}
