import "server-only";
import { z } from "zod";

const STATUS = {
  not_signed_in: 401, wrong_origin: 403, not_found: 404,
  profile_missing: 409, account_closing: 409, future_day: 409, goal_not_selectable: 409,
  already_on_day: 409, task_done: 409, goal_has_history: 409, finished_outside_window: 409,
  action_not_allowed: 409, last_goal_task: 409, limit_reached: 409, changed_elsewhere: 409,
  invalid_field: 422, too_many_requests: 429, server_error: 500,
} as const;
export type ErrorCode = keyof typeof STATUS;

export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly details: Record<string, unknown> = {}) {
    super(message);
  }
}

const NO_STORE = { "Cache-Control": "private, no-store" };

export function toResponse(error: unknown): Response {
  if (error instanceof z.ZodError) {
    const [issue] = error.issues;
    return toResponse(new AppError("invalid_field", issue.message, { field: issue.path.join(".") }));
  }
  if (error instanceof AppError) {
    const { code, message, details } = error;
    return Response.json({ error: { code, message, ...details } }, { status: STATUS[code], headers: NO_STORE });
  }
  const requestId = crypto.randomUUID();
  // Database errors can contain titles and notes, so only the names and codes are logged.
  const cause = error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
  console.error({ requestId, error: error instanceof Error ? error.name : "unknown", code: cause?.code });
  return Response.json(
    { error: { code: "server_error", message: "Something went wrong.", requestId } },
    { status: 500, headers: NO_STORE },
  );
}
