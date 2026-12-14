namespace Echo.API.Storage;

public interface IFileStorage
{
    Task UploadAsync(string fileKey, Stream content, string contentType, CancellationToken ct);
    Task<Stream> OpenReadAsync(string fileKey, CancellationToken ct);
    Task DeleteAsync(string fileKey, CancellationToken ct);
}
