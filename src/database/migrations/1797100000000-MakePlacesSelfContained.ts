import { MigrationInterface, QueryRunner } from 'typeorm';

// Stops, docking stations and parkings no longer share their key with a
// `locations` row: each one keeps its own point, and every table that pointed
// at `locations` now points at what it means. `locations` is dropped.
//
// Existing rows move with it:
// - stops, docking stations and parkings keep their id (the old location_id)
//   and get the point of their location;
// - favourite_locations of a stop / docking station move to favourite_stops /
//   favourite_docking_stations; the rest (parkings, bare points) stay as
//   favourite locations with their point. If a user had the very same point
//   twice, only one is kept (the new unique constraint);
// - incidents keep their stop; one whose location was not a stop loses it;
// - non public transport stretches get the type and the point of each end,
//   and the link to the stop / docking station it was. An end at a parking
//   gets type PARKING with only its point (no parking features yet).
//
// Deleting a stop or docking station now deletes the personalized routes that
// go through it (and their favourite routes): a foreign key can only delete
// the stretch, so the triggers at the end do it.

const PLACES = [
  {
    table: 'stops',
    id: 'stop_id',
    oldFk: 'FK_f60e5c7e07df931ea02e02955d1',
    oldPk: 'PK_f60e5c7e07df931ea02e02955d1',
    newPk: 'PK_4c65846ac4f8b828ba0827b23f3',
  },
  {
    table: 'docking_stations',
    id: 'station_id',
    oldFk: 'FK_cd32295a61b8a1dbd2f14a8917d',
    oldPk: 'PK_cd32295a61b8a1dbd2f14a8917d',
    newPk: 'PK_d8c6d082f7a2285c98dad4a86bf',
  },
  {
    table: 'parkings',
    id: 'parking_id',
    oldFk: 'FK_3c26538acb5f7db3313861c690a',
    oldPk: 'PK_3c26538acb5f7db3313861c690a',
    newPk: 'PK_b3d6dd6beb2ac8cbbc444a8a9d7',
  },
] as const;

// Which table and column each place type of a stretch links to. PARKING has
// no link yet: those ends only keep their point.
const LINKS = [
  { type: 'STOP', column: 'stop_id', table: 'stops', id: 'stop_id' },
  {
    type: 'STATION',
    column: 'station_id',
    table: 'docking_stations',
    id: 'station_id',
  },
] as const;

const STRETCH_FKS = {
  from_stop_id: 'FK_a90d4e01241629b4a949fbed0e7',
  from_station_id: 'FK_3d9106a381a9c60de16816bbc74',
  to_stop_id: 'FK_ed97d1f5f7f148fde29796a5ec9',
  to_station_id: 'FK_9be1012f26bd719daddcc212b82',
} as const;

const OLD_MODE_FIELDS = `("mode" = 'PUBLIC_TRANSPORT' AND "trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_location_id" IS NULL AND "to_location_id" IS NULL)
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_location_id" IS NOT NULL AND "to_location_id" IS NOT NULL)`;

const NEW_MODE_FIELDS = `("mode" = 'PUBLIC_TRANSPORT' AND "trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_type" IS NULL AND "to_type" IS NULL
     AND "from_geom" IS NULL AND "to_geom" IS NULL)
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_type" IS NOT NULL AND "to_type" IS NOT NULL
     AND "from_geom" IS NOT NULL AND "to_geom" IS NOT NULL)`;

function placeCheck(end: 'from' | 'to'): string {
  return `("${end}_stop_id" IS NOT NULL) = COALESCE("${end}_type" = 'STOP', false)
   AND ("${end}_station_id" IS NOT NULL) = COALESCE("${end}_type" = 'STATION', false)`;
}

