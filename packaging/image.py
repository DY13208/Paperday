from pathlib import Path
from subprocess import run,check_output,DEVNULL
import os,sys,stat,plistlib
sys.path[:0]=['/tools/ds.zip','/tools/alias.zip']
from ds_store import DSStore
root=Path('volume')
app=root/'Paperday.app'
version=sys.argv[1]
info=plistlib.loads((app/'Contents/Info.plist').read_bytes())
assert info['CFBundleShortVersionString']==version
assert os.access(app/'Contents/MacOS'/info['CFBundleExecutable'],os.X_OK)
(root/'Applications').symlink_to('/Applications')
with DSStore.open(str(root/'.DS_Store'),'w+') as store:
    store['.']['bwsp']={'ShowToolbar':False,'ShowStatusBar':False,'ShowSidebar':False,'ShowPathbar':False,'ShowTabView':False,'WindowBounds':'{{160, 140}, {540, 300}}'}
    store['.']['icvp']={'viewOptionsVersion':1,'backgroundType':0,'iconSize':108.0,'textSize':14.0,'arrangeBy':'none','showIconPreview':True,'labelOnBottom':True,'gridSpacing':110.0,'showItemInfo':False}
    store['.']['vstl']=('type',b'icnv')
    store['Paperday.app']['Iloc']=(135,142)
    store['Applications']['Iloc']=(405,142)
image='disk.hfs'
paths=sorted(root.rglob('*'))
size=sum(p.lstat().st_size for p in paths)
with open(image,'wb') as disk:disk.truncate((size//1048576+96)*1048576)
run(['mkfs.hfsplus','-v','Paperday',image],check=True)
def hf(*args):
    run(['hfsplus',image,*args],check=True,stdout=DEVNULL)
for p in paths:
    name='/'+p.relative_to(root).as_posix()
    if p.is_symlink():
        hf('symlink',name,os.readlink(p))
        continue
    if p.is_dir():hf('mkdir',name)
    else:hf('add',str(p),name)
    hf('chmod','755' if p.is_dir() or p.stat().st_mode&stat.S_IXUSR else '644',name)
for p in paths:
    if p.is_symlink() or not p.is_file():continue
    name='/'+p.relative_to(root).as_posix()
    if check_output(['hfsplus',image,'cat',name])!=p.read_bytes():raise RuntimeError('file mismatch '+name)
print('verified',len(paths),'entries',flush=True)

