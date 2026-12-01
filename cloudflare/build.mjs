// Explicit public allowlist. Never copy Python, challenge data, databases or env files.
import {cp, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root = new URL('./', import.meta.url);
const output = new URL('./dist/', root);
await mkdir(output, {recursive:true});
await cp(fileURLToPath(new URL('../static/', root)), fileURLToPath(new URL('static/', output)), {recursive:true});
await cp(fileURLToPath(new URL('_worker.js', root)), fileURLToPath(new URL('_worker.js', output)));
console.log('Pages build ready: public assets and fixed-origin proxy.');
