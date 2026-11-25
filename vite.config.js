import { defineConfig } from 'vite';
// Always the same port: saved games live in the browser under this exact address,
// so a different port would look like an empty save.
export default defineConfig({ base: './', server: { port: 5190, strictPort: true } });
