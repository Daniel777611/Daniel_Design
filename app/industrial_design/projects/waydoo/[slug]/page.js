import { notFound } from 'next/navigation';
import Showroom from '../Showroom';
import { products } from '../collection';

export const dynamicParams = false;
export function generateStaticParams() {
  return products.map(({slug}) => ({slug}));
}
export async function generateMetadata({params}) {
  const {slug}=await params;
  const product=products.find(p=>p.slug===slug);
  if (!product) return {};
  return { title: 'Waydoo '+product.title+' | Daniel Design', description: product.brief };
}
export default async function Product({params}) {
  const {slug}=await params;
  const index=products.findIndex(p=>p.slug===slug);
  if(index<0) notFound();
  return <Showroom index={index} />;
}
