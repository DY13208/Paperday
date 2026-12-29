const fs=require('fs'),crypto=require('crypto'),{execFileSync:exec}=require('child_process')
const name='sherpa-onnx-paraformer-zh-small-2024-03-09'
fs.mkdirSync('build/ai',{recursive:true})
for(const f of ['package.json','package-lock.json'])fs.copyFileSync('ai-deps/'+f,'build/ai/'+f)
exec('npm ci --prefix build/ai --ignore-scripts --force --no-audit --no-fund',{shell:true,stdio:'inherit'})
const file='build/para.tar.bz2'
if(!fs.existsSync(file))exec('curl',['-fL','--retry','3','https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'+name+'.tar.bz2','-o',file],{stdio:'inherit'})
if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!=='da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450')throw Error('Unexpected Paraformer archive')
exec('tar',['-xjf',file,'-C','build'])

for(const [group,asset,hash] of [
 ['speaker-segmentation-models','sherpa-onnx-pyannote-segmentation-3-0.tar.bz2','24615ee884c897d9d2ba09bb4d30da6bb1b15e685065962db5b02e76e4996488'],
 ['speaker-recongition-models','3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx','f1ee61be04000b50392a63442e5dd9feaea7e81dddd494d3647cf1c3d88a1498']
]){
 const target='build/'+asset
 if(!fs.existsSync(target))exec('curl',['-fL','--retry','3','https://github.com/k2-fsa/sherpa-onnx/releases/download/'+group+'/'+asset,'-o',target],{stdio:'inherit'})
 if(crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')!==hash)throw Error('Unexpected '+asset)
 if(asset.endsWith('.bz2'))exec('tar',['-xjf',target,'-C','build'])
}
