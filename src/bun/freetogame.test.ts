import { describe, expect, test } from "bun:test";
import { createFreeToGameLookup } from "./freetogame";

const entry = { title: "Overwatch 2", thumbnail: "https://www.freetogame.com/g/1/thumbnail.jpg", short_description: "A game" };
const response = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });

describe("FreeToGame lookup", () => {
  test("uses the public PC catalog and exact normalized titles", async () => {
    let calls = 0;
    const lookup = createFreeToGameLookup(async (url) => {
      calls++;
      expect(String(url)).toBe("https://www.freetogame.com/api/games?platform=windows");
      return response([entry]);
    });
    expect(await lookup("  OVERWATCH   2 ")).toEqual({ title: entry.title, summary: "A game", coverUrl: entry.thumbnail });
    expect(await lookup("Overwatch")).toBeNull();
    expect(await lookup("Overwatch-2")).toBeNull();
    expect(calls).toBe(1);
  });
  test("rejects ambiguous matches and untrusted images", async () => {
    const lookup = createFreeToGameLookup(async () => response([entry, { ...entry, title: "OVERWATCH 2" }, { title: "Safe", thumbnail: "https://www.freetogame.com.evil.test/a" }, { title: "Unsafe", thumbnail: "http://www.freetogame.com/a" }]));
    expect(await lookup("Overwatch 2")).toBeNull();
    expect((await lookup("Safe"))?.coverUrl).toBeNull();
    expect((await lookup("Unsafe"))?.coverUrl).toBeNull();
  });
  test("offline errors do not poison cache and concurrent requests coalesce", async () => {
    let calls = 0;
    const lookup = createFreeToGameLookup(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return response([entry]);
    });
    expect(await lookup("Overwatch 2")).toBeNull();
    const results = await Promise.all([lookup("Overwatch 2"), lookup("missing")]);
    expect(results[0]?.title).toBe("Overwatch 2");
    expect(results[1]).toBeNull();
    expect(calls).toBe(2);
  });
});
