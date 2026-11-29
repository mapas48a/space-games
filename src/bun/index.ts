import { BrowserView, BrowserWindow, Updater, Utils } from "electrobun/main";
import type { LauncherRPC } from "../shared/rpc";
import { discoverGames, ImagePreview, Library, scanDirectory } from "./library";
import { executableTitle, IgdbClient } from "./igdb";
import { searchSteamGame } from "./steam";

const imagePreview = new ImagePreview();
const library = new Library();
const igdb = new IgdbClient();
await library.load();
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
			const found = await igdb.lookup(executablePath);
			if (found) return { ...found, source: "igdb" };
			const title = executableTitle(executablePath);
			const fallback = title ? await searchSteamGame(title) : null;
			return fallback ? { ...fallback, source: "steam" } : null;
		},
		syncFolders: () => library.syncFolders(),
		addGame: (input) => library.add(input),
		updateGame: (input) => library.update(input),
		removeGame: ({ id }) => library.remove(id),
		scanDirectory: ({ directory }) => scanDirectory(directory, library.list()),
		discoverGames: () => discoverGames(library.list(), library.listFolders()),
		chooseDirectory: async () => (await Utils.openFileDialog({ canChooseFiles: false, canChooseDirectory: true, allowsMultipleSelection: false }))[0] ?? null,
		chooseImage: async () => {
			const path = (await Utils.openFileDialog({ canChooseFiles: true, canChooseDirectory: false, allowsMultipleSelection: false, allowedFileTypes: "png,jpg,jpeg,webp,gif" }))[0] ?? null;
			if (path) imagePreview.select(path);
			return path;
		},
		getCover: ({ id }) => library.cover(id),
		launchGame: ({ id }) => library.launch(id),
	} },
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
	title: "spaceGame",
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
