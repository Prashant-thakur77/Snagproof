import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['test/**/*.emulator.test.ts'], testTimeout: 60_000 } });
