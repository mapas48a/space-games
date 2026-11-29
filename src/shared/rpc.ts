export type Game = {
  id: string;
  title: string;
  executablePath: string;
  coverPath: string | null;
  playtimeSeconds: number;
  lastPlayedAt: string | null;
  isRunning: boolean;
};

export type Folder = {
  id: string;
  title: string;
  directoryPath: string;
  coverPath: string | null;
};
type FolderInput = { title: string; directoryPath: string; coverPath?: string | null };

export type ExecutableCandidate = { title: string; executablePath: string; coverPath: string | null };
type GameInput = { title: string; executablePath: string; coverPath?: string | null };

export type GameMetadata = { title: string; summary: string | null; coverUrl: string | null; source: "igdb" | "steam" };

export type FolderSyncResult = { games: Game[]; folders: { folderId: string; path: string; imported: number; error: string | null }[] };

export type LauncherRPC = {
  bun: {
    requests: {
      listFolders: { params: Record<string, never>; response: Folder[] };
      addFolder: { params: FolderInput; response: Folder };
      updateFolder: { params: FolderInput & { id: string; coverPath: string | null }; response: Folder };
      removeFolder: { params: { id: string }; response: boolean };
      getFolderCover: { params: { id: string }; response: string | null };
      previewImage: { params: { path: string }; response: string | null };
      listGames: { params: Record<string, never>; response: Game[] };
      lookupIgdb: { params: { executablePath: string }; response: GameMetadata | null };
      syncFolders: { params: Record<string, never>; response: FolderSyncResult };
      addGame: { params: GameInput; response: Game };
      updateGame: { params: GameInput & { id: string; coverPath: string | null }; response: Game };
      removeGame: { params: { id: string }; response: boolean };
      scanDirectory: { params: { directory: string }; response: ExecutableCandidate[] };
      discoverGames: { params: Record<string, never>; response: ExecutableCandidate[] };
      chooseDirectory: { params: Record<string, never>; response: string | null };
      chooseImage: { params: Record<string, never>; response: string | null };
      getCover: { params: { id: string }; response: string | null };
      launchGame: { params: { id: string }; response: Game };
    };
    messages: Record<never, never>;
  };
  webview: { requests: Record<never, never>; messages: Record<never, never> };
};
