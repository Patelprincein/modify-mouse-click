/**
 * Mouse Click Modifier – Renderer App Logic
 * Communicates with main process via exposed window.api
 */

// ── Constants ──
const BUTTON_NAMES = {
  LEFT: 'Left Click',
  RIGHT: 'Right Click',
  MIDDLE: 'Middle Click',
  X1: 'Side Button 1',
  X2: 'Side Button 2',
};

const MOUSE_BUTTONS = ['LEFT', 'RIGHT', 'MIDDLE', 'X1', 'X2'];

const KEY_OPTIONS = [
  'CTRL+C', 'CTRL+V', 'CTRL+X', 'CTRL+Z', 'CTRL+A', 'CTRL+S',
  'CTRL+SHIFT+T', 'ALT+TAB', 'ALT+F4', 'CTRL+W', 'CTRL+T',
  'ENTER', 'ESCAPE', 'SPACE', 'BACKSPACE', 'DELETE', 'TAB',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'UP', 'DOWN', 'LEFT_ARROW', 'RIGHT_ARROW',
  'PAGEUP', 'PAGEDOWN', 'HOME', 'END',
];

// ── State ──
let currentMappings = {};
let activeProfileName = 'Default';

// ══════════════════════════════════════════════════
// INITIALIZATION
// ══════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', async () => {
  initTitleBar();
  initNavigation();
  initHookToggle();
  initRemapCards();
  initProfileActions();
  initModal();

  // Load active profile
  await loadActiveProfile();
  await refreshDevices();
  await updateHookStatus();
});

// ══════════════════════════════════════════════════
// TITLEBAR
// ══════════════════════════════════════════════════

function initTitleBar() {
  document.getElementById('btn-minimize').addEventListener('click', () => window.api.minimize());
  document.getElementById('btn-maximize').addEventListener('click', () => window.api.maximize());
  document.getElementById('btn-close').addEventListener('click', () => window.api.close());
}

// ══════════════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════════════

function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const tab = item.dataset.tab;
      switchTab(tab);
    });
  });
}

function switchTab(tabName) {
  // Update nav
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

  // Update panels
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`tab-${tabName}`).classList.add('active');

  // Refresh data on tab switch
  if (tabName === 'devices') refreshDevices();
  if (tabName === 'profiles') refreshProfiles();
}

// ══════════════════════════════════════════════════
// HOOK TOGGLE
// ══════════════════════════════════════════════════

function initHookToggle() {
  const toggle = document.getElementById('hook-toggle');
  toggle.addEventListener('click', async () => {
    const status = await window.api.hook.status();
    if (status.active) {
      await window.api.hook.stop();
      showToast('Mouse hook deactivated', 'info');
    } else {
      await window.api.hook.start();
      showToast('Mouse hook activated \u2014 remappings are live!', 'success');
    }
    await updateHookStatus();
  });

  // Listen for global shortcut toggle from main process
  window.api.hook.onStatusChanged((isActive) => {
    if (isActive) {
      showToast('Hook activated via Ctrl+Shift+M', 'success');
    } else {
      showToast('Hook deactivated via Ctrl+Shift+M', 'info');
    }
    updateHookStatus();
  });
}

async function updateHookStatus() {
  const status = await window.api.hook.status();
  const toggle = document.getElementById('hook-toggle');
  const label = document.getElementById('hook-label');

  if (status.active) {
    toggle.classList.add('active');
    label.textContent = 'Active';
  } else {
    toggle.classList.remove('active');
    label.textContent = 'Inactive';
  }
}

// ══════════════════════════════════════════════════
// DEVICES
// ══════════════════════════════════════════════════

async function refreshDevices() {
  const listEl = document.getElementById('device-list');
  const emptyEl = document.getElementById('devices-empty');

  // Show spinner
  listEl.innerHTML = '<div style="display:flex;justify-content:center;padding:40px"><div class="spinner"></div></div>';

  try {
    const devices = await window.api.bluetooth.list();

    if (!devices || devices.length === 0) {
      listEl.innerHTML = '';
      listEl.appendChild(createEmptyState());
      return;
    }

    listEl.innerHTML = '';
    devices.forEach(device => {
      listEl.appendChild(createDeviceCard(device));
    });
  } catch (err) {
    listEl.innerHTML = '';
    listEl.appendChild(createEmptyState());
  }
}

