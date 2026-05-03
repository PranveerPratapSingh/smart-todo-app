// ===== Tasko — Smart To-Do App =====

(function () {
  'use strict';

  // --- State ---
  let tasks = JSON.parse(localStorage.getItem('tasko-tasks')) || [];
  let editingId = null;
  let currentFilter = 'all';
  let currentSearch = '';
  let currentSort = 'newest';
  let reminderIntervalId = null;

  // --- DOM Elements ---
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const taskInput = $('#task-input');
  const taskDate = $('#task-date');
  const taskPriority = $('#task-priority');
  const taskCategory = $('#task-category');
  const addBtn = $('#add-btn');
  const voiceBtn = $('#voice-btn');
  const themeToggle = $('#theme-toggle');
  const searchInput = $('#search-input');
  const sortSelect = $('#sort-select');
  const taskList = $('#task-list');
  const emptyState = $('#empty-state');
  const bulkActions = $('#bulk-actions');
  const clearCompletedBtn = $('#clear-completed-btn');
  const editModal = $('#edit-modal');
  const editTitle = $('#edit-title');
  const editDate = $('#edit-date');
  const editPriorityEl = $('#edit-priority');
  const editCategoryEl = $('#edit-category');
  const modalClose = $('#modal-close');
  const modalCancel = $('#modal-cancel');
  const modalSave = $('#modal-save');
  const toastContainer = $('#toast-container');
  const greetingText = $('#greeting-text');

  // Stat elements
  const statTotal = $('#stat-total');
  const statActive = $('#stat-active');
  const statCompleted = $('#stat-completed');
  const statOverdue = $('#stat-overdue');

  // --- Utilities ---
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function saveTasks() {
    localStorage.setItem('tasko-tasks', JSON.stringify(tasks));
  }

  function isOverdue(task) {
    if (!task.dueDate || task.completed) return false;
    return new Date(task.dueDate) < new Date();
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const now = new Date();
    const diff = d - now;
    const dayMs = 86400000;

    const optionsDate = { month: 'short', day: 'numeric' };
    const optionsTime = { hour: '2-digit', minute: '2-digit' };

    if (Math.abs(diff) < dayMs && d.getDate() === now.getDate()) {
      return 'Today, ' + d.toLocaleTimeString([], optionsTime);
    }

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (d.getDate() === tomorrow.getDate() && d.getMonth() === tomorrow.getMonth()) {
      return 'Tomorrow, ' + d.toLocaleTimeString([], optionsTime);
    }

    return d.toLocaleDateString([], optionsDate) + ', ' + d.toLocaleTimeString([], optionsTime);
  }

  function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return '🌅 Good morning! Let\'s plan your day.';
    if (h < 17) return '☀️ Good afternoon! Stay productive.';
    if (h < 21) return '🌇 Good evening! Wrapping things up?';
    return '🌙 Night owl mode! Don\'t overwork.';
  }

  function getCategoryEmoji(cat) {
    const map = { personal: '🏠', work: '💼', health: '💪', study: '📚', other: '📌' };
    return map[cat] || '📌';
  }

  function getPriorityLabel(p) {
    const map = { low: '🟢 Low', medium: '🟡 Medium', high: '🔴 High' };
    return map[p] || p;
  }

  // --- Toast Notifications ---
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('removing');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // --- Theme ---
  function initTheme() {
    const saved = localStorage.getItem('tasko-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('tasko-theme', next);
    showToast(`Switched to ${next} mode`, 'info');
  }

  // --- Stats ---
  function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    const active = total - completed;
    const overdue = tasks.filter(t => isOverdue(t)).length;

    animateNumber(statTotal, total);
    animateNumber(statActive, active);
    animateNumber(statCompleted, completed);
    animateNumber(statOverdue, overdue);

    // Show/hide bulk actions
    if (completed > 0) {
      bulkActions.classList.add('visible');
    } else {
      bulkActions.classList.remove('visible');
    }
  }

  function animateNumber(el, target) {
    const current = parseInt(el.textContent) || 0;
    if (current === target) return;
    el.textContent = target;
    el.style.transform = 'scale(1.3)';
    setTimeout(() => { el.style.transform = 'scale(1)'; }, 200);
  }

  // --- Filter & Sort ---
  function getFilteredTasks() {
    let filtered = [...tasks];

    // Search
    if (currentSearch) {
      const q = currentSearch.toLowerCase();
      filtered = filtered.filter(t => t.title.toLowerCase().includes(q));
    }

    // Filter
    switch (currentFilter) {
      case 'active':
        filtered = filtered.filter(t => !t.completed);
        break;
      case 'completed':
        filtered = filtered.filter(t => t.completed);
        break;
      case 'overdue':
        filtered = filtered.filter(t => isOverdue(t));
        break;
    }

    // Sort
    switch (currentSort) {
      case 'newest':
        filtered.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'oldest':
        filtered.sort((a, b) => a.createdAt - b.createdAt);
        break;
      case 'due-date':
        filtered.sort((a, b) => {
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return new Date(a.dueDate) - new Date(b.dueDate);
        });
        break;
      case 'priority':
        const pOrder = { high: 0, medium: 1, low: 2 };
        filtered.sort((a, b) => pOrder[a.priority] - pOrder[b.priority]);
        break;
      case 'name':
        filtered.sort((a, b) => a.title.localeCompare(b.title));
        break;
    }

    return filtered;
  }

  // --- Render ---
  function renderTasks() {
    const filtered = getFilteredTasks();
    taskList.innerHTML = '';

    if (filtered.length === 0) {
      emptyState.classList.add('visible');
    } else {
      emptyState.classList.remove('visible');

      filtered.forEach((task, i) => {
        const el = createTaskElement(task);
        el.style.animationDelay = `${i * 0.05}s`;
        taskList.appendChild(el);
      });
    }

    updateStats();
  }

  function createTaskElement(task) {
    const div = document.createElement('div');
    div.className = `task-item priority-${task.priority}${task.completed ? ' completed' : ''}`;
    div.dataset.id = task.id;

    const overdue = isOverdue(task);

    div.innerHTML = `
      <button class="task-checkbox ${task.completed ? 'checked' : ''}" data-action="toggle" aria-label="Toggle complete">
        <svg class="check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </button>
      <div class="task-content">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          ${task.dueDate ? `<span class="task-meta-item ${overdue ? 'overdue' : ''}">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${overdue ? '⚠ Overdue — ' : ''}${formatDate(task.dueDate)}
          </span>` : ''}
          <span class="task-category-badge">${getCategoryEmoji(task.category)} ${capitalize(task.category)}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="task-action-btn" data-action="edit" aria-label="Edit task" title="Edit">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
          </svg>
        </button>
        <button class="task-action-btn delete" data-action="delete" aria-label="Delete task" title="Delete">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      </div>
    `;

    return div;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // --- Task CRUD ---
  function addTask() {
    const title = taskInput.value.trim();
    if (!title) {
      showToast('Please enter a task title', 'error');
      taskInput.focus();
      return;
    }

    const task = {
      id: generateId(),
      title,
      dueDate: taskDate.value || null,
      priority: taskPriority.value,
      category: taskCategory.value,
      completed: false,
      createdAt: Date.now(),
    };

    tasks.unshift(task);
    saveTasks();
    renderTasks();
    showToast('Task added successfully! ✨', 'success');

    // Reset inputs
    taskInput.value = '';
    taskDate.value = '';
    taskPriority.value = 'medium';
    taskInput.focus();

    // Schedule reminder if due date is set
    if (task.dueDate) {
      scheduleReminder(task);
    }
  }

  function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    saveTasks();
    renderTasks();
    showToast(task.completed ? 'Task completed! 🎉' : 'Task reopened', 'success');
  }

  function deleteTask(id) {
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) return;

    // Animate removal
    const el = taskList.querySelector(`[data-id="${id}"]`);
    if (el) {
      el.classList.add('removing');
      setTimeout(() => {
        tasks.splice(idx, 1);
        saveTasks();
        renderTasks();
        showToast('Task deleted', 'info');
      }, 400);
    } else {
      tasks.splice(idx, 1);
      saveTasks();
      renderTasks();
    }
  }

  function openEditModal(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    editingId = id;
    editTitle.value = task.title;
    editDate.value = task.dueDate || '';
    editPriorityEl.value = task.priority;
    editCategoryEl.value = task.category;
    editModal.classList.add('open');
    editModal.setAttribute('aria-hidden', 'false');
    editTitle.focus();
  }

  function closeEditModal() {
    editModal.classList.remove('open');
    editModal.setAttribute('aria-hidden', 'true');
    editingId = null;
  }

  function saveEdit() {
    if (!editingId) return;
    const task = tasks.find(t => t.id === editingId);
    if (!task) return;

    const newTitle = editTitle.value.trim();
    if (!newTitle) {
      showToast('Task title cannot be empty', 'error');
      return;
    }

    task.title = newTitle;
    task.dueDate = editDate.value || null;
    task.priority = editPriorityEl.value;
    task.category = editCategoryEl.value;

    saveTasks();
    renderTasks();
    closeEditModal();
    showToast('Task updated! ✏️', 'success');

    if (task.dueDate) {
      scheduleReminder(task);
    }
  }

  function clearCompleted() {
    const count = tasks.filter(t => t.completed).length;
    if (count === 0) return;
    tasks = tasks.filter(t => !t.completed);
    saveTasks();
    renderTasks();
    showToast(`Cleared ${count} completed task${count > 1 ? 's' : ''}`, 'info');
  }

  // --- Reminders ---
  function scheduleReminder(task) {
    // We use the Notification API for browser-based reminders
    if (!('Notification' in window)) return;

    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  function checkReminders() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const now = new Date();

    tasks.forEach(task => {
      if (task.completed || !task.dueDate || task.reminded) return;

      const due = new Date(task.dueDate);
      const diff = due - now;

      // Remind 5 minutes before
      if (diff > 0 && diff <= 5 * 60 * 1000) {
        new Notification('⏰ Tasko Reminder', {
          body: `"${task.title}" is due in ${Math.ceil(diff / 60000)} minute(s)!`,
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="8" fill="%237c3aed"/><path d="M10 16.5L14 20.5L22 12.5" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        });
        task.reminded = true;
        saveTasks();
      }

      // Remind when overdue
      if (diff < 0 && diff > -60000 && !task.remindedOverdue) {
        new Notification('⚠️ Tasko — Task Overdue!', {
          body: `"${task.title}" is now overdue!`,
        });
        task.remindedOverdue = true;
        saveTasks();
      }
    });
  }

  // --- Voice Input (Web Speech API) ---
  function initVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      voiceBtn.title = 'Voice input not supported in this browser';
      voiceBtn.style.opacity = '0.4';
      voiceBtn.style.cursor = 'not-allowed';
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let isListening = false;

    voiceBtn.addEventListener('click', () => {
      if (isListening) {
        recognition.stop();
        return;
      }

      recognition.start();
    });

    recognition.onstart = () => {
      isListening = true;
      voiceBtn.classList.add('listening');
      taskInput.placeholder = '🎤 Listening...';
      showToast('Listening... speak now 🎤', 'info');
    };

    recognition.onresult = (e) => {
      let transcript = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      taskInput.value = transcript;
    };

    recognition.onend = () => {
      isListening = false;
      voiceBtn.classList.remove('listening');
      taskInput.placeholder = 'What needs to be done?';
      if (taskInput.value.trim()) {
        showToast('Voice captured! Review and add your task.', 'success');
      }
    };

    recognition.onerror = (e) => {
      isListening = false;
      voiceBtn.classList.remove('listening');
      taskInput.placeholder = 'What needs to be done?';
      if (e.error === 'not-allowed') {
        showToast('Microphone access denied. Please allow it in settings.', 'error');
      } else if (e.error !== 'aborted') {
        showToast('Voice input error. Please try again.', 'error');
      }
    };
  }

  // --- Event Listeners ---
  function initEvents() {
    // Add task
    addBtn.addEventListener('click', addTask);
    taskInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addTask();
    });

    // Theme toggle
    themeToggle.addEventListener('click', toggleTheme);

    // Search
    searchInput.addEventListener('input', (e) => {
      currentSearch = e.target.value;
      renderTasks();
    });

    // Filter tabs
    $$('.filter-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        $$('.filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        renderTasks();
      });
    });

    // Sort
    sortSelect.addEventListener('change', (e) => {
      currentSort = e.target.value;
      renderTasks();
    });

    // Task list delegation
    taskList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const taskItem = btn.closest('.task-item');
      if (!taskItem) return;
      const id = taskItem.dataset.id;
      const action = btn.dataset.action;

      switch (action) {
        case 'toggle': toggleTask(id); break;
        case 'edit': openEditModal(id); break;
        case 'delete': deleteTask(id); break;
      }
    });

    // Clear completed
    clearCompletedBtn.addEventListener('click', clearCompleted);

    // Modal
    modalClose.addEventListener('click', closeEditModal);
    modalCancel.addEventListener('click', closeEditModal);
    modalSave.addEventListener('click', saveEdit);
    editModal.addEventListener('click', (e) => {
      if (e.target === editModal) closeEditModal();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && editModal.classList.contains('open')) {
        closeEditModal();
      }
      // Ctrl/Cmd + K to focus search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInput.focus();
      }
    });

    // Request notification permission on first interaction
    document.addEventListener('click', () => {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }, { once: true });
  }

  // --- Init ---
  function init() {
    initTheme();
    greetingText.textContent = getGreeting();
    initEvents();
    initVoice();
    renderTasks();

    // Check reminders every 30s
    reminderIntervalId = setInterval(checkReminders, 30000);
    checkReminders();
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
