import { defineConfig, type Plugin } from 'vite';

const xrBlocksRemoteHandProfiles =
  'https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/';

function useBundledXrHandProfiles(): Plugin {
  return {
    name: 'escape-world-bundled-xr-hand-profiles',
    enforce: 'pre',
    transform(source, id) {
      const file = id.replaceAll('\\', '/').split('?')[0];
      if (!file?.endsWith('/node_modules/xrblocks/build/internal/Simulator.js')) return null;
      if (!source.includes(xrBlocksRemoteHandProfiles)) {
        this.error('XRBlocks hand-profile URL changed; review the offline asset mapping.');
      }
      return source.replaceAll(xrBlocksRemoteHandProfiles, './assets/generic-hand/');
    },
  };
}

export default defineConfig({
  plugins: [useBundledXrHandProfiles()],
  // Prebundling bypasses the transform that redirects XR hand meshes to local assets.
  optimizeDeps: { exclude: ['xrblocks'] },
  base: './',
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' }
});
