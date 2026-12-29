import { db } from "@/server/db";
import { createProfile, getProfile, updateProfile } from "@/server/profile";
import { loginRoute, readJson, route } from "@/server/route";
import { newProfileSchema, profileChangesSchema } from "@/shared/schemas";

export const GET = route(({ user }) => getProfile(db(), user.id));

export const PUT = loginRoute(async ({ request, userId }) =>
  createProfile(db(), userId, newProfileSchema.parse(await readJson(request))),
);

export const PATCH = route(async ({ request, user }) =>
  updateProfile(db(), user.id, profileChangesSchema.parse(await readJson(request))),
);
