import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.claude/**', 'out/**', 'dist/**', 'release/**', 'node_modules/**', '.venv/**', 'coverage/**', 'tools/out/**', 'dist-tauri/**', 'src-tauri/**', 'site/dist/**', 'brag-output/**', 'site/node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs,js}'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
