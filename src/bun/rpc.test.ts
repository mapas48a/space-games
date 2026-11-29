import { expect, test } from "bun:test";
import { createRPC } from "../../.hutch/devkit/api/shared/rpc";

test("renderer allows a slow native dialog to complete", async () => {
  // Electroview reads these globals while its module is loaded. No native bridge is
  // needed here because the test connects the real RPC transports directly.
  Object.assign(globalThis, { window: {} });
  const { rpc } = await import("../mainview/rpc");
  let receiveServer: (message: unknown) => void = () => {};
  let receiveClient: (message: unknown) => void = () => {};
  const server = createRPC({
    requestHandler: { chooseDirectory: async () => { await Bun.sleep(1100); return "/example"; } },
  });
  server.setTransport({ registerHandler: (handler) => { receiveServer = handler; }, send: (message) => { void receiveClient(message); } });
  rpc.setTransport({ registerHandler: (handler) => { receiveClient = handler; }, send: (message) => { void receiveServer(message); } });
  expect(await rpc.request.chooseDirectory({})).toBe("/example");
});
