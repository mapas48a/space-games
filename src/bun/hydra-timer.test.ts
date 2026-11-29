import { expect, test } from "bun:test";
import { HydraClient } from "./hydra";

test("refreshes proactively at the default five-minute margin and cancels on clear", async () => {
  let count = 0;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => {
    count++;
    return Response.json({ accessToken: "new", expiresIn: 3600 });
  } });
  const api = new HydraClient({ baseUrl: `http://127.0.0.1:${server.port}`, version: "test" });
  try {
    const payload = btoa(JSON.stringify({ accessToken: "old", refreshToken: "refresh", expiresIn: 299 }));
    api.acceptCallback(`hydralauncher://auth?payload=${encodeURIComponent(payload)}`);
    await Bun.sleep(1300);
    expect(count).toBe(1);
    api.acceptCallback(`hydralauncher://auth?payload=${encodeURIComponent(payload)}`);
    api.clearToken();
    await Bun.sleep(1200);
    expect(count).toBe(1);
  } finally { api.clearToken(); server.stop(true); }
});

test("accepts raw plus in base64 callback", () => {
  const api = new HydraClient({ baseUrl: "http://localhost", version: "test" });
  const payload = btoa(JSON.stringify({ accessToken: "~~~", refreshToken: "r", expiresIn: 3600 }));
  expect(payload).toContain("+");
  expect(() => api.acceptCallback(`hydralauncher://auth?payload=${payload}`)).not.toThrow();
  api.clearToken();
});
