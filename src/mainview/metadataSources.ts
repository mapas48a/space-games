import type { GameMetadata } from "../shared/rpc";

export const metadataSources = {
  igdb: { name: "IGDB", url: "https://www.igdb.com/" },
  steam: { name: "Steam", url: "https://store.steampowered.com/" },
  freetogame: { name: "FreeToGame", url: "https://www.freetogame.com/" },
  flatpak: { name: "Flatpak", url: "https://flathub.org/" },
} satisfies Record<GameMetadata["source"], { name: string; url: string }>;
