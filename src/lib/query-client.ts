import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

/** Tries once more if no reply arrived, and never after an answer from the server. */
const retry = (failures: number, error: Error) => failures < 1 && !(error instanceof ApiError);

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry },
      // "always": without a connection a change fails at once instead of waiting.
      mutations: { networkMode: "always", retry },
    },
  });
}
