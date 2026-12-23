'use strict';
// Um único processo do node:test compartilha os hooks de tela.js entre os arquivos.
const { readdirSync } = require('node:fs');
for (const arquivo of readdirSync(__dirname).sort()) {
  if (arquivo.endsWith('.test.js')) require('./' + arquivo);
}
