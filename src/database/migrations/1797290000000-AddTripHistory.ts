import { MigrationInterface, QueryRunner } from 'typeorm';

/** The trips each user searches and starts, and whether they allow it. */
export class AddTripHistory1797290000000 implements MigrationInterface {
  name = 'AddTripHistory1797290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_trip_kind" AS ENUM('SEARCHED', 'STARTED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_frequent_place" AS ENUM('home', 'work', 'university', 'custom')`,
    );
    await queryRunner.query(
      `CREATE TABLE "trip_records" (
        "trip_record_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "kind" "public"."t_trip_kind" NOT NULL,
        "origin_name" text NOT NULL,
        "origin_lat" double precision NOT NULL,
        "origin_lon" double precision NOT NULL,
        "destination_name" text NOT NULL,
        "destination_type" "public"."t_frequent_place" NOT NULL DEFAULT 'custom',
        "destination_lat" double precision NOT NULL,
        "destination_lon" double precision NOT NULL,
        "time_mode" "public"."t_time_preference" NOT NULL,
        "planned_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_trip_records" PRIMARY KEY ("trip_record_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trip_records_user_id_planned_at" ON "trip_records" ("user_id", "planned_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trip_records_planned_at" ON "trip_records" ("planned_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_records" ADD CONSTRAINT "fk_trip_records_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_settings" ADD "recommendations_enabled" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_settings" DROP COLUMN "recommendations_enabled"`,
    );
    await queryRunner.query(`DROP TABLE "trip_records"`);
    await queryRunner.query(
      `DROP TYPE "public"."t_frequent_place", "public"."t_trip_kind"`,
    );
  }
}
