import "server-only";
import { requireLogin, requireUser, type User } from "./auth";
import { AppError, toResponse } from "./errors";

type Context<P> = { params: Promise<P> };
type Input<P> = { request: Request; params: P };

function assertSameOrigin(request: Request) {
  if (request.method === "GET") return;
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    throw new AppError("wrong_origin", "Request refused.");
  }
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("invalid_field", "The request is not valid JSON.");
  }
}

function handle<P, Who>(identify: () => Promise<Who>, handler: (input: Input<P>, who: Who) => Promise<unknown>) {
  return async (request: Request, context: Context<P>): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const who = await identify();
      const result = await handler({ request, params: await context.params }, who);
      return Response.json(result ?? null, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      return toResponse(error);
    }
  };
}

/** Every signed-in route goes through here: origin, session, errors, JSON. */
export function route<P = object>(handler: (input: Input<P> & { user: User }) => Promise<unknown>) {
  return handle<P, User>(requireUser, (input, user) => handler({ ...input, user }));
}

/** The same, for someone who has signed in but has no profile yet. Only PUT /api/me. */
export function loginRoute<P = object>(handler: (input: Input<P> & { userId: string }) => Promise<unknown>) {
  return handle<P, string>(requireLogin, (input, userId) => handler({ ...input, userId }));
}
