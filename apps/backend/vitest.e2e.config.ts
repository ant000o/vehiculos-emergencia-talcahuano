import { defineConfig } from 'vitest/config';
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const backendDir = __dirname;
const tsconfig = JSON.parse(
  fs.readFileSync(path.join(backendDir, 'tsconfig.json'), 'utf8'),
);

export default defineConfig({
  root: backendDir,
  plugins: [
    {
      name: 'nest-tsc-decorators-unit',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('.ts') || id.includes('node_modules')) return null;
        const out = ts.transpileModule(code, {
          compilerOptions: {
            ...tsconfig.compilerOptions,
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            sourceMap: true,
            inlineSources: true,
          },
          fileName: id,
        });
        return { code: out.outputText, map: out.sourceMapText };
      },
    },
  ],
  test: {
    globals: true,
    environment: 'node',
    reporters: ['basic'],
    include: [
      'src/qa-rbac-vehiculo.spec.ts',
      'src/qa-servicios-guard.spec.ts',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/auth/services/rbac.service.ts',
        'src/auth/guards/roles.guard.ts',
        'src/vehiculo/vehiculo.service.ts',
      ],
    },
  },
});