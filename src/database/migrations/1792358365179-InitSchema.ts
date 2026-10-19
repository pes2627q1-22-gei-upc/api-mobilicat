import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1792358365179 implements MigrationInterface {
  name = 'InitSchema1792358365179';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "locations" ("location_id" uuid NOT NULL DEFAULT gen_random_uuid(), "geom" geography(Point,4326) NOT NULL, CONSTRAINT "PK_582bb9b1865f02814bd7c2c9650" PRIMARY KEY ("location_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_locations_geom" ON "locations" USING gist ("geom") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_status" AS ENUM('IN_SERVICE', 'STOPPED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "docking_station_statuses" ("location_id" uuid NOT NULL, "last_reported" TIMESTAMP WITH TIME ZONE NOT NULL, "num_bikes_available" integer NOT NULL, "num_bikes_disabled" integer, "num_docks_available" integer NOT NULL, "num_docks_disabled" integer, "vehicle_types_available" jsonb NOT NULL, "vehicle_docks_available" jsonb NOT NULL, "status" "public"."t_status" NOT NULL, "is_installed" boolean NOT NULL, "is_renting" boolean NOT NULL, "is_returning" boolean NOT NULL, CONSTRAINT "chk_docking_station_statuses_num_docks_disabled_nonneg" CHECK ("num_docks_disabled" >= 0), CONSTRAINT "chk_docking_station_statuses_num_docks_available_nonneg" CHECK ("num_docks_available" >= 0), CONSTRAINT "chk_docking_station_statuses_num_bikes_disabled_nonneg" CHECK ("num_bikes_disabled" >= 0), CONSTRAINT "chk_docking_station_statuses_num_bikes_available_nonneg" CHECK ("num_bikes_available" >= 0), CONSTRAINT "PK_3bdc44e556bac0cbda701fb264f" PRIMARY KEY ("location_id", "last_reported"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "docking_stations" ("location_id" uuid NOT NULL, "agency_id" uuid NOT NULL, "source_id" text NOT NULL, "name" text NOT NULL, "short_name" text, "capacity" integer, "is_charging_station" boolean NOT NULL DEFAULT false, CONSTRAINT "uq_docking_stations_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "chk_docking_stations_capacity_nonneg" CHECK ("capacity" >= 0), CONSTRAINT "PK_cd32295a61b8a1dbd2f14a8917d" PRIMARY KEY ("location_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_exception" AS ENUM('SERVICE_ADDED', 'SERVICE_REMOVED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "calendar_dates" ("service_id" uuid NOT NULL, "date" date NOT NULL, "exception_type" "public"."t_exception" NOT NULL, CONSTRAINT "PK_400ee21e941af73c02981ece5cd" PRIMARY KEY ("service_id", "date"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "calendars" ("service_id" uuid NOT NULL, "monday" boolean NOT NULL, "tuesday" boolean NOT NULL, "wednesday" boolean NOT NULL, "thursday" boolean NOT NULL, "friday" boolean NOT NULL, "saturday" boolean NOT NULL, "sunday" boolean NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, CONSTRAINT "chk_calendars_date_order" CHECK ("end_date" >= "start_date"), CONSTRAINT "PK_54cf70bc8959ffc5756c52d86ea" PRIMARY KEY ("service_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "services" ("service_id" uuid NOT NULL DEFAULT gen_random_uuid(), "agency_id" uuid NOT NULL, "source_id" text NOT NULL, CONSTRAINT "uq_services_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "PK_ef0531b9789b488593690ab8d5d" PRIMARY KEY ("service_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "shapes" ("shape_id" uuid NOT NULL DEFAULT gen_random_uuid(), "agency_id" uuid NOT NULL, "source_id" text NOT NULL, "geom" geography(LineString,4326) NOT NULL, CONSTRAINT "uq_shapes_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "PK_5159bbd348b14614164dfd44f1d" PRIMARY KEY ("shape_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_shapes_geom" ON "shapes" USING gist ("geom") `,
    );
    await queryRunner.query(
      `CREATE TABLE "trips" ("trip_id" uuid NOT NULL DEFAULT gen_random_uuid(), "agency_id" uuid NOT NULL, "source_id" text NOT NULL, "route_id" uuid NOT NULL, "service_id" uuid NOT NULL, "shape_id" uuid, "trip_headsign" text, "trip_short_name" text, "direction_id" boolean, "is_wheelchair_accessible" boolean, "bikes_allowed" boolean, "safe_duration_factor" real, "safe_duration_offset" real, CONSTRAINT "uq_trips_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "PK_e3e5cd900b55f400f5eb4baf237" PRIMARY KEY ("trip_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trips_service_id" ON "trips"  ("service_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trips_route_id" ON "trips"  ("route_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_route" AS ENUM('TRAM', 'SUBWAY', 'RAIL', 'BUS', 'FERRY', 'CABLE_TRAM', 'AERIAL_LIFT', 'FUNICULAR', 'TROLLEYBUS', 'MONORAIL')`,
    );
    await queryRunner.query(
      `CREATE TABLE "routes" ("route_id" uuid NOT NULL DEFAULT gen_random_uuid(), "agency_id" uuid NOT NULL, "source_id" text NOT NULL, "route_short_name" text, "route_long_name" text, "route_type" "public"."t_route" NOT NULL, "route_color" bigint NOT NULL DEFAULT '4294967295', "route_text_color" bigint NOT NULL DEFAULT '255', "route_desc" text, CONSTRAINT "uq_routes_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "chk_routes_route_text_color_range" CHECK ("route_text_color" BETWEEN 0 AND 4294967295), CONSTRAINT "chk_routes_route_color_range" CHECK ("route_color" BETWEEN 0 AND 4294967295), CONSTRAINT "chk_routes_name" CHECK ("route_short_name" IS NOT NULL OR "route_long_name" IS NOT NULL), CONSTRAINT "PK_0eb3f18d38d72ae9a1fce9c5c58" PRIMARY KEY ("route_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "agencies" ("agency_id" uuid NOT NULL DEFAULT gen_random_uuid(), "source_id" text, "agency_name" text NOT NULL, "agency_url" text NOT NULL, "agency_timezone" text NOT NULL, "agency_phone" text, "agency_fare_url" text, "agency_email" text, CONSTRAINT "PK_f41e8f7167c72aa61748905f9c6" PRIMARY KEY ("agency_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stops" ("location_id" uuid NOT NULL, "agency_id" uuid NOT NULL, "source_id" text NOT NULL, "stop_code" text, "stop_name" text, "stop_desc" text, "is_wheelchair_boarding" boolean, CONSTRAINT "uq_stops_agency_id_source_id" UNIQUE ("agency_id", "source_id"), CONSTRAINT "PK_f60e5c7e07df931ea02e02955d1" PRIMARY KEY ("location_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stop_times" ("trip_id" uuid NOT NULL, "stop_sequence" integer NOT NULL, "stop_id" uuid NOT NULL, "arrival_time" integer, "departure_time" integer, "stop_headsign" text, "start_pickup_drop_off_window" integer, "end_pickup_drop_off_window" integer, CONSTRAINT "chk_stop_times_end_pickup_drop_off_window_nonneg" CHECK ("end_pickup_drop_off_window" >= 0), CONSTRAINT "chk_stop_times_start_pickup_drop_off_window_nonneg" CHECK ("start_pickup_drop_off_window" >= 0), CONSTRAINT "chk_stop_times_departure_time_nonneg" CHECK ("departure_time" >= 0), CONSTRAINT "chk_stop_times_arrival_time_nonneg" CHECK ("arrival_time" >= 0), CONSTRAINT "chk_stop_times_stop_sequence_nonneg" CHECK ("stop_sequence" >= 0), CONSTRAINT "chk_stop_times_order" CHECK ("arrival_time" IS NULL OR "departure_time" IS NULL OR "departure_time" >= "arrival_time"), CONSTRAINT "PK_95133ff195c1af1f2fd048042f5" PRIMARY KEY ("trip_id", "stop_sequence"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stop_times_stop_id_departure_time" ON "stop_times"  ("stop_id", "departure_time") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_platform" AS ENUM('ANDROID', 'IOS', 'WEB')`,
    );
    await queryRunner.query(
      `CREATE TABLE "device_tokens" ("token" text NOT NULL, "user_id" uuid NOT NULL, "platform" "public"."t_platform" NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_977e24c520c49436d08e5eeea8a" PRIMARY KEY ("token"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_device_tokens_user_id" ON "device_tokens"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "favourite_lines" ("user_id" uuid NOT NULL, "route_id" uuid NOT NULL, CONSTRAINT "PK_dccac772c18b74f0cd29d98d71f" PRIMARY KEY ("user_id", "route_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "favourite_locations" ("fav_loc_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "location_id" uuid NOT NULL, "name" text NOT NULL, "color" bigint NOT NULL, CONSTRAINT "uq_favourite_locations_user_id_location_id" UNIQUE ("user_id", "location_id"), CONSTRAINT "chk_favourite_locations_color_range" CHECK ("color" BETWEEN 0 AND 4294967295), CONSTRAINT "PK_d9149328891850557b8d9f62357" PRIMARY KEY ("fav_loc_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_stretch_mode" AS ENUM('WALK', 'BIKE', 'CAR', 'PUBLIC_TRANSPORT')`,
    );
    await queryRunner.query(`CREATE TABLE "stretches" ("stretch_id" uuid NOT NULL DEFAULT gen_random_uuid(), "personalized_route_id" uuid NOT NULL, "sequence" integer NOT NULL, "mode" "public"."t_stretch_mode" NOT NULL, "start_time" TIME NOT NULL, "end_time" TIME NOT NULL, "median_time" integer NOT NULL, "fiability" real NOT NULL, "from_location_id" uuid, "to_location_id" uuid, "trip_id" uuid, "from_stop_sequence" integer, "to_stop_sequence" integer, CONSTRAINT "uq_stretches_personalized_route_id_sequence" UNIQUE ("personalized_route_id", "sequence"), CONSTRAINT "chk_stretches_stop_order" CHECK ("from_stop_sequence" IS NULL OR "from_stop_sequence" < "to_stop_sequence"), CONSTRAINT "chk_stretches_mode_fields" CHECK (("mode" = 'PUBLIC_TRANSPORT' AND "trip_id" IS NOT NULL AND "from_stop_sequence" IS NOT NULL
     AND "to_stop_sequence" IS NOT NULL AND "from_location_id" IS NULL AND "to_location_id" IS NULL)
   OR
   ("mode" <> 'PUBLIC_TRANSPORT' AND "trip_id" IS NULL AND "from_stop_sequence" IS NULL
     AND "to_stop_sequence" IS NULL AND "from_location_id" IS NOT NULL AND "to_location_id" IS NOT NULL)), CONSTRAINT "chk_stretches_fiability_range" CHECK ("fiability" BETWEEN 0 AND 1), CONSTRAINT "chk_stretches_to_stop_sequence_nonneg" CHECK ("to_stop_sequence" >= 0), CONSTRAINT "chk_stretches_from_stop_sequence_nonneg" CHECK ("from_stop_sequence" >= 0), CONSTRAINT "chk_stretches_median_time_nonneg" CHECK ("median_time" >= 0), CONSTRAINT "chk_stretches_sequence_nonneg" CHECK ("sequence" >= 0), CONSTRAINT "PK_f0da0481e05604ddab8ae3fd36d" PRIMARY KEY ("stretch_id"))`);
    await queryRunner.query(
      `CREATE TABLE "personalized_routes" ("personalized_route_id" uuid NOT NULL DEFAULT gen_random_uuid(), "start_time" TIME NOT NULL, "end_time" TIME NOT NULL, "median_offset" integer NOT NULL, CONSTRAINT "chk_personalized_routes_median_offset_nonneg" CHECK ("median_offset" >= 0), CONSTRAINT "PK_773e387c737a96f9e6a32ceb3dd" PRIMARY KEY ("personalized_route_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_time_preference" AS ENUM('ARRIVE_BY', 'DEPART_AT')`,
    );
    await queryRunner.query(
      `CREATE TABLE "favourite_routes" ("favourite_route_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "personalized_route_id" uuid NOT NULL, "monday" boolean NOT NULL DEFAULT false, "tuesday" boolean NOT NULL DEFAULT false, "wednesday" boolean NOT NULL DEFAULT false, "thursday" boolean NOT NULL DEFAULT false, "friday" boolean NOT NULL DEFAULT false, "saturday" boolean NOT NULL DEFAULT false, "sunday" boolean NOT NULL DEFAULT false, "target_time" TIME NOT NULL, "time_preference" "public"."t_time_preference" NOT NULL, CONSTRAINT "PK_32647a99b54826865f1f6995b25" PRIMARY KEY ("favourite_route_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_favourite_routes_user_id" ON "favourite_routes"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_settings" ("user_id" uuid NOT NULL, "language" text NOT NULL DEFAULT 'ca', "vibrate_on_arrival" boolean NOT NULL DEFAULT false, "notify_incidents" boolean NOT NULL DEFAULT true, "notify_departure" boolean NOT NULL DEFAULT true, "departure_notice" integer NOT NULL DEFAULT '10', CONSTRAINT "chk_user_settings_departure_notice_nonneg" CHECK ("departure_notice" >= 0), CONSTRAINT "PK_4ed056b9344e6f7d8d46ec4b302" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_subscription" AS ENUM('BIKE_SHARING', 'TRANSIT_PASS')`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_subscriptions" ("subscription_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "agency_id" uuid, "type" "public"."t_subscription" NOT NULL, "zones" integer, "valid_until" date, CONSTRAINT "chk_user_subscriptions_zones_nonneg" CHECK ("zones" >= 0), CONSTRAINT "PK_f86b815c53c558058190e4b3026" PRIMARY KEY ("subscription_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_subscriptions_user_id" ON "user_subscriptions"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("user_id" uuid NOT NULL DEFAULT gen_random_uuid(), "nickname" text NOT NULL, "email" text NOT NULL, "preferred_name" text NOT NULL, "password_seed" bytea NOT NULL, "password_hash" bytea NOT NULL, "is_premium" boolean NOT NULL DEFAULT false, "walking_speed" real NOT NULL DEFAULT '1.4', "biking_speed" real NOT NULL DEFAULT '4.5', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_users_biking_speed_pos" CHECK ("biking_speed" > 0), CONSTRAINT "chk_users_walking_speed_pos" CHECK ("walking_speed" > 0), CONSTRAINT "PK_96aac72f1574b88752e9fb00089" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email" ON "users"  ("email") WHERE "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_nickname" ON "users"  ("nickname") WHERE "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_data_source" AS ENUM('OFFICIAL', 'COMMUNITY')`,
    );
    await queryRunner.query(
      `CREATE TABLE "arrival_observations" ("observation_id" uuid NOT NULL DEFAULT gen_random_uuid(), "trip_id" uuid NOT NULL, "stop_sequence" integer NOT NULL, "user_id" uuid, "service_date" date NOT NULL, "scheduled_time" integer NOT NULL, "observed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "source" "public"."t_data_source" NOT NULL, "is_validated" boolean NOT NULL DEFAULT false, CONSTRAINT "chk_arrival_observations_scheduled_time_nonneg" CHECK ("scheduled_time" >= 0), CONSTRAINT "chk_arrival_observations_stop_sequence_nonneg" CHECK ("stop_sequence" >= 0), CONSTRAINT "PK_c28546a732b8903b71891874d27" PRIMARY KEY ("observation_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_arrival_observations_trip_id_stop_sequence_service_date" ON "arrival_observations"  ("trip_id", "stop_sequence", "service_date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "chat_messages" ("message_id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "route_id" uuid, "stop_id" uuid, "content" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_chat_messages_target" CHECK (num_nonnulls("route_id", "stop_id") = 1), CONSTRAINT "PK_300f1fa55a5fffb36c7763b2de8" PRIMARY KEY ("message_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_chat_messages_stop_id_created_at" ON "chat_messages"  ("stop_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_chat_messages_route_id_created_at" ON "chat_messages"  ("route_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_incident" AS ENUM('DELAY', 'SERVICE_CUT', 'DETOUR', 'TRAFFIC', 'OTHER')`,
    );
    // t_data_source is already created above for arrival_observations
    await queryRunner.query(
      `CREATE TABLE "incidents" ("incident_id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" "public"."t_incident" NOT NULL, "source" "public"."t_data_source" NOT NULL, "agency_id" uuid, "route_id" uuid, "location_id" uuid, "user_id" uuid, "description" text NOT NULL, "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ends_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_incidents_time_order" CHECK ("ends_at" IS NULL OR "ends_at" >= "starts_at"), CONSTRAINT "PK_ff3b5892a4fc0c8fcc55ae936c2" PRIMARY KEY ("incident_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_starts_at" ON "incidents"  ("starts_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_location_id" ON "incidents"  ("location_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_incidents_route_id" ON "incidents"  ("route_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."t_transfer" AS ENUM('RECOMMENDED', 'TIMED', 'MIN_TIME', 'NOT_POSSIBLE', 'IN_SEAT', 'RE_BOARD')`,
    );
    await queryRunner.query(
      `CREATE TABLE "transfers" ("transfer_id" uuid NOT NULL DEFAULT gen_random_uuid(), "from_stop_id" uuid NOT NULL, "to_stop_id" uuid NOT NULL, "from_route_id" uuid, "to_route_id" uuid, "from_trip_id" uuid, "to_trip_id" uuid, "transfer_type" "public"."t_transfer" NOT NULL, "min_transfer_time" integer, CONSTRAINT "chk_transfers_min_transfer_time_nonneg" CHECK ("min_transfer_time" >= 0), CONSTRAINT "chk_transfers_min_time" CHECK ("transfer_type" <> 'MIN_TIME' OR "min_transfer_time" IS NOT NULL), CONSTRAINT "PK_556cc893641c14dc7bc9ceb6bdb" PRIMARY KEY ("transfer_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "parkings" ("location_id" uuid NOT NULL, CONSTRAINT "PK_3c26538acb5f7db3313861c690a" PRIMARY KEY ("location_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" ADD CONSTRAINT "FK_8aa182ac37ba22c0c757dec24ed" FOREIGN KEY ("location_id") REFERENCES "docking_stations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_stations" ADD CONSTRAINT "FK_cd32295a61b8a1dbd2f14a8917d" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_stations" ADD CONSTRAINT "FK_f51753f6043498d74feea2bf49e" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_dates" ADD CONSTRAINT "FK_f3d8d5ff2bb22437dac34fca01e" FOREIGN KEY ("service_id") REFERENCES "services"("service_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendars" ADD CONSTRAINT "FK_54cf70bc8959ffc5756c52d86ea" FOREIGN KEY ("service_id") REFERENCES "services"("service_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD CONSTRAINT "FK_4c277553903a6a1862574810334" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "shapes" ADD CONSTRAINT "FK_c98089aaff4eb25cd0c2a98fdea" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_634fb592707103851167924a185" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_e49dbbd9991c9b7baec9779e7ce" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_50697e60adb4e1ded1237376645" FOREIGN KEY ("service_id") REFERENCES "services"("service_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_31276a8c86f00d529b63a8bb678" FOREIGN KEY ("shape_id") REFERENCES "shapes"("shape_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "routes" ADD CONSTRAINT "FK_7642ed6f5276084f2e463793c29" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stops" ADD CONSTRAINT "FK_f60e5c7e07df931ea02e02955d1" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stops" ADD CONSTRAINT "FK_85e810c8bf729b5e8c1506b1a42" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_times" ADD CONSTRAINT "FK_67f7dcd4c477685840b5cee513e" FOREIGN KEY ("trip_id") REFERENCES "trips"("trip_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_times" ADD CONSTRAINT "FK_223333a742b238d4b972fb792fb" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_tokens" ADD CONSTRAINT "FK_17e1f528b993c6d55def4cf5bea" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" ADD CONSTRAINT "FK_6115b8113aa69025a4b8f43aa49" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" ADD CONSTRAINT "FK_2b5d003420428626b6b392867ac" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD CONSTRAINT "FK_e41b0fc279f4efede422c0c54f5" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" ADD CONSTRAINT "FK_ab02a7c0c9f06c3a3ac06f4e6b6" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_bbb25ddb7a9a7e36e341d2fe36f" FOREIGN KEY ("personalized_route_id") REFERENCES "personalized_routes"("personalized_route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_34e8ae17d9ae7248581e3dd553f" FOREIGN KEY ("from_location_id") REFERENCES "locations"("location_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_e4cd0e537af73e1b37e6c3273bc" FOREIGN KEY ("to_location_id") REFERENCES "locations"("location_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_cb5171b95825541895543da739e" FOREIGN KEY ("trip_id", "from_stop_sequence") REFERENCES "stop_times"("trip_id","stop_sequence") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" ADD CONSTRAINT "FK_f0702a9e55cd67e2a69878e6666" FOREIGN KEY ("trip_id", "to_stop_sequence") REFERENCES "stop_times"("trip_id","stop_sequence") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" ADD CONSTRAINT "FK_d1999c2528652bd4693d69fc412" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" ADD CONSTRAINT "FK_a51936874064192c6c902eff210" FOREIGN KEY ("personalized_route_id") REFERENCES "personalized_routes"("personalized_route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_settings" ADD CONSTRAINT "FK_4ed056b9344e6f7d8d46ec4b302" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD CONSTRAINT "FK_0641da02314913e28f6131310eb" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD CONSTRAINT "FK_ce03a99b3919e0167ae2175f59a" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "FK_aaa93b12c0c8c6cc239d7918aa8" FOREIGN KEY ("trip_id", "stop_sequence") REFERENCES "stop_times"("trip_id","stop_sequence") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" ADD CONSTRAINT "FK_72efe47c9af9e9fc1ffba1a876b" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD CONSTRAINT "FK_5588b6cea298cedec7063c0d33e" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD CONSTRAINT "FK_3a669ebb02e3475275baf8f0a16" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" ADD CONSTRAINT "FK_c5af4a436b72b96d6ece7bf51fe" FOREIGN KEY ("stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_15b3b9bb144582485fb865d7287" FOREIGN KEY ("agency_id") REFERENCES "agencies"("agency_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_70d925f0161f9009f94352476df" FOREIGN KEY ("route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_cae6c66de36d0c20369907ab435" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_66f302514887c0a1202dc48c239" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_d1e95b74fe67560062935058837" FOREIGN KEY ("from_stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_f0c36eb796a16abfd8881413030" FOREIGN KEY ("to_stop_id") REFERENCES "stops"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_8904ef1dc20fa681c82766cc57d" FOREIGN KEY ("from_route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_5edd755689e048ff109e53aee6d" FOREIGN KEY ("to_route_id") REFERENCES "routes"("route_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_7e95f31e6787522addd833cb587" FOREIGN KEY ("from_trip_id") REFERENCES "trips"("trip_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" ADD CONSTRAINT "FK_9d9b6d84a0a7365b63b723b15d3" FOREIGN KEY ("to_trip_id") REFERENCES "trips"("trip_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "parkings" ADD CONSTRAINT "FK_3c26538acb5f7db3313861c690a" FOREIGN KEY ("location_id") REFERENCES "locations"("location_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Written by hand: TypeORM cannot declare NULLS NOT DISTINCT (PostgreSQL
    // 15+), so the Transfer entity marks this index as synchronize: false.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_transfers_ids" ON "transfers" ("from_stop_id", "to_stop_id", "from_route_id", "to_route_id", "from_trip_id", "to_trip_id") NULLS NOT DISTINCT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."uq_transfers_ids"`);
    await queryRunner.query(
      `ALTER TABLE "parkings" DROP CONSTRAINT "FK_3c26538acb5f7db3313861c690a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_9d9b6d84a0a7365b63b723b15d3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_7e95f31e6787522addd833cb587"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_5edd755689e048ff109e53aee6d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_8904ef1dc20fa681c82766cc57d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_f0c36eb796a16abfd8881413030"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transfers" DROP CONSTRAINT "FK_d1e95b74fe67560062935058837"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_66f302514887c0a1202dc48c239"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_cae6c66de36d0c20369907ab435"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_70d925f0161f9009f94352476df"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_15b3b9bb144582485fb865d7287"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP CONSTRAINT "FK_c5af4a436b72b96d6ece7bf51fe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP CONSTRAINT "FK_3a669ebb02e3475275baf8f0a16"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_messages" DROP CONSTRAINT "FK_5588b6cea298cedec7063c0d33e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "FK_72efe47c9af9e9fc1ffba1a876b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "arrival_observations" DROP CONSTRAINT "FK_aaa93b12c0c8c6cc239d7918aa8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP CONSTRAINT "FK_ce03a99b3919e0167ae2175f59a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP CONSTRAINT "FK_0641da02314913e28f6131310eb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_settings" DROP CONSTRAINT "FK_4ed056b9344e6f7d8d46ec4b302"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" DROP CONSTRAINT "FK_a51936874064192c6c902eff210"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_routes" DROP CONSTRAINT "FK_d1999c2528652bd4693d69fc412"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_f0702a9e55cd67e2a69878e6666"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_cb5171b95825541895543da739e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_e4cd0e537af73e1b37e6c3273bc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_34e8ae17d9ae7248581e3dd553f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stretches" DROP CONSTRAINT "FK_bbb25ddb7a9a7e36e341d2fe36f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP CONSTRAINT "FK_ab02a7c0c9f06c3a3ac06f4e6b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_locations" DROP CONSTRAINT "FK_e41b0fc279f4efede422c0c54f5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" DROP CONSTRAINT "FK_2b5d003420428626b6b392867ac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "favourite_lines" DROP CONSTRAINT "FK_6115b8113aa69025a4b8f43aa49"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_tokens" DROP CONSTRAINT "FK_17e1f528b993c6d55def4cf5bea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_times" DROP CONSTRAINT "FK_223333a742b238d4b972fb792fb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stop_times" DROP CONSTRAINT "FK_67f7dcd4c477685840b5cee513e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stops" DROP CONSTRAINT "FK_85e810c8bf729b5e8c1506b1a42"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stops" DROP CONSTRAINT "FK_f60e5c7e07df931ea02e02955d1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "routes" DROP CONSTRAINT "FK_7642ed6f5276084f2e463793c29"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_31276a8c86f00d529b63a8bb678"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_50697e60adb4e1ded1237376645"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_e49dbbd9991c9b7baec9779e7ce"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_634fb592707103851167924a185"`,
    );
    await queryRunner.query(
      `ALTER TABLE "shapes" DROP CONSTRAINT "FK_c98089aaff4eb25cd0c2a98fdea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP CONSTRAINT "FK_4c277553903a6a1862574810334"`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendars" DROP CONSTRAINT "FK_54cf70bc8959ffc5756c52d86ea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_dates" DROP CONSTRAINT "FK_f3d8d5ff2bb22437dac34fca01e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_stations" DROP CONSTRAINT "FK_f51753f6043498d74feea2bf49e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_stations" DROP CONSTRAINT "FK_cd32295a61b8a1dbd2f14a8917d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "docking_station_statuses" DROP CONSTRAINT "FK_8aa182ac37ba22c0c757dec24ed"`,
    );
    await queryRunner.query(`DROP TABLE "parkings"`);
    await queryRunner.query(`DROP TABLE "transfers"`);
    await queryRunner.query(`DROP TYPE "public"."t_transfer"`);
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_route_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_location_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_incidents_starts_at"`);
    await queryRunner.query(`DROP TABLE "incidents"`);
    // t_data_source is dropped below, once arrival_observations is gone
    await queryRunner.query(`DROP TYPE "public"."t_incident"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_chat_messages_route_id_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_chat_messages_stop_id_created_at"`,
    );
    await queryRunner.query(`DROP TABLE "chat_messages"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_arrival_observations_trip_id_stop_sequence_service_date"`,
    );
    await queryRunner.query(`DROP TABLE "arrival_observations"`);
    await queryRunner.query(`DROP TYPE "public"."t_data_source"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_nickname"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_user_subscriptions_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "user_subscriptions"`);
    await queryRunner.query(`DROP TYPE "public"."t_subscription"`);
    await queryRunner.query(`DROP TABLE "user_settings"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_favourite_routes_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "favourite_routes"`);
    await queryRunner.query(`DROP TYPE "public"."t_time_preference"`);
    await queryRunner.query(`DROP TABLE "personalized_routes"`);
    await queryRunner.query(`DROP TABLE "stretches"`);
    await queryRunner.query(`DROP TYPE "public"."t_stretch_mode"`);
    await queryRunner.query(`DROP TABLE "favourite_locations"`);
    await queryRunner.query(`DROP TABLE "favourite_lines"`);
    await queryRunner.query(`DROP INDEX "public"."idx_device_tokens_user_id"`);
    await queryRunner.query(`DROP TABLE "device_tokens"`);
    await queryRunner.query(`DROP TYPE "public"."t_platform"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_stop_times_stop_id_departure_time"`,
    );
    await queryRunner.query(`DROP TABLE "stop_times"`);
    await queryRunner.query(`DROP TABLE "stops"`);
    await queryRunner.query(`DROP TABLE "agencies"`);
    await queryRunner.query(`DROP TABLE "routes"`);
    await queryRunner.query(`DROP TYPE "public"."t_route"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trips_route_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trips_service_id"`);
    await queryRunner.query(`DROP TABLE "trips"`);
    await queryRunner.query(`DROP INDEX "public"."idx_shapes_geom"`);
    await queryRunner.query(`DROP TABLE "shapes"`);
    await queryRunner.query(`DROP TABLE "services"`);
    await queryRunner.query(`DROP TABLE "calendars"`);
    await queryRunner.query(`DROP TABLE "calendar_dates"`);
    await queryRunner.query(`DROP TYPE "public"."t_exception"`);
    await queryRunner.query(`DROP TABLE "docking_stations"`);
    await queryRunner.query(`DROP TABLE "docking_station_statuses"`);
    await queryRunner.query(`DROP TYPE "public"."t_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_locations_geom"`);
    await queryRunner.query(`DROP TABLE "locations"`);
  }
}