function createEmptyState() {
  const div = document.createElement('div');
  div.className = 'empty-state';
  div.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M6.5 6.5l11 11M13 2l4 4-4 4M13 10l4 4-4 4M11 22l-4-4 4-4M11 14l-4-4 4-4"/>
    </svg>
    <h3>No Bluetooth Devices Found</h3>
    <p>Pair a Bluetooth mouse in Windows Settings, then click Refresh.</p>
  `;
  return div;
}

function createDeviceCard(device) {
  const card = document.createElement('div');
  card.className = `device-card${device.isMouse ? ' mouse-device' : ''}`;

  const isConnected = device.status === 'Connected' || device.status === 'OK';
  const statusClass = isConnected ? 'connected' : 'disconnected';
  const statusText = isConnected ? 'Connected' : device.status;

  const icon = device.isMouse
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8.5 2C6.57 2 5 3.57 5 5.5v13C5 20.43 6.57 22 8.5 22h7c1.93 0 3.5-1.57 3.5-3.5v-13C19 3.57 17.43 2 15.5 2h-7z"/><circle cx="12" cy="16" r="2"/><line x1="12" y1="2" x2="12" y2="10"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6.5 6.5l11 11M13 2l4 4-4 4M11 22l-4-4 4-4"/></svg>';

  card.innerHTML = `
    <div class="device-icon">${icon}</div>
    <div class="device-info">
      <div class="device-name">${escapeHtml(device.name)}</div>
      <div class="device-meta">${device.isMouse ? 'Mouse' : 'Bluetooth Device'} · ${escapeHtml(device.class)}</div>
    </div>
    <div class="device-status ${statusClass}">
      <div class="status-dot ${statusClass}"></div>
      ${statusText}
    </div>
  `;

  return card;
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-refresh-devices').addEventListener('click', async () => {
    await refreshDevices();
    showToast('Device list refreshed', 'info');
  });

  document.getElementById('btn-open-bt-settings').addEventListener('click', () => {
    window.api.bluetooth.openSettings();
    showToast('Opening Windows Bluetooth Settings...', 'info');
  });
});

// ══════════════════════════════════════════════════
// REMAP EDITOR
// ══════════════════════════════════════════════════

function initRemapCards() {
  const container = document.getElementById('remap-cards');
  container.innerHTML = '';

  MOUSE_BUTTONS.forEach(btn => {
    container.appendChild(createRemapCard(btn));
  });

  // Mouse visual click handlers
  document.querySelectorAll('.mouse-btn').forEach(el => {
    el.addEventListener('click', () => {
      const button = el.dataset.button;
      // Scroll to and highlight the corresponding remap card
      const card = document.getElementById(`remap-card-${button}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.boxShadow = '0 0 20px var(--accent-primary-glow)';
        setTimeout(() => { card.style.boxShadow = ''; }, 1500);
      }
    });
  });

  // Apply & Reset buttons
  document.getElementById('btn-apply-remap').addEventListener('click', applyRemappings);
  document.getElementById('btn-reset-remap').addEventListener('click', resetRemappings);
}

function createRemapCard(buttonKey) {
  const card = document.createElement('div');
  card.className = 'remap-card';
  card.id = `remap-card-${buttonKey}`;

  const mapping = currentMappings[buttonKey];
  const currentType = mapping ? mapping.type : 'none';
  const currentButton = mapping && mapping.type === 'mouse' ? mapping.button : 'LEFT';
  const currentKeys = mapping && mapping.type === 'key' ? mapping.keys.join('+') : 'CTRL+C';

  if (mapping) card.classList.add('has-mapping');

  card.innerHTML = `
    <div class="remap-button-name">${BUTTON_NAMES[buttonKey]}</div>
    <div class="remap-arrow">→</div>
    <div class="remap-select-group">
      <select class="remap-type-select" data-button="${buttonKey}" id="remap-type-${buttonKey}">
        <option value="none" ${currentType === 'none' ? 'selected' : ''}>No Change</option>
        <option value="mouse" ${currentType === 'mouse' ? 'selected' : ''}>Mouse Button</option>
        <option value="key" ${currentType === 'key' ? 'selected' : ''}>Keyboard Shortcut</option>
        <option value="disabled" ${currentType === 'disabled' ? 'selected' : ''}>Disable</option>
      </select>
      <div class="remap-value-container" id="remap-value-${buttonKey}">
        ${renderRemapValue(buttonKey, currentType, currentButton, currentKeys)}
      </div>
    </div>
  `;

  // Event listener for type change
  setTimeout(() => {
    const typeSelect = document.getElementById(`remap-type-${buttonKey}`);
    if (typeSelect) {
      typeSelect.addEventListener('change', (e) => {
        const valueContainer = document.getElementById(`remap-value-${buttonKey}`);
        valueContainer.innerHTML = renderRemapValue(buttonKey, e.target.value, 'LEFT', 'CTRL+C');
        updateMouseVisual();
      });
    }
  }, 0);

  return card;
}

