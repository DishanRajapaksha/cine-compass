using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CineCompass.Api.Migrations;

/// <inheritdoc />
public partial class _20261214210255_LastOpportunityNotifications : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_ScreeningNotifications_UserId_ScreeningId",
            table: "ScreeningNotifications");

        migrationBuilder.AddColumn<bool>(
            name: "IsLastOpportunity",
            table: "ScreeningNotifications",
            type: "boolean",
            nullable: false,
            defaultValue: false);

        migrationBuilder.AddColumn<int>(
            name: "OpportunityLookAheadDays",
            table: "ScreeningNotifications",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "RemainingScreenings",
            table: "ScreeningNotifications",
            type: "integer",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_ScreeningNotifications_UserId_ScreeningId_IsLastOpportunity",
            table: "ScreeningNotifications",
            columns: new[] { "UserId", "ScreeningId", "IsLastOpportunity" },
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // The previous schema allows only one notification per screening and account.
        migrationBuilder.Sql("""DELETE FROM "ScreeningNotifications" WHERE "IsLastOpportunity";""");

        migrationBuilder.DropIndex(
            name: "IX_ScreeningNotifications_UserId_ScreeningId_IsLastOpportunity",
            table: "ScreeningNotifications");

        migrationBuilder.DropColumn(
            name: "IsLastOpportunity",
            table: "ScreeningNotifications");

        migrationBuilder.DropColumn(
            name: "OpportunityLookAheadDays",
            table: "ScreeningNotifications");

        migrationBuilder.DropColumn(
            name: "RemainingScreenings",
            table: "ScreeningNotifications");

        migrationBuilder.CreateIndex(
            name: "IX_ScreeningNotifications_UserId_ScreeningId",
            table: "ScreeningNotifications",
            columns: new[] { "UserId", "ScreeningId" },
            unique: true);
    }
}
