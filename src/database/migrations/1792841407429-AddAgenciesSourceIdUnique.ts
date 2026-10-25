import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgenciesSourceIdUnique1792841407429 implements MigrationInterface {
  name = 'AddAgenciesSourceIdUnique1792841407429';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_agencies_source_id" ON "agencies"  ("source_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."uq_agencies_source_id"`);
  }
}
