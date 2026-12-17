using System.Text.Json.Serialization;

namespace Echo.API.Entities;

// Stored and sent to the worker as the lowercase member name (openai, openrouter, groq).
public enum AiProvider
{
    [JsonStringEnumMemberName("openai")] OpenAI,
    [JsonStringEnumMemberName("openrouter")] OpenRouter,
    [JsonStringEnumMemberName("groq")] Groq,
}
