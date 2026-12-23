import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1798049075383 implements MigrationInterface {
  name = 'Init1798049075383';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "user" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "username" varchar NOT NULL,
                "passwordHash" varchar NOT NULL,
                "tokenVersion" integer NOT NULL DEFAULT (0),
                "name" varchar NOT NULL,
                "bio" text NOT NULL DEFAULT (''),
                "avatarUrl" text,
                "isPrivate" boolean NOT NULL DEFAULT (0),
                "isAdmin" boolean NOT NULL DEFAULT (0),
                "weightUnit" varchar NOT NULL DEFAULT ('lb'),
                "distanceUnit" varchar NOT NULL DEFAULT ('mi'),
                "sizeUnit" varchar NOT NULL DEFAULT ('in'),
                "defaultRestSec" integer NOT NULL DEFAULT (120),
                "createdAt" integer NOT NULL,
                CONSTRAINT "UQ_78a916df40e02a9deb1c4b75edb" UNIQUE ("username")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "follow" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "followerId" integer NOT NULL,
                "followingId" integer NOT NULL,
                "status" varchar NOT NULL DEFAULT ('accepted'),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3c54377e4bbc7e399bde117d6b" ON "follow" ("followingId", "status")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_2952595a5bec0052c5da0751cc" ON "follow" ("followerId", "followingId")
        `);
    await queryRunner.query(`
            CREATE TABLE "exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "name" varchar NOT NULL,
                "equipment" varchar NOT NULL DEFAULT ('none'),
                "primaryMuscle" varchar NOT NULL DEFAULT ('other'),
                "secondaryMuscles" text NOT NULL DEFAULT ('[]'),
                "type" varchar NOT NULL DEFAULT ('weight_reps'),
                "ownerId" integer,
                "instructions" text NOT NULL DEFAULT (''),
                "archived" boolean NOT NULL DEFAULT (0)
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f63317258e4ded8e3c742fd053" ON "exercise" ("ownerId")
        `);
    await queryRunner.query(`
            CREATE TABLE "routine_folder" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "name" varchar NOT NULL,
                "position" integer NOT NULL DEFAULT (0)
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_26ea5581c47562e00c9794ffef" ON "routine_folder" ("userId")
        `);
    await queryRunner.query(`
            CREATE TABLE "routine" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "folderId" integer,
                "title" varchar NOT NULL,
                "notes" text NOT NULL DEFAULT (''),
                "position" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL,
                "updatedAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c45924a1b42b6620e435e677cb" ON "routine" ("userId")
        `);
    await queryRunner.query(`
            CREATE TABLE "routine_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "routineId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer,
                "restSec" integer,
                "sets" text NOT NULL DEFAULT ('[]')
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ea225260712de406b1df66df32" ON "routine_exercise" ("routineId")
        `);
    await queryRunner.query(`
            CREATE TABLE "workout" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "clientId" text,
                "title" varchar NOT NULL,
                "description" text NOT NULL DEFAULT (''),
                "startedAt" integer NOT NULL,
                "endedAt" integer NOT NULL,
                "durationSec" integer NOT NULL DEFAULT (0),
                "visibility" varchar NOT NULL DEFAULT ('public'),
                "routineId" integer,
                "photoUrls" text NOT NULL DEFAULT ('[]'),
                "volumeKg" real NOT NULL DEFAULT (0),
                "setCount" integer NOT NULL DEFAULT (0),
                "reps" integer NOT NULL DEFAULT (0),
                "prCount" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_146748582488d24a9fdb18d544" ON "workout" ("startedAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_721b5d05d4f5b4d1cac333bb64" ON "workout" ("userId", "startedAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661" ON "workout_exercise" ("exerciseId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_35fe273716366d768fba996481" ON "workout_exercise" ("workoutId")
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_set" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutExerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "type" varchar NOT NULL DEFAULT ('normal'),
                "weightKg" real,
                "reps" integer,
                "distanceM" real,
                "durationSec" integer,
                "rpe" real,
                "prs" text NOT NULL DEFAULT ('[]')
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_03a3bdfb65d662cfdc38cf584f" ON "workout_set" ("workoutExerciseId")
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_like" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b99f08180eef48755c4a027212" ON "workout_like" ("workoutId")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_8450912ac0458dec68d14fc6eb" ON "workout_like" ("userId", "workoutId")
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_comment" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "text" text NOT NULL,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4f671724533ad6371c9b4de179" ON "workout_comment" ("workoutId")
        `);
    await queryRunner.query(`
            CREATE TABLE "measurement" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "date" varchar NOT NULL,
                "weightKg" real,
                "bodyFatPct" real,
                "parts" text NOT NULL DEFAULT ('{}'),
                "photoUrl" text,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_bcae41f88aa6bcc5cab8bb2637" ON "measurement" ("userId", "date")
        `);
    await queryRunner.query(`
            CREATE TABLE "notification" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "actorId" integer NOT NULL,
                "type" varchar NOT NULL,
                "workoutId" integer,
                "read" boolean NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_039c7fcba309434f48b3ffaa58" ON "notification" ("userId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "setting" (
                "key" varchar PRIMARY KEY NOT NULL,
                "value" text NOT NULL
            )
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_3c54377e4bbc7e399bde117d6b"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_2952595a5bec0052c5da0751cc"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_follow" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "followerId" integer NOT NULL,
                "followingId" integer NOT NULL,
                "status" varchar NOT NULL DEFAULT ('accepted'),
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_550dce89df9570f251b6af2665a" FOREIGN KEY ("followerId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_e9f68503556c5d72a161ce38513" FOREIGN KEY ("followingId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_follow"(
                    "id",
                    "followerId",
                    "followingId",
                    "status",
                    "createdAt"
                )
            SELECT "id",
                "followerId",
                "followingId",
                "status",
                "createdAt"
            FROM "follow"
        `);
    await queryRunner.query(`
            DROP TABLE "follow"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_follow"
                RENAME TO "follow"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3c54377e4bbc7e399bde117d6b" ON "follow" ("followingId", "status")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_2952595a5bec0052c5da0751cc" ON "follow" ("followerId", "followingId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_f63317258e4ded8e3c742fd053"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "name" varchar NOT NULL,
                "equipment" varchar NOT NULL DEFAULT ('none'),
                "primaryMuscle" varchar NOT NULL DEFAULT ('other'),
                "secondaryMuscles" text NOT NULL DEFAULT ('[]'),
                "type" varchar NOT NULL DEFAULT ('weight_reps'),
                "ownerId" integer,
                "instructions" text NOT NULL DEFAULT (''),
                "archived" boolean NOT NULL DEFAULT (0),
                CONSTRAINT "FK_f63317258e4ded8e3c742fd053a" FOREIGN KEY ("ownerId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_exercise"(
                    "id",
                    "name",
                    "equipment",
                    "primaryMuscle",
                    "secondaryMuscles",
                    "type",
                    "ownerId",
                    "instructions",
                    "archived"
                )
            SELECT "id",
                "name",
                "equipment",
                "primaryMuscle",
                "secondaryMuscles",
                "type",
                "ownerId",
                "instructions",
                "archived"
            FROM "exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "exercise"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_exercise"
                RENAME TO "exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f63317258e4ded8e3c742fd053" ON "exercise" ("ownerId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_26ea5581c47562e00c9794ffef"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_routine_folder" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "name" varchar NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                CONSTRAINT "FK_26ea5581c47562e00c9794ffef3" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_routine_folder"("id", "userId", "name", "position")
            SELECT "id",
                "userId",
                "name",
                "position"
            FROM "routine_folder"
        `);
    await queryRunner.query(`
            DROP TABLE "routine_folder"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_routine_folder"
                RENAME TO "routine_folder"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_26ea5581c47562e00c9794ffef" ON "routine_folder" ("userId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_c45924a1b42b6620e435e677cb"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_routine" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "folderId" integer,
                "title" varchar NOT NULL,
                "notes" text NOT NULL DEFAULT (''),
                "position" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL,
                "updatedAt" integer NOT NULL,
                CONSTRAINT "FK_c45924a1b42b6620e435e677cb5" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_8b17473b508a33c40a104885cb1" FOREIGN KEY ("folderId") REFERENCES "routine_folder" ("id") ON DELETE
                SET NULL ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_routine"(
                    "id",
                    "userId",
                    "folderId",
                    "title",
                    "notes",
                    "position",
                    "createdAt",
                    "updatedAt"
                )
            SELECT "id",
                "userId",
                "folderId",
                "title",
                "notes",
                "position",
                "createdAt",
                "updatedAt"
            FROM "routine"
        `);
    await queryRunner.query(`
            DROP TABLE "routine"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_routine"
                RENAME TO "routine"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c45924a1b42b6620e435e677cb" ON "routine" ("userId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_ea225260712de406b1df66df32"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_routine_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "routineId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer,
                "restSec" integer,
                "sets" text NOT NULL DEFAULT ('[]'),
                CONSTRAINT "FK_ea225260712de406b1df66df325" FOREIGN KEY ("routineId") REFERENCES "routine" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_fa839ca35528b181e0df5a8f9ef" FOREIGN KEY ("exerciseId") REFERENCES "exercise" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_routine_exercise"(
                    "id",
                    "routineId",
                    "exerciseId",
                    "position",
                    "notes",
                    "supersetId",
                    "restSec",
                    "sets"
                )
            SELECT "id",
                "routineId",
                "exerciseId",
                "position",
                "notes",
                "supersetId",
                "restSec",
                "sets"
            FROM "routine_exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "routine_exercise"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_routine_exercise"
                RENAME TO "routine_exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ea225260712de406b1df66df32" ON "routine_exercise" ("routineId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_146748582488d24a9fdb18d544"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_721b5d05d4f5b4d1cac333bb64"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_workout" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "clientId" text,
                "title" varchar NOT NULL,
                "description" text NOT NULL DEFAULT (''),
                "startedAt" integer NOT NULL,
                "endedAt" integer NOT NULL,
                "durationSec" integer NOT NULL DEFAULT (0),
                "visibility" varchar NOT NULL DEFAULT ('public'),
                "routineId" integer,
                "photoUrls" text NOT NULL DEFAULT ('[]'),
                "volumeKg" real NOT NULL DEFAULT (0),
                "setCount" integer NOT NULL DEFAULT (0),
                "reps" integer NOT NULL DEFAULT (0),
                "prCount" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_5c6e4714ac75eab49d2009f956c" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_workout"(
                    "id",
                    "userId",
                    "clientId",
                    "title",
                    "description",
                    "startedAt",
                    "endedAt",
                    "durationSec",
                    "visibility",
                    "routineId",
                    "photoUrls",
                    "volumeKg",
                    "setCount",
                    "reps",
                    "prCount",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "clientId",
                "title",
                "description",
                "startedAt",
                "endedAt",
                "durationSec",
                "visibility",
                "routineId",
                "photoUrls",
                "volumeKg",
                "setCount",
                "reps",
                "prCount",
                "createdAt"
            FROM "workout"
        `);
    await queryRunner.query(`
            DROP TABLE "workout"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_workout"
                RENAME TO "workout"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_146748582488d24a9fdb18d544" ON "workout" ("startedAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_721b5d05d4f5b4d1cac333bb64" ON "workout" ("userId", "startedAt")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_35fe273716366d768fba996481"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_workout_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer,
                CONSTRAINT "FK_35fe273716366d768fba9964813" FOREIGN KEY ("workoutId") REFERENCES "workout" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_a2ac7d92eeb9bd5fc2bb9896611" FOREIGN KEY ("exerciseId") REFERENCES "exercise" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_workout_exercise"(
                    "id",
                    "workoutId",
                    "exerciseId",
                    "position",
                    "notes",
                    "supersetId"
                )
            SELECT "id",
                "workoutId",
                "exerciseId",
                "position",
                "notes",
                "supersetId"
            FROM "workout_exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_exercise"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_workout_exercise"
                RENAME TO "workout_exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661" ON "workout_exercise" ("exerciseId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_35fe273716366d768fba996481" ON "workout_exercise" ("workoutId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_03a3bdfb65d662cfdc38cf584f"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_workout_set" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutExerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "type" varchar NOT NULL DEFAULT ('normal'),
                "weightKg" real,
                "reps" integer,
                "distanceM" real,
                "durationSec" integer,
                "rpe" real,
                "prs" text NOT NULL DEFAULT ('[]'),
                CONSTRAINT "FK_03a3bdfb65d662cfdc38cf584f6" FOREIGN KEY ("workoutExerciseId") REFERENCES "workout_exercise" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_workout_set"(
                    "id",
                    "workoutExerciseId",
                    "position",
                    "type",
                    "weightKg",
                    "reps",
                    "distanceM",
                    "durationSec",
                    "rpe",
                    "prs"
                )
            SELECT "id",
                "workoutExerciseId",
                "position",
                "type",
                "weightKg",
                "reps",
                "distanceM",
                "durationSec",
                "rpe",
                "prs"
            FROM "workout_set"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_set"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_workout_set"
                RENAME TO "workout_set"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_03a3bdfb65d662cfdc38cf584f" ON "workout_set" ("workoutExerciseId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_b99f08180eef48755c4a027212"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_8450912ac0458dec68d14fc6eb"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_workout_like" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_9b11fa3eba5431668659dfef5d1" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_b99f08180eef48755c4a0272121" FOREIGN KEY ("workoutId") REFERENCES "workout" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_workout_like"("id", "userId", "workoutId", "createdAt")
            SELECT "id",
                "userId",
                "workoutId",
                "createdAt"
            FROM "workout_like"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_like"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_workout_like"
                RENAME TO "workout_like"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b99f08180eef48755c4a027212" ON "workout_like" ("workoutId")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_8450912ac0458dec68d14fc6eb" ON "workout_like" ("userId", "workoutId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_4f671724533ad6371c9b4de179"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_workout_comment" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "text" text NOT NULL,
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_78498972f3e54f426f795eb4824" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_4f671724533ad6371c9b4de1794" FOREIGN KEY ("workoutId") REFERENCES "workout" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_workout_comment"("id", "userId", "workoutId", "text", "createdAt")
            SELECT "id",
                "userId",
                "workoutId",
                "text",
                "createdAt"
            FROM "workout_comment"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_comment"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_workout_comment"
                RENAME TO "workout_comment"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4f671724533ad6371c9b4de179" ON "workout_comment" ("workoutId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_bcae41f88aa6bcc5cab8bb2637"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_measurement" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "date" varchar NOT NULL,
                "weightKg" real,
                "bodyFatPct" real,
                "parts" text NOT NULL DEFAULT ('{}'),
                "photoUrl" text,
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_e2c952d9d21c2899bfc69508300" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_measurement"(
                    "id",
                    "userId",
                    "date",
                    "weightKg",
                    "bodyFatPct",
                    "parts",
                    "photoUrl",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "date",
                "weightKg",
                "bodyFatPct",
                "parts",
                "photoUrl",
                "createdAt"
            FROM "measurement"
        `);
    await queryRunner.query(`
            DROP TABLE "measurement"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_measurement"
                RENAME TO "measurement"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_bcae41f88aa6bcc5cab8bb2637" ON "measurement" ("userId", "date")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_039c7fcba309434f48b3ffaa58"
        `);
    await queryRunner.query(`
            CREATE TABLE "temporary_notification" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "actorId" integer NOT NULL,
                "type" varchar NOT NULL,
                "workoutId" integer,
                "read" boolean NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL,
                CONSTRAINT "FK_1ced25315eb974b73391fb1c81b" FOREIGN KEY ("userId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_c5133a026bd1b3d9feccac1a234" FOREIGN KEY ("actorId") REFERENCES "user" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_6ae5ea00cebcd223a43925af8df" FOREIGN KEY ("workoutId") REFERENCES "workout" ("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
    await queryRunner.query(`
            INSERT INTO "temporary_notification"(
                    "id",
                    "userId",
                    "actorId",
                    "type",
                    "workoutId",
                    "read",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "actorId",
                "type",
                "workoutId",
                "read",
                "createdAt"
            FROM "notification"
        `);
    await queryRunner.query(`
            DROP TABLE "notification"
        `);
    await queryRunner.query(`
            ALTER TABLE "temporary_notification"
                RENAME TO "notification"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_039c7fcba309434f48b3ffaa58" ON "notification" ("userId", "createdAt")
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DROP INDEX "IDX_039c7fcba309434f48b3ffaa58"
        `);
    await queryRunner.query(`
            ALTER TABLE "notification"
                RENAME TO "temporary_notification"
        `);
    await queryRunner.query(`
            CREATE TABLE "notification" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "actorId" integer NOT NULL,
                "type" varchar NOT NULL,
                "workoutId" integer,
                "read" boolean NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "notification"(
                    "id",
                    "userId",
                    "actorId",
                    "type",
                    "workoutId",
                    "read",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "actorId",
                "type",
                "workoutId",
                "read",
                "createdAt"
            FROM "temporary_notification"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_notification"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_039c7fcba309434f48b3ffaa58" ON "notification" ("userId", "createdAt")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_bcae41f88aa6bcc5cab8bb2637"
        `);
    await queryRunner.query(`
            ALTER TABLE "measurement"
                RENAME TO "temporary_measurement"
        `);
    await queryRunner.query(`
            CREATE TABLE "measurement" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "date" varchar NOT NULL,
                "weightKg" real,
                "bodyFatPct" real,
                "parts" text NOT NULL DEFAULT ('{}'),
                "photoUrl" text,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "measurement"(
                    "id",
                    "userId",
                    "date",
                    "weightKg",
                    "bodyFatPct",
                    "parts",
                    "photoUrl",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "date",
                "weightKg",
                "bodyFatPct",
                "parts",
                "photoUrl",
                "createdAt"
            FROM "temporary_measurement"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_measurement"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_bcae41f88aa6bcc5cab8bb2637" ON "measurement" ("userId", "date")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_4f671724533ad6371c9b4de179"
        `);
    await queryRunner.query(`
            ALTER TABLE "workout_comment"
                RENAME TO "temporary_workout_comment"
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_comment" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "text" text NOT NULL,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "workout_comment"("id", "userId", "workoutId", "text", "createdAt")
            SELECT "id",
                "userId",
                "workoutId",
                "text",
                "createdAt"
            FROM "temporary_workout_comment"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_workout_comment"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4f671724533ad6371c9b4de179" ON "workout_comment" ("workoutId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_8450912ac0458dec68d14fc6eb"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_b99f08180eef48755c4a027212"
        `);
    await queryRunner.query(`
            ALTER TABLE "workout_like"
                RENAME TO "temporary_workout_like"
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_like" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "workoutId" integer NOT NULL,
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "workout_like"("id", "userId", "workoutId", "createdAt")
            SELECT "id",
                "userId",
                "workoutId",
                "createdAt"
            FROM "temporary_workout_like"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_workout_like"
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_8450912ac0458dec68d14fc6eb" ON "workout_like" ("userId", "workoutId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b99f08180eef48755c4a027212" ON "workout_like" ("workoutId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_03a3bdfb65d662cfdc38cf584f"
        `);
    await queryRunner.query(`
            ALTER TABLE "workout_set"
                RENAME TO "temporary_workout_set"
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_set" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutExerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "type" varchar NOT NULL DEFAULT ('normal'),
                "weightKg" real,
                "reps" integer,
                "distanceM" real,
                "durationSec" integer,
                "rpe" real,
                "prs" text NOT NULL DEFAULT ('[]')
            )
        `);
    await queryRunner.query(`
            INSERT INTO "workout_set"(
                    "id",
                    "workoutExerciseId",
                    "position",
                    "type",
                    "weightKg",
                    "reps",
                    "distanceM",
                    "durationSec",
                    "rpe",
                    "prs"
                )
            SELECT "id",
                "workoutExerciseId",
                "position",
                "type",
                "weightKg",
                "reps",
                "distanceM",
                "durationSec",
                "rpe",
                "prs"
            FROM "temporary_workout_set"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_workout_set"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_03a3bdfb65d662cfdc38cf584f" ON "workout_set" ("workoutExerciseId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_35fe273716366d768fba996481"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661"
        `);
    await queryRunner.query(`
            ALTER TABLE "workout_exercise"
                RENAME TO "temporary_workout_exercise"
        `);
    await queryRunner.query(`
            CREATE TABLE "workout_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "workoutId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer
            )
        `);
    await queryRunner.query(`
            INSERT INTO "workout_exercise"(
                    "id",
                    "workoutId",
                    "exerciseId",
                    "position",
                    "notes",
                    "supersetId"
                )
            SELECT "id",
                "workoutId",
                "exerciseId",
                "position",
                "notes",
                "supersetId"
            FROM "temporary_workout_exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_workout_exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_35fe273716366d768fba996481" ON "workout_exercise" ("workoutId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661" ON "workout_exercise" ("exerciseId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_721b5d05d4f5b4d1cac333bb64"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_146748582488d24a9fdb18d544"
        `);
    await queryRunner.query(`
            ALTER TABLE "workout"
                RENAME TO "temporary_workout"
        `);
    await queryRunner.query(`
            CREATE TABLE "workout" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "clientId" text,
                "title" varchar NOT NULL,
                "description" text NOT NULL DEFAULT (''),
                "startedAt" integer NOT NULL,
                "endedAt" integer NOT NULL,
                "durationSec" integer NOT NULL DEFAULT (0),
                "visibility" varchar NOT NULL DEFAULT ('public'),
                "routineId" integer,
                "photoUrls" text NOT NULL DEFAULT ('[]'),
                "volumeKg" real NOT NULL DEFAULT (0),
                "setCount" integer NOT NULL DEFAULT (0),
                "reps" integer NOT NULL DEFAULT (0),
                "prCount" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "workout"(
                    "id",
                    "userId",
                    "clientId",
                    "title",
                    "description",
                    "startedAt",
                    "endedAt",
                    "durationSec",
                    "visibility",
                    "routineId",
                    "photoUrls",
                    "volumeKg",
                    "setCount",
                    "reps",
                    "prCount",
                    "createdAt"
                )
            SELECT "id",
                "userId",
                "clientId",
                "title",
                "description",
                "startedAt",
                "endedAt",
                "durationSec",
                "visibility",
                "routineId",
                "photoUrls",
                "volumeKg",
                "setCount",
                "reps",
                "prCount",
                "createdAt"
            FROM "temporary_workout"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_workout"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_721b5d05d4f5b4d1cac333bb64" ON "workout" ("userId", "startedAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_146748582488d24a9fdb18d544" ON "workout" ("startedAt")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_ea225260712de406b1df66df32"
        `);
    await queryRunner.query(`
            ALTER TABLE "routine_exercise"
                RENAME TO "temporary_routine_exercise"
        `);
    await queryRunner.query(`
            CREATE TABLE "routine_exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "routineId" integer NOT NULL,
                "exerciseId" integer NOT NULL,
                "position" integer NOT NULL DEFAULT (0),
                "notes" text NOT NULL DEFAULT (''),
                "supersetId" integer,
                "restSec" integer,
                "sets" text NOT NULL DEFAULT ('[]')
            )
        `);
    await queryRunner.query(`
            INSERT INTO "routine_exercise"(
                    "id",
                    "routineId",
                    "exerciseId",
                    "position",
                    "notes",
                    "supersetId",
                    "restSec",
                    "sets"
                )
            SELECT "id",
                "routineId",
                "exerciseId",
                "position",
                "notes",
                "supersetId",
                "restSec",
                "sets"
            FROM "temporary_routine_exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_routine_exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ea225260712de406b1df66df32" ON "routine_exercise" ("routineId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_c45924a1b42b6620e435e677cb"
        `);
    await queryRunner.query(`
            ALTER TABLE "routine"
                RENAME TO "temporary_routine"
        `);
    await queryRunner.query(`
            CREATE TABLE "routine" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "folderId" integer,
                "title" varchar NOT NULL,
                "notes" text NOT NULL DEFAULT (''),
                "position" integer NOT NULL DEFAULT (0),
                "createdAt" integer NOT NULL,
                "updatedAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "routine"(
                    "id",
                    "userId",
                    "folderId",
                    "title",
                    "notes",
                    "position",
                    "createdAt",
                    "updatedAt"
                )
            SELECT "id",
                "userId",
                "folderId",
                "title",
                "notes",
                "position",
                "createdAt",
                "updatedAt"
            FROM "temporary_routine"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_routine"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c45924a1b42b6620e435e677cb" ON "routine" ("userId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_26ea5581c47562e00c9794ffef"
        `);
    await queryRunner.query(`
            ALTER TABLE "routine_folder"
                RENAME TO "temporary_routine_folder"
        `);
    await queryRunner.query(`
            CREATE TABLE "routine_folder" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "userId" integer NOT NULL,
                "name" varchar NOT NULL,
                "position" integer NOT NULL DEFAULT (0)
            )
        `);
    await queryRunner.query(`
            INSERT INTO "routine_folder"("id", "userId", "name", "position")
            SELECT "id",
                "userId",
                "name",
                "position"
            FROM "temporary_routine_folder"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_routine_folder"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_26ea5581c47562e00c9794ffef" ON "routine_folder" ("userId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_f63317258e4ded8e3c742fd053"
        `);
    await queryRunner.query(`
            ALTER TABLE "exercise"
                RENAME TO "temporary_exercise"
        `);
    await queryRunner.query(`
            CREATE TABLE "exercise" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "name" varchar NOT NULL,
                "equipment" varchar NOT NULL DEFAULT ('none'),
                "primaryMuscle" varchar NOT NULL DEFAULT ('other'),
                "secondaryMuscles" text NOT NULL DEFAULT ('[]'),
                "type" varchar NOT NULL DEFAULT ('weight_reps'),
                "ownerId" integer,
                "instructions" text NOT NULL DEFAULT (''),
                "archived" boolean NOT NULL DEFAULT (0)
            )
        `);
    await queryRunner.query(`
            INSERT INTO "exercise"(
                    "id",
                    "name",
                    "equipment",
                    "primaryMuscle",
                    "secondaryMuscles",
                    "type",
                    "ownerId",
                    "instructions",
                    "archived"
                )
            SELECT "id",
                "name",
                "equipment",
                "primaryMuscle",
                "secondaryMuscles",
                "type",
                "ownerId",
                "instructions",
                "archived"
            FROM "temporary_exercise"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_exercise"
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f63317258e4ded8e3c742fd053" ON "exercise" ("ownerId")
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_2952595a5bec0052c5da0751cc"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_3c54377e4bbc7e399bde117d6b"
        `);
    await queryRunner.query(`
            ALTER TABLE "follow"
                RENAME TO "temporary_follow"
        `);
    await queryRunner.query(`
            CREATE TABLE "follow" (
                "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                "followerId" integer NOT NULL,
                "followingId" integer NOT NULL,
                "status" varchar NOT NULL DEFAULT ('accepted'),
                "createdAt" integer NOT NULL
            )
        `);
    await queryRunner.query(`
            INSERT INTO "follow"(
                    "id",
                    "followerId",
                    "followingId",
                    "status",
                    "createdAt"
                )
            SELECT "id",
                "followerId",
                "followingId",
                "status",
                "createdAt"
            FROM "temporary_follow"
        `);
    await queryRunner.query(`
            DROP TABLE "temporary_follow"
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_2952595a5bec0052c5da0751cc" ON "follow" ("followerId", "followingId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3c54377e4bbc7e399bde117d6b" ON "follow" ("followingId", "status")
        `);
    await queryRunner.query(`
            DROP TABLE "setting"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_039c7fcba309434f48b3ffaa58"
        `);
    await queryRunner.query(`
            DROP TABLE "notification"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_bcae41f88aa6bcc5cab8bb2637"
        `);
    await queryRunner.query(`
            DROP TABLE "measurement"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_4f671724533ad6371c9b4de179"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_comment"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_8450912ac0458dec68d14fc6eb"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_b99f08180eef48755c4a027212"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_like"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_03a3bdfb65d662cfdc38cf584f"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_set"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_35fe273716366d768fba996481"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_a2ac7d92eeb9bd5fc2bb989661"
        `);
    await queryRunner.query(`
            DROP TABLE "workout_exercise"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_721b5d05d4f5b4d1cac333bb64"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_146748582488d24a9fdb18d544"
        `);
    await queryRunner.query(`
            DROP TABLE "workout"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_ea225260712de406b1df66df32"
        `);
    await queryRunner.query(`
            DROP TABLE "routine_exercise"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_c45924a1b42b6620e435e677cb"
        `);
    await queryRunner.query(`
            DROP TABLE "routine"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_26ea5581c47562e00c9794ffef"
        `);
    await queryRunner.query(`
            DROP TABLE "routine_folder"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_f63317258e4ded8e3c742fd053"
        `);
    await queryRunner.query(`
            DROP TABLE "exercise"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_2952595a5bec0052c5da0751cc"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_3c54377e4bbc7e399bde117d6b"
        `);
    await queryRunner.query(`
            DROP TABLE "follow"
        `);
    await queryRunner.query(`
            DROP TABLE "user"
        `);
  }
}
