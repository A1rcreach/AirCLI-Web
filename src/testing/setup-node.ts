import { afterEach, beforeAll, vi } from "vitest";
import { installCatalogForTests } from "../i18n/catalog-registry";
import { zhCN } from "../i18n/messages/zh-CN";
import { en } from "../i18n/messages/en";
import type { Messages } from "../i18n/locale-types";
import { installContractMessagesForTests } from "../contract/catalog/messages-registry";
import { messages as contractMessages } from "../contract/catalog/messages";

beforeAll(() => {
  installCatalogForTests("zh-CN", zhCN as Messages);
  installCatalogForTests("en", en as Messages);
  installContractMessagesForTests(contractMessages);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  installCatalogForTests("zh-CN", zhCN as Messages);
  installCatalogForTests("en", en as Messages);
  installContractMessagesForTests(contractMessages);
});
