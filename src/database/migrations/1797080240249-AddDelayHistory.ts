import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDelayHistory1797080240249 implements MigrationInterface {
  name = 'AddDelayHistory1797080240249';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "delay_history" ("route_id" uuid NOT NULL, "stop_id" uuid NOT NULL, "weekday" smallint NOT NULL, "time_band" smallint NOT NULL, "delays" smallint array NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_delay_history_time_band" CHECK ("time_band" BETWEEN 0 AND 11), CONSTRAINT "chk_delay_history_weekday" CHECK ("weekday" BETWEEN 1 AND 7), CONSTRAINT "PK_8589b4adb00bb0d3f8a26f5a496" PRIMARY KEY ("route_id", "stop_id", "weekday", "time_band"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "delay_history" ADD CONSTRAINT "FK_3a7d90d55577b602533332d024b" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "delay_history" ADD CONSTRAINT "FK_3cd7497677a4ec6e98e8a5cc94a" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "delay_history" DROP CONSTRAINT "FK_3cd7497677a4ec6e98e8a5cc94a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "delay_history" DROP CONSTRAINT "FK_3a7d90d55577b602533332d024b"`,
    );
    await queryRunner.query(`DROP TABLE "delay_history"`);
  }
}
