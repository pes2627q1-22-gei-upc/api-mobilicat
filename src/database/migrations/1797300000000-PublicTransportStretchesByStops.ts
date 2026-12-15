import { MigrationInterface, QueryRunner } from 'typeorm';

const TRIP_BASED = `"trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_type" IS NULL AND "to_type" IS NULL
     AND "from_geom" IS NULL AND "to_geom" IS NULL`;

const NOT_TRIP_BASED = `"trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_type" IS NOT NULL AND "to_type" IS NOT NULL
     AND "from_geom" IS NOT NULL AND "to_geom" IS NOT NULL`;

/**
 * A public transport stretch of a saved route can go between two stops of a
 * line, without a trip: trips are not synced from OTP, so no route with
 * public transport could be saved. The line is kept in route_id.
 */
export class PublicTransportStretchesByStops1797300000000 implements MigrationInterface {
  name = 'PublicTransportStretchesByStops1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "stretches" ADD "route_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_d6989d14480e8014a2c1444bc40" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "chk_stretches_mode_fields"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "chk_stretches_mode_fields" CHECK (
   ("mode" = 'PUBLIC_TRANSPORT' AND (
     (${TRIP_BASED})
     OR
     (${NOT_TRIP_BASED} AND "from_type" = 'STOP' AND "to_type" = 'STOP')))
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "route_id" IS NULL AND ${NOT_TRIP_BASED}))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The routes with a stretch between stops cannot be kept as they were
    await queryRunner.query(
      `DELETE FROM "personalized_routes" WHERE "personalized_route_id" IN (
        SELECT "personalized_route_id" FROM "stretches"
        WHERE "mode" = 'PUBLIC_TRANSPORT' AND "trip_id" IS NULL)`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "chk_stretches_mode_fields"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "chk_stretches_mode_fields" CHECK (
   ("mode" = 'PUBLIC_TRANSPORT' AND ${TRIP_BASED})
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND ${NOT_TRIP_BASED}))`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_d6989d14480e8014a2c1444bc40"`,
    );
    await queryRunner.query(`ALTER TABLE "stretches" DROP COLUMN "route_id"`);
  }
}
