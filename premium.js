function theme() {
  const d = document.documentElement;
  const t = d.dataset.theme === 'dark' ? 'light' : 'dark';
  d.dataset.theme = t;
  localStorage.setItem('qm-theme', t);
}
document.documentElement.dataset.theme = localStorage.getItem('qm-theme') || 'light';

const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')));
document.querySelectorAll('.reveal').forEach(e => io.observe(e));
