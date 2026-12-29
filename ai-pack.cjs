const fs=require('fs'),path=require('path')
const root='build/ai/node_modules/'
const model='build/sherpa-onnx-paraformer-zh-small-2024-03-09/'
require('esbuild').buildSync({stdin:{contents:"export {Input,BlobSource,AudioBufferSink,WEBM,MP4,WAVE} from 'mediabunny'",resolveDir:path.resolve('build/ai')},bundle:true,minify:true,format:'iife',globalName:'MeetingMedia',outfile:'build/ai/media.js'})
module.exports=(target,add)=>{
 for(const name of ['model.int8.onnx','tokens.txt'])add(model+name,name)
 for(const name of ['sherpa-onnx-node','sherpa-onnx-'+target]){
  for(const file of fs.readdirSync(root+name))add(root+name+'/'+file,name+'/'+file)
 }
 add('build/sherpa-onnx-pyannote-segmentation-3-0/model.onnx','segmentation.onnx')
 add('build/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx','embedding.onnx')
 add('build/ai/media.js','media.js')
 add(root+'mediabunny/LICENSE','mediabunny-LICENSE')
 for(const file of fs.readdirSync('ai-deps').filter(f=>f.endsWith('.txt')))add('ai-deps/'+file,file)
}

