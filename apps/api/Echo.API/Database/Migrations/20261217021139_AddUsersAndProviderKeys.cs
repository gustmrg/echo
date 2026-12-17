using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Echo.API.Database.Migrations;

/// <inheritdoc />
public partial class _20261217021139_AddUsersAndProviderKeys : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "ix_recordings_created_at",
            table: "recordings");

        migrationBuilder.DropIndex(
            name: "ix_recordings_upload_key",
            table: "recordings");

        migrationBuilder.AddColumn<Guid>(
            name: "user_id",
            table: "recordings",
            type: "TEXT",
            nullable: false,
            defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

        migrationBuilder.CreateTable(
            name: "users",
            columns: table => new
            {
                id = table.Column<Guid>(type: "TEXT", nullable: false),
                google_subject = table.Column<string>(type: "TEXT", maxLength: 255, nullable: false),
                email = table.Column<string>(type: "TEXT", maxLength: 320, nullable: false),
                name = table.Column<string>(type: "TEXT", maxLength: 200, nullable: true),
                picture_url = table.Column<string>(type: "TEXT", maxLength: 2048, nullable: true),
                transcription_provider = table.Column<string>(type: "TEXT", maxLength: 32, nullable: true),
                transcription_model = table.Column<string>(type: "TEXT", maxLength: 200, nullable: true),
                refinement_provider = table.Column<string>(type: "TEXT", maxLength: 32, nullable: true),
                refinement_model = table.Column<string>(type: "TEXT", maxLength: 200, nullable: true),
                created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                last_sign_in_at = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_users", x => x.id);
            });

        // Existing recordings get user_id = Guid.Empty; this placeholder owner keeps the new foreign key valid
        // until the first real account adopts them (UserSignIn.UpsertAsync). It has no email, so it cannot sign in.
        migrationBuilder.Sql(
            "INSERT INTO users (id, google_subject, email, created_at) " +
            "SELECT '00000000-0000-0000-0000-000000000000', 'unclaimed', '', '2026-01-01 00:00:00' " +
            "WHERE EXISTS (SELECT 1 FROM recordings);");

        migrationBuilder.CreateTable(
            name: "provider_credentials",
            columns: table => new
            {
                user_id = table.Column<Guid>(type: "TEXT", nullable: false),
                provider = table.Column<string>(type: "TEXT", maxLength: 32, nullable: false),
                encrypted_api_key = table.Column<string>(type: "TEXT", maxLength: 2048, nullable: false),
                key_hint = table.Column<string>(type: "TEXT", maxLength: 16, nullable: false),
                updated_at = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_provider_credentials", x => new { x.user_id, x.provider });
                table.ForeignKey(
                    name: "fk_provider_credentials_users_user_id",
                    column: x => x.user_id,
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_recordings_user_id_created_at",
            table: "recordings",
            columns: new[] { "user_id", "created_at" });

        migrationBuilder.CreateIndex(
            name: "ix_recordings_user_id_upload_key",
            table: "recordings",
            columns: new[] { "user_id", "upload_key" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_users_google_subject",
            table: "users",
            column: "google_subject",
            unique: true);

        migrationBuilder.AddForeignKey(
            name: "fk_recordings_users_user_id",
            table: "recordings",
            column: "user_id",
            principalTable: "users",
            principalColumn: "id",
            onDelete: ReferentialAction.Cascade);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "fk_recordings_users_user_id",
            table: "recordings");

        migrationBuilder.DropTable(
            name: "provider_credentials");

        migrationBuilder.DropTable(
            name: "users");

        migrationBuilder.DropIndex(
            name: "ix_recordings_user_id_created_at",
            table: "recordings");

        migrationBuilder.DropIndex(
            name: "ix_recordings_user_id_upload_key",
            table: "recordings");

        migrationBuilder.DropColumn(
            name: "user_id",
            table: "recordings");

        migrationBuilder.CreateIndex(
            name: "ix_recordings_created_at",
            table: "recordings",
            column: "created_at");

        migrationBuilder.CreateIndex(
            name: "ix_recordings_upload_key",
            table: "recordings",
            column: "upload_key",
            unique: true);
    }
}
