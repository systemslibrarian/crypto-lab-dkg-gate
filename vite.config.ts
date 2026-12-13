/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide'
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit'

export default defineConfig({
  base: '/crypto-lab-dkg-gate/',
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: { input: { index: 'index.html' } },
  },
  plugins: [
    pyodideAssets(),
    pythonKit({
      fileName: 'dkg-gate-python-kit.zip',
      prefix: 'dkg-gate-python-kit',
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
})
