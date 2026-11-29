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

export type MetadataSource = "igdb" | "steam" | "freetogame" | "flatpak";
export type GameMetadata = {
  title: string;
  summary: string | null;
  coverUrl: string | null;
  source: MetadataSource;
  developer?: string | null;
  description?: string | null;
  screenshots?: string[];
  homepage?: string | null;
};

export type Profile = {
  id: string;
  name: string;
  avatarPath: string | null;
  createdAt: string;
  backgroundPath: string | null;
  backgroundColor: string | null;
};

export type ProfileLeaderboardEntry = {
  profileId: string;
  profileName: string;
  avatarPath: string | null;
  playtimeSeconds: number;
  lastPlayedAt: string | null;
};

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
      openMetadataSource: { params: { source: MetadataSource }; response: boolean };
      syncFolders: { params: Record<string, never>; response: FolderSyncResult };
      syncFlatpak: { params: Record<string, never>; response: Game[] };
      addGame: { params: GameInput; response: Game };
      updateGame: { params: GameInput & { id: string; coverPath: string | null }; response: Game };
      removeGame: { params: { id: string }; response: boolean };
      scanDirectory: { params: { directory: string }; response: ExecutableCandidate[] };
      discoverGames: { params: Record<string, never>; response: ExecutableCandidate[] };
      chooseDirectory: { params: Record<string, never>; response: string | null };
      chooseImage: { params: Record<string, never>; response: string | null };
      getCover: { params: { id: string }; response: string | null };
      launchGame: { params: { id: string }; response: Game };
      getRunningStatus: { params: { id: string }; response: { isRunning: boolean; pid?: number; playtimeSeconds: number } };
      listProfiles: { params: Record<string, never>; response: Profile[] };
      getActiveProfile: { params: Record<string, never>; response: Profile | null };
      setActiveProfile: { params: { id: string }; response: Profile };
      createProfile: { params: { name: string; avatarPath?: string | null }; response: Profile };
      deleteProfile: { params: { id: string }; response: boolean };
      getProfileAvatar: { params: { id: string }; response: string | null };
      setProfileBackground: { params: { id: string; backgroundPath: string | null; backgroundColor: string | null }; response: Profile };
      getProfileBackground: { params: { id: string }; response: string | null };
      getGameLeaderboard: { params: { gameId: string }; response: ProfileLeaderboardEntry[] };
    };
    messages: Record<never, never>;
  };
  webview: {
    requests: Record<never, never>;
    messages: {
      gameStatusChanged: { gameId: string; isRunning: boolean; playtimeSeconds: number; pid?: number };
    };
  };
};
