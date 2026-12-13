import { createApp, computed, h, ref } from 'vue';

const entries = [...document.querySelectorAll('.guides a, article h2')].map(element => ({
  title: element.textContent.trim(),
  href: element.href ?? '#' + element.id
}));
createApp({
  setup() {
    const query = ref('');
    const results = computed(() => entries.filter(entry =>
      entry.title.toLowerCase().includes(query.value.trim().toLowerCase())));
    return () => h('div', [
      h('label', { for: 'guide-search', class: 'sr-only' }, 'Find a guide or section'),
      h('input', { id: 'guide-search', type: 'search', placeholder: 'Find a guide or section',
        value: query.value, onInput: event => { query.value = event.target.value; },
        onKeydown: event => { if (event.key === 'Escape') query.value = ''; } }),
      query.value.trim() && h('div', { class: 'results' }, results.value.length
        ? h('ul', results.value.map(entry => h('li', [h('a', {
          href: entry.href, onClick: () => { query.value = ''; }
        }, entry.title)])))
        : h('p', { role: 'status' }, 'No matching guides or sections.'))
    ]);
  }
}).mount('#docs-search');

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
