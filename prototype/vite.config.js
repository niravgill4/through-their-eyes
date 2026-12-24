import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained index.html, so it runs from disk with no server and no network.
export default defineConfig({ base: './', plugins: [viteSingleFile()], server: { fs: { allow: ['..'] } }, build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
