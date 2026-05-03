import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLastActivityDate1736002000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS "lastActivityDate" TIMESTAMP;
    `);

    await queryRunner.query(`
      UPDATE "user"
      SET "lastActivityDate" = "updatedAt"
      WHERE "lastActivityDate" IS NULL AND "updatedAt" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user"
      DROP COLUMN IF EXISTS "lastActivityDate";
    `);
  }
}
