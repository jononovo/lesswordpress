import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { BuilderWorkerContext } from "./builder-worker-context";
import { signInMember } from "./member-sign-in/member-sign-in";
import { signedInMemberRoutes } from "./member-sign-in/signed-in-member-routes";

const builderApi = new Hono<BuilderWorkerContext>()
  .basePath("/api")
  .onError((routeError, c) => {
    if (routeError instanceof HTTPException) return routeError.getResponse();
    console.error(routeError);
    return c.json({ error: "Something went wrong." }, 500);
  })
  .get("/health", (c) => c.json({ ok: true }))
  .use("/builder/*", signInMember)
  .route("/builder", signedInMemberRoutes);

export type BuilderApi = typeof builderApi;

export default builderApi;
