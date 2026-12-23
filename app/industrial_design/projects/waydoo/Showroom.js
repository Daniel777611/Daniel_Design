import Link from 'next/link';
import { products, base, files } from './collection';
import s from './marine.module.css';
import Viewer from './Viewer';
import SeaRide from './SeaRide';
import FoilMotion from './FoilMotion';
import { WaydooBrand } from '../../../components/ProjectCovers';

const counter = n => String(n+1).padStart(2,'0');

// Reserve the artwork area before lazy loading, including on deep links.
const dimensions = {
  'craft-plan':[2560,1440], 'remote-parts':[1491,1742], 'open-parts':[1775,1640],
  'pro-parts':[1847,1804], 'master-parts':[1733,1798], 'coral-parts':[1734,1798],
  'max-parts':[1846,1564], 'pro-plan':[1339,573], 'max-deck':[1900,802],
  'master-deck':[1900,814], 'coral-deck':[2000,856]
};

function Diagram({ plate, index }) {
  const [width,height]=dimensions[plate.photo];
  const tag=String.fromCharCode(65+index);
  return <article className={s.group}>
    <h3><span>{tag}</span>{plate.title}</h3>
    <div className={s.plate} data-vertical={!!plate.vertical} data-wide={plate.wide}>
      <div className={s.diagram}>
        <img src={files+plate.photo+'.webp'} alt={plate.alt} width={width} height={height} loading="lazy"/>
        {plate.notes.map(([x,y,label,benefit,side],i) => {
          const above=i<2;
          // Reserve the outside columns for text. Both axes share a single
          // anchor, so changing the caption length can never tilt a rule.
          const before=side==='left' ? x>21 : x>78;
          return <div key={label} className={s.annotation} data-side={side}
              data-edge={above?'top':'bottom'} data-before={before}
              style={{'--x':x+'%','--y':y+'%'}}>
            <div className={s.rule} aria-hidden="true"/>
            <div className={s.note}>
              <strong>{label}</strong><p>{benefit}</p>
            </div>
          </div>
        })}
      </div>
      {plate.wide && <dl className={s.mobileNotes}>{plate.notes.map(([,,label,benefit])=>
        <div key={label}><dt>{label}</dt><dd>{benefit}</dd></div>
      )}</dl>}
    </div>
  </article>
}

function Details({product}){
  return <section className={s.details} id="details">
    <div className={s.kicker}>Features &amp; benefits</div>
    <h2>{product.feature}</h2>
    {product.plates.map((plate,i)=><Diagram key={plate.photo} plate={plate} index={i}/>)}
    {product.slug==='watercraft' ? <>
      <FoilMotion />
      {product.gallery.map(([photo,title,caption],i)=>
        <article className={s.group} key={photo}>
          <h3><span>{String.fromCharCode(68+i)}</span>{title}</h3>
          <figure className={s.wideStill}>
            <img src={files+photo+'.webp?v=control3'} alt={product.title+' — '+title} width="2560" height="1440" loading="lazy"/>
            <figcaption><p>{caption}</p></figcaption>
          </figure>
        </article>)}
    </> : <div className={s.gallery}>
      {product.gallery.map(([photo,title,caption],i)=>
        <figure key={photo}>
          <div className={s.still}>
            <img src={files+photo+'.webp?v=studio2'} alt={product.title+' — '+title} loading="lazy"/>
          </div>
          <figcaption><span>{counter(i)}</span><div><strong>{title}</strong><p>{caption}</p></div></figcaption>
        </figure>)}
    </div>}
    {(product.family==='Flyer EVO' && product.slug!=='remote' || product.slug==='watercraft') &&
      <SeaRide key={product.slug} model={product.models[0][0]}
        name={product.slug==='watercraft' ? product.title : 'Flyer EVO '+product.title+' · '+product.index}
        letter={product.slug==='watercraft'?'H':String.fromCharCode(65+product.plates.length)}/>}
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
        <div className={s.identity}><Link className={s.brand} href={base}><WaydooBrand /></Link>
          <span>{item.concept?'Design concept':'Mass-produced and sold'}</span></div>
        <h1>{item.family==='Flyer EVO' && item.slug!=='remote'?<span>Flyer EVO<br/></span>:null}{item.title}</h1>
        <p>{item.brief}</p>
        <div className={s.actions}>
          {item.slug==='watercraft' && <a className={s.ride} href={files+'ride/index.html?mode=ride'}>Start ride ↗</a>}
          {item.family==='Flyer EVO' && item.slug!=='remote' && <a className={s.ride} href="#ride">Try the ride ↓</a>}
          <a href="#details">Design details <span aria-hidden="true">↓</span></a>
          {item.storeUrl && <a className={s.store} href={item.storeUrl} target="_blank" rel="noopener noreferrer">
            View on Waydoo <span aria-hidden="true">↗</span>
          </a>}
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
