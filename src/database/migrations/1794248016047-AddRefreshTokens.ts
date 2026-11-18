import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefreshTokens1794248016047 implements MigrationInterface {
  name = 'AddRefreshTokens1794248016047';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("token_hash" text NOT NULL, "family_id" text NOT NULL, "claims" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a7838d2ba25be1342091b6695f1" PRIMARY KEY ("token_hash"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_tokens_family_id" ON "refresh_tokens"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_token_families" ("family_id" text NOT NULL, "user_id" uuid NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_61dc26dacf60b984125153c3aff" PRIMARY KEY ("family_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_token_families_expires_at" ON "refresh_token_families"  ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_token_families_user_id" ON "refresh_token_families"  ("user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_d5e27da0cd39bc3bb2811fc8bac" FOREIGN KEY ("family_id") REFERENCES "refresh_token_families"("family_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_token_families" ADD CONSTRAINT "FK_cb724d64e7cc9276571acdabeb5" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "refresh_token_families" DROP CONSTRAINT "FK_cb724d64e7cc9276571acdabeb5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_d5e27da0cd39bc3bb2811fc8bac"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_refresh_token_families_user_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_refresh_token_families_expires_at"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_token_families"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_refresh_tokens_family_id"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
  }
}
