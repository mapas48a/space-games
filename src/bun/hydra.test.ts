import { afterEach, expect, test } from "bun:test";
import { HydraClient } from "./hydra";

const servers: ReturnType<typeof Bun.serve>[] = [];
afterEach(() => { for (const server of servers.splice(0)) server.stop(true); });
function serve(fetch: (request: Request) => Response | Promise<Response>) {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch });
  servers.push(server);
  return `http://127.0.0.1:${server.port}`;
}
function client(baseUrl: string) { return new HydraClient({ baseUrl, version: "1.2.3" }); }
function callback(payload: unknown) { return `hydralauncher://auth?payload=${encodeURIComponent(btoa(JSON.stringify(payload)))}`; }

test("validates configuration and callback without exposing secrets", async () => {
  expect(() => client("http://example.com/")).toThrow();
  const api = client(serve(() => Response.json({})));
  expect(() => api.acceptCallback(callback({ accessToken: "secret", refreshToken: "r", expiresIn: "3600" }))).toThrow("Invalid OAuth payload");
  expect(() => api.acceptCallback("https://example.com/?payload=e30=")).toThrow("Invalid OAuth callback");
  await expect(api.getProfile()).rejects.toThrow("Authentication required");
});

test("sends correct headers and escapes catalogue category", async () => {
  const requests: { path: string; method: string; authorization: string | null; accept: string | null; agent: string | null }[] = [];
  const api = client(serve(request => {
    requests.push({ path: new URL(request.url).pathname, method: request.method, authorization: request.headers.get("authorization"), accept: request.headers.get("accept"), agent: request.headers.get("user-agent") });
    return Response.json({ ok: true });
  }));
  api.acceptCallback(callback({ accessToken: "access", refreshToken: "refresh", expiresIn: 3600 }));
  expect(await api.getProfile()).toEqual({ ok: true });
  expect(await api.getCatalogue("action/rpg")).toEqual({ ok: true });
  expect(requests).toEqual([
    { path: "/profile/me", method: "GET", authorization: "Bearer access", accept: "application/json", agent: "Hydra Launcher v1.2.3" },
    { path: "/catalogue/action%2Frpg", method: "GET", authorization: null, accept: "application/json", agent: "Hydra Launcher v1.2.3" },
  ]);
  api.clearToken();
  await expect(api.getProfile()).rejects.toThrow("Authentication required");
});

test("coalesces concurrent refreshes and uses refreshed credentials", async () => {
  let refreshes = 0;
  const api = client(serve(async request => {
    if (new URL(request.url).pathname === "/auth/refresh") {
      refreshes++;
      expect(request.method).toBe("POST");
      expect(request.headers.get("content-type")).toBe("application/json");
      expect(await request.json()).toEqual({ refreshToken: "refresh" });
      await Bun.sleep(30);
      return Response.json({ accessToken: "new", expiresIn: 3600 });
    }
    return Response.json({ authorization: request.headers.get("authorization") });
  }));
  api.acceptCallback(callback({ accessToken: "old", refreshToken: "refresh", expiresIn: 30 }));
  expect(await Promise.all([api.getProfile(), api.getProfile()])).toEqual([{ authorization: "Bearer new" }, { authorization: "Bearer new" }]);
  expect(refreshes).toBe(1);
});

test("rejects malformed refreshes and never revives a cleared session", async () => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const api = client(serve(async () => { await gate; return Response.json({ accessToken: "new", expiresIn: 3600 }); }));
  api.acceptCallback(callback({ accessToken: "old", refreshToken: "refresh", expiresIn: 1 }));
  const pending = api.getProfile();
  api.clearToken();
  release?.();
  await expect(pending).rejects.toThrow();
  await expect(api.getProfile()).rejects.toThrow("Authentication required");
  const bad = client(serve(() => Response.json({ accessToken: "new", expiresIn: -1 })));
  bad.acceptCallback(callback({ accessToken: "old", refreshToken: "refresh", expiresIn: 1 }));
  await expect(bad.getProfile()).rejects.toThrow("Invalid OAuth payload");
});
