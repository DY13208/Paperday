const path=require('path')
module.exports=function createDiarizer(root){
 const {OfflineSpeakerDiarization}=require(path.join(root,'sherpa-onnx-node/non-streaming-speaker-diarization.js'))
 const {SpeakerEmbeddingExtractor}=require(path.join(root,'sherpa-onnx-node/speaker-identification.js'))
 const cpu={numThreads:2,provider:'cpu',debug:0}
 const embedding={...cpu,model:path.join(root,'embedding.onnx')}
 const model=new OfflineSpeakerDiarization({
  segmentation:{...cpu,pyannote:{model:path.join(root,'segmentation.onnx')}},
  embedding,clustering:{numClusters:-1,threshold:0.9},minDurationOn:.25,minDurationOff:.35
 })
 const extractor=new SpeakerEmbeddingExtractor(embedding)
 const voices=[]
 return samples=>{
  if(samples.length<16000)return []
  const turns=model.process(samples).sort((a,b)=>a.start-b.start)
  const reps=new Map()
  for(const t of turns){
   const prev=reps.get(t.speaker)
   if(!prev||prev.end-prev.start<t.end-t.start)reps.set(t.speaker,t)
  }
  // Match each cluster to at most one previous voice, within this recording only.
  const matches=[],current=new Map(),assigned=new Map(),used=new Set()
  for(const [id,t] of reps){
   const stream=extractor.createStream()
   stream.acceptWaveform({sampleRate:16000,samples:samples.slice(t.start*16000,Math.min(t.end,t.start+10)*16000)})
   stream.inputFinished()
   if(!extractor.isReady(stream))continue
   const v=extractor.compute(stream,false)
   const norm=Math.hypot(...v)||1
   const unit=Array.from(v,x=>x/norm)
   current.set(id,unit)
   voices.forEach((old,i)=>{
    if(!old)return
    const score=unit.reduce((s,x,k)=>s+x*old[k],0)
    if(score>.45)matches.push({id,i,score})
   })
  }
  for(const {id,i} of matches.sort((a,b)=>b.score-a.score)){
   if(!assigned.has(id)&&!used.has(i)){assigned.set(id,i+1);used.add(i)}
  }
  for(const id of reps.keys())if(!assigned.has(id))assigned.set(id,voices.push(current.get(id)))
  return turns.map(t=>({...t,speaker:assigned.get(t.speaker)}))
 }
}
