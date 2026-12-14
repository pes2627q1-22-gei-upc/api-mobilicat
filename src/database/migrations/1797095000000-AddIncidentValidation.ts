import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIncidentValidation1797095000000 implements MigrationInterface {
  name = 'AddIncidentValidation1797095000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_incident_validation" AS ENUM('UNCONFIRMED', 'CONFIRMED', 'DISMISSED')`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD "validation" "public"."t_incident_validation" NOT NULL DEFAULT 'UNCONFIRMED'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "incidents" DROP COLUMN "validation"`);
    await queryRunner.query(`DROP TYPE "public"."t_incident_validation"`);
  }
}
