'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { base, files } from './collection';
import s from './marine.module.css';

export default function Viewer({item}){
  const host=useRef(null),engine=useRef(null);
  const [model,set]=useState(item.models[0][0]);
  const [phase,stage]=useState('loading'), [expanded,expand]=useState(false);
  const [foil,setFoil]=useState('down');
  const raised=foil==='up', moving=foil==='raising'||foil==='lowering';
  function toggleFoil(){
    if(moving || !engine.current)return;
    setFoil(raised?'lowering':'raising');
    engine.current.moveFoil(!raised,()=>setFoil(raised?'down':'up'));
  }
  const [spread,explode]=useState(false), [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    const signal=controller.signal;
    stage('loading'); explode(false); setFoil('down');
    // Download the chosen model while Three.js initializes. Abort both on a switch.
    const asset = fetch(files+model+'.glb?v=exterior2',{signal}).then(response=>{
      if(!response.ok)throw new Error('Model '+response.status);
      return response.arrayBuffer();
    });
    Promise.all([import('./studio'),asset]).then(async ([{mount},bytes])=>{
      if(signal.aborted) return;
      const session=await mount(host.current, files, model, bytes, signal, ()=>stage('error'));
      if(!signal.aborted){engine.current=session;stage('ready')}
    }).catch(e=>{ if(!signal.aborted){console.warn('Model unavailable',e);stage('error')} });
    return ()=>{controller.abort();engine.current=null};
  },[model,attempt]);
  useEffect(()=>{
    if(!expanded)return;
    const prev=document.body.style.overflow;document.body.style.overflow='hidden';
    const close=e=>{if(e.key==='Escape')expand(false)};
    window.addEventListener('keydown',close);
    return ()=>{document.body.style.overflow=prev;window.removeEventListener('keydown',close)};
  },[expanded]);
  const ready=phase==='ready';
  return <div className={s.viewer+' '+(expanded?s.expanded:'')} data-status={phase} data-model={model}>
    <div className={s.toolbar}>
      {item.variants && <div className={s.switcher} aria-label="Master Plus finishes">
        {item.variants.map(([key,label,slug])=>
          <Link key={key} href={base+'/'+slug} aria-current={key===model?'page':undefined} scroll={false}>
            <span className={s[key]}/>{label}
          </Link>)}
      </div>}
      {item.models.length>1 && <div className={s.switcher}>{item.models.map(([key,label])=>
        <button type="button" key={key} aria-pressed={model===key} onClick={()=>{if(model!==key){stage("loading");set(key)}}}>
          {['coral','master'].includes(key) && <span className={s[key]}/>}{label}
        </button>)}</div>}
      <button type="button" className={s.expand} onClick={()=>expand(!expanded)} aria-label={expanded?'Close full view':'Expand model'}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={expanded?'M5 5L19 19M5 19L19 5':'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15'}/></svg>
      </button>
    </div>
    <div className={s.frame}>
      {!ready && <img className={s.poster} fetchPriority="high" src={files+'hero-'+model+'.webp'+(model==='craft'?'?v=control2':'')} alt={item.title}/>}
      <div className={s.viewport} ref={host} style={{opacity:ready?1:0}} aria-label={item.title+' interactive 3D view'} />
      {model==='craft' && ready && (
        <button type="button" className={s.lift} data-state={foil} onClick={toggleFoil}
            aria-busy={moving} aria-disabled={moving} aria-live="polite"
            aria-label={moving?(foil==='raising'?'Raising rear foil':'Lowering rear foil'):raised?'Lower rear foil':'Raise rear foil'}>
          <span className={s.keycap} aria-hidden="true">
            <svg viewBox="0 0 80 80" fill="none" className={s.dial}>
              <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="1.5"/>
              <circle cx="40" cy="40" r="34" stroke="#ffb283" strokeWidth="2.5" pathLength="100" strokeDasharray="100" strokeDashoffset="100"/>
            </svg>
            <svg viewBox="0 0 48 48" fill="none" className={s.foilIcon}>
              <path d="M5 37Q19 31 24 32Q29 31 43 37Q33 36 24 37Q15 36 5 37Z" fill="currentColor"/>
              <path d={raised||foil==='lowering'?'M15 10L24 17L33 10M15 19L24 26L33 19':'M15 17L24 10L33 17M15 26L24 19L33 26'}
                    stroke="currentColor" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span>{moving?(foil==='raising'?'Raising…':'Lowering…'):raised?'Lower foil':'Raise foil'}</span>
        </button>
      )}
    </div>
    <div className={s.controls}>
      {ready?<><span className={s.hint}><svg width="27" height="18" viewBox="0 0 30 18" fill="none" stroke="currentColor" aria-hidden="true"><path d="M14 14C-3 14 -3 4 15 4S32 14 20 14 M10 10L15 14L10 17"/></svg>{spread?'Assembly view':'Drag to rotate'}<span className={s.wheelHint}>· Scroll to zoom</span></span>
      {model!=='craft' && <button type="button" aria-pressed={spread} onClick={()=>{engine.current?.separate(!spread);explode(!spread)}}>{spread?'Reassemble':'Exploded view'}</button>}
      <div className={s.tools}>
        <button type="button" aria-label="Zoom out" onClick={()=>engine.current?.zoom(1.17)}>−</button>
        <button type="button" aria-label="Zoom in" onClick={()=>engine.current?.zoom(1/1.17)}>+</button>
        <button type="button" onClick={()=>{engine.current?.reset();explode(false);setFoil('down')}}>Reset</button>
      </div></>:phase==='loading'?<span className={s.loading} role="status">Loading 3D</span>:<>
        {model==='craft' && <a href="#rear-foil" onClick={()=>expand(false)}>Watch foil lift ↓</a>}
        <button type="button" onClick={()=>retry(n=>n+1)}>3D unavailable · Retry</button>
      </>}
    </div>
  </div>
}
