const ts = require('typescript');

module.exports = function tsLoader(source) {
  return ts.transpileModule(source, {
    fileName: this.resourcePath,
    compilerOptions: {
      target: ts.ScriptTarget.ES2017,
      module: ts.ModuleKind.ESNext,
      inlineSourceMap: true,
    },
  }).outputText;
};
