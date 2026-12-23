import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
const bundle=await build({entryPoints:['src/main.js'],bundle:true,minify:true,legalComments:'inline',format:'iife',target:['safari16','chrome108'],write:false});
const styles=await readFile('src/style.css','utf8');
const html=(await readFile('src/shell.html','utf8'))
  .replace('/* STYLE */',()=>styles)
  .replace('/* GAME */',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script'));
await writeFile('index.html',html);
