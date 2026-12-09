import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFavouriteLinesNameColor1795541260177 implements MigrationInterface {
  name = 'AddFavouriteLinesNameColor1795541260177';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "favourite_lines" ADD "name" text`);
    await queryRunner.query(`ALTER TABLE "favourite_lines" ADD "color" bigint`);
    // Existing rows get the line's values, as a new POST would
    await queryRunner.query(
      `UPDATE "favourite_lines" "fl" SET "name" = COALESCE("r"."route_short_name", "r"."route_long_name"), "color" = "r"."route_color" FROM "routes" "r" WHERE "r"."route_id" = "fl"."route_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" ALTER COLUMN "name" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" ALTER COLUMN "color" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" ADD CONSTRAINT "chk_favourite_lines_color_range" CHECK ("color" BETWEEN 0 AND 4294967295)`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" RENAME CONSTRAINT "PK_dccac772c18b74f0cd29d98d71f" TO "pk_favourite_lines_user_id_route_id"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" RENAME CONSTRAINT "pk_favourite_lines_user_id_route_id" TO "PK_dccac772c18b74f0cd29d98d71f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" DROP CONSTRAINT "chk_favourite_lines_color_range"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" DROP COLUMN "color"`,
    );
    await queryRunner.query(`ALTER TABLE "favourite_lines" DROP COLUMN "name"`);
  }
}
