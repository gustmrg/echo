namespace Echo.API.Storage;

public static class FileStorageKey
{
    // recordings/<recording id>/<random name><original extension>; the worker reads audio by this key.
    public static string ForRecording(Guid recordingId, string fileName) =>
        $"recordings/{recordingId}/{Guid.NewGuid():N}{Path.GetExtension(fileName).ToLowerInvariant()}";
}
