(async()=>{
  'use strict'
  const token=location.hash.slice(1).split('/')[0]
  const msg=document.querySelector('p'), title=document.querySelector('h1'), retry=document.querySelector('button')
  if(!token)return
  const invalid='This link does not open the preview. Check that you have the full, current link.'
  function stop(message,again=false){
    title.textContent='Private preview'
    msg.textContent=message
    retry.hidden=!again
    retry.onclick=()=>location.reload()
  }
  if(!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(token))return stop(invalid)
  if(!window.crypto?.subtle||!window.DecompressionStream)return stop('Open this link in a current version of Safari or Chrome over HTTPS.')
  title.textContent='Opening preview'
  msg.textContent='Loading the protected project…'
  try{
    const result=await fetch('./a.bin',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-cache'})
    if(!result.ok)throw Error()
    const sealed=new Uint8Array(await result.arrayBuffer())
    const raw=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'='),s=>s.charCodeAt(0))
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
    raw.fill(0)
    let compressed
    try{
      compressed=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:new TextEncoder().encode('preview-v1/a.bin')},key,sealed.subarray(12))
    }catch{return stop(invalid)}
    msg.textContent='Preparing your design tools…'
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
    const decode=data=>new TextDecoder().decode(data)
    let cursor=4+new DataView(bytes.buffer).getUint32(0)
    const entries=JSON.parse(decode(bytes.subarray(4,cursor)))
    const urls=new Map()
    let entry,styles
    for(const [path,type,size] of entries){
      const part=bytes.subarray(cursor,cursor+size)
      cursor+=size
      if(type==='entry')entry=decode(part)
      else if(type==='styles')styles=decode(part)
      else urls.set(path,URL.createObjectURL(new Blob([part],{type})))
    }
    if(cursor!==bytes.length||!entry||!styles)throw Error()
    const mapPaths=text=>text.replace(/\/[A-Za-z0-9_./-]+\.(?:woff2|ttf|webp|png|gif|svg|mjs|ply)\b/g,path=>urls.get(path)||path)
    window.studioAsset=path=>urls.get(path)||path
    window.studioRoute=()=>location.hash.startsWith('#'+token+'/')?'#'+location.hash.slice(token.length+2):''
    window.studioLink=target=>{
      const url=new URL(target,location.href)
      if(url.origin!==location.origin||url.pathname!==location.pathname)throw Error('Expected local route')
      return url.pathname+url.search+'#'+token+(url.hash?'/'+url.hash.slice(1):'')
    }
    window.studioMove=target=>location.assign(window.studioLink(target))
    document.addEventListener('click',event=>{
      const link=event.target.closest('a[href]')
      if(!link||event.defaultPrevented||link.hasAttribute('download'))return
      const href=link.getAttribute('href')
      if(href.startsWith('?tour=')||href===location.pathname||href.startsWith(location.pathname+'#')){
        event.preventDefault()
        window.studioMove(href)
      }
    })
    window.addEventListener('hashchange',()=>{if(location.hash.split('/')[0]!=='#'+token)location.reload()})
    const style=document.createElement('style')
    style.textContent=mapPaths(styles)
    const root=document.createElement('div')
    root.id='root'
    const js=URL.createObjectURL(new Blob([mapPaths(entry)],{type:'text/javascript'}))
    document.querySelector('#opening').replaceWith(style)
    document.body.replaceChildren(root)
    document.title='Muse Studio · Muse Architects'
    document.querySelector('link[rel=icon]').href=urls.get('/brand/logo.png')
    try{await import(js)}catch(e){
      root.textContent='Could not start the preview. Reopen your original link in a current browser.'
      throw e
    }
  }catch{stop('Could not load this preview. Check your connection and try again.',true)}
})()
