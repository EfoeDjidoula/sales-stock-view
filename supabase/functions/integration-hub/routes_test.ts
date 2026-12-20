import { assert } from "jsr:@std/assert@1";
import { routesApproved } from "./routes.ts";

Deno.test("only the approved paths may be called", () => {
  const approved = { test_path: "/health", pull_path: "/sales" };
  assert(routesApproved({ test_path: "/health", pull_path: "/sales" }, approved));
  assert(!routesApproved({ test_path: "/health", pull_path: "/admin/delete" }, approved));
  assert(!routesApproved({ test_path: "/health", pull_path: "/sales" }, null));
  assert(!routesApproved({ pull_path: "/sales" }, approved));
  assert(!routesApproved({ test_path: "/health", pull_path: "/../x" }, { test_path: "/health", pull_path: "/../x" }));
});
