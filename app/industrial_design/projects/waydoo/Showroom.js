import Link from 'next/link';
import { products, base, files } from './collection';
import s from './marine.module.css';
import Viewer from './Viewer';

const counter = n => String(n+1).padStart(2,'0');

function Diagram({ plate, index }) {
  const tag=String.fromCharCode(65+index);
  return <article className={s.group}>
    <h3><span>{tag}</span>{plate.title}</h3>
    <div className={s.plate}>
      <div className={s.diagram}>
        <img src={files+plate.photo+'.webp'} alt={plate.alt} loading="lazy"/>
        {plate.notes.map(([x,y,label,benefit,side,endpoint],i) => {
          const left=side==='left';
          const end=left? -5:105;
          const bend=left?Math.max(1,x-13):Math.min(99,x+13);
          return <div key={label} className={s.annotation}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={x+','+y+' '+bend+','+endpoint+' '+end+','+endpoint} />
            </svg>
            <span className={s.pin} aria-hidden="true" style={{left:x+'%',top:y+'%'}}>{counter(i)}</span>
            <div className={left?s.leftLabel:s.rightLabel} style={{top:endpoint+'%'}}>
              <strong>{label}</strong><p>{benefit}</p>
            </div>
          </div>
        })}
      </div>
    </div>
    <ol className={s.mobileNotes}>{plate.notes.map(([, ,label,benefit],i)=>
      <li key={label}><span>{counter(i)}</span><div><strong>{label}</strong><p>{benefit}</p></div></li>)}</ol>
  </article>
}

function Details({product}){
  return <section className={s.details} id="details">
    <div className={s.kicker}>Features &amp; benefits</div>
    <h2>{product.feature}</h2>
    {product.plates.map((plate,i)=><Diagram key={plate.photo} plate={plate} index={i}/>)}
    <div className={s.gallery}>
      {product.gallery.map(([photo,title,caption],i)=>
        <figure key={photo}>
          <div className={s.still}>
            <img src={files+photo+'.webp?v=studio2'} alt={product.title+' — '+title} loading="lazy"/>
          </div>
          <figcaption><span>{counter(i)}</span><div><strong>{title}</strong><p>{caption}</p></div></figcaption>
        </figure>)}
    </div>
  </section>
}

export default function Showroom({ index }) {
  const item=products[index], next=products[(index+1)%products.length];
  return <main className={s.page}>
    <header className={s.header}>
      <Link href="/" aria-label="Daniel Design home"><img src="/image/logo/headlogo.png" width="148" height="14" alt="Daniel Design"/></Link>
      <nav><Link href="/industrial_design">Industrial Design</Link><i>/</i><Link href={base}>Waydoo</Link></nav>
    </header>
    <div className={s.hero}>
      <div className={s.text}>
        <div className={s.identity}><Link className={s.brand} href={base}>Waydoo</Link>
          <span>{item.concept?'Design concept':'Mass-produced and sold'}</span></div>
        <h1>{item.family==='Flyer EVO' && item.slug!=='remote'?<span>Flyer EVO<br/></span>:null}{item.title}</h1>
        <p>{item.brief}</p>
        <div className={s.actions}>
          {item.slug==='watercraft' && <a className={s.ride} href={files+'ride/index.html?mode=ride'}>Start ride ↗</a>}
          <a href="#details">Design details <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <div className={s.stage}><Viewer key={item.slug} item={item}/></div>
    </div>
    <nav className={s.collection} aria-label="Waydoo products">
      {products.map((p,i)=><Link href={base+'/'+p.slug} prefetch={false} key={p.slug} aria-current={index===i?'page':undefined}>
        <span className={s.index}>{counter(i)}</span>
        <img src={files+p.models[0][0]+'.webp?v=studio2'} alt=""/>
        <span>{p.title}<small>{p.index}</small></span>
      </Link>)}
    </nav>
    <Details product={item}/>
    <footer className={s.next}>
      <Link href="/industrial_design">← Industrial Design</Link>
      <Link href={base+'/'+next.slug}>Next <strong>{next.title} ↗</strong></Link>
    </footer>
  </main>
}
