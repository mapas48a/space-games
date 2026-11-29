import { describe, expect, test } from "bun:test";
import { isWithinFolder } from "./utils";

describe("juegos bajo una carpeta", () => {
  test("incluye descendientes y excluye prefijos hermanos", () => {
    expect(isWithinFolder("/games", "/games/nested/game.exe")).toBe(true);
    expect(isWithinFolder("/games/", "/games2/game.exe")).toBe(false);
    expect(isWithinFolder("/", "/games/game.exe")).toBe(true);
    expect(isWithinFolder("/Games", "/games/game.exe")).toBe(false);
  });
  test("compara rutas Windows con separadores y mayúsculas equivalentes", () => {
    expect(isWithinFolder("C:\\Games\\", "c:/games/nested/game.exe")).toBe(true);
    expect(isWithinFolder("C:\\Games", "C:\\Games2\\game.exe")).toBe(false);
    expect(isWithinFolder("C:\\", "C:\\game.exe")).toBe(true);
  });
});
