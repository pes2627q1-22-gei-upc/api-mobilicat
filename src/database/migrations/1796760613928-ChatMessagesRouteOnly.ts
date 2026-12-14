import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatMessagesRouteOnly1796760613928 implements MigrationInterface {
  name = 'ChatMessagesRouteOnly1796760613928';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Only lines have a chat. No API wrote to the table before, so a stop's
    // message (from a seed, say) has no line to move to
    await queryRunner.query(
      `DELETE FROM "chat_messages" WHERE "route_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP CONSTRAINT "FK_c5af4a436b72b96d6ece7bf51fe"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_chat_messages_stop_id_created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP CONSTRAINT "chk_chat_messages_target"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP COLUMN "stop_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ALTER COLUMN "route_id" SET NOT NULL`,
    );
    // Soft delete by the author
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP COLUMN "deleted_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ALTER COLUMN "route_id" DROP NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "chat_messages" ADD "stop_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD CONSTRAINT "chk_chat_messages_target" CHECK (num_nonnulls("route_id", "stop_id") = 1)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_chat_messages_stop_id_created_at" ON "chat_messages" ("stop_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD CONSTRAINT "FK_c5af4a436b72b96d6ece7bf51fe" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
