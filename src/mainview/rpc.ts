import { Electroview } from "electrobun/view";
import type { LauncherRPC } from "../shared/rpc";

export const rpc = Electroview.defineRPC<LauncherRPC>({
  maxRequestTime: 120_000,
  handlers: {
    requests: {},
    messages: {
      gameStatusChanged: (payload) => {
        window.dispatchEvent(new CustomEvent("launcher:game-status", { detail: payload }));
      },
    },
  },
});
// The host injects the bridge only in the desktop application.
if (window.__electrobun) new Electroview({ rpc });
