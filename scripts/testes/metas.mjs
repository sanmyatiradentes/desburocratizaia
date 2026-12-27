// Rodar: node scripts/testes/metas.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { selarMetas } = createRequire(import.meta.url)('../../api/_lib/metas.js');
const S = ' (sugestão da IA, valide)';
const t = (a, b, dito = '') => assert.equal(selarMetas(a, dito), b);

t('- Meta: reduzir para 5 dias.', '- Meta: reduzir para 5 dias.' + S);
t('Art. 3º A meta é de 10 dias', 'Art. 3º A meta é de 10 dias' + S);             // minuta de portaria
t('Meta: 5 dias (sugestão da IA, valide)', 'Meta: 5 dias (sugestão da IA, valide)'); // não repete
t('Meta: 5 dias', 'Meta: 5 dias', 'minha chefia pediu 5 dias');                     // a meta é da pessoa
t('A metade dos 40 pedidos volta', 'A metade dos 40 pedidos volta');
t('## Metas de 2026', '## Metas de 2026');
t('Nossa meta é atender bem.', 'Nossa meta é atender bem.');
t('A Lei 13.460/2017 fala em metas', 'A Lei 13.460/2017 fala em metas');
t('| Indicador | Meta |\n|---|---|\n| Tempo | 5 dias |\n\nFim 3', `| Indicador | Meta |\n|---|---|\n| Tempo | 5 dias${S} |\n\nFim 3`);
console.log('metas: ok');
