const loading = document.getElementById('loading');
if (window.parent !== window) document.getElementById('tablet-button').hidden = true;

try {
  const { init } = await import('./fieldwork3d.js');
  await init({ setActive() {} }, { initialView: 'farm' });
} catch (error) {
  window.fieldworkUnavailable = true;
  loading.hidden = false;
  loading.querySelector('span').textContent = 'Fieldwork could not load the original 3D scene. WebGL is required.';
  console.error('Unable to start Fieldwork', error);
}
