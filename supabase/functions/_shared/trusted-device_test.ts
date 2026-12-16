import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { deviceHash, isDeviceToken, isStillTrusted, trustedUntil } from "./trusted-device.ts";

Deno.test("a máquina fica autorizada por 1 ano", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  assertEquals(trustedUntil(now).toISOString(), "2027-12-16T12:00:00.000Z");
  assertEquals(isStillTrusted("2027-12-16T11:59:59Z", now), true);
});

Deno.test("autorização vencida ou ausente volta a pedir o código", () => {
  const now = new Date("2027-12-16T12:00:01Z");
  assertEquals(isStillTrusted("2027-12-16T12:00:00Z", now), false);
  assertEquals(isStillTrusted(null, now), false);
});

Deno.test("só aceita o token gerado pelo navegador e guarda apenas o hash", async () => {
  const token = "a".repeat(64);
  assertEquals(isDeviceToken(token), true);
  assertEquals(isDeviceToken("abc"), false);
  assertEquals(isDeviceToken(undefined), false);
  const hash = await deviceHash(token);
  assertEquals(hash.length, 64);
  assertEquals(hash === token, false);
});
