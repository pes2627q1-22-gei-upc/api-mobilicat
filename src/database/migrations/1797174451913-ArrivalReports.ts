import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `arrival_observations` becomes `arrival_reports`: a report keeps the trip
 * with its GTFS ids (trips and stop_times are not synced from OTP), plus the
 * line and stop the user sent and how it was matched.
 *
 * Existing rows are moved: their trip, stop and line come from the
 * stop_times row they point to, and the scheduled times are turned into
 * timestamps in the timezone of the agency. The scheduled departure is that
 * row's departure_time (the old table kept only one time).
 */
export class ArrivalReports1797174451913 implements MigrationInterface {
  name = 'ArrivalReports1797174451913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_arrival_match_method" AS ENUM('TIME', 'VEHICLE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_arrival_report_status" AS ENUM('PENDING', 'PUBLISHED')`,
    );

    // The old constraints and index, before the table is renamed
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "FK_aaa93b12c0c8c6cc239d7918aa8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "FK_72efe47c9af9e9fc1ffba1a876b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_observations_trip_id_stop_sequence_service_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "chk_arrival_observations_scheduled_time_nonneg"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "chk_arrival_observations_stop_sequence_nonneg"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" RENAME TO "arrival_reports"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" RENAME COLUMN "observation_id" TO "report_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" RENAME CONSTRAINT "PK_c28546a732b8903b71891874d27" TO "PK_208215d2122d558bd6c98f9c167"`,
    );

    // New columns, nullable until the existing rows are filled in
    await queryRunner.query(
      `ALTER TABLE "arrival_reports"
        ADD "route_id" uuid,
        ADD "stop_id" uuid,
        ADD "direction_id" boolean,
        ADD "trip_source_id" text,
        ADD "scheduled_at" TIMESTAMP WITH TIME ZONE,
        ADD "scheduled_departure_at" TIMESTAMP WITH TIME ZONE,
        ADD "official_expected_at" TIMESTAMP WITH TIME ZONE,
        ADD "vehicle_id" text,
        ADD "reported_vehicle_label" text,
        ADD "match_method" "public"."t_arrival_match_method",
        ADD "is_ambiguous" boolean NOT NULL DEFAULT false,
        ADD "status" "public"."t_arrival_report_status",
        ADD "created_at" TIMESTAMP WITH TIME ZONE`,
    );
    // A GTFS service day starts at noon minus 12 h, local time
    await queryRunner.query(
      `UPDATE "arrival_reports" ar SET
        "route_id" = t."route_id",
        "stop_id" = st."stop_id",
        "direction_id" = t."direction_id",
        "trip_source_id" = t."source_id",
        "scheduled_at" = (ar."service_date" + TIME '12:00') AT TIME ZONE a."agency_timezone"
          - INTERVAL '12 hours' + ar."scheduled_time" * INTERVAL '1 second',
        "scheduled_departure_at" = (ar."service_date" + TIME '12:00') AT TIME ZONE a."agency_timezone"
          - INTERVAL '12 hours'
          + GREATEST(COALESCE(st."departure_time", ar."scheduled_time"), ar."scheduled_time") * INTERVAL '1 second',
        "match_method" = 'TIME',
        "status" = CASE WHEN ar."is_validated" THEN 'PUBLISHED' ELSE 'PENDING' END::"public"."t_arrival_report_status",
        "created_at" = ar."observed_at"
      FROM "stop_times" st
      JOIN "trips" t ON t."trip_id" = st."trip_id"
      JOIN "agencies" a ON a."agency_id" = t."agency_id"
      WHERE st."trip_id" = ar."trip_id" AND st."stop_sequence" = ar."stop_sequence"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports"
        DROP COLUMN "trip_id",
        DROP COLUMN "scheduled_time",
        DROP COLUMN "source",
        DROP COLUMN "is_validated"`,
    );
    // Every old row pointed to a stop_times row (foreign key), so none is
    // left without values
    await queryRunner.query(
      `ALTER TABLE "arrival_reports"
        ALTER COLUMN "route_id" SET NOT NULL,
        ALTER COLUMN "stop_id" SET NOT NULL,
        ALTER COLUMN "trip_source_id" SET NOT NULL,
        ALTER COLUMN "scheduled_at" SET NOT NULL,
        ALTER COLUMN "scheduled_departure_at" SET NOT NULL,
        ALTER COLUMN "match_method" SET NOT NULL,
        ALTER COLUMN "status" SET NOT NULL,
        ALTER COLUMN "status" SET DEFAULT 'PENDING',
        ALTER COLUMN "created_at" SET NOT NULL,
        ALTER COLUMN "created_at" SET DEFAULT now()`,
    );

    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD CONSTRAINT "chk_arrival_reports_stop_sequence_nonneg" CHECK ("stop_sequence" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD CONSTRAINT "chk_arrival_reports_departure_after_arrival" CHECK ("scheduled_departure_at" >= "scheduled_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_reports_user_id_created_at" ON "arrival_reports" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_reports_observed_at" ON "arrival_reports" ("observed_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_reports_stop_id_observed_at" ON "arrival_reports" ("stop_id", "observed_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_arrival_reports_user_call" ON "arrival_reports" ("user_id", "route_id", "trip_source_id", "service_date", "stop_sequence")`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD CONSTRAINT "FK_9ad439a2a573de7f63af10fa304" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD CONSTRAINT "FK_49afab7facc1254f38b0ad1aa1f" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" ADD CONSTRAINT "FK_b15cc41b17a0005063d53804941" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP CONSTRAINT "FK_b15cc41b17a0005063d53804941"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP CONSTRAINT "FK_49afab7facc1254f38b0ad1aa1f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP CONSTRAINT "FK_9ad439a2a573de7f63af10fa304"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_arrival_reports_user_call"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_reports_stop_id_observed_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_reports_observed_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_reports_user_id_created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP CONSTRAINT "chk_arrival_reports_departure_after_arrival"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" DROP CONSTRAINT "chk_arrival_reports_stop_sequence_nonneg"`,
    );

    await queryRunner.query(
      `ALTER TABLE "arrival_reports"
        ADD "trip_id" uuid,
        ADD "scheduled_time" integer,
        ADD "source" "public"."t_data_source",
        ADD "is_validated" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `UPDATE "arrival_reports" ar SET
        "trip_id" = t."trip_id",
        "scheduled_time" = EXTRACT(EPOCH FROM ar."scheduled_at"
          - ((ar."service_date" + TIME '12:00') AT TIME ZONE a."agency_timezone" - INTERVAL '12 hours'))::integer,
        "source" = 'COMMUNITY',
        "is_validated" = ar."status" = 'PUBLISHED'
      FROM "routes" r
      JOIN "agencies" a ON a."agency_id" = r."agency_id"
      JOIN "trips" t ON t."agency_id" = r."agency_id"
      WHERE r."route_id" = ar."route_id" AND t."source_id" = ar."trip_source_id"`,
    );
    // The old table needs a stop_times row for each observation. Reports of
    // trips that are not in the database cannot go back: they are deleted
    await queryRunner.query(
      `DELETE FROM "arrival_reports" ar WHERE NOT EXISTS (
        SELECT 1 FROM "stop_times" st
        WHERE st."trip_id" = ar."trip_id" AND st."stop_sequence" = ar."stop_sequence")`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports"
        DROP COLUMN "route_id",
        DROP COLUMN "stop_id",
        DROP COLUMN "direction_id",
        DROP COLUMN "trip_source_id",
        DROP COLUMN "scheduled_at",
        DROP COLUMN "scheduled_departure_at",
        DROP COLUMN "official_expected_at",
        DROP COLUMN "vehicle_id",
        DROP COLUMN "reported_vehicle_label",
        DROP COLUMN "match_method",
        DROP COLUMN "is_ambiguous",
        DROP COLUMN "status",
        DROP COLUMN "created_at",
        ALTER COLUMN "trip_id" SET NOT NULL,
        ALTER COLUMN "scheduled_time" SET NOT NULL,
        ALTER COLUMN "source" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" RENAME CONSTRAINT "PK_208215d2122d558bd6c98f9c167" TO "PK_c28546a732b8903b71891874d27"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" RENAME COLUMN "report_id" TO "observation_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_reports" RENAME TO "arrival_observations"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "chk_arrival_observations_stop_sequence_nonneg" CHECK ("stop_sequence" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "chk_arrival_observations_scheduled_time_nonneg" CHECK ("scheduled_time" >= 0)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_observations_trip_id_stop_sequence_service_date" ON "arrival_observations" ("trip_id", "stop_sequence", "service_date")`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "FK_72efe47c9af9e9fc1ffba1a876b" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "FK_aaa93b12c0c8c6cc239d7918aa8" FOREIGN KEY ("trip_id", "stop_sequence") REFERENCES "stop_times"("trip_id","stop_sequence") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`DROP TYPE "public"."t_arrival_report_status"`);
    await queryRunner.query(`DROP TYPE "public"."t_arrival_match_method"`);
  }
}
