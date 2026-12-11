// Preview keeps its release version across builds. Refresh the worker by build.
export async function refreshPreviewWorker() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return false;
  if (!registration.installing && !registration.waiting) await registration.update();
  const worker = registration.installing || registration.waiting;
  if (!worker) return false;

  await new Promise((resolve, reject) => {
    const finish = error => {
      clearTimeout(timeout);
      worker.removeEventListener('statechange', advance);
      if (error) reject(error); else resolve();
    };
    const advance = () => {
      if (worker.state === 'installed') worker.postMessage('skip-waiting');
      if (worker.state === 'activated') finish();
      if (worker.state === 'redundant') finish(new Error('The preview build could not be activated.'));
    };
    const timeout = setTimeout(() => finish(new Error('The preview refresh timed out.')), 20000);
    worker.addEventListener('statechange', advance);
    advance();
  });
  return true;
}
