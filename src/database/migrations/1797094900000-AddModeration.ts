import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModeration1797094900000 implements MigrationInterface {
  name = 'AddModeration1797094900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_report_target" AS ENUM('CHAT_MESSAGE', 'INCIDENT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_report_reason" AS ENUM('SPAM', 'OFFENSIVE', 'MISINFORMATION', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_report_status" AS ENUM('PENDING', 'RESOLVED', 'DISMISSED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "content_reports" ("report_id" uuid NOT NULL DEFAULT gen_random_uuid(), "reporter_id" uuid NOT NULL, "target_type" "public"."t_report_target" NOT NULL, "target_id" uuid NOT NULL, "content" text NOT NULL, "author_id" uuid, "route_id" uuid, "reason" "public"."t_report_reason" NOT NULL, "comment" text, "status" "public"."t_report_status" NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "resolved_at" TIMESTAMP WITH TIME ZONE, "resolved_by_id" uuid, CONSTRAINT "PK_72e32c08d23fc7fc26a047a026a" PRIMARY KEY ("report_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reports_author_id" ON "content_reports"  ("author_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reports_status_created_at" ON "content_reports"  ("status", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_content_reports_target" ON "content_reports"  ("target_type", "target_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_content_reports_reporter_target" ON "content_reports"  ("reporter_id", "target_type", "target_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_blocks" ("block_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "reason" text, "blocked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "blocked_until" TIMESTAMP WITH TIME ZONE, "blocked_by_id" uuid, "lifted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_user_blocks_time_order" CHECK ("blocked_until" IS NULL OR "blocked_until" > "blocked_at"), CONSTRAINT "PK_b037c5dd8f464d2fcc20bd1cfbb" PRIMARY KEY ("block_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_blocks_user_id" ON "user_blocks"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_blocks_user_id_not_lifted" ON "user_blocks"  ("user_id") WHERE "lifted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_appeal_status" AS ENUM('PENDING', 'ACCEPTED', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "block_appeals" ("appeal_id" uuid NOT NULL DEFAULT gen_random_uuid(), "block_id" uuid NOT NULL, "message" text NOT NULL, "status" "public"."t_appeal_status" NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "resolution" text, "resolved_at" TIMESTAMP WITH TIME ZONE, "resolved_by_id" uuid, CONSTRAINT "PK_211ee6fd6bbd923be1809d3e5c2" PRIMARY KEY ("appeal_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_block_appeals_block_id" ON "block_appeals"  ("block_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_block_appeals_block_id_pending" ON "block_appeals"  ("block_id") WHERE "status" = 'PENDING'`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" ADD CONSTRAINT "FK_0aababfebc5662624a4a66b639b" FOREIGN KEY ("reporter_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" ADD CONSTRAINT "FK_943e06dadd34f9430df2bba1981" FOREIGN KEY ("author_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" ADD CONSTRAINT "FK_248062a5d13cfc1608bfc0cc8fb" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" ADD CONSTRAINT "FK_5222eee50c8eb12d256c7d55360" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_blocks" ADD CONSTRAINT "FK_d4abdbd0c82d04db5b237f22658" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_blocks" ADD CONSTRAINT "FK_67656bbc606c46718af09c99afa" FOREIGN KEY ("blocked_by_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "block_appeals" ADD CONSTRAINT "FK_6416e7588f74841b1f8766b2aa0" FOREIGN KEY ("block_id") REFERENCES "user_blocks"("block_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "block_appeals" ADD CONSTRAINT "FK_c1f0563720d969042c8fc2ef5bd" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "block_appeals" DROP CONSTRAINT "FK_c1f0563720d969042c8fc2ef5bd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "block_appeals" DROP CONSTRAINT "FK_6416e7588f74841b1f8766b2aa0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_blocks" DROP CONSTRAINT "FK_67656bbc606c46718af09c99afa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_blocks" DROP CONSTRAINT "FK_d4abdbd0c82d04db5b237f22658"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" DROP CONSTRAINT "FK_5222eee50c8eb12d256c7d55360"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" DROP CONSTRAINT "FK_248062a5d13cfc1608bfc0cc8fb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" DROP CONSTRAINT "FK_943e06dadd34f9430df2bba1981"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_reports" DROP CONSTRAINT "FK_0aababfebc5662624a4a66b639b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_block_appeals_block_id_pending"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_block_appeals_block_id"`);
    await queryRunner.query(`DROP TABLE "block_appeals"`);
    await queryRunner.query(`DROP TYPE "public"."t_appeal_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_user_blocks_user_id_not_lifted"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_user_blocks_user_id"`);
    await queryRunner.query(`DROP TABLE "user_blocks"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_content_reports_reporter_target"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_content_reports_target"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_content_reports_status_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_content_reports_author_id"`,
    );
    await queryRunner.query(`DROP TABLE "content_reports"`);
    await queryRunner.query(`DROP TYPE "public"."t_report_status"`);
    await queryRunner.query(`DROP TYPE "public"."t_report_reason"`);
    await queryRunner.query(`DROP TYPE "public"."t_report_target"`);
  }
}
