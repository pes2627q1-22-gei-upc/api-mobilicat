import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddActiveRoutes1797260000000 implements MigrationInterface {
  name = 'AddActiveRoutes1797260000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "active_routes" (
        "active_route_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "destination_name" text NOT NULL,
        "stretches" jsonb NOT NULL,
        "affectations" jsonb NOT NULL DEFAULT '[]',
        "notified_keys" text array NOT NULL DEFAULT '{}',
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "uq_active_routes_user_id" UNIQUE ("user_id"),
        CONSTRAINT "PK_active_routes" PRIMARY KEY ("active_route_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_active_routes_ends_at" ON "active_routes" ("ends_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "active_routes" ADD CONSTRAINT "fk_active_routes_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "active_routes"`);
  }
}
