import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFavouriteRoutesName1795092169644 implements MigrationInterface {
  name = 'AddFavouriteRoutesName1795092169644';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" ADD "name" text NOT NULL DEFAULT ''`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" ALTER COLUMN "name" DROP DEFAULT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" DROP COLUMN "name"`,
    );
  }
}
