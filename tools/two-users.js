// Two app copies on two origins (localhost / 127.0.0.1) so each has its own sign-in and storage.
const port = location.port ? ':' + location.port : '';
const frames = { a: `http://localhost${port}/`, b: `http://127.0.0.1${port}/` };
const load = () => { for (const [id, url] of Object.entries(frames)) document.getElementById(id).src = url + '?t=' + Date.now(); };
document.getElementById('reload').addEventListener('click', load);
load();
