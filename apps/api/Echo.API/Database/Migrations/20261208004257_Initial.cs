using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Echo.API.Database.Migrations;

/// <inheritdoc />
public partial class _20261208004257_Initial : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "job_outbox",
            columns: table => new
            {
                id = table.Column<Guid>(type: "TEXT", nullable: false),
                payload = table.Column<string>(type: "TEXT", nullable: false),
                created_at = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_job_outbox", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "recordings",
            columns: table => new
            {
                id = table.Column<Guid>(type: "TEXT", nullable: false),
                title = table.Column<string>(type: "TEXT", maxLength: 200, nullable: true),
                file_name = table.Column<string>(type: "TEXT", maxLength: 255, nullable: false),
                file_size_bytes = table.Column<long>(type: "INTEGER", nullable: false),
                content_type = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                storage_key = table.Column<string>(type: "TEXT", maxLength: 1024, nullable: false),
                upload_key = table.Column<string>(type: "TEXT", maxLength: 36, nullable: false),
                upload_hash = table.Column<string>(type: "TEXT", maxLength: 64, nullable: false),
                transcribed_text = table.Column<string>(type: "TEXT", nullable: true),
                edited_text = table.Column<string>(type: "TEXT", nullable: true),
                transcript_revision = table.Column<int>(type: "INTEGER", nullable: false),
                created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                updated_at = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_recordings", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "refinement_jobs",
            columns: table => new
            {
                id = table.Column<Guid>(type: "TEXT", nullable: false),
                recording_id = table.Column<Guid>(type: "TEXT", nullable: false),
                format = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                transcript_revision = table.Column<int>(type: "INTEGER", nullable: false),
                source_text = table.Column<string>(type: "TEXT", nullable: false),
                status = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                content = table.Column<string>(type: "TEXT", nullable: true),
                model = table.Column<string>(type: "TEXT", maxLength: 200, nullable: true),
                provider = table.Column<string>(type: "TEXT", maxLength: 100, nullable: true),
                prompt_version = table.Column<string>(type: "TEXT", maxLength: 50, nullable: true),
                failure_reason = table.Column<string>(type: "TEXT", maxLength: 2048, nullable: true),
                attempt_count = table.Column<int>(type: "INTEGER", nullable: false),
                claim_token = table.Column<string>(type: "TEXT", maxLength: 36, nullable: true),
                next_attempt_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                updated_at = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_refinement_jobs", x => x.id);
                table.ForeignKey(
                    name: "fk_refinement_jobs_recordings_recording_id",
                    column: x => x.recording_id,
                    principalTable: "recordings",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "transcription_jobs",
            columns: table => new
            {
                id = table.Column<Guid>(type: "TEXT", nullable: false),
                recording_id = table.Column<Guid>(type: "TEXT", nullable: false),
                status = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                attempt_count = table.Column<int>(type: "INTEGER", nullable: false),
                retry_count = table.Column<int>(type: "INTEGER", nullable: false),
                claim_token = table.Column<string>(type: "TEXT", maxLength: 36, nullable: true),
                next_attempt_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                failure_reason = table.Column<string>(type: "TEXT", maxLength: 2048, nullable: true),
                created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                updated_at = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_transcription_jobs", x => x.id);
                table.ForeignKey(
                    name: "fk_transcription_jobs_recordings_recording_id",
                    column: x => x.recording_id,
                    principalTable: "recordings",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "refinement_requests",
            columns: table => new
            {
                recording_id = table.Column<Guid>(type: "TEXT", nullable: false),
                request_key = table.Column<Guid>(type: "TEXT", nullable: false),
                job_id = table.Column<Guid>(type: "TEXT", nullable: false),
                format = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                transcript_revision = table.Column<int>(type: "INTEGER", nullable: false),
                regenerate = table.Column<bool>(type: "INTEGER", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_refinement_requests", x => new { x.recording_id, x.request_key });
                table.ForeignKey(
                    name: "fk_refinement_requests_refinement_jobs_job_id",
                    column: x => x.job_id,
                    principalTable: "refinement_jobs",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_job_outbox_created_at",
            table: "job_outbox",
            column: "created_at");

        migrationBuilder.CreateIndex(
            name: "ix_recordings_created_at",
            table: "recordings",
            column: "created_at");

        migrationBuilder.CreateIndex(
            name: "ix_recordings_upload_key",
            table: "recordings",
            column: "upload_key",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_refinement_jobs_recording_id_transcript_revision_format",
            table: "refinement_jobs",
            columns: new[] { "recording_id", "transcript_revision", "format" });

        migrationBuilder.CreateIndex(
            name: "ix_refinement_jobs_status_next_attempt_at",
            table: "refinement_jobs",
            columns: new[] { "status", "next_attempt_at" });

        migrationBuilder.CreateIndex(
            name: "ix_refinement_requests_job_id",
            table: "refinement_requests",
            column: "job_id");

        migrationBuilder.CreateIndex(
            name: "ix_transcription_jobs_recording_id",
            table: "transcription_jobs",
            column: "recording_id",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_transcription_jobs_status_next_attempt_at",
            table: "transcription_jobs",
            columns: new[] { "status", "next_attempt_at" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "job_outbox");

        migrationBuilder.DropTable(
            name: "refinement_requests");

        migrationBuilder.DropTable(
            name: "transcription_jobs");

        migrationBuilder.DropTable(
            name: "refinement_jobs");

        migrationBuilder.DropTable(
            name: "recordings");
    }
}
