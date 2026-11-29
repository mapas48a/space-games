import { BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
import type { LauncherRPC } from "../shared/rpc";
import { discoverGames, imageData, ImagePreview, Library, scanDirectory } from "./library";
import { executableTitle, IgdbClient } from "./igdb";
import { searchSteamGame } from "./steam";
import { searchFreeToGame } from "./freetogame";
import { getFlatpakMetadata, isFlatpakGame } from "./flatpak";
import { ProfilesDatabase } from "./profiles";

const imagePreview = new ImagePreview();
const library = new Library();
const igdb = new IgdbClient();
const profiles = new ProfilesDatabase();

library.onPlaytime((gameId, seconds) => {
	const active = profiles.getActiveProfile();
	if (active) {
		profiles.recordPlaytime(active.id, gameId, seconds);
	}
});

await library.load();
await library.syncFlatpak().catch(() => {});
const rpc = BrowserView.defineRPC<LauncherRPC>({
	maxRequestTime: 120_000,
	handlers: { requests: {
		listFolders: () => library.listFolders(),
		addFolder: (input) => library.addFolder(input),
		updateFolder: (input) => library.updateFolder(input),
		removeFolder: ({ id }) => library.removeFolder(id),
		getFolderCover: ({ id }) => library.folderCover(id),
		previewImage: ({ path }) => imagePreview.preview(path),
		listGames: () => library.list(),
		lookupIgdb: async ({ executablePath }) => {
			if (isFlatpakGame(executablePath)) {
				const flatpakMeta = await getFlatpakMetadata(executablePath);
				if (flatpakMeta) return flatpakMeta;
			}
			const found = await igdb.lookup(executablePath);
			if (found) return { ...found, source: "igdb" };
			const title = executableTitle(executablePath);
			const fallback = title ? await searchSteamGame(title) : null;
			if (fallback) return { ...fallback, source: "steam" };
			const freeGame = title ? await searchFreeToGame(title) : null;
			if (freeGame) return { ...freeGame, source: "freetogame" };
			const flatpakFallback = await getFlatpakMetadata(executablePath);
			return flatpakFallback;
		},
		openMetadataSource: ({ source }) => {
			const urls = {
				igdb: "https://www.igdb.com/",
				steam: "https://store.steampowered.com/",
				freetogame: "https://www.freetogame.com/",
				flatpak: "https://flathub.org/",
			};
			if (!Object.prototype.hasOwnProperty.call(urls, source)) return false;
			return Utils.openExternal(urls[source]);
		},
		syncFolders: () => library.syncFolders(),
		syncFlatpak: () => library.syncFlatpak(),
		addGame: (input) => library.add(input),
		updateGame: (input) => library.update(input),
		removeGame: ({ id }) => library.remove(id),
		scanDirectory: ({ directory }) => scanDirectory(directory, library.list()),
		discoverGames: () => discoverGames(library.list(), library.listFolders()),
		chooseDirectory: async () => (await Utils.openFileDialog({ canChooseFiles: false, canChooseDirectory: true, allowsMultipleSelection: false }))[0] ?? null,
		chooseImage: async () => {
			const path = (await Utils.openFileDialog({ canChooseFiles: true, canChooseDirectory: false, allowsMultipleSelection: false, allowedFileTypes: "png,jpg,jpeg,webp,gif,svg,ico" }))[0] ?? null;
			if (path) imagePreview.select(path);
			return path;
		},
		getCover: ({ id }) => library.cover(id),
		launchGame: ({ id }) => library.launch(id),
		getRunningStatus: ({ id }) => library.getRunningStatus(id),
		listProfiles: () => profiles.listProfiles(),
		getActiveProfile: () => profiles.getActiveProfile(),
		setActiveProfile: ({ id }) => profiles.setActiveProfile(id),
		createProfile: ({ name, avatarPath }) => profiles.createProfile(name, avatarPath),
		deleteProfile: ({ id }) => profiles.deleteProfile(id),
		getProfileAvatar: async ({ id }) => {
			const p = profiles.listProfiles().find((item) => item.id === id);
			return p?.avatarPath ? imageData(p.avatarPath) : null;
		},
		setProfileBackground: ({ id, backgroundPath, backgroundColor }) => profiles.updateProfileBackground(id, backgroundPath, backgroundColor),
		getProfileBackground: async ({ id }) => {
			const p = profiles.listProfiles().find((item) => item.id === id);
			return p?.backgroundPath ? imageData(p.backgroundPath) : null;
		},
		getGameLeaderboard: ({ gameId }) => profiles.getGameLeaderboard(gameId),
	} },
});

library.onStatusChange((event) => {
	try {
		rpc.send.gameStatusChanged(event);
	} catch {
		// Ignore if webview is not ready yet
	}
});

const DEV_SERVER_PORT = 5173;
const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;

// Check if Vite dev server is running for HMR
async function getMainViewUrl(): Promise<string> {
	const channel = await Updater.localInfo.channel();
	if (channel === "dev") {
		try {
			await fetch(DEV_SERVER_URL, { method: "HEAD" });
			console.log(`HMR enabled: Using Vite dev server at ${DEV_SERVER_URL}`);
			return DEV_SERVER_URL;
		} catch {
			console.log(
				"Vite dev server not running. Run 'hutch run dev:hmr' for HMR support.",
			);
		}
	}
	return "views://mainview/index.html";
}

// Create the main application window
const url = await getMainViewUrl();

new BrowserWindow({
	title: "SPACE GAME",
	url,
	rpc,
	frame: {
		width: 900,
		height: 700,
		x: 200,
		y: 200,
	},
});

console.log("React Tailwind Vite app started!");
