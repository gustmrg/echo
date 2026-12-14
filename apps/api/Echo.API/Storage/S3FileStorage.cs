using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Options;

namespace Echo.API.Storage;

public sealed class S3FileStorage(IAmazonS3 s3, IOptions<StorageOptions> options) : IFileStorage
{
    private readonly string _bucket = options.Value.S3.BucketName;

    public async Task UploadAsync(string fileKey, Stream content, string contentType, CancellationToken ct) =>
        await s3.PutObjectAsync(new PutObjectRequest
        {
            BucketName = _bucket,
            Key = fileKey,
            InputStream = content,
            ContentType = contentType,
            AutoCloseStream = false,
            UseChunkEncoding = false,
        }, ct);

    public async Task<Stream> OpenReadAsync(string fileKey, CancellationToken ct)
    {
        var response = await s3.GetObjectAsync(_bucket, fileKey, ct);
        return response.ResponseStream;
    }

    public async Task DeleteAsync(string fileKey, CancellationToken ct) =>
        await s3.DeleteObjectAsync(_bucket, fileKey, ct);
}
