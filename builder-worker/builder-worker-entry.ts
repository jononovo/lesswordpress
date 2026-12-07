import { Hono } from "hono";

const builderApi = new Hono()
  .basePath("/api")
  .get("/health", (context) => context.json({ ok: true }));

export type BuilderApi = typeof builderApi;

export default builderApi;
