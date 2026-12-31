import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import next from "next";
import { isAllowedAddress } from "./lib/net";

// Next.js reads .env too, but only after the port is needed.
if (existsSync(".env")) process.loadEnvFile(".env");

const port = Number(process.env.PORT || 3000);
const dev = process.env.NODE_ENV !== "production";

const server = createServer();
// Before anything is read from the connection, so it covers WebSockets too.
server.on("connection", (socket) => {
  if (!isAllowedAddress(socket.remoteAddress)) socket.destroy();
});

// With httpServer, Next.js handles the WebSocket of hot reload by itself.
const app = next({ dev, port, httpServer: server });
await app.prepare();
const handle = app.getRequestHandler();
server.on("request", (request, response) => void handle(request, response));

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === "EADDRINUSE"
      ? `A(z) ${port} port foglalt. Állíts be másikat a .env fájlban: PORT=3001`
      : error.message,
  );
  process.exit(1);
});

server.listen(port, "0.0.0.0", () => {
  const addresses = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter(({ family, internal }) => family === "IPv4" && !internal)
    .map(({ address }) => address)
    .filter(isAllowedAddress);
  console.log("\nTIMEA");
  for (const host of ["localhost", ...addresses]) {
    console.log(`  http://${host}:${port}`);
  }
});
