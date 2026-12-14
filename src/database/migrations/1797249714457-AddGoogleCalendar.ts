import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGoogleCalendar1797249714457 implements MigrationInterface {
  name = 'AddGoogleCalendar1797249714457';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "google_calendar_links" ("user_id" uuid NOT NULL, "refresh_token" bytea NOT NULL, "account" text, "connected_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_bf9c27178d3e0d415d076f46e38" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "google_calendar_links" ADD CONSTRAINT "FK_bf9c27178d3e0d415d076f46e38" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" ADD "sync_to_google" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" ADD "google_event_id" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" DROP COLUMN "google_event_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" DROP COLUMN "sync_to_google"`,
    );
    await queryRunner.query(
      `ALTER TABLE "google_calendar_links" DROP CONSTRAINT "FK_bf9c27178d3e0d415d076f46e38"`,
    );
    await queryRunner.query(`DROP TABLE "google_calendar_links"`);
  }
}
