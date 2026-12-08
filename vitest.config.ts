import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

/**
 * Unit tests run in plain Node (no jsdom, no browser): the logic worth testing in
 * this product is server-side — validation, forensics, fusion and the structured
 * model contract. `@/` is mapped to the repo root to match tsconfig paths.
 */
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
    testTimeout: 20_000,
  },
})
