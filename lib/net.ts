import { BlockList } from "node:net";

/** The only addresses the server talks to: this machine and the home network. */
const ALLOWED_RANGES = [
  ["127.0.0.0", 8],
  ["192.168.0.0", 16],
] as const;

const allowed = new BlockList();
for (const [network, prefix] of ALLOWED_RANGES) {
  allowed.addSubnet(network, prefix, "ipv4");
}

/** Decides by the socket's own address, never by what a header claims. */
export function isAllowedAddress(address: string | undefined): boolean {
  // An IPv4 client can appear on an IPv6 socket as ::ffff:192.168.1.2.
  const ip = (address ?? "").replace(/^::ffff:(?=\d+\.)/i, "");
  return allowed.check(ip, "ipv4");
}
