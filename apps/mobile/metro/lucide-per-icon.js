// Babel plugin: `import { Heart } from 'lucide-react'` -> one import per icon file.
// Metro does not tree-shake, so the barrel ships all ~2,000 icons (1.8 MB of the app's reader).
// The icon paths are read from the installed package's own barrel, so aliases follow its version.
// Names the barrel does not list (types, future exports) keep the original import.
const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react';
const ESM_DIR = `${PACKAGE}/dist/esm`;

/** Exported name -> module path inside dist/esm, for every `export { default as X } from './...'` line. */
function parseBarrel(source) {
  const files = new Map();
  for (const [, specifiers, file] of source.matchAll(/export \{([^}]*)\} from '\.\/([^']+)'/g)) {
    for (const [, name] of specifiers.matchAll(/\bdefault as (\w+)/g)) files.set(name, file);
  }
  return files;
}

function readInstalledBarrel() {
  const dir = path.dirname(require.resolve(`${PACKAGE}/package.json`));
  return parseBarrel(fs.readFileSync(path.join(dir, 'dist/esm/lucide-react.mjs'), 'utf8'));
}

module.exports = function lucidePerIcon({ types: t }) {
  let files;
  return {
    name: 'lucide-per-icon',
    visitor: {
      ImportDeclaration(declaration) {
        const { node } = declaration;
        if (node.source.value !== PACKAGE || node.importKind === 'type') return;
        files ??= readInstalledBarrel();
        const kept = [];
        const icons = [];
        for (const specifier of node.specifiers) {
          const file =
            t.isImportSpecifier(specifier) && specifier.importKind !== 'type'
              ? files.get(specifier.imported.name ?? specifier.imported.value)
              : undefined;
          if (!file) {
            kept.push(specifier);
            continue;
          }
          icons.push(
            t.importDeclaration(
              [t.importDefaultSpecifier(t.cloneNode(specifier.local))],
              t.stringLiteral(`${ESM_DIR}/${file}`),
            ),
          );
        }
        if (icons.length === 0) return;
        if (kept.length > 0) icons.push(t.importDeclaration(kept, t.stringLiteral(PACKAGE)));
        declaration.replaceWithMultiple(icons);
      },
    },
  };
};
module.exports.parseBarrel = parseBarrel;
