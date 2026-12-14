import { createApp, computed, h, ref } from 'vue';

const search = document.querySelector('#docs-search');
const entries = JSON.parse(search.dataset.index);
const menu = document.querySelector('.guide-menu');
const narrow = matchMedia('(max-width: 48rem)');
function syncMenu() {
  menu.open = !narrow.matches;
}
syncMenu();
narrow.addEventListener('change', syncMenu);

createApp({
  setup() {
    const query = ref('');
    const results = computed(() => {
      const terms = query.value.toLowerCase().trim().split(/\s+/);
      return entries.filter(({ label, keywords }) => {
        const text = (label + ' ' + keywords).toLowerCase();
        return terms.every(term => text.includes(term));
      }).slice(0, 10);
    });
    return () => h('div', [
      h('label', { for: 'guide-search', class: 'sr-only' }, 'Find a guide or section'),
      h('input', { id: 'guide-search', type: 'search', placeholder: 'Find a guide or section',
        value: query.value, onInput: event => { query.value = event.target.value; },
        onKeydown: event => { if (event.key === 'Escape') query.value = ''; } }),
      query.value.trim() && h('div', { class: 'results' }, results.value.length
        ? h('ul', results.value.map(entry => h('li', [h('a', {
          href: entry.href, onClick: () => { query.value = ''; }
        }, entry.guide ? entry.label + ' · ' + entry.guide : entry.label)])))
        : h('p', { role: 'status' }, 'No matching guides or sections.'))
    ]);
  }
}).mount(search);

for (const mount of document.querySelectorAll('.copy-snippet')) {
  if (!navigator.clipboard) continue;
  const code = mount.closest('figure').querySelector('code');
  createApp({
    setup() {
      const label = ref('Copy');
      return () => h('button', {
        type: 'button', 'aria-live': 'polite',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(code.textContent);
            label.value = 'Copied';
          } catch {
            label.value = 'Copy failed';
          }
        }
      }, label.value);
    }
  }).mount(mount);
}
