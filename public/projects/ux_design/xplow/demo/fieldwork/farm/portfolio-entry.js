const loading = document.getElementById('loading');
if (window.parent !== window) {
  document.getElementById('tablet-button').hidden = true;
  const frame = window.frameElement;
  if (frame) window.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY || frame.ownerDocument.fullscreenElement || frame.closest('[data-expanded="true"]')) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.parent.innerHeight : 1;
    event.preventDefault();
    window.parent.scrollBy({top:event.deltaY*unit,behavior:'instant'});
  }, {passive:false});
}

try {
  const { init } = await import('./fieldwork3d.js');
  await init({ setActive() {} }, { initialView: 'farm' });
} catch (error) {
  window.fieldworkUnavailable = true;
  loading.hidden = false;
  loading.querySelector('span').textContent = 'Fieldwork could not load the original 3D scene. WebGL is required.';
  console.error('Unable to start Fieldwork', error);
}
