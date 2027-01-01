import { defineConfig } from 'vite';

export default defineConfig({
    base: '/', // /Solar-System-Simulation/
    build: {
        chunkSizeWarningLimit: 900,
        rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/](three|postprocessing)/ }] } } },
    },
});
