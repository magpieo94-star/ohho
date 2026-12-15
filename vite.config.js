import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // relative asset URLs, so the same build works at the domain root and
  // inside a preview frame
  base: './',
  plugins: [react()]
});
