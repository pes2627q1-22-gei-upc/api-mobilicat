import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIncidentVotes1797073980091 implements MigrationInterface {
  name = 'AddIncidentVotes1797073980091';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_incident_vote" AS ENUM('USEFUL', 'NOT_USEFUL')`,
    );
    await queryRunner.query(
      `CREATE TABLE "incident_votes" ("incident_id" uuid NOT NULL, "user_id" uuid NOT NULL, "vote" "public"."t_incident_vote" NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_incident_votes_incident_id_user_id" PRIMARY KEY ("incident_id", "user_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incident_votes_user_id" ON "incident_votes"  ("user_id") `,
    );
    // The reputation reads the incidents of a user on every GET /me
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_user_id" ON "incidents"  ("user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_votes" ADD CONSTRAINT "FK_afaaf85ba01364b54166489aef7" FOREIGN KEY ("incident_id") REFERENCES "incidents"("incident_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_votes" ADD CONSTRAINT "FK_21ab72bfc5c092281254b87fc10" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incident_votes" DROP CONSTRAINT "FK_21ab72bfc5c092281254b87fc10"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_votes" DROP CONSTRAINT "FK_afaaf85ba01364b54166489aef7"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_incident_votes_user_id"`);
    await queryRunner.query(`DROP TABLE "incident_votes"`);
    await queryRunner.query(`DROP TYPE "public"."t_incident_vote"`);
  }
}
