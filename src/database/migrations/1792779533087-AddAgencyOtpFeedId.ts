import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAgencyOtpFeedId1792779533087 implements MigrationInterface {
  name = 'AddAgencyOtpFeedId1792779533087';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agencies" ADD "otp_feed_id" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "agencies" DROP COLUMN "otp_feed_id"`);
  }
}
