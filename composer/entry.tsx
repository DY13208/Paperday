import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {Compose} from './Compose'

// Enable these only after a directory and command handlers have been configured.
const integrations = {mentions: [], commands: []}

function TaskComposer({config}) {
  const [text, setText] = React.useState(config.text)
  const [open, setOpen] = React.useState(config.editing)
  const [group, setGroup] = React.useState(config.group)
  const [{day,alarm,label},setPreview]=React.useState(config.preview)
  const refresh=()=>setPreview(config.preview())
  const container = React.useRef<HTMLDivElement>(null)
  const ta = () => container.current?.querySelector('textarea')
  React.useLayoutEffect(() => {
    if (config.editing) ta()?.select()
  }, [])
  React.useLayoutEffect(() => {
    const field = ta()
    if (!field) return
    if (!open) {field.scrollTop=0;field.scrollLeft=0}
    else if (field.selectionStart===text.length) field.scrollTop=field.scrollHeight
  }, [open])
  React.useEffect(() => {
    function outside(e) {
      if (!container.current?.contains(e.target) && !e.target.closest('#menu,.calendar-modal,.mode-tabs,.record-shortcut,#record-status,#studio')) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [])
  function selectGroup(e) {
    config.selectGroup(e.currentTarget, group, next => {
      setGroup(next)
      ta()?.focus()
    })
  }
  return <div ref={container} className={open?'expanded':'compact'}
    onFocus={()=>setOpen(true)}
    onClick={e=>{if (!open) {setOpen(true);ta()?.focus()}}}
    onKeyDown={e=>{
      if(e.key==='Escape' && !config.editing && !e.nativeEvent.isComposing && document.querySelector('#menu').hidden){
        e.stopPropagation();setOpen(false);ta()?.blur()
      }
    }}>
    <Compose {...integrations} value={text}
      placeholder={config.editing?'修改待办…':'添加待办…'}
      aria-label="待办内容" maxLength={500}
      submitLabel={config.editing?'保存修改':'添加待办'}
      onChange={v=>{setText(v);config.onChange(v);refresh()}}
      preview={label&&<div className="intent"><span>{label}</span><button type="button" onClick={()=>{config.ignore();refresh();ta()?.focus()}}>保留原文</button></div>}
      onSubmit={v=>config.submit(v.trim())}
      toolbar={<div className="task-controls">{config.editing &&
        <button type="button" className="cancel" title="取消编辑" aria-label="取消编辑" onClick={config.cancel}>取消编辑</button>}
        <button type="button" className={"compose-category category-tone tone-"+config.tones[group]} aria-controls="menu" aria-expanded="false" onClick={selectGroup} aria-label={'分类：'+config.groups[group]}>
          <span aria-hidden="true" dangerouslySetInnerHTML={{__html:config.categoryIcons[group]}}/><span className="category-label">{config.groups[group]}</span>
        </button>
        <button type="button" className="task-schedule" aria-label="选择待办日期" title={day||'选择待办日期'} onClick={()=>config.pickDay(refresh)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/></svg>
          {day && <span>{day.slice(day.startsWith(String(new Date().getFullYear()))?5:2).replaceAll('-','/')}</span>}
        </button>
        <button type="button" className={'task-alarm'+(alarm?' enabled':'')} title={alarm||'提醒与重复'} aria-label="提醒与重复" onClick={()=>config.pickAlarm(refresh)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
        </button>
      </div>}
    />
  </div>
}
export function mount(node, config) {
  const root = createRoot(node)
  flushSync(()=>root.render(<TaskComposer config={config}/>))
  return ()=>root.unmount()
}


