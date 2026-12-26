const esbuild=require('esbuild');
esbuild.buildSync({entryPoints:['handler.js'],outfile:'index.mjs',format:'esm',platform:'node',bundle:true,
 target:'node24',minify:true,banner:{js:"import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);"}});
