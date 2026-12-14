import { MigrationInterface, QueryRunner } from 'typeorm';

/** How full the vehicles and the lines are, as the users report it. */
export class OccupancyReports1797198455615 implements MigrationInterface {
  name = 'OccupancyReports1797198455615';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_occupancy_level" AS ENUM('EMPTY', 'MODERATE', 'FULL')`,
    );
    await queryRunner.query(
      `CREATE TABLE "occupancy_reports" ("report_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid, "route_id" uuid NOT NULL, "trip_source_id" text, "service_date" date, "vehicle_id" text, "stop_id" uuid, "level" "public"."t_occupancy_level" NOT NULL, "reported_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "chk_occupancy_reports_trip" CHECK (("trip_source_id" IS NULL) = ("service_date" IS NULL)), CONSTRAINT "PK_4c35b0324f1ce0dc3abd29b0758" PRIMARY KEY ("report_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_occupancy_reports_user_id_reported_at" ON "occupancy_reports"  ("user_id", "reported_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_occupancy_reports_route_id_reported_at" ON "occupancy_reports"  ("route_id", "reported_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" ADD CONSTRAINT "FK_da94f6bebedbc41e47d7edb7c2b" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" ADD CONSTRAINT "FK_45d84a620018b6937951f09ac56" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Without the column: it is the primary key of stops, whatever its name
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" ADD CONSTRAINT "FK_fc800e93928b6d675fbb0e916fe" FOREIGN KEY ("stop_id") REFERENCES "stops" ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" DROP CONSTRAINT "FK_fc800e93928b6d675fbb0e916fe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" DROP CONSTRAINT "FK_45d84a620018b6937951f09ac56"`,
    );
    await queryRunner.query(
      `ALTER TABLE "occupancy_reports" DROP CONSTRAINT "FK_da94f6bebedbc41e47d7edb7c2b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_occupancy_reports_route_id_reported_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_occupancy_reports_user_id_reported_at"`,
    );
    await queryRunner.query(`DROP TABLE "occupancy_reports"`);
    await queryRunner.query(`DROP TYPE "public"."t_occupancy_level"`);
  }
}
