import { expect, test } from "bun:test";
import { executableTitle, IgdbClient } from "./igdb";

test("executable names are normalized without sending directory names", () => {
  expect(executableTitle("C:\\private\\GeometryDash.exe")).toBe("Geometry Dash");
});

test("IGDB uses server-side OAuth, exact matching, and caches results", async () => {
  let tokens = 0, searches = 0;
  const server = Bun.serve({ port: 0, fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/token") {
      tokens++;
      const form = new URLSearchParams(await request.text());
      expect(form.get("client_secret")).toBe("test-secret");
      return Response.json({ access_token: "test-token", expires_in: 3600 });
    }
    searches++;
    expect(request.headers.get("Authorization")).toBe("Bearer test-token");
    expect(await request.text()).toContain('search "Portal 2"');
    return Response.json([{ name: "Portal 2", summary: "A puzzle game", cover: { image_id: "abc123" } }, { name: "Portal 2 Deluxe" }]);
  } });
  try {
    const client = new IgdbClient({ clientId: "test-id", clientSecret: "test-secret", tokenUrl: `${server.url}token`, gamesUrl: `${server.url}games` });
    const result = await client.lookup("/private/Portal_2.exe");
    expect(result).toEqual({ title: "Portal 2", summary: "A puzzle game", coverUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/abc123.jpg" });
    expect(await client.lookup("C:\\private\\Portal_2.exe")).toEqual(result);
    expect(tokens).toBe(1); expect(searches).toBe(1);
  } finally { server.stop(true); }
});

test("IGDB requires credentials, rejects ambiguous results, and retries failures", async () => {
  let calls = 0;
  const server = Bun.serve({ port: 0, fetch: (request) => {
    calls++;
    if (new URL(request.url).pathname === "/token") return Response.json({ access_token: "token", expires_in: 3600 });
    if (calls === 2) return new Response("offline", { status: 503 });
    return Response.json([{ name: "Portal 2" }, { name: "Portal-2" }]);
  } });
  try {
    const options = { tokenUrl: `${server.url}token`, gamesUrl: `${server.url}games` };
    expect(await new IgdbClient({ ...options, clientId: "", clientSecret: "" }).lookup("Portal 2.exe")).toBeNull();
    expect(calls).toBe(0);
    const client = new IgdbClient({ ...options, clientId: "id", clientSecret: "secret" });
    expect(await client.lookup("Portal 2.exe")).toBeNull();
    expect(await client.lookup("Portal 2.exe")).toBeNull();
    expect(calls).toBe(3);
  } finally { server.stop(true); }
});
