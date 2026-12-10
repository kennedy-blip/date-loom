// Capacitor 6 expects tar's historical default export. Use current patched tar
// without modifying node_modules or downgrading archive-extraction security.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const cliRequire=createRequire(require.resolve('@capacitor/cli/dist/index.js'));
const tar=cliRequire('tar');
if(!tar.default)tar.default=tar;
await require('@capacitor/cli/dist/index.js').run();
