import { sql } from "drizzle-orm";
import { check, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

const moment = (name: string) => timestamp(name, { withTimezone: true });

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(), // Supabase Auth user id
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull(),
  weekStart: smallint("week_start").notNull().default(1), // 0 Sunday, 1 Monday
  createdAt: moment("created_at").notNull().defaultNow(),
}, (t) => [
  check("profiles_name_length", sql`char_length(${t.displayName}) between 1 and 50`),
  check("profiles_week_start", sql`${t.weekStart} in (0, 1)`),
]).enableRLS();

export const accountDeletions = pgTable("account_deletions", {
  userId: uuid("user_id").primaryKey(), // no foreign key: must outlive the profile
  requestedAt: moment("requested_at").notNull().defaultNow(),
  sessionsEndedAt: moment("sessions_ended_at"),
  dataErasedAt: moment("data_erased_at"),
  loginDeletedAt: moment("login_deleted_at"),
  verifiedAt: moment("verified_at"),
}).enableRLS();
