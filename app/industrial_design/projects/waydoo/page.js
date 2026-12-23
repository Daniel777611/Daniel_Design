import { products } from './collection';
import Showroom from './Showroom';

export const metadata = {
  title: 'Waydoo — Marine industrial design | Daniel Design',
  description: 'Explore the Waydoo Flyer EVO eFoil family, remote, electric outboard and hydrofoil watercraft in 3D.',
};
export default function Waydoo() {
  return <Showroom index={products.findIndex(item => item.slug === 'master-plus')} />;
}
