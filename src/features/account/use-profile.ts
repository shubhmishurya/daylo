import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Profile } from "@/shared/schemas";

export const PROFILE_KEY = ["me"];

export function useProfile() {
  return useQuery({ queryKey: PROFILE_KEY, queryFn: () => api<Profile>("GET", "/me") });
}
