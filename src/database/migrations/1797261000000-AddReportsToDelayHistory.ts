import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReportsToDelayHistory1797261000000 implements MigrationInterface {
  name = 'AddReportsToDelayHistory1797261000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD "in_delay_history" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_reports_not_in_delay_history" ON "arrival_reports" ("route_id", "trip_source_id", "service_date", "stop_sequence") WHERE NOT "in_delay_history"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_reports_not_in_delay_history"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP COLUMN "in_delay_history"`,
    );
  }
}
