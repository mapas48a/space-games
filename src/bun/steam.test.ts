import { describe, expect, test } from "bun:test";
import { createSteamLookup } from "./steam";

const candidate = { type: "app", id: 322170, name: "Geometry Dash", platforms: { windows: true } };
const detail = { "322170": { success: true, data: { type: "game", name: "Geometry Dash", steam_appid: 322170, short_description: "Rhythm platformer", header_image: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/322170/header.jpg" } } };

describe("Steam lookup", () => {
  test("requires a unique exact Windows game and caches it", async () => {
    let calls = 0;
    const lookup = createSteamLookup(async () => {
      calls++;
      return Response.json(calls === 1 ? { items: [candidate, { ...candidate, id: 2, name: "Geometry Dash 2" }] } : detail);
    });
    expect(await lookup("geometry dash")).toEqual({ title: "Geometry Dash", summary: "Rhythm platformer", coverUrl: detail["322170"].data.header_image });
    expect(await lookup("  Geometry   Dash ")).not.toBeNull();
    expect(calls).toBe(2);
  });
  test("rejects ambiguous, non-Windows and non-exact matches", async () => {
    for (const items of [[candidate, { ...candidate, id: 3 }], [{ ...candidate, platforms: { windows: false } }], [{ ...candidate, name: "Geometry Dash Deluxe" }]]) {
      const lookup = createSteamLookup(async () => Response.json({ items }));
      expect(await lookup("Geometry Dash")).toBeNull();
    }
  });
  test("rejects non-games and doesn't cache network failures", async () => {
    let calls = 0;
    const lookup = createSteamLookup(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return Response.json(calls === 2 ? { items: [candidate] } : { "322170": { success: true, data: { ...detail["322170"].data, type: "dlc" } } });
    });
    expect(await lookup("Geometry Dash")).toBeNull();
    expect(await lookup("Geometry Dash")).toBeNull();
    expect(calls).toBe(3);
  });
  test("provides an abort timeout to each request", async () => {
    let signal: AbortSignal | null | undefined;
    const lookup = createSteamLookup(async (_url, init) => { signal = init?.signal; throw new Error("offline"); });
    await lookup("Geometry Dash");
    expect(signal).toBeInstanceOf(AbortSignal);
  });
});
