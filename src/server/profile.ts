import "server-only";
import { eq } from "drizzle-orm";
import type { NewProfile, Profile, ProfileChanges } from "@/shared/schemas";
import type { Db } from "./db";
import { AppError } from "./errors";
import { profiles } from "./schema";

const COLUMNS = {
  displayName: profiles.displayName,
  timezone: profiles.timezone,
  weekStart: profiles.weekStart,
};

export async function getProfile(db: Db, userId: string): Promise<Profile> {
  const [profile] = await db.select(COLUMNS).from(profiles).where(eq(profiles.id, userId));
  if (!profile) throw new AppError("profile_missing", "Finish setting up your profile.");
  return profile;
}

/** Creates the profile once. A repeated request returns the existing one unchanged. */
export async function createProfile(db: Db, userId: string, input: NewProfile): Promise<Profile> {
  await db.insert(profiles).values({ id: userId, ...input }).onConflictDoNothing({ target: profiles.id });
  return getProfile(db, userId);
}

export async function updateProfile(db: Db, userId: string, changes: ProfileChanges): Promise<Profile> {
  const [profile] = await db.update(profiles).set(changes).where(eq(profiles.id, userId)).returning(COLUMNS);
  if (!profile) throw new AppError("profile_missing", "Finish setting up your profile.");
  return profile;
}
