/** Stand-ins for Supabase and Google, so browser tests need no keys and no internet.
 *  The app runs unchanged: real cookies, real token checks and real SQL. */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";

const [, , authPort, databasePort] = process.argv;
const issuer = `http://localhost:${authPort}/auth/v1`;

const pglite = new PGlite();
await migrate(drizzle(pglite), { migrationsFolder: "./drizzle" });
await new PGLiteSocketServer({ db: pglite, port: Number(databasePort), maxConnections: 20 }).start();

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] };
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** The same email always gives the same user. */
function session(email: string) {
  const hash = createHash("sha256").update(email).digest("hex");
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  const now = Math.floor(Date.now() / 1000);
  const user = { id, aud: "authenticated", role: "authenticated", email, user_metadata: { full_name: "Asha Rao" }, app_metadata: {}, created_at: new Date().toISOString() };
  const body = `${encode({ alg: "ES256", typ: "JWT", kid: "test" })}.${encode({ iss: issuer, sub: id, aud: "authenticated", role: "authenticated", email, iat: now, exp: now + 3600, session_id: randomUUID(), user_metadata: user.user_metadata })}`;
  const signature = sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return { access_token: `${body}.${signature}`, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: randomUUID(), user };
}

createServer(async (request, response) => {
  const url = new URL(request.url!, issuer);
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "*");
  const json = (value: unknown) => response.setHeader("Content-Type", "application/json").end(JSON.stringify(value));

  if (request.method === "OPTIONS") return response.end();
  switch (url.pathname.replace("/auth/v1", "")) {
    case "/.well-known/jwks.json":
      return json({ keys: [jwk] });
    case "/authorize": // Google's screen: choose an account, or cancel
      return response.setHeader("Content-Type", "text/html").end(`<!doctype html><title>Google</title>
        <form action="/auth/v1/choose"><input type="hidden" name="to" value="${encodeURIComponent(url.searchParams.get("redirect_to")!)}">
        <label>Email <input name="email"></label><button>Sign in</button><button name="cancel" value="1">Cancel</button></form>`);
    case "/choose": {
      const back = new URL(decodeURIComponent(url.searchParams.get("to")!));
      if (url.searchParams.has("cancel")) back.searchParams.set("error", "access_denied");
      else back.searchParams.set("code", Buffer.from(url.searchParams.get("email")!).toString("base64url"));
      return response.writeHead(302, { Location: back.href }).end();
    }
    case "/token": {
      let body = "";
      for await (const chunk of request) body += chunk;
      return json(session(Buffer.from(JSON.parse(body).auth_code, "base64url").toString()));
    }
    case "/logout":
      return response.writeHead(204).end();
    default:
      return response.writeHead(404).end();
  }
}).listen(Number(authPort));
