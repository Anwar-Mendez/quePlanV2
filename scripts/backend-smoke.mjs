import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Deno no está instalado en el runner web; al menos se valida la sintaxis TS de las
// Edge Functions antes de desplegarlas. Las pruebas de contrato HTTP viven en hybrid-smoke.
const files = [
  'supabase/functions/buscar-lugares-hibrido/index.ts',
  'supabase/functions/generar-embedding-lugar/index.ts',
];

for (const file of files) {
  const source = await readFile(file, 'utf8');
  const { diagnostics = [] } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    fileName: file,
    reportDiagnostics: true,
  });
  const errors = diagnostics.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  assert.deepEqual(
    errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')),
    [],
    `${file} contiene errores de sintaxis`,
  );
}

console.log('Edge Functions: sintaxis TypeScript válida.');
