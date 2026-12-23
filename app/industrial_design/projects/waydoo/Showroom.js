import Link from 'next/link';
import { products, base, files } from './collection';
import s from './marine.module.css';
import Viewer from './Viewer';

const counter = n => String(n+1).padStart(2,'0');

function Diagram({ product }) {
  return <section className={s.details} id="details">
    <div className={s.kicker}>Design details</div>
    <h2>{product.feature}</h2>
    <div className={s.plate} style={{'--ratio':product.ratio}}>
      <div className={s.diagram}>
        <img src={files+product.photo+'.webp'} alt={product.alt} loading="lazy"/>
        {product.notes.map(([x,y,label],i) => {
          const left=x<50;
          const end=left? -6:106;
          const rows=product.notes.filter(n=>(n[0]<50)===left);
          const slot=rows.indexOf(product.notes[i]);
          const endpoint=rows.length===1?Math.min(70,Math.max(30,y)):20+60*slot/(rows.length-1);
          return <div key={label} className={s.annotation}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={x+','+y+' '+(left?x-12:x+12)+','+endpoint+' '+end+','+endpoint} />
            </svg>
            <span className={s.pin} style={{left:x+'%',top:y+'%'}}>{counter(i)}</span>
            <div className={left?s.leftLabel:s.rightLabel} style={{top:endpoint+'%'}}>
              <strong>{label}</strong><p>{product.notes[i][3]}</p>
            </div>
          </div>
        })}
      </div>
    </div>
    <ol className={s.mobileNotes}>{product.notes.map(([, ,label,caption],i)=>
      <li key={label}><span>{counter(i)}</span><div><strong>{label}</strong><p>{caption}</p></div></li>)}</ol>
    {product.second && <figure className={s.second}>
      <img src={files+product.second+'.webp'} alt={product.secondAlt} loading="lazy"/>
      <figcaption>{product.caption}</figcaption>
    </figure>}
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
        <Link className={s.brand} href={base}>Waydoo</Link>
        <h1>{item.family==='Flyer EVO' && item.slug!=='remote'?<span>Flyer EVO<br/></span>:null}{item.title}</h1>
        <p>{item.brief}</p>
        <div className={s.actions}>
          {item.slug==='watercraft' && <a className={s.ride} href={files+'ride/index.html?mode=ride'}>Start ride ↗</a>}
          <a href="#details">Design details <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <Viewer key={item.slug} item={item}/>
    </div>
    <nav className={s.collection} aria-label="Waydoo products">
      {products.map((p,i)=><Link href={base+'/'+p.slug} prefetch={false} key={p.slug} aria-current={index===i?'page':undefined}>
        <span className={s.index}>{counter(i)}</span>
        <img src={files+p.models[0][0]+'.webp'} alt=""/>
        <span>{p.title}<small>{p.index}</small></span>
      </Link>)}
    </nav>
    <Diagram product={item}/>
    <footer className={s.next}>
      <Link href="/industrial_design">← Industrial Design</Link>
      <Link href={base+'/'+next.slug}>Next <strong>{next.title} ↗</strong></Link>
    </footer>
  </main>
}
