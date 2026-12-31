import { expect, test } from "vitest";
import { isAllowedAddress } from "../lib/net";

test.each([
  ["127.0.0.1", true],
  ["127.255.255.254", true],
  ["192.168.0.1", true],
  ["192.168.255.255", true],
  ["::ffff:192.168.1.2", true],
  ["192.167.255.255", false],
  ["192.169.0.0", false],
  ["10.0.0.1", false],
  ["172.16.0.1", false],
  ["8.8.8.8", false],
  ["::ffff:8.8.8.8", false],
  ["::1", false], // the server only listens on IPv4
  ["fe80::1", false],
  ["192.168.1.1.example.com", false],
  ["", false],
  [undefined, false],
])("%s allowed: %s", (address, expected) => {
  expect(isAllowedAddress(address)).toBe(expected);
});
