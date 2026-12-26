import { describe, expect, it } from "vitest";
import * as full from "../contract";
import { fingerprint } from "./fingerprint";
import { ChannelCTL, ChannelRemote, SessionChannelPath, SessionProtocol } from "./session";
import { ops } from "./ops";
import { messages } from "./messages";
import { extensions } from "./extensions";
import { panels } from "./panels";
import { runtimes } from "./runtimes";

describe("契约按域切片与 contract.ts 单一真相源一致性", () => {
  it("所有运行时切片与完整 contract.ts 严格一致", () => {
    expect(fingerprint).toBe(full.fingerprint);
    expect(ChannelCTL).toBe(full.ChannelCTL);
    expect(ChannelRemote).toBe(full.ChannelRemote);
    expect(SessionChannelPath).toBe(full.SessionChannelPath);
    expect(SessionProtocol).toBe(full.SessionProtocol);
    expect(ops).toEqual(full.ops);
    expect(messages).toEqual(full.messages);
    expect(extensions).toEqual(full.extensions);
    expect(panels).toEqual(full.panels);
    expect(runtimes).toEqual(full.runtimes);
  });
});
