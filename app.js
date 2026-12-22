// 1. Register the Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Load saved containers from localStorage
let containers = JSON.parse(localStorage.getItem('containers') || '[]');

const input = document.getElementById('containerInput');
const addBtn = document.getElementById('addBtn');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const list = document.getElementById('containerList');

// 3. Save helper
function save() {
  localStorage.setItem('containers', JSON.stringify(containers));
}

// 4. Filter, sort, and render the card list
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const sortMode = sortSelect.value;

  // Filter by search text
  let visible = containers.filter((c) =>
    c.name.toLowerCase().includes(query)
  );

  // Sort the filtered copy
  visible.sort((a, b) => {
    if (sortMode === 'alpha') {
      return a.name.localeCompare(b.name);
    }
    const timeA = a.createdAt || 0;
    const timeB = b.createdAt || 0;
    return sortMode === 'newest' ? timeB - timeA : timeA - timeB;
  });

  list.innerHTML = '';

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = containers.length === 0
      ? 'No containers yet. Add one above!'
      : 'No containers match your search.';
    list.appendChild(empty);
    return;
  }

  visible.forEach((container) => {
    const card = document.createElement('div');
    card.className = 'card';

    const info = document.createElement('div');
    info.className = 'card-info';

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = container.name;

    const meta = document.createElement('span');
    meta.className = 'card-meta';
    const itemCount = container.items ? container.items.length : 0;
    meta.textContent = `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;

    info.appendChild(title);
    info.appendChild(meta);

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => {
      containers = containers.filter((c) => c.id !== container.id);
      save();
      render();
    });

    card.appendChild(info);
    card.appendChild(deleteBtn);
    list.appendChild(card);
  });
}

// 5. Event listeners
function addContainer() {
  const name = input.value.trim();
  if (!name) return;

  containers.push({
    id: Date.now().toString(36),
    name: name,
    createdAt: Date.now(),
    items: []
  });

  input.value = '';
  save();
  render();
}

addBtn.addEventListener('click', addContainer);
// Allow pressing Enter / Return to add
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addContainer();
});
// Re-render live as the user types or changes sort
searchInput.addEventListener('input', render);
sortSelect.addEventListener('change', render);

// Initial render
render();
