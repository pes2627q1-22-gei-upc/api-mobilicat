import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddScheduledTrips1797246124351 implements MigrationInterface {
  name = 'AddScheduledTrips1797246124351';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_recurrence" AS ENUM('ONCE', 'WEEKLY')`,
    );
    await queryRunner.query(
      `CREATE TABLE "scheduled_trips" ("scheduled_trip_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "favourite_route_id" uuid, "name" text NOT NULL, "origin_name" text NOT NULL, "origin_lat" double precision, "origin_lon" double precision, "destination_name" text NOT NULL, "destination_lat" double precision, "destination_lon" double precision, "time_mode" "public"."t_time_preference" NOT NULL, "time" TIME NOT NULL, "start_date" date NOT NULL, "recurrence" "public"."t_recurrence" NOT NULL, "monday" boolean NOT NULL DEFAULT false, "tuesday" boolean NOT NULL DEFAULT false, "wednesday" boolean NOT NULL DEFAULT false, "thursday" boolean NOT NULL DEFAULT false, "friday" boolean NOT NULL DEFAULT false, "saturday" boolean NOT NULL DEFAULT false, "sunday" boolean NOT NULL DEFAULT false, "alert_minutes_before" integer, "duration_minutes" integer, CONSTRAINT "chk_scheduled_trips_duration_pos" CHECK ("duration_minutes" > 0), CONSTRAINT "chk_scheduled_trips_alert_pos" CHECK ("alert_minutes_before" > 0), CONSTRAINT "chk_scheduled_trips_destination_point" CHECK (("destination_lat" IS NULL) = ("destination_lon" IS NULL)), CONSTRAINT "chk_scheduled_trips_origin_point" CHECK (("origin_lat" IS NULL) = ("origin_lon" IS NULL)), CONSTRAINT "chk_scheduled_trips_weekdays" CHECK (("recurrence" = 'WEEKLY') = ("monday" OR "tuesday" OR "wednesday" OR "thursday" OR "friday" OR "saturday" OR "sunday")), CONSTRAINT "PK_5ccc13f104acde8808cd46b22c0" PRIMARY KEY ("scheduled_trip_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_scheduled_trips_user_id" ON "scheduled_trips"  ("user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" ADD CONSTRAINT "FK_638e1b88830caa2d9ef1dc3c3a3" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" ADD CONSTRAINT "FK_23c77e4e00cab1b8abaebb2603a" FOREIGN KEY ("favourite_route_id") REFERENCES "favourite_routes"("favourite_route_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" DROP CONSTRAINT "FK_23c77e4e00cab1b8abaebb2603a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "scheduled_trips" DROP CONSTRAINT "FK_638e1b88830caa2d9ef1dc3c3a3"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_scheduled_trips_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "scheduled_trips"`);
    await queryRunner.query(`DROP TYPE "public"."t_recurrence"`);
  }
}
