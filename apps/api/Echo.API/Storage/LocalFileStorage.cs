using Microsoft.Extensions.Options;

namespace Echo.API.Storage;

public sealed class LocalFileStorage(IOptions<StorageOptions> options) : IFileStorage
{
    private readonly string _rootPath = Path.GetFullPath(options.Value.Local.RootPath);

    public async Task UploadAsync(string fileKey, Stream content, string contentType, CancellationToken ct)
    {
        var destination = ResolvePath(fileKey);
        Directory.CreateDirectory(Path.GetDirectoryName(destination)!);

        // Write to a temporary file first so readers never observe a partial upload.
        var temporary = $"{destination}.{Guid.NewGuid():N}.tmp";
        try
        {
            await using (var file = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write,
                             FileShare.None, 81920, FileOptions.Asynchronous))
            {
                await content.CopyToAsync(file, ct);
            }

            File.Move(temporary, destination, overwrite: true);
        }
        catch
        {
            File.Delete(temporary);
            throw;
        }
    }

    public Task<Stream> OpenReadAsync(string fileKey, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        Stream stream = new FileStream(ResolvePath(fileKey), FileMode.Open, FileAccess.Read,
            FileShare.Read, 81920, FileOptions.Asynchronous);
        return Task.FromResult(stream);
    }

    public Task DeleteAsync(string fileKey, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        File.Delete(ResolvePath(fileKey));
        return Task.CompletedTask;
    }

    private string ResolvePath(string fileKey)
    {
        if (string.IsNullOrWhiteSpace(fileKey) || Path.IsPathRooted(fileKey))
            throw new ArgumentException("A non-empty relative storage key is required.", nameof(fileKey));

        var resolved = Path.GetFullPath(Path.Combine(_rootPath, fileKey.Replace('/', Path.DirectorySeparatorChar)));
        var rootPrefix = Path.EndsInDirectorySeparator(_rootPath) ? _rootPath : _rootPath + Path.DirectorySeparatorChar;
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;

        if (!resolved.StartsWith(rootPrefix, comparison))
            throw new ArgumentException("The storage key resolves outside the configured root path.", nameof(fileKey));

        return resolved;
    }
}
