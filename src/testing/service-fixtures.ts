import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { verdict } from "../access/testing";
import { createTestSettingSource } from "../settings/testing";

export const SERVICE_TEST_READS = {
  "service.list": verdict(true),
  "service.show": verdict(true),
  "service.logs": verdict(true),
  "service.stats": verdict(true),
};

export const SERVICE_TEST_WRITES = Object.fromEntries(
  ["start", "stop", "restart", "reload", "enable", "disable"].map((a) => ["service." + a, verdict(true, "write", "standard")]),
);

export const SERVICE_TEST_EXT_WRITES = {
  ...Object.fromEntries(
    ["pause", "unpause", "kill", "logs.clear", "remove", "recreate", "network.connect", "network.disconnect"].map((n) => [
      "service.ext.docker." + n,
      verdict(true, "write", "standard"),
    ]),
  ),
  "service.ext.docker.purge": verdict(true, "write", "critical"),
  "service.ext.docker.top": verdict(true),
  "service.ext.docker.logs.export": verdict(true),
};

export const SERVICE_TEST_ADMIN = {
  "service.candidates": verdict(true),
  "service.create": verdict(true, "write", "standard"),
  "service.adopt": verdict(true, "write", "critical"),
  "service.unit": verdict(true),
};

/** critical 档操作测试用“输入名字”等价确认，免去长按计时 */
export const typedConfirm = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });

export async function confirmTyped(name: string) {
  await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), name + "{Enter}");
}