export class MakePlacesSelfContained1797100000000 implements MigrationInterface {
  name = 'MakePlacesSelfContained1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Stops, docking stations and parkings get their own point and stop
    // being locations. Their id keeps its value, so every foreign key to them
    // (stop_times, transfers, stop_routes…) still holds.
    for (const { table, id, oldFk, oldPk, newPk } of PLACES) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD "geom" geography(Point,4326)`,
      );
      await queryRunner.query(
        `UPDATE "${table}" t SET "geom" = l."geom" FROM "locations" l WHERE l."location_id" = t."location_id"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "geom" SET NOT NULL`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_${table}_geom" ON "${table}" USING gist ("geom") `,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP CONSTRAINT "${oldFk}"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME COLUMN "location_id" TO "${id}"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME CONSTRAINT "${oldPk}" TO "${newPk}"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${id}" SET DEFAULT gen_random_uuid()`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME COLUMN "location_id" TO "station_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME CONSTRAINT "PK_3bdc44e556bac0cbda701fb264f" TO "PK_1698bf437381fcfcad52dfdc842"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME CONSTRAINT "FK_8aa182ac37ba22c0c757dec24ed" TO "FK_657d556d8c62fdf3cf75e623448"`,
    );

    // 2. Favourite stops and docking stations get their own tables
    await queryRunner.query(
      `CREATE TABLE "favourite_stops" ("user_id" uuid NOT NULL, "stop_id" uuid NOT NULL, "name" text NOT NULL, "color" bigint NOT NULL, CONSTRAINT "chk_favourite_stops_color_range" CHECK ("color" BETWEEN 0 AND 4294967295), CONSTRAINT "pk_favourite_stops_user_id_stop_id" PRIMARY KEY ("user_id", "stop_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_favourite_stops_stop_id" ON "favourite_stops"  ("stop_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "favourite_docking_stations" ("user_id" uuid NOT NULL, "station_id" uuid NOT NULL, "name" text NOT NULL, "color" bigint NOT NULL, CONSTRAINT "chk_favourite_docking_stations_color_range" CHECK ("color" BETWEEN 0 AND 4294967295), CONSTRAINT "pk_favourite_docking_stations_user_id_station_id" PRIMARY KEY ("user_id", "station_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_favourite_docking_stations_station_id" ON "favourite_docking_stations"  ("station_id") `,
    );
    await queryRunner.query(
      `INSERT INTO "favourite_stops" ("user_id", "stop_id", "name", "color")
       SELECT f."user_id", f."location_id", f."name", f."color"
       FROM "favourite_locations" f JOIN "stops" s ON s."stop_id" = f."location_id"`,
    );
    await queryRunner.query(
      `INSERT INTO "favourite_docking_stations" ("user_id", "station_id", "name", "color")
       SELECT f."user_id", f."location_id", f."name", f."color"
       FROM "favourite_locations" f JOIN "docking_stations" d ON d."station_id" = f."location_id"`,
    );
    await queryRunner.query(
      `DELETE FROM "favourite_locations" f
       WHERE EXISTS (SELECT 1 FROM "stops" s WHERE s."stop_id" = f."location_id")
          OR EXISTS (SELECT 1 FROM "docking_stations" d WHERE d."station_id" = f."location_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_stops" ADD CONSTRAINT "FK_812c44e80ad6bef0cc45f1fea9b" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_stops" ADD CONSTRAINT "FK_ed50aff80a17e259f627eac8a51" FOREIGN KEY ("stop_id") REFERENCES "stops"("stop_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_docking_stations" ADD CONSTRAINT "FK_dd5a088a0013e7cc196507623d6" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_docking_stations" ADD CONSTRAINT "FK_651e8a859b141ae38693711f1b7" FOREIGN KEY ("station_id") REFERENCES "docking_stations"("station_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    // 3. The favourite locations left (parkings, bare points) keep their point
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD "geom" geography(Point,4326)`,
    );
    await queryRunner.query(
      `UPDATE "favourite_locations" f SET "geom" = l."geom" FROM "locations" l WHERE l."location_id" = f."location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ALTER COLUMN "geom" SET NOT NULL`,
    );
    // The same point twice for a user: keep one
    await queryRunner.query(
      `DELETE FROM "favourite_locations" a USING "favourite_locations" b
       WHERE a."user_id" = b."user_id" AND a."geom" = b."geom" AND a."fav_loc_id" > b."fav_loc_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP CONSTRAINT "FK_ab02a7c0c9f06c3a3ac06f4e6b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP CONSTRAINT "uq_favourite_locations_user_id_location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP COLUMN "location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" RENAME COLUMN "fav_loc_id" TO "favourite_location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" RENAME CONSTRAINT "PK_d9149328891850557b8d9f62357" TO "PK_f374c7c61568f7304d87230dbb1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD CONSTRAINT "uq_favourite_locations_user_id_geom" UNIQUE ("user_id", "geom")`,
    );

    // 4. Incidents point at their stop; set to null if it is deleted
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_cae6c66de36d0c20369907ab435"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_location_id"`);
    await queryRunner.query(
      `ALTER TABLE "incidents" RENAME COLUMN "location_id" TO "stop_id"`,
    );
    await queryRunner.query(
      `UPDATE "incidents" i SET "stop_id" = NULL
       WHERE i."stop_id" IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "stops" s WHERE s."stop_id" = i."stop_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_stop_id" ON "incidents"  ("stop_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_902ea467a9f759121a054c84371" FOREIGN KEY ("stop_id") REFERENCES "stops"("stop_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    // 5. Each end of a non public transport stretch: type, point and link
    await queryRunner.query(
      `CREATE TYPE "public"."t_place" AS ENUM('STOP', 'STATION', 'PARKING', 'LOCATION')`,
    );
    for (const end of ['from', 'to'] as const) {
      await queryRunner.query(
        `ALTER TABLE "stretches" ADD "${end}_type" "public"."t_place"`,
      );
      await queryRunner.query(
        `ALTER TABLE "stretches" ADD "${end}_geom" geography(Point,4326)`,
      );
      for (const { column } of LINKS) {
        await queryRunner.query(
          `ALTER TABLE "stretches" ADD "${end}_${column}" uuid`,
        );
      }
      await queryRunner.query(
        `UPDATE "stretches" t SET "${end}_geom" = l."geom", "${end}_type" = 'LOCATION'
         FROM "locations" l WHERE l."location_id" = t."${end}_location_id"`,
      );
      await queryRunner.query(
        `UPDATE "stretches" t SET "${end}_type" = 'PARKING'
         WHERE EXISTS (SELECT 1 FROM "parkings" p WHERE p."parking_id" = t."${end}_location_id")`,
      );
      for (const { type, column, table, id } of LINKS) {
        await queryRunner.query(
          `UPDATE "stretches" t SET "${end}_type" = '${type}', "${end}_${column}" = t."${end}_location_id"
           WHERE EXISTS (SELECT 1 FROM "${table}" p WHERE p."${id}" = t."${end}_location_id")`,
        );
      }
    }
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "chk_stretches_mode_fields"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_34e8ae17d9ae7248581e3dd553f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_e4cd0e537af73e1b37e6c3273bc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP COLUMN "from_location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP COLUMN "to_location_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "chk_stretches_mode_fields" CHECK (${NEW_MODE_FIELDS})`,
    );
    for (const end of ['from', 'to'] as const) {
      await queryRunner.query(
        `ALTER TABLE "stretches" ADD CONSTRAINT "chk_stretches_${end}_place" CHECK (${placeCheck(end)})`,
      );
      for (const { column, table, id } of LINKS) {
        const fkColumn = `${end}_${column}` as keyof typeof STRETCH_FKS;
        await queryRunner.query(
          `CREATE INDEX "idx_stretches_${fkColumn}" ON "stretches"  ("${fkColumn}") WHERE "${fkColumn}" IS NOT NULL`,
        );
        await queryRunner.query(
          `ALTER TABLE "stretches" ADD CONSTRAINT "${STRETCH_FKS[fkColumn]}" FOREIGN KEY ("${fkColumn}") REFERENCES "${table}"("${id}") ON DELETE NO ACTION ON UPDATE NO ACTION`,
        );
      }
    }

    // 6. Deleting a place deletes the routes that go through it. BEFORE, so
    // the stretches are gone when the foreign keys are checked. Also runs
    // for rows deleted by a cascade (e.g. deleting an agency).
    for (const { column, table, id } of LINKS) {
      await queryRunner.query(
        `CREATE FUNCTION "delete_routes_through_${table}"() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
           DELETE FROM "personalized_routes" r
           WHERE r."personalized_route_id" IN (
             SELECT t."personalized_route_id" FROM "stretches" t
             WHERE t."from_${column}" = OLD."${id}" OR t."to_${column}" = OLD."${id}"
           );
           RETURN OLD;
         END
         $$`,
      );
      await queryRunner.query(
        `CREATE TRIGGER "trg_${table}_delete_routes" BEFORE DELETE ON "${table}"
         FOR EACH ROW EXECUTE FUNCTION "delete_routes_through_${table}"()`,
      );
    }

    // 7. Nothing points at locations any more
    await queryRunner.query(`DROP INDEX "public"."idx_locations_geom"`);
    await queryRunner.query(`DROP TABLE "locations"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Not lossless: duplicated favourite location points deleted by up() do
    // not come back, a favourite location that was a parking comes back as a
    // bare point, and a stretch end at a parking goes back to the parking
    // with the same point (if any).
    await queryRunner.query(
      `CREATE TABLE "locations" ("location_id" uuid NOT NULL DEFAULT gen_random_uuid(), "geom" geography(Point,4326) NOT NULL, CONSTRAINT "PK_582bb9b1865f02814bd7c2c9650" PRIMARY KEY ("location_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_locations_geom" ON "locations" USING gist ("geom") `,
    );
    // Places get back a location with their own id
    for (const { table, id } of PLACES) {
      await queryRunner.query(
        `INSERT INTO "locations" ("location_id", "geom") SELECT "${id}", "geom" FROM "${table}"`,
      );
    }

    // 6.
    for (const { table } of LINKS) {
      await queryRunner.query(
        `DROP TRIGGER "trg_${table}_delete_routes" ON "${table}"`,
      );
      await queryRunner.query(`DROP FUNCTION "delete_routes_through_${table}"`);
    }

    // 5. Bare stretch points get a location each; parking ends find their
    // parking by its point
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD "from_location_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD "to_location_id" uuid`,
    );
    for (const end of ['from', 'to'] as const) {
      await queryRunner.query(
        `UPDATE "stretches" t SET "${end}_location_id" = COALESCE(
           t."${end}_stop_id",
           t."${end}_station_id",
           (SELECT p."parking_id" FROM "parkings" p
            WHERE t."${end}_type" = 'PARKING' AND p."geom" = t."${end}_geom" LIMIT 1),
           gen_random_uuid())
         WHERE t."${end}_type" IS NOT NULL`,
      );
      await queryRunner.query(
        `INSERT INTO "locations" ("location_id", "geom")
         SELECT t."${end}_location_id", t."${end}_geom" FROM "stretches" t
         WHERE t."${end}_type" IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM "locations" l WHERE l."location_id" = t."${end}_location_id")`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "chk_stretches_mode_fields"`,
    );
    for (const end of ['from', 'to'] as const) {
      await queryRunner.query(
        `ALTER TABLE "stretches" DROP CONSTRAINT "chk_stretches_${end}_place"`,
      );
      for (const { column } of LINKS) {
        const fkColumn = `${end}_${column}` as keyof typeof STRETCH_FKS;
        await queryRunner.query(
          `ALTER TABLE "stretches" DROP CONSTRAINT "${STRETCH_FKS[fkColumn]}"`,
        );
        await queryRunner.query(
          `DROP INDEX "public"."idx_stretches_${fkColumn}"`,
        );
        await queryRunner.query(
          `ALTER TABLE "stretches" DROP COLUMN "${fkColumn}"`,
        );
      }
      await queryRunner.query(
        `ALTER TABLE "stretches" DROP COLUMN "${end}_geom"`,
      );
      await queryRunner.query(
        `ALTER TABLE "stretches" DROP COLUMN "${end}_type"`,
      );
    }
    await queryRunner.query(`DROP TYPE "public"."t_place"`);
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "chk_stretches_mode_fields" CHECK (${OLD_MODE_FIELDS})`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_34e8ae17d9ae7248581e3dd553f" FOREIGN KEY ("from_location_id") REFERENCES "locations"("location_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_e4cd0e537af73e1b37e6c3273bc" FOREIGN KEY ("to_location_id") REFERENCES "locations"("location_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );

    // 4.
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_902ea467a9f759121a054c84371"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_stop_id"`);
    await queryRunner.query(
      `ALTER TABLE "incidents" RENAME COLUMN "stop_id" TO "location_id"`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_location_id" ON "incidents"  ("location_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_cae6c66de36d0c20369907ab435" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    // 3. Favourite locations get a location each again
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP CONSTRAINT "uq_favourite_locations_user_id_geom"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" RENAME CONSTRAINT "PK_f374c7c61568f7304d87230dbb1" TO "PK_d9149328891850557b8d9f62357"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" RENAME COLUMN "favourite_location_id" TO "fav_loc_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD "location_id" uuid NOT NULL DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ALTER COLUMN "location_id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `INSERT INTO "locations" ("location_id", "geom") SELECT "location_id", "geom" FROM "favourite_locations"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP COLUMN "geom"`,
    );

    // 2. Favourite stops and docking stations go back to favourite_locations
    await queryRunner.query(
      `INSERT INTO "favourite_locations" ("user_id", "location_id", "name", "color")
       SELECT "user_id", "stop_id", "name", "color" FROM "favourite_stops"
       UNION ALL
       SELECT "user_id", "station_id", "name", "color" FROM "favourite_docking_stations"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD CONSTRAINT "uq_favourite_locations_user_id_location_id" UNIQUE ("user_id", "location_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD CONSTRAINT "FK_ab02a7c0c9f06c3a3ac06f4e6b6" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`DROP TABLE "favourite_docking_stations"`);
    await queryRunner.query(`DROP TABLE "favourite_stops"`);

    // 1.
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME CONSTRAINT "FK_657d556d8c62fdf3cf75e623448" TO "FK_8aa182ac37ba22c0c757dec24ed"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME CONSTRAINT "PK_1698bf437381fcfcad52dfdc842" TO "PK_3bdc44e556bac0cbda701fb264f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" RENAME COLUMN "station_id" TO "location_id"`,
    );
    for (const { table, id, oldFk, oldPk, newPk } of PLACES) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${id}" DROP DEFAULT`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME CONSTRAINT "${newPk}" TO "${oldPk}"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME COLUMN "${id}" TO "location_id"`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${oldFk}" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
      );
      await queryRunner.query(`DROP INDEX "public"."idx_${table}_geom"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "geom"`);
    }
  }
}
