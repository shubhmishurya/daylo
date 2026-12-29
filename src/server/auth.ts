import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { AppError } from "./errors";
import { accountDeletions, profiles } from "./schema";
import { supabaseServer } from "./supabase";

export type User = { id: string; timezone: string };

/** The verified user id. Used directly only by PUT /api/me, before a profile exists. */
export async function requireLogin(): Promise<string> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims(); // checks the signature and expiry
  if (!data?.claims.sub) throw new AppError("not_signed_in", "Please sign in.");
  const [closing] = await db().select().from(accountDeletions).where(eq(accountDeletions.userId, data.claims.sub));
  if (closing) throw new AppError("account_closing", "This account is being deleted.");
  return data.claims.sub;
}

export async function requireUser(): Promise<User> {
  const id = await requireLogin();
  const [user] = await db().select({ id: profiles.id, timezone: profiles.timezone }).from(profiles).where(eq(profiles.id, id));
  if (!user) throw new AppError("profile_missing", "Finish setting up your profile.");
  return user;
}
