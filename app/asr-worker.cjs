const path=require('path')
const {OfflineRecognizer}=require('./ai/sherpa-onnx-node/non-streaming-asr.js')
const recognizer=new OfflineRecognizer({
 featConfig:{sampleRate:16000,featureDim:80},
 modelConfig:{paraformer:{model:path.join(__dirname,'ai/model.int8.onnx')},
 tokens:path.join(__dirname,'ai/tokens.txt'),numThreads:3,provider:'cpu',debug:0}
})
let diarize
process.parentPort.on('message',({data})=>{
 const samples=new Float32Array(data.samples)
 if(data.diarize){
  try{
   diarize??=require('./speakers.cjs')(path.join(__dirname,'ai'))
   process.parentPort.postMessage({turns:diarize(samples)})
  }catch{process.parentPort.postMessage({error:'无法区分发言人'})}
  return
 }
 const stream=recognizer.createStream()
 stream.acceptWaveform({sampleRate:16000,samples})
 recognizer.decode(stream)
 process.parentPort.postMessage({text:recognizer.getResult(stream).text})
})
