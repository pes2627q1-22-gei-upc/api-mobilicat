import { MigrationInterface, QueryRunner } from 'typeorm';

/** The route preferences of each user, until now only kept on the device. */
export class AddRoutePreferences1797280503873 implements MigrationInterface {
  name = 'AddRoutePreferences1797280503873';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."t_routing_preference" AS ENUM('FASTEST', 'FEWEST_TRANSFERS', 'LESS_WALKING')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_allowed_transit_mode" AS ENUM('SUBWAY', 'BUS', 'RAIL', 'TRAM', 'FUNICULAR', 'FERRY')`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_settings"
         ADD "routing_preference" "public"."t_routing_preference" NOT NULL DEFAULT 'FASTEST',
         ADD "transit_modes" "public"."t_allowed_transit_mode" array NOT NULL DEFAULT '{SUBWAY,BUS,RAIL,TRAM,FUNICULAR,FERRY}',
         ADD "wheelchair" boolean NOT NULL DEFAULT false,
         ADD "use_own_bike" boolean NOT NULL DEFAULT false,
         ADD "use_bike_share" boolean NOT NULL DEFAULT false,
         ADD CONSTRAINT "chk_user_settings_transit_modes_not_empty" CHECK (cardinality("transit_modes") > 0)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_settings"
         DROP CONSTRAINT "chk_user_settings_transit_modes_not_empty",
         DROP COLUMN "use_bike_share",
         DROP COLUMN "use_own_bike",
         DROP COLUMN "wheelchair",
         DROP COLUMN "transit_modes",
         DROP COLUMN "routing_preference"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."t_allowed_transit_mode", "public"."t_routing_preference"`,
    );
  }
}
