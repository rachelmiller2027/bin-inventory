// 1. Register the Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Load saved containers from localStorage
let containers = JSON.parse(localStorage.getItem('containers') || '[]');
let activeContainerId = null;
let pendingPhotoDataUrl = null;
let movingItemId = null;
let editingContainerId = null;
let editingItemId = null;
let editingItemPhoto = null;
let sortableInstance = null;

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

// QR Modal elements
const showQrBtn = document.getElementById('showQrBtn');
const qrModal = document.getElementById('qrModal');
const qrContainerName = document.getElementById('qrContainerName');
const qrCodeBox = document.getElementById('qrCodeBox');
const qrIdLabel = document.getElementById('qrIdLabel');
const printQrBtn = document.getElementById('printQrBtn');
const closeQrBtn = document.getElementById('closeQrBtn');

// 3. Save & lookup helpers
function save() {
  localStorage.setItem('containers', JSON.stringify(containers));
}

function getActiveContainer() {
  return containers.find((c) => c.id === activeContainerId);
}

// 4. Switch between Containers View and Items View
function openContainer(id) {
  activeContainerId = id;
  movingItemId = null;
  editingItemId = null;
  editingItemPhoto = null;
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
  movingItemId = null;
  editingItemId = null;
  editingItemPhoto = null;
  itemsView.classList.add('hidden');
  containersView.classList.remove('hidden');
  render();
}

function resetItemForm() {
  itemNameInput.value = '';
  itemDescInput.value = '';
  itemPhotoInput.value = '';
  pendingPhotoDataUrl = null;
  photoPreview.src = '';
  photoPreview.classList.add('hidden');
}

// Toggle pin/star on a container
function togglePin(containerId) {
  const target = containers.find((c) => c.id === containerId);
  if (!target) return;

  target.pinned = !target.pinned;
  if (target.pinned) {
    const maxOrder = containers
      .filter((c) => c.pinned && c.id !== target.id)
      .reduce((max, c) => Math.max(max, c.pinOrder ?? -1), -1);
    target.pinOrder = maxOrder + 1;
  } else {
    delete target.pinOrder;
  }

  save();
  render();
}

// Save the current DOM order of pinned cards back to pinOrder
function savePinnedOrderFromDOM() {
  const pinnedCards = Array.from(list.querySelectorAll('.card.pinned'));
  pinnedCards.forEach((cardEl, index) => {
    const found = containers.find((c) => c.id === cardEl.dataset.id);
    if (found) found.pinOrder = index;
  });
  save();
}

// 5. Render Containers List (pinned first, deep search, sorting, inline edit)
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const sortMode = sortSelect.value;

  let visible = containers
    .map((c) => {
      const items = c.items || [];
      const nameMatches = c.name.toLowerCase().includes(query);
      const matchingItems = query
        ? items.filter(
            (item) =>
              item.name.toLowerCase().includes(query) ||
              (item.description && item.description.toLowerCase().includes(query))
          )
        : [];

      return {
        container: c,
        matches: !query || nameMatches || matchingItems.length > 0,
        matchingItems
      };
    })
    .filter((entry) => entry.matches);

  visible.sort((a, b) => {
    const aPinned = Boolean(a.container.pinned);
    const bPinned = Boolean(b.container.pinned);

    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;

    if (aPinned && bPinned) {
      return (a.container.pinOrder ?? 0) - (b.container.pinOrder ?? 0);
    }

    if (sortMode === 'alpha') {
      return a.container.name.localeCompare(b.container.name);
    }
    const timeA = a.container.createdAt || 0;
    const timeB = b.container.createdAt || 0;
    return sortMode === 'newest' ? timeB - timeA : timeA - timeB;
  });

  list.innerHTML = '';

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      containers.length === 0
        ? 'No containers yet. Add one above!'
        : 'No containers or items match your search.';
    list.appendChild(empty);
    return;
  }

  visible.forEach(({ container, matchingItems }) => {
    const card = document.createElement('div');
    card.className = 'card card-clickable';
    if (container.pinned) card.classList.add('pinned');
    card.dataset.id = container.id;

    // Only open container on tap if not currently editing this card
    card.addEventListener('click', () => {
      if (editingContainerId === container.id) return;
      openContainer(container.id);
    });

    const topRow = document.createElement('div');
    topRow.className = 'card-top';

    if (container.pinned && !query) {
      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.textContent = '≡';
      handle.title = 'Drag to reorder';
      handle.addEventListener('click', (e) => e.stopPropagation());
      topRow.appendChild(handle);
    }

    const info = document.createElement('div');
    info.className = 'card-info';

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = container.name;

    const meta = document.createElement('span');
    meta.className = 'card-meta';
    const itemCount = container.items ? container.items.length : 0;
    let metaText = `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;
    if (query && matchingItems.length > 0) {
      const names = matchingItems.map((i) => i.name).join(', ');
      metaText += ` • Match: ${names}`;
    }
    meta.textContent = metaText;

    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const pinBtn = document.createElement('button');
    pinBtn.className = `icon-btn${container.pinned ? ' starred' : ''}`;
    pinBtn.textContent = container.pinned ? '★' : '☆';
    pinBtn.setAttribute('aria-label', container.pinned ? 'Unpin container' : 'Pin container');
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePin(container.id);
    });

    const editBtn = document.createElement('button');
    editBtn.className = 'secondary-btn small-btn';
    editBtn.textContent = editingContainerId === container.id ? 'Cancel' : 'Edit';
    editBtn.setAttribute('aria-label', 'Edit container name');
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      editingContainerId = editingContainerId === container.id ? null : container.id;
      render();
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn small-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      containers = containers.filter((c) => c.id !== container.id);
      if (editingContainerId === container.id) editingContainerId = null;
      save();
      render();
    });

    actions.appendChild(pinBtn);
    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    topRow.appendChild(info);
    topRow.appendChild(actions);
    card.appendChild(topRow);

    // Inline Edit container name row
    if (editingContainerId === container.id) {
      const editSection = document.createElement('div');
      editSection.className = 'edit-section';
      editSection.addEventListener('click', (e) => e.stopPropagation());

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.value = container.name;
      nameInput.placeholder = 'Container title';

      const editActions = document.createElement('div');
      editActions.className = 'edit-actions';

      const saveBtn = document.createElement('button');
      saveBtn.className = 'small-btn';
      saveBtn.textContent = 'Save';
      saveBtn.style.flex = '1';
      const commitRename = () => {
        const newName = nameInput.value.trim();
        if (!newName) return;
        container.name = newName;
        editingContainerId = null;
        save();
        render();
      };
      saveBtn.addEventListener('click', commitRename);
      nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commitRename();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'secondary-btn small-btn';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.style.flex = '1';
      cancelBtn.addEventListener('click', () => {
        editingContainerId = null;
        render();
      });

      editActions.appendChild(saveBtn);
      editActions.appendChild(cancelBtn);
      editSection.appendChild(nameInput);
      editSection.appendChild(editActions);
      card.appendChild(editSection);
    }

    list.appendChild(card);
  });

  // Initialize SortableJS for pinned cards
  if (sortableInstance) {
