import { rmSync } from 'node:fs';
for (const directory of ['.next', 'dist']) rmSync(new URL(`../${directory}`, import.meta.url), { recursive: true, force: true });
