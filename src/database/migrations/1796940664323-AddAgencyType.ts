import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgencyType1796940664323 implements MigrationInterface {
  name = 'AddAgencyType1796940664323';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_agency_type" AS ENUM('TRANSIT', 'BIKE_SHARING')`,
    );
    await queryRunner.query(
      `ALTER TABLE "agencies" ADD "agency_type" "public"."t_agency_type" NOT NULL DEFAULT 'TRANSIT'`,
    );
    // Existing rows: an agency with docking stations is a bike sharing system
    // (after a revert and rerun, Bicing and AMBici would stay TRANSIT)
    await queryRunner.query(
      `UPDATE "agencies" SET "agency_type" = 'BIKE_SHARING'
       WHERE "agency_id" IN (SELECT DISTINCT "agency_id" FROM "docking_stations")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agencies" DROP COLUMN "agency_type"`);
    await queryRunner.query(`DROP TYPE "public"."t_agency_type"`);
  }
}