function renderRemapValue(buttonKey, type, mouseBtn, keyCombo) {
  if (type === 'mouse') {
    const options = MOUSE_BUTTONS
      .filter(b => b !== buttonKey)
      .map(b => `<option value="${b}" ${b === mouseBtn ? 'selected' : ''}>${BUTTON_NAMES[b]}</option>`)
      .join('');
    return `<select class="remap-value-select" data-button="${buttonKey}" id="remap-mouse-${buttonKey}">${options}</select>`;
  }

  if (type === 'key') {
    const options = KEY_OPTIONS
      .map(k => `<option value="${k}" ${k === keyCombo ? 'selected' : ''}>${k}</option>`)
      .join('');
    return `<select class="remap-value-select" data-button="${buttonKey}" id="remap-key-${buttonKey}">${options}</select>`;
  }

  if (type === 'disabled') {
    return '<span style="color: var(--accent-danger); font-size: 12px; font-weight: 600;">DISABLED</span>';
  }

  return '<span style="color: var(--text-muted); font-size: 12px;">Default behavior</span>';
}

function gatherMappings() {
  const mappings = {};

  MOUSE_BUTTONS.forEach(btn => {
    const typeSelect = document.getElementById(`remap-type-${btn}`);
    if (!typeSelect) return;

    const type = typeSelect.value;

    if (type === 'mouse') {
      const valueSelect = document.getElementById(`remap-mouse-${btn}`);
      if (valueSelect) {
        mappings[btn] = { type: 'mouse', button: valueSelect.value };
      }
    } else if (type === 'key') {
      const keySelect = document.getElementById(`remap-key-${btn}`);
      if (keySelect) {
        mappings[btn] = { type: 'key', keys: keySelect.value.split('+') };
      }
    } else if (type === 'disabled') {
      mappings[btn] = { type: 'disabled' };
    }
    // 'none' means no mapping — we skip it
  });

  return mappings;
}

async function applyRemappings() {
  const mappings = gatherMappings();
  currentMappings = mappings;
  await window.api.hook.setMappings(mappings);
  updateMouseVisual();
  updateRemapCardStyles();
  showToast('Remappings applied!', 'success');
}

async function resetRemappings() {
  currentMappings = {};
  await window.api.hook.setMappings({});
  initRemapCards(); // Re-render
  updateMouseVisual();
  showToast('Remappings reset to default', 'info');
}

function updateMouseVisual() {
  const mappings = gatherMappings();
  MOUSE_BUTTONS.forEach(btn => {
    const vis = document.getElementById(`mouse-vis-${btn.toLowerCase()}`);
    if (vis) {
      vis.classList.toggle('remapped', !!mappings[btn]);
    }
  });
}

function updateRemapCardStyles() {
  MOUSE_BUTTONS.forEach(btn => {
    const card = document.getElementById(`remap-card-${btn}`);
    if (card) {
      card.classList.toggle('has-mapping', !!currentMappings[btn]);
    }
  });
}

// ══════════════════════════════════════════════════
// PROFILES
// ══════════════════════════════════════════════════

function initProfileActions() {
  document.getElementById('btn-new-profile').addEventListener('click', () => {
    showModal('New Profile', 'Enter a name for the new profile:', 'Create', async (name) => {
      if (!name.trim()) return;
      const mappings = gatherMappings();
      await window.api.profile.save(name.trim(), mappings);
      await window.api.profile.setActive(name.trim());
      activeProfileName = name.trim();
      currentMappings = mappings;
      await refreshProfiles();
      showToast(`Profile "${name.trim()}" created!`, 'success');
    });
  });

  document.getElementById('btn-save-current').addEventListener('click', async () => {
    const mappings = gatherMappings();
    await window.api.profile.save(activeProfileName, mappings);
    currentMappings = mappings;
    showToast(`Profile "${activeProfileName}" saved!`, 'success');
  });
}

