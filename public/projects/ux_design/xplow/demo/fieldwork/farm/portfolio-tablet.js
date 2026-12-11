import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { createTabletScreen } from '../../tablet.mjs';

export function createPortfolioTablet() {
  const canvas = document.createElement('canvas');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;

  const screen = createTabletScreen(canvas, () => {
    texture.needsUpdate = true;
  }, error => console.error(error));

  return {
    texture,
    draw(data) {
      screen.draw(data);
      texture.needsUpdate = true;
    },
    hit: screen.hit,
  };
}
