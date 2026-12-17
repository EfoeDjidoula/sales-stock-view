import { withCors } from "../_shared/cors.ts";
import { verifyTurnstile } from "./handler.ts";

// Public pre-login verification has no database access or caller-selected counters.
Deno.serve(withCors((req) => verifyTurnstile(req, Deno.env.get("TURNSTILE_SECRET_KEY"))));
