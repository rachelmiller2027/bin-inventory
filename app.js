// 1. Register the Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 2. Load saved containers from localStorage (or start with an empty array)
let containers = JSON.parse(localStorage.getItem('containers') || '[]');

const input = document.getElementById('containerInput');
const addBtn = document.getElementById('addBtn');
const list = document.getElementById('containerList');

// 3. Save to localStorage and redraw the list
function saveAndRender() {
  localStorage.setItem('containers', JSON.stringify(containers));
  list.innerHTML = '';

  containers.forEach((container) => {
    const li = document.createElement('li');
    li.textContent = container.name + ' ';

    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => {
      containers = containers.filter((c) => c.id !== container.id);
      saveAndRender();
    });

    li.appendChild(deleteBtn);
    list.appendChild(li);
  });
}

// 4. Add a new container when clicking the button
addBtn.addEventListener('click', () => {
  const name = input.value.trim();
  if (!name) return;

  containers.push({
    id: Date.now().toString(36), // short unique ID (useful for QR codes later!)
    name: name,
    items: []
  });

  input.value = '';
  saveAndRender();
});

// Initial draw when the app opens
saveAndRender();
