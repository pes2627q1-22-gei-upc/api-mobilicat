import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserIdentities1794769534142 implements MigrationInterface {
  name = 'AddUserIdentities1794769534142';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_identity_provider" AS ENUM('GOOGLE')`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_identities" ("provider" "public"."t_identity_provider" NOT NULL, "subject" text NOT NULL, "user_id" uuid NOT NULL, CONSTRAINT "pk_user_identities" PRIMARY KEY ("provider", "subject"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_identities_user_id" ON "user_identities"  ("user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_seed" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_identities" ADD CONSTRAINT "FK_bf5fe01eb8cad7114b4c371cdc7" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_identities" DROP CONSTRAINT "FK_bf5fe01eb8cad7114b4c371cdc7"`,
    );
    // Fails while an account without a password exists (Google sign-in only)
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_seed" SET NOT NULL`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_user_identities_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "user_identities"`);
    await queryRunner.query(`DROP TYPE "public"."t_identity_provider"`);
  }
}
