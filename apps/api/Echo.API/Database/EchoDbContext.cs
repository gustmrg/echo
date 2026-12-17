using Echo.API.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace Echo.API.Database;

public class EchoDbContext(DbContextOptions<EchoDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<ProviderCredential> ProviderCredentials => Set<ProviderCredential>();
    public DbSet<Recording> Recordings => Set<Recording>();
    public DbSet<TranscriptionJob> TranscriptionJobs => Set<TranscriptionJob>();
    public DbSet<RefinementJob> RefinementJobs => Set<RefinementJob>();
    public DbSet<RefinementRequest> RefinementRequests => Set<RefinementRequest>();
    public DbSet<JobOutboxMessage> JobOutbox => Set<JobOutboxMessage>();

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        builder.Properties<JobStatus>().HaveConversion<LowercaseEnumConverter<JobStatus>>().HaveMaxLength(32);
        builder.Properties<OutputFormat>().HaveConversion<LowercaseEnumConverter<OutputFormat>>().HaveMaxLength(32);
        builder.Properties<AiProvider>().HaveConversion<LowercaseEnumConverter<AiProvider>>().HaveMaxLength(32);
        // SQLite has no time zone; values are always written as UTC, so mark them UTC when read back.
        builder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(u => u.Id).ValueGeneratedNever();
            entity.Property(u => u.GoogleSubject).HasMaxLength(255);
            entity.Property(u => u.Email).HasMaxLength(320);
            entity.Property(u => u.Name).HasMaxLength(200);
            entity.Property(u => u.PictureUrl).HasMaxLength(2048);
            entity.Property(u => u.TranscriptionModel).HasMaxLength(200);
            entity.Property(u => u.RefinementModel).HasMaxLength(200);
            entity.HasIndex(u => u.GoogleSubject).IsUnique();
        });

        modelBuilder.Entity<ProviderCredential>(entity =>
        {
            entity.HasKey(c => new { c.UserId, c.Provider });
            entity.Property(c => c.EncryptedApiKey).HasMaxLength(2048);
            entity.Property(c => c.KeyHint).HasMaxLength(16);
            entity.HasOne(c => c.User).WithMany()
                .HasForeignKey(c => c.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Recording>(entity =>
        {
            entity.Property(r => r.Id).ValueGeneratedNever();
            entity.Property(r => r.Title).HasMaxLength(200);
            entity.Property(r => r.FileName).HasMaxLength(255);
            entity.Property(r => r.ContentType).HasMaxLength(100);
            entity.Property(r => r.StorageKey).HasMaxLength(1024);
            entity.Property(r => r.UploadKey).HasMaxLength(36);
            entity.Property(r => r.UploadHash).HasMaxLength(64);
            entity.Property(r => r.TranscriptRevision).IsConcurrencyToken();
            entity.HasIndex(r => new { r.UserId, r.UploadKey }).IsUnique();
            entity.HasIndex(r => new { r.UserId, r.CreatedAt });
            entity.HasOne(r => r.User).WithMany()
                .HasForeignKey(r => r.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(r => r.TranscriptionJob).WithOne(j => j.Recording)
                .HasForeignKey<TranscriptionJob>(j => j.RecordingId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<TranscriptionJob>(entity =>
        {
            entity.Property(j => j.Id).ValueGeneratedNever();
            entity.Property(j => j.ClaimToken).HasMaxLength(36);
            entity.Property(j => j.FailureReason).HasMaxLength(2048);
            entity.HasIndex(j => new { j.Status, j.NextAttemptAt });
        });

        modelBuilder.Entity<RefinementJob>(entity =>
        {
            entity.Property(j => j.Id).ValueGeneratedNever();
            entity.Property(j => j.Model).HasMaxLength(200);
            entity.Property(j => j.Provider).HasMaxLength(100);
            entity.Property(j => j.PromptVersion).HasMaxLength(50);
            entity.Property(j => j.ClaimToken).HasMaxLength(36);
            entity.Property(j => j.FailureReason).HasMaxLength(2048);
            entity.HasIndex(j => new { j.RecordingId, j.TranscriptRevision, j.Format });
            entity.HasIndex(j => new { j.Status, j.NextAttemptAt });
            entity.HasOne(j => j.Recording).WithMany()
                .HasForeignKey(j => j.RecordingId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RefinementRequest>(entity =>
        {
            entity.HasKey(r => new { r.RecordingId, r.RequestKey });
            entity.HasOne(r => r.Job).WithMany()
                .HasForeignKey(r => r.JobId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<JobOutboxMessage>(entity =>
        {
            entity.ToTable("job_outbox");
            entity.Property(m => m.Id).ValueGeneratedNever();
            entity.HasIndex(m => m.CreatedAt);
        });
    }

    private sealed class LowercaseEnumConverter<TEnum>() : ValueConverter<TEnum, string>(
        value => value.ToString().ToLowerInvariant(),
        value => Enum.Parse<TEnum>(value, true))
        where TEnum : struct, Enum;

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        value => value,
        value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
