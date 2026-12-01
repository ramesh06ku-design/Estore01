import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { closeHttpServer, listenHttpServer } from '../src/common/utils/http-server.js';

const servers: Array<ReturnType<typeof createServer>> = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => closeHttpServer(server)));
});

describe('HTTP server lifecycle', () => {
  it('reports EADDRINUSE without returning a non-listening server', async () => {
    const occupied = createServer((_request, response) => response.end());
    servers.push(occupied);
    await new Promise<void>((resolve) => occupied.listen(0, resolve));
    const address = occupied.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');

    await expect(listenHttpServer((_request, response) => response.end(), address.port))
      .rejects.toMatchObject({ code: 'EADDRINUSE' });
  });

  it('starts and closes successfully', async () => {
    const server = await listenHttpServer((_request, response) => response.end('ok'), 0);
    servers.push(server);

    expect(server.listening).toBe(true);
    await closeHttpServer(server);
    expect(server.listening).toBe(false);
  });

  it('treats closing a server that never listened as a no-op', async () => {
    const server = createServer();
    await expect(closeHttpServer(server)).resolves.toBeUndefined();
  });
});
