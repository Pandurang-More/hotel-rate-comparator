import type { BundleOptions } from '@temporalio/worker';

// Temporal's default loader (swc) is a native binary and some Windows PCs refuse to load it
export const useTypeScriptLoader: BundleOptions['webpackConfigHook'] = (config) => ({
  ...config,
  module: {
    ...config.module,
    rules: [{ test: /\.ts$/, exclude: /node_modules/, use: require.resolve('./tsLoader.cjs') }],
  },
});
