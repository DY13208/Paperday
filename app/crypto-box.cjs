const {randomBytes,scrypt,createCipheriv,createDecipheriv}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
function seal(key,label,data){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 cipher.setAAD(Buffer.from(label))
 const bytes=Buffer.concat([cipher.update(data),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),bytes])
}
function open(key,label,data){
 const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
 decipher.setAAD(Buffer.from(label))
 decipher.setAuthTag(data.subarray(12,28))
 return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()])
}
async function wrapping(password,salt){
 return derive(password,Buffer.from(salt,'base64'),32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
}
module.exports={seal,open,wrapping}
