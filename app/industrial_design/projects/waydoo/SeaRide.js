'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {files} from './collection';
import s from './marine.module.css';

export default function SeaRide({model, name, letter}){
  const [active,setActive]=useState(false);
  const [full,setFull]=useState(false);
  const frame=useRef(null);
  const stage=useRef(null);
  const play=useRef(null);
  const craft=model==='craft';
  const address=files+'ride/index.html?mode=ride&embed=1&v=deck1'+(craft?'':'&board='+model);
  const updateVisibility=visible=>frame.current?.contentWindow?.postMessage(
    {type:'waydoo-visibility',visible},window.location.origin);

  const stop=useCallback(async()=>{
    if(document.fullscreenElement===stage.current){
      try{await document.exitFullscreen()}catch{/* The browser may already be exiting. */}
    }
    setFull(false);
    setActive(false);
    requestAnimationFrame(()=>{
      play.current?.scrollIntoView({block:'nearest',behavior:'instant'});
      play.current?.focus({preventScroll:true});
    });
  },[]);

  useEffect(()=>{
    if(!active)return;
    const player=frame.current;
    const observer=new IntersectionObserver(([entry])=>updateVisibility(entry.isIntersecting));
    observer.observe(player);
    const changed=()=>setFull(document.fullscreenElement===stage.current);
    const exit=event=>{
      if(event.origin===window.location.origin && event.source===player.contentWindow &&
          event.data?.type==='waydoo-exit')stop();
    };
    window.addEventListener('message',exit);
    document.addEventListener('fullscreenchange',changed);
    return ()=>{
      window.removeEventListener('message',exit);
      observer.disconnect();
      document.removeEventListener('fullscreenchange',changed);
    };
  },[active,stop]);

  useEffect(()=>{
    if(!full||document.fullscreenElement)return;
    const before=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const close=e=>{if(e.key==='Escape')setFull(false)};
    window.addEventListener('keydown',close);
    return ()=>{
      document.body.style.overflow=before;
      window.removeEventListener('keydown',close);
    };
  },[full]);

  async function toggle(){
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(full)setFull(false);
    else {
      try{await stage.current.requestFullscreen()}
      catch{setFull(true)}
    }
    frame.current?.focus({preventScroll:true});
  }

  return <article className={s.group} id="ride">
    <h3><span>{letter}</span>On the water</h3>
    <figure className={s.wideStill}>
      <img src={files+'sea-'+model+'.webp'} alt={name+' riding above the ocean on submerged hydrofoils'} width="2560" height="1440" loading="lazy"/>
    </figure>
    <div className={s.seaPlayer} ref={stage} data-full={full}>
      <div className={s.seaBar}>
        <div>
          <strong>{name}</strong>
          <p>Use WASD, the arrow keys or the on-screen controls. Drag to look around.</p>
        </div>
        {active ? <button onClick={toggle}>{full?'Exit full screen':'Full screen'}</button> : <button className={s.playRide} ref={play} onClick={()=>setActive(true)}>
          <svg width="13" height="14" viewBox="0 0 13 14" aria-hidden="true"><path fill="currentColor" d="M1 0L13 7 1 14Z"/></svg>
          Start ride
        </button>}
      </div>
      {active && <iframe ref={frame} title={'Ride '+name} src={address} allowFullScreen onLoad={()=>{
        const el=frame.current;
        if(!el)return;
        const box=el.getBoundingClientRect();
        const visible=box.top<innerHeight && box.bottom>0;
        updateVisibility(visible);
        if(visible){
          el.scrollIntoView({block:'nearest',behavior:'instant'});
          el.focus({preventScroll:true});
        }
      }}/>}
    </div>
  </article>
}
