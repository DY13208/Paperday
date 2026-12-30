const {execFileSync}=require('node:child_process'),path=require('node:path')
const {version}=require('../app/package.json')
const arch=process.argv[2]
if(!['arm64','x64'].includes(arch))throw Error('Expected arm64 or x64')
const dir=path.resolve('dist')
execFileSync('docker',['run','--rm','--network','none','-v',dir+':/in:ro','-v',dir+':/out','-v',path.resolve('build/dmgtools')+':/tools:ro','-v',path.resolve('packaging')+':/src:ro','paperday-mac:1','bash','/src/macos.sh',arch,version],{stdio:'inherit'})
