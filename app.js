// 1. Register the Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Load saved containers from localStorage
let containers = JSON.parse(localStorage.getItem('containers') || '[]');
let activeContainerId = null;
let pendingPhotoDataUrl = null;

// View elements
const containersView = document.getElementById('containersView');
const itemsView = document.getElementById('itemsView');

// Container view elements
const input = document.getElementById('containerInput');
const addBtn = document.getElementById('addBtn');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const list = document.getElementById('containerList');

// Item view elements
const backBtn = document.getElementById('backBtn');
const currentContainerTitle = document.getElementById('currentContainerTitle');
const itemNameInput = document.getElementById('itemNameInput');
const itemDescInput = document.getElementById('itemDescInput');
const itemPhotoInput = document.getElementById('itemPhotoInput');
const photoPreview = document.getElementById('photoPreview');
const addItemBtn = document.getElementById('addItemBtn');
const itemList = document.getElementById('itemList');

// 3. Save helper
function save() {
  localStorage.setItem('containers', JSON.stringify(containers));
}

function getActiveContainer() {
  return containers.find((c) => c.id === activeContainerId);
}

// 4. Switch between Containers View and Items View
function openContainer(id) {
  activeContainerId = id;
  const container = getActiveContainer();
  if (!container) return;

  currentContainerTitle.textContent = container.name;
  containersView.classList.add('hidden');
  itemsView.classList.remove('hidden');
  resetItemForm();
  renderItems();
}

function closeContainer() {
  activeContainerId = null;
  itemsView.classList.add('hidden');
  containersView.classList.remove('hidden');
  render(); // update item counts on container cards
}

function resetItemForm() {
  itemNameInput.value = '';
  itemDescInput.value = '';
  itemPhotoInput.value = '';
  pendingPhotoDataUrl = null;
  photoPreview.src = '';
  photoPreview.classList.add('hidden');
}

// 5. Render Containers List
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const sortMode = sortSelect.value;

  let visible = containers.filter((c) =>
    c.name.toLowerCase().includes(query)
  );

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
    card.className = 'card card-clickable';
    card.addEventListener('click', () => openContainer(container.id));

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
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // prevent opening the container when deleting
      containers = containers.filter((c) => c.id !== container.id);
      save();
      render();
    });

    card.appendChild(info);
    card.appendChild(deleteBtn);
    list.appendChild(card);
  });
}

// 6. Render Items List inside the active container
function renderItems() {
  const container = getActiveContainer();
  if (!container) return;

  if (!container.items) container.items = [];
  itemList.innerHTML = '';

  if (container.items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No items in this container yet.';
    itemList.appendChild(empty);
    return;
  }

  container.items.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'card';

    if (item.photo) {
      const img = document.createElement('img');
      img.className = 'item-thumb';
      img.src = item.photo;
      img.alt = item.name;
      card.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'card-info';

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = item.name;
    info.appendChild(title);

    if (item.description) {
      const desc = document.createElement('span');
      desc.className = 'card-meta';
      desc.textContent = item.description;
      info.appendChild(desc);
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = 'Remove';
    deleteBtn.addEventListener('click', () => {
      container.items = container.items.filter((i) => i.id !== item.id);
      save();
      renderItems();
    });

    card.appendChild(info);
    card.appendChild(deleteBtn);
    itemList.appendChild(card);
  });
}

// 7. Compress camera photo so it fits nicely in localStorage
function compressImage(file, maxWidth = 400, quality = 0.7) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// 8. Event Listeners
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

function addItem() {
  const container = getActiveContainer();
  if (!container) return;

  const name = itemNameInput.value.trim();
  if (!name) {
    itemNameInput.focus();
    return;
  }

  if (!container.items) container.items = [];
  container.items.unshift({
    id: Date.now().toString(36),
    name: name,
    description: itemDescInput.value.trim(),
    photo: pendingPhotoDataUrl
  });

  save();
  resetItemForm();
  renderItems();
}

addBtn.addEventListener('click', addContainer);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addContainer();
});
searchInput.addEventListener('input', render);
sortSelect.addEventListener('change', render);

backBtn.addEventListener('click', closeContainer);
addItemBtn.addEventListener('click', addItem);
itemNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addItem();
});

itemPhotoInput.addEventListener('change', async () => {
  const file = itemPhotoInput.files[0];
  if (!file) return;

  pendingPhotoDataUrl = await compressImage(file);
  photoPreview.src = pendingPhotoDataUrl;
  photoPreview.classList.remove('hidden');
});

// Initial render
render();