async function loadActiveProfile() {
  activeProfileName = await window.api.profile.getActive() || 'Default';
  const profile = await window.api.profile.load(activeProfileName);
  if (profile) {
    currentMappings = profile.mappings || {};
  } else {
    currentMappings = {};
  }
  // Re-render remap cards with loaded mappings
  initRemapCards();
  updateMouseVisual();
}

async function refreshProfiles() {
  const listEl = document.getElementById('profile-list');
  const profiles = await window.api.profile.list();
  activeProfileName = await window.api.profile.getActive() || 'Default';

  listEl.innerHTML = '';

  if (!profiles || profiles.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><h3>No profiles yet</h3><p>Create a new profile to get started.</p></div>';
    return;
  }

  profiles.forEach(name => {
    listEl.appendChild(createProfileCard(name));
  });
}

function createProfileCard(name) {
  const card = document.createElement('div');
  card.className = `profile-card${name === activeProfileName ? ' active-profile' : ''}`;

  const initial = name.charAt(0).toUpperCase();

  card.innerHTML = `
    <div class="profile-icon">${escapeHtml(initial)}</div>
    <div class="profile-info">
      <div class="profile-name">${escapeHtml(name)}</div>
      <div class="profile-meta">${name === activeProfileName ? 'Currently active' : 'Click to activate'}</div>
    </div>
    ${name === activeProfileName ? '<div class="profile-badge">Active</div>' : ''}
    <div class="profile-actions">
      ${name !== 'Default' ? `<button class="btn btn-danger btn-sm profile-delete-btn" data-name="${escapeHtml(name)}">Delete</button>` : ''}
    </div>
  `;

  // Activate on click
  card.addEventListener('click', async (e) => {
    if (e.target.closest('.profile-delete-btn')) return;
    await window.api.profile.setActive(name);
    activeProfileName = name;
    await loadActiveProfile();
    await refreshProfiles();
    showToast(`Switched to "${name}"`, 'success');
  });

  // Delete button
  const deleteBtn = card.querySelector('.profile-delete-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.api.profile.delete(name);
      await refreshProfiles();
      showToast(`Profile "${name}" deleted`, 'info');
    });
  }

  return card;
}

// ══════════════════════════════════════════════════
// MODAL
// ══════════════════════════════════════════════════

let modalCallback = null;

function initModal() {
  document.getElementById('modal-cancel').addEventListener('click', hideModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hideModal();
  });
  document.getElementById('modal-confirm').addEventListener('click', () => {
    const input = document.getElementById('modal-input');
    if (modalCallback) modalCallback(input.value);
    hideModal();
  });
  document.getElementById('modal-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const input = document.getElementById('modal-input');
      if (modalCallback) modalCallback(input.value);
      hideModal();
    }
    if (e.key === 'Escape') hideModal();
  });
}

function showModal(title, placeholder, confirmText, callback) {
  modalCallback = callback;
  document.getElementById('modal-title').textContent = title;
  const input = document.getElementById('modal-input');
  input.placeholder = placeholder;
  input.value = '';
  document.getElementById('modal-confirm').textContent = confirmText;
  document.getElementById('modal-overlay').classList.add('visible');
  setTimeout(() => input.focus(), 100);
}

function hideModal() {
  document.getElementById('modal-overlay').classList.remove('visible');
  modalCallback = null;
}

// ══════════════════════════════════════════════════
// TOAST NOTIFICATIONS
// ══════════════════════════════════════════════════

function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = {
    success: '✓',
    error: '✗',
    info: 'ℹ',
  };

  toast.innerHTML = `<span style="font-weight:700;font-size:15px">${icons[type] || 'ℹ'}</span> ${escapeHtml(message)}`;
  toast.style.animationDuration = '0.4s, 0.3s';
  toast.style.animationDelay = `0s, ${duration}ms`;

  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration + 500);
}

// ══════════════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════════════

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
