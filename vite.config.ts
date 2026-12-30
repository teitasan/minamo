import { mkdir, writeFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';

/** 図鑑の写真を受け取り、docs/wiki/photos/ に置く。開発サーバーだけで動く。送るのは /wiki-photos.html */
const wikiPhotos: Plugin = {
  name: 'wiki-photos',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__wiki-photo', async (request, response) => {
      const id = /^\/([a-z]+)$/.exec(request.url ?? '')?.[1];
      if (request.method !== 'POST' || !id) return void response.writeHead(400).end();
      const parts: Uint8Array[] = [];
      for await (const part of request) parts.push(part);
      await mkdir('docs/wiki/photos', { recursive: true });
      await writeFile(`docs/wiki/photos/${id}.webp`, Buffer.concat(parts));
      response.writeHead(204).end();
    });
  },
};

export default defineConfig({ plugins: [wikiPhotos], server: { watch: { ignored: ['**/docs/**'] } } });
