using System.Security.Cryptography;
using System.Text;
using Echo.API.Entities;
using Microsoft.Extensions.Options;

namespace Echo.API.Features.Settings;

public sealed class ProviderKeyOptions
{
    public const string SectionName = "ProviderKeys";

    // Base64 of 32 random bytes, shared with the worker (PROVIDER_KEY_SECRET). Empty disables in-app keys.
    public string? Secret { get; set; }

    public static bool IsValidSecret(string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret)) return true;
        var bytes = new byte[32];
        return Convert.TryFromBase64String(secret.Trim(), bytes, out var length) && length == 32;
    }
}

// Keys are encrypted once, when saved. The same ciphertext sits in SQLite, the outbox and the job message,
// and only the worker decrypts it (src/providers/provider-key.ts). Keep the format in sync:
// base64(nonce[12] | ciphertext | tag[16]), AES-256-GCM, associated data "echo-provider-key:<provider>".
public sealed class ProviderKeyCipher(IOptions<ProviderKeyOptions> options)
{
    private readonly byte[]? _key = string.IsNullOrWhiteSpace(options.Value.Secret)
        ? null
        : Convert.FromBase64String(options.Value.Secret.Trim());

    public bool IsConfigured => _key is not null;

    public string Encrypt(AiProvider provider, string apiKey)
    {
        if (_key is null)
            throw new InvalidOperationException("ProviderKeys:Secret is not configured.");

        var plaintext = Encoding.UTF8.GetBytes(apiKey);
        var output = new byte[AesGcm.NonceByteSizes.MaxSize + plaintext.Length + AesGcm.TagByteSizes.MaxSize];
        var nonce = output.AsSpan(0, AesGcm.NonceByteSizes.MaxSize);
        var ciphertext = output.AsSpan(nonce.Length, plaintext.Length);
        var tag = output.AsSpan(nonce.Length + plaintext.Length);

        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(_key, AesGcm.TagByteSizes.MaxSize);
        aes.Encrypt(nonce, plaintext, ciphertext, tag, Encoding.UTF8.GetBytes($"echo-provider-key:{provider.ToWireName()}"));
        return Convert.ToBase64String(output);
    }
}
