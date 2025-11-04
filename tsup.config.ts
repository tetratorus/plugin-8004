import { defineConfig } from 'tsup';

export default defineConfig({
    entry: ['src/index.ts'],
    outDir: 'dist',
    tsconfig: './tsconfig.build.json',
    sourcemap: true,
    clean: true,
    strict: true,
    format: ['esm'],
    dts: true,
    external: [
        'dotenv',
        'fs',
        'path',
        'http',
        'https',
        'stream',
        'buffer',
        '@elizaos/core',
        'zod',
        'ethers',
    ],
});

