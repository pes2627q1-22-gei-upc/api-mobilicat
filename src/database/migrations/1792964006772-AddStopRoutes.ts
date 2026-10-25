import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStopRoutes1792964006772 implements MigrationInterface {
  name = 'AddStopRoutes1792964006772';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "stop_routes" ("stop_id" uuid NOT NULL, "route_id" uuid NOT NULL, CONSTRAINT "PK_71c0a1648021b2d2505b3544c18" PRIMARY KEY ("stop_id", "route_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stop_routes_route_id" ON "stop_routes"  ("route_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_routes" ADD CONSTRAINT "FK_01eab1181586d5dd22dc6afbd6a" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_routes" ADD CONSTRAINT "FK_55fb64afade8781da182330d21a" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stop_routes" DROP CONSTRAINT "FK_55fb64afade8781da182330d21a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_routes" DROP CONSTRAINT "FK_01eab1181586d5dd22dc6afbd6a"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_stop_routes_route_id"`);
    await queryRunner.query(`DROP TABLE "stop_routes"`);
  }
}
