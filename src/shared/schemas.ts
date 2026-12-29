import { z } from "zod";

function isTimeZone(value: string): boolean {
  if (!/^[A-Za-z]/.test(value)) return false; // "+05:30" is an offset, not a zone
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const newProfileSchema = z.strictObject({
  displayName: z.string("Enter a name.").trim().min(1, "Enter a name.").max(50, "Use 50 characters or fewer."),
  timezone: z.string("Choose a time zone.").refine(isTimeZone, "Choose a time zone."),
  weekStart: z.union([z.literal(0), z.literal(1)], "Choose Monday or Sunday."), // 0 Sunday, 1 Monday
});
export type NewProfile = z.infer<typeof newProfileSchema>;

export const profileChangesSchema = newProfileSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to change.");
export type ProfileChanges = z.infer<typeof profileChangesSchema>;

export type Profile = { displayName: string; timezone: string; weekStart: number };
