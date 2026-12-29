const fs=require('fs')
async function build(){
 require('esbuild').buildSync({entryPoints:['composer/rich.js'],bundle:true,minify:true,format:'iife',globalName:'RichNote',outfile:'app/rich.js'})
 const licenses=['prosemirror-model','prosemirror-state','prosemirror-transform','prosemirror-view','prosemirror-commands','prosemirror-history','prosemirror-keymap','orderedmap','rope-sequence','w3c-keyname','react','react-dom','scheduler','framer-motion','motion-dom','motion-utils','tailwindcss','tslib'].map(name=>{
  const dir='node_modules/'+name+'/'
  return name+'\n'+fs.readFileSync(dir+fs.readdirSync(dir).find(f=>/^LICENSE/.test(f)),'utf8')
 }).join('\n\n')
 fs.writeFileSync('app/compose-licenses.txt',licenses)
 const sheet=await require('postcss')([require('tailwindcss')({
  content:['./composer/*.tsx'],important:'#composer',darkMode:'class',corePlugins:{preflight:false}
 })]).process('@tailwind base;@tailwind utilities;',{from:undefined})
 const css=sheet.css+'\n'+fs.readFileSync('composer/overrides.css','utf8')
 require('esbuild').buildSync({entryPoints:['composer/entry.tsx'],bundle:true,minify:true,format:'iife',globalName:'PaperCompose',outfile:'app/compose.js',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'},banner:{js:'{const css=document.createElement("style");css.textContent='+JSON.stringify(css)+';document.head.append(css)}'}})
}
build().catch(e=>{console.error(e);process.exit(1)})
