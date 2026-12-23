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
const toggleAddFormBtn = document.getElementById('toggleAddFormBtn');
const addItemForm = document.getElementById('addItemForm');
const itemFirstNameInput = document.getElementById('itemFirstNameInput');
const itemLastNameInput = document.getElementById('itemLastNameInput');
const itemDescInput = document.getElementById('itemDescInput');
const itemPhotoInput = document.getElementById('itemPhotoInput');
const photoPreview = document.getElementById('photoPreview');
const addItemBtn = document.getElementById('addItemBtn');
const itemSortSelect = document.getElementById('itemSortSelect');
const itemList = document.getElementById('itemList');

// 3. Save & lookup helpers
function save() {
  localStorage.setItem('containers', JSON.stringify(containers));
}

function getActiveContainer() {
  return containers.find((c) => c.id === activeContainerId);
}

// Helper to handle both new (firstName/lastName) and older single-name items
function getItemNames(item) {
  if (item.firstName !== undefined || item.lastName !== undefined) {
    return {
      firstName: (item.firstName || '').trim(),
      lastName: (item.lastName || '').trim()
    };
  }
  const parts = (item.name || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ');
  return { firstName, lastName };
}

function getDisplayName(item) {
  const { firstName, lastName } = getItemNames(item);
  return `${firstName} ${lastName}`.trim();
}

// Rank search relevance (higher score = better match)
function getSearchScore(primaryText, query, secondaryText = '') {
  const primary = primaryText.toLowerCase();
  const secondary = secondaryText.toLowerCase();

  if (primary === query) return 100;
  if (primary.startsWith(query)) return 80;
  if (primary.includes(query)) return 60;
  if (secondary.includes(query)) return 30;
  return 0;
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

  // Start collapsed when opening a container
  addItemForm.classList.add('hidden');
  toggleAddFormBtn.textContent = 'Add Item';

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
  itemFirstNameInput.value = '';
  itemLastNameInput.value = '';
  itemDescInput.value = '';
  itemPhotoInput.value = '';
  pendingPhotoDataUrl = null;
  photoPreview.src = '';
  photoPreview.classList.add('hidden');
}

// Toggle collapse/expand of the Add Item form
toggleAddFormBtn.addEventListener('click', () => {
  const isHidden = addItemForm.classList.toggle('hidden');
  toggleAddFormBtn.textContent = isHidden ? 'Add Item' : 'Collapse Menu';
});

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

// 5. Render Containers List OR Ranked Search Results (containers + items)
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const sortMode = sortSelect.value;

  // Destroy SortableJS before re-rendering
  if (sortableInstance) {
    sortableInstance.destroy();
    sortableInstance = null;
  }

  list.innerHTML = '';

  // --- SEARCH MODE: Rank both containers and individual items together ---
  if (query) {
    const results = [];

    containers.forEach((c) => {
      const containerScore = getSearchScore(c.name, query);
      if (containerScore > 0) {
        results.push({
          type: 'container',
          score: containerScore + 1, // slight tie-breaker for exact container names
          label: c.name,
          container: c
        });
      }

      const items = c.items || [];
      items.forEach((item) => {
        const fullName = getDisplayName(item);
        const { firstName, lastName } = getItemNames(item);
        const itemScore = Math.max(
          getSearchScore(fullName, query, item.description || ''),
          getSearchScore(firstName, query),
          getSearchScore(lastName, query)
        );
        if (itemScore > 0) {
          results.push({
            type: 'item',
            score: itemScore,
            label: fullName,
            container: c,
            item: item
          });
        }
      });
    });

    // Sort highest relevance first, then alphabetically
    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.label.localeCompare(b.label);
    });

    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No containers or items match your search.';
      list.appendChild(empty);
      return;
    }

    results.forEach((result) => {
      const card = document.createElement('div');
      card.className = 'card card-clickable';
      card.addEventListener('click', () => openContainer(result.container.id));

      const topRow = document.createElement('div');
      topRow.className = 'card-top';

      if (result.type === 'item') {
        const { item, container } = result;
        if (item.photo) {
          const img = document.createElement('img');
          img.className = 'item-thumb';
          img.src = item.photo;
          img.alt = result.label;
          topRow.appendChild(img);
        }

        const info = document.createElement('div');
        info.className = 'card-info';

        const title = document.createElement('span');
        title.className = 'card-title';
        title.textContent = result.label;

        const meta = document.createElement('span');
        meta.className = 'card-meta';
        meta.textContent = item.description
          ? `In: ${container.name}\n${item.description}`
          : `In: ${container.name}`;

        info.appendChild(title);
        info.appendChild(meta);
        topRow.appendChild(info);
      } else {
        const { container } = result;
        if (container.pinned) card.classList.add('pinned');

        const info = document.createElement('div');
        info.className = 'card-info';

        const title = document.createElement('span');
        title.className = 'card-title';
        title.textContent = container.name;

        const meta = document.createElement('span');
        meta.className = 'card-meta';
        const itemCount = container.items ? container.items.length : 0;
        meta.textContent = `Container • ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;

        info.appendChild(title);
        info.appendChild(meta);
        topRow.appendChild(info);
      }

      card.appendChild(topRow);
      list.appendChild(card);
    });

    return;
  }

  // --- NORMAL MODE: Pinned containers + sort dropdown ---
  if (containers.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No containers yet. Add one above!';
    list.appendChild(empty);
    return;
  }

  const sorted = [...containers].sort((a, b) => {
    const aPinned = Boolean(a.pinned);
    const bPinned = Boolean(b.pinned);

    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;

    if (aPinned && bPinned) {
      return (a.pinOrder ?? 0) - (b.pinOrder ?? 0);
    }

    if (sortMode === 'alpha') {
      return a.name.localeCompare(b.name);
    }
    const timeA = a.createdAt || 0;
    const timeB = b.createdAt || 0;
    return sortMode === 'newest' ? timeB - timeA : timeA - timeB;
  });

  sorted.forEach((container) => {
    const card = document.createElement('div');
    card.className = 'card card-clickable';
    if (container.pinned) card.classList.add('pinned');
    card.dataset.id = container.id;

    card.addEventListener('click', () => {
      if (editingContainerId === container.id) return;
      openContainer(container.id);
    });

    const topRow = document.createElement('div');
    topRow.className = 'card-top';

    if (container.pinned) {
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
    meta.textContent = `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;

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
      if (!confirm(`Are you sure you want to delete "${container.name}" and all of its items?`)) {
        return;
      }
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
  if (typeof Sortable !== 'undefined' && list.querySelectorAll('.card.pinned').length > 1) {
    sortableInstance = Sortable.create(list, {
      handle: '.drag-handle',
      draggable: '.card.pinned',
      animation: 150,
      ghostClass: 'dragging',
      onEnd: () => savePinnedOrderFromDOM()
    });
  }
}

// 6. Render Items List (with sorting by First/Last Name, inline Edit, and Move)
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

  const itemSortMode = itemSortSelect.value;
  const sortedItems = [...container.items].sort((a, b) => {
    const namesA = getItemNames(a);
    const namesB = getItemNames(b);

    if (itemSortMode === 'last') {
      const lastCmp = namesA.lastName.localeCompare(namesB.lastName);
      if (lastCmp !== 0) return lastCmp;
      return namesA.firstName.localeCompare(namesB.firstName);
    } else {
      const firstCmp = namesA.firstName.localeCompare(namesB.firstName);
      if (firstCmp !== 0) return firstCmp;
      return namesA.lastName.localeCompare(namesB.lastName);
    }
  });

  const otherContainers = containers
    .filter((c) => c.id !== container.id)
    .sort((a, b) => a.name.localeCompare(b.name));

  sortedItems.forEach((item) => {
    const { firstName, lastName } = getItemNames(item);
    const fullName = getDisplayName(item);

    const card = document.createElement('div');
    card.className = 'card';

    const topRow = document.createElement('div');
    topRow.className = 'card-top';

    if (item.photo) {
      const img = document.createElement('img');
      img.className = 'item-thumb';
      img.src = item.photo;
      img.alt = fullName;
      topRow.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'card-info';

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = fullName;
    info.appendChild(title);

    if (item.description) {
      const desc = document.createElement('span');
      desc.className = 'card-meta';
      desc.textContent = item.description;
      info.appendChild(desc);
    }

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'secondary-btn small-btn';
    editBtn.textContent = editingItemId === item.id ? 'Cancel' : 'Edit';
    editBtn.addEventListener('click', () => {
      if (editingItemId === item.id) {
        editingItemId = null;
        editingItemPhoto = null;
      } else {
        editingItemId = item.id;
        editingItemPhoto = item.photo || null;
        movingItemId = null;
      }
      renderItems();
    });
    actions.appendChild(editBtn);

    if (otherContainers.length > 0) {
      const moveBtn = document.createElement('button');
      moveBtn.className = 'secondary-btn small-btn';
      moveBtn.textContent = movingItemId === item.id ? 'Cancel' : 'Move';
      moveBtn.addEventListener('click', () => {
        if (movingItemId === item.id) {
          movingItemId = null;
        } else {
          movingItemId = item.id;
          editingItemId = null;
          editingItemPhoto = null;
        }
        renderItems();
      });
      actions.appendChild(moveBtn);
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn small-btn';
    deleteBtn.textContent = 'Remove';
    deleteBtn.addEventListener('click', () => {
      if (!confirm(`Are you sure you want to delete ${fullName}?`)) {
        return;
      }
      container.items = container.items.filter((i) => i.id !== item.id);
      if (movingItemId === item.id) movingItemId = null;
      if (editingItemId === item.id) {
        editingItemId = null;
        editingItemPhoto = null;
      }
      save();
      renderItems();
    });

    actions.appendChild(deleteBtn);

    topRow.appendChild(info);
    topRow.appendChild(actions);
    card.appendChild(topRow);

    // Inline Edit Item section
    if (editingItemId === item.id) {
      const editSection = document.createElement('div');
      editSection.className = 'edit-section';

      const nameRow = document.createElement('div');
      nameRow.className = 'row';
      nameRow.style.marginBottom = '0';

      const firstInput = document.createElement('input');
      firstInput.type = 'text';
      firstInput.value = firstName;
      firstInput.placeholder = 'First Name';
      firstInput.required = true;

      const lastInput = document.createElement('input');
      lastInput.type = 'text';
      lastInput.value = lastName;
      lastInput.placeholder = 'Last Name';
      lastInput.required = true;

      nameRow.appendChild(firstInput);
      nameRow.appendChild(lastInput);

      const descInput = document.createElement('textarea');
      descInput.value = item.description || '';
      descInput.placeholder = 'Description (optional)';

      const editPhotoInput = document.createElement('input');
      editPhotoInput.type = 'file';
      editPhotoInput.accept = 'image/*';
      editPhotoInput.className = 'hidden';
      const photoInputId = `editPhoto_${item.id}`;
      editPhotoInput.id = photoInputId;

      const preview = document.createElement('img');
      preview.className = 'photo-preview';
      preview.alt = 'Item photo preview';
      if (editingItemPhoto) {
        preview.src = editingItemPhoto;
      } else {
        preview.classList.add('hidden');
      }

      const photoRow = document.createElement('div');
      photoRow.className = 'edit-actions';

      const photoLabel = document.createElement('label');
      photoLabel.htmlFor = photoInputId;
      photoLabel.className = 'photo-btn secondary-btn small-btn';
      photoLabel.style.flex = '1';
      photoLabel.textContent = editingItemPhoto ? 'Replace Photo' : 'Add Photo';

      const removePhotoBtn = document.createElement('button');
      removePhotoBtn.type = 'button';
      removePhotoBtn.className = 'secondary-btn small-btn';
      removePhotoBtn.textContent = 'Remove Photo';
      if (!editingItemPhoto) removePhotoBtn.classList.add('hidden');

      removePhotoBtn.addEventListener('click', () => {
        editingItemPhoto = null;
        preview.src = '';
        preview.classList.add('hidden');
        photoLabel.textContent = 'Add Photo';
        removePhotoBtn.classList.add('hidden');
      });

      editPhotoInput.addEventListener('change', async () => {
        const file = editPhotoInput.files[0];
        if (!file) return;
        editingItemPhoto = await compressImage(file);
        preview.src = editingItemPhoto;
        preview.classList.remove('hidden');
        photoLabel.textContent = 'Replace Photo';
        removePhotoBtn.classList.remove('hidden');
      });

      photoRow.appendChild(photoLabel);
      photoRow.appendChild(removePhotoBtn);

      const saveRow = document.createElement('div');
      saveRow.className = 'edit-actions';

      const saveItemBtn = document.createElement('button');
      saveItemBtn.className = 'small-btn';
      saveItemBtn.style.flex = '1';
      saveItemBtn.textContent = 'Save Changes';
      saveItemBtn.addEventListener('click', () => {
        const newFirst = firstInput.value.trim();
        const newLast = lastInput.value.trim();
        if (!newFirst) {
          firstInput.focus();
          return;
        }
        if (!newLast) {
          lastInput.focus();
          return;
        }
        item.firstName = newFirst;
        item.lastName = newLast;
        item.name = `${newFirst} ${newLast}`;
        item.description = descInput.value.trim();
        item.photo = editingItemPhoto;
        editingItemId = null;
        editingItemPhoto = null;
        save();
        renderItems();
      });

      const cancelEditBtn = document.createElement('button');
      cancelEditBtn.className = 'secondary-btn small-btn';
      cancelEditBtn.style.flex = '1';
      cancelEditBtn.textContent = 'Cancel';
      cancelEditBtn.addEventListener('click', () => {
        editingItemId = null;
        editingItemPhoto = null;
        renderItems();
      });

      saveRow.appendChild(saveItemBtn);
      saveRow.appendChild(cancelEditBtn);

      editSection.appendChild(nameRow);
      editSection.appendChild(descInput);
      editSection.appendChild(editPhotoInput);
      editSection.appendChild(photoRow);
      editSection.appendChild(preview);
      editSection.appendChild(saveRow);
      card.appendChild(editSection);
    }

    // Inline Move dropdown row
    if (movingItemId === item.id && otherContainers.length > 0) {
      const moveRow = document.createElement('div');
      moveRow.className = 'move-row';

      const select = document.createElement('select');
      otherContainers.forEach((dest) => {
        const option = document.createElement('option');
        option.value = dest.id;
        option.textContent = dest.name;
        select.appendChild(option);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'small-btn';
      confirmBtn.textContent = 'Move Here';
      confirmBtn.addEventListener('click', () => {
        const destContainer = containers.find((c) => c.id === select.value);
        if (!destContainer) return;

        if (!destContainer.items) destContainer.items = [];
        destContainer.items.unshift(item);
        container.items = container.items.filter((i) => i.id !== item.id);
        movingItemId = null;
        save();
        renderItems();
      });

      moveRow.appendChild(select);
      moveRow.appendChild(confirmBtn);
      card.appendChild(moveRow);
    }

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
    pinned: false,
    items: []
  });

  input.value = '';
  save();
  render();
}

function addItem() {
  const container = getActiveContainer();
  if (!container) return;

  const firstName = itemFirstNameInput.value.trim();
  const lastName = itemLastNameInput.value.trim();

  if (!firstName) {
    itemFirstNameInput.focus();
    return;
  }
  if (!lastName) {
    itemLastNameInput.focus();
    return;
  }

  if (!container.items) container.items = [];
  container.items.unshift({
    id: Date.now().toString(36),
    firstName: firstName,
    lastName: lastName,
    name: `${firstName} ${lastName}`,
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
itemSortSelect.addEventListener('change', renderItems);
itemFirstNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    if (!itemLastNameInput.value.trim()) {
      itemLastNameInput.focus();
    } else {
      addItem();
    }
  }
});
itemLastNameInput.addEventListener('keydown', (e) => {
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
