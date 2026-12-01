const STORAGE_KEY = "homeworkTrackerTasks";
const CELEBRATED_MILESTONE_KEY = "homeworkTrackerCelebratedMilestone";
const REMINDER_STATE_STORAGE_KEY = "homeworkTrackerReminderState";
const LEGACY_OVERDUE_REMINDER_STORAGE_KEY = "homeworkTrackerLastOverdueReminderAt";
const DEFAULT_BIRD_MESSAGE = "Don’t forget to complete your tasks!";
const form = document.querySelector("#homework-form");
const nameInput = document.querySelector("#homework-name");
const dueInput = document.querySelector("#homework-due");
const categoryInput = document.querySelector("#homework-category");
const pointsTotal = document.querySelector("#points-total");
const mostUrgentTask = document.querySelector("#most-urgent-task");
const leastUrgentTask = document.querySelector("#least-urgent-task");
const statusSections = [...document.querySelectorAll(".status-section")];
const reminderDialog = document.querySelector("#reminder-dialog");
const reminderMessage = document.querySelector("#reminder-message");
const closeReminder = document.querySelector("#close-reminder");
const openReminder = document.querySelector("#open-reminder");
const birdReminder = document.querySelector(".bird-reminder");
const birdMessage = document.querySelector("#bird-message");
const achievementPopup = document.querySelector("#achievement-popup");
const achievementMessage = document.querySelector("#achievement-message");
const closeAchievement = document.querySelector("#close-achievement");

const POINTS_PER_TASK = 10;
const POINTS_PER_MILESTONE = 30;
const HOURLY_REMINDER_MS = 60 * 60 * 1000;
const OVERDUE_REMINDER_INTERVAL_MS = 30 * 60 * 1000;
let tasks = loadTasks();
let selectedCategory = "all";
let selectedStatus = "upcoming";
let celebratedMilestone = loadCelebratedMilestone();
let soundHasBeenEnabled = false;
let reminderState = loadReminderState();
let celebrationTimeout;
let achievementTimeout;

const popupBird = birdReminder.querySelector(".reminder-bird").cloneNode(true);
popupBird.classList.remove("reminder-bird");
popupBird.classList.add("achievement-bird");
popupBird.setAttribute("aria-hidden", "true");
achievementPopup.prepend(popupBird);

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved)
      ? saved.map((task) => ({
          ...task,
          category: ["School", "Tuition", "Home"].includes(task.category)
            ? task.category
            : "School",
          completed: Boolean(task.completed)
        }))
      : [];
  } catch (error) {
    return [];
  }
}

function updateFilterButtons(attribute, selectedValue) {
  document.querySelectorAll(`[${attribute}]`).forEach((button) => {
    button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === selectedValue));
  });
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadCelebratedMilestone() {
  const savedMilestone = Number.parseInt(
    localStorage.getItem(CELEBRATED_MILESTONE_KEY),
    10
  );
  if (Number.isInteger(savedMilestone) && savedMilestone >= 0) return savedMilestone;

  const completedCount = tasks.filter((task) => task.completed).length;
  const currentMilestone = Math.floor(
    (completedCount * POINTS_PER_TASK) / POINTS_PER_MILESTONE
  );
  localStorage.setItem(CELEBRATED_MILESTONE_KEY, String(currentMilestone));
  return currentMilestone;
}

function loadReminderState() {
  const savedState = localStorage.getItem(REMINDER_STATE_STORAGE_KEY);
  if (savedState) {
    try {
      const state = JSON.parse(savedState);
      const lastAt = Number(state.lastAt);
      if (Number.isFinite(lastAt) && lastAt > 0 && lastAt <= Date.now()) {
        return { lastAt, wasOverdue: Boolean(state.wasOverdue) };
      }
    } catch (error) {
      // Use the previous overdue-reminder timestamp if the new state is invalid.
    }
  }

  const legacyTime = Number(localStorage.getItem(LEGACY_OVERDUE_REMINDER_STORAGE_KEY));
  if (Number.isFinite(legacyTime) && legacyTime > 0 && legacyTime <= Date.now()) {
    return { lastAt: legacyTime, wasOverdue: true };
  }

  return { lastAt: 0, wasOverdue: false };
}

function getCompletedPoints() {
  return tasks.filter((task) => task.completed).length * POINTS_PER_TASK;
}

function formatDueDate(due) {
  return new Date(due).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function toDateTimeLocalValue(due) {
  const date = new Date(due);
  if (Number.isNaN(date.getTime())) return "";

  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return localDate.toISOString().slice(0, 16);
}

function renderTasks() {
  const completedCount = tasks.filter((task) => task.completed).length;
  pointsTotal.textContent = completedCount * POINTS_PER_TASK;
  renderPriorityTasks();

  const now = Date.now();
  const groups = {
    upcoming: [],
    overdue: [],
    completed: []
  };

  tasks.forEach((task) => {
    if (task.completed) {
      groups.completed.push(task);
    } else if (new Date(task.due).getTime() < now) {
      groups.overdue.push(task);
    } else {
      groups.upcoming.push(task);
    }
  });

  statusSections.forEach((section) => {
    const status = section.dataset.status;
    const isVisible = selectedStatus === status;
    section.hidden = !isVisible;

    if (isVisible) {
      renderStatusGroup(section.querySelector(".status-group"), groups[status], status);
    }
  });

  updateFilterButtons("data-filter-category", selectedCategory);
  updateFilterButtons("data-page-status", selectedStatus);
}

function renderPriorityTasks() {
  const unfinishedTasks = getUnfinishedTasks();

  renderPriorityTask(mostUrgentTask, unfinishedTasks[0], "No unfinished tasks.");
  renderPriorityTask(
    leastUrgentTask,
    unfinishedTasks[unfinishedTasks.length - 1],
    "No unfinished tasks."
  );
}

function getUnfinishedTasks() {
  return tasks
    .filter((task) => !task.completed)
    .sort((first, second) => new Date(first.due).getTime() - new Date(second.due).getTime());
}

function renderPriorityTask(container, task, emptyMessage) {
  container.replaceChildren();

  if (!task) {
    const empty = document.createElement("p");
    empty.textContent = emptyMessage;
    container.append(empty);
    return;
  }

  const name = document.createElement("p");
  name.className = "priority-task-name";
  name.textContent = task.name;

  const details = document.createElement("p");
  details.className = "priority-task-details";
  details.textContent = `${task.category} · Due ${formatDueDate(task.due)}`;

  container.append(name, details);
}

function renderStatusGroup(container, statusTasks, status) {
  container.replaceChildren();
  const categories = ["School", "Tuition", "Home"];

  const visibleCategories = selectedCategory === "all"
    ? categories
    : categories.filter((category) => category === selectedCategory);

  visibleCategories.forEach((category) => {
    const categoryTasks = statusTasks
      .filter((task) => task.category === category)
      .sort((first, second) => new Date(first.due).getTime() - new Date(second.due).getTime());

    const section = document.createElement("section");
    section.className = "category-section";
    section.dataset.category = category;
    section.dataset.status = status;

    const heading = document.createElement("h3");
    heading.textContent = `${category} (${categoryTasks.length})`;
    section.append(heading);

    if (categoryTasks.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-category";
      empty.textContent = "No tasks here.";
      section.append(empty);
    } else {
      const list = document.createElement("ul");
      list.className = "category-task-list";

      categoryTasks.forEach((task) => {
        list.append(createTaskElement(task, status));
      });

      section.append(list);
    }

    container.append(section);
  });
}

function createTaskElement(task, status) {
  const item = document.createElement("li");
  item.className = `task${status === "overdue" ? " overdue" : ""}${status === "completed" ? " completed" : ""}`;

  const name = document.createElement("span");
  name.className = "task-name";
  name.textContent = task.name;

  const due = document.createElement("span");
  due.className = "task-due";
  due.textContent = `${status === "completed" ? "Due: " : status === "overdue" ? "Overdue: " : "Due: "}${formatDueDate(task.due)}`;

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const completionButton = document.createElement("button");
  completionButton.type = "button";
  completionButton.className = task.completed
    ? "complete-button undo-complete-button"
    : "complete-button";
  completionButton.textContent = task.completed ? "Mark unfinished" : "Mark complete";
  completionButton.addEventListener("click", () => {
    setTaskCompleted(task.id, !task.completed);
  });

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "edit-due-button";
  editButton.textContent = "Change due";

  const editorId = `due-editor-${task.id}`;
  editButton.setAttribute("aria-controls", editorId);
  editButton.setAttribute("aria-expanded", "false");

  const dueEditor = document.createElement("div");
  dueEditor.id = editorId;
  dueEditor.className = "due-editor";
  dueEditor.hidden = true;

  const dateInputId = `due-input-${task.id}`;
  const dateLabel = document.createElement("label");
  dateLabel.htmlFor = dateInputId;
  dateLabel.textContent = "New due date and time";

  const dateInput = document.createElement("input");
  dateInput.id = dateInputId;
  dateInput.type = "datetime-local";
  dateInput.required = true;
  dateInput.value = toDateTimeLocalValue(task.due);

  const saveDueButton = document.createElement("button");
  saveDueButton.type = "button";
  saveDueButton.textContent = "Save date";
  saveDueButton.addEventListener("click", () => {
    if (!dateInput.value) {
      dateInput.reportValidity();
      return;
    }

    updateTaskDue(task.id, dateInput.value);
  });

  const cancelEditButton = document.createElement("button");
  cancelEditButton.type = "button";
  cancelEditButton.className = "cancel-edit-button";
  cancelEditButton.textContent = "Cancel";
  cancelEditButton.addEventListener("click", () => {
    dueEditor.hidden = true;
    editButton.setAttribute("aria-expanded", "false");
  });

  editButton.addEventListener("click", () => {
    dueEditor.hidden = !dueEditor.hidden;
    editButton.setAttribute("aria-expanded", String(!dueEditor.hidden));
    if (!dueEditor.hidden) dateInput.focus();
  });

  dueEditor.append(dateLabel, dateInput, saveDueButton, cancelEditButton);

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "delete-task-button";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  actions.append(completionButton, editButton, deleteButton, dueEditor);
  item.append(name, due, actions);
  return item;
}

function setTaskCompleted(taskId, completed) {
  const previousPoints = getCompletedPoints();
  tasks = tasks.map((task) =>
    task.id === taskId ? { ...task, completed } : task
  );
  saveTasks();
  renderTasks();
  celebratePointMilestone(previousPoints, getCompletedPoints());
  checkReminders();
}

function celebratePointMilestone(previousPoints, currentPoints) {
  const nextMilestone = (celebratedMilestone + 1) * POINTS_PER_MILESTONE;
  if (currentPoints <= previousPoints || currentPoints < nextMilestone) return;

  celebratedMilestone += 1;
  localStorage.setItem(CELEBRATED_MILESTONE_KEY, String(celebratedMilestone));
  birdMessage.textContent = `👍 Great job! You reached ${nextMilestone} points!`;
  birdReminder.classList.add("bird-celebration");
  showAchievementPopup(nextMilestone);
  playAchievementSound();

  clearTimeout(celebrationTimeout);
  celebrationTimeout = setTimeout(() => {
    birdMessage.textContent = DEFAULT_BIRD_MESSAGE;
    birdReminder.classList.remove("bird-celebration");
  }, 5000);
}

function showAchievementPopup(points) {
  achievementMessage.textContent = `You reached ${points} points! Great job!`;
  achievementPopup.hidden = false;
  achievementPopup.classList.add("is-visible");

  clearTimeout(achievementTimeout);
  achievementTimeout = setTimeout(dismissAchievementPopup, 5000);
}

function dismissAchievementPopup() {
  clearTimeout(achievementTimeout);
  achievementTimeout = undefined;
  achievementPopup.classList.remove("is-visible");
  achievementPopup.hidden = true;
}

function updateTaskDue(taskId, due) {
  tasks = tasks.map((task) =>
    task.id === taskId ? { ...task, due } : task
  );
  saveTasks();
  renderTasks();
  checkReminders();
}

function deleteTask(taskId) {
  const task = tasks.find((item) => item.id === taskId);
  if (!task || !window.confirm(`Delete "${task.name}"? This cannot be undone.`)) return;

  tasks = tasks.filter((item) => item.id !== taskId);
  saveTasks();
  renderTasks();
  checkReminders();
}

function playReminderSound() {
  if (!soundHasBeenEnabled) return;

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.value = 660;
  gain.gain.setValueAtTime(0.15, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, context.currentTime + 0.5);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.5);
}

function enableReminderSound() {
  soundHasBeenEnabled = true;
  playReminderSound();
}

function playAchievementSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const context = new AudioContext();
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startTime = context.currentTime + index * 0.13;

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.14, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.28);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.3);
  });

  setTimeout(() => context.close(), 1000);
}

function checkReminders() {
  const urgentTask = getUnfinishedTasks()[0];
  if (!urgentTask) return;

  const now = Date.now();
  const isOverdue = new Date(urgentTask.due).getTime() < now;
  if (!isOverdue && reminderState.lastAt === 0) {
    saveReminderState(now, false);
    return;
  }

  const reminderInterval = isOverdue
    ? OVERDUE_REMINDER_INTERVAL_MS
    : HOURLY_REMINDER_MS;
  const justBecameOverdue = isOverdue && !reminderState.wasOverdue;
  if (!justBecameOverdue && now - reminderState.lastAt < reminderInterval) return;

  showTaskReminder(urgentTask, true);
}

function showTaskReminder(task = getUnfinishedTasks()[0], playSound = false) {
  if (!task) return;

  const now = Date.now();
  const isOverdue = new Date(task.due).getTime() < now;
  const statusText = isOverdue ? "is overdue" : `is due ${formatDueDate(task.due)}`;
  reminderMessage.textContent =
    `"${task.name}" (${task.category}) ${statusText}. This is your most urgent unfinished task.`;

  if (typeof reminderDialog.showModal === "function" && !reminderDialog.open) {
    reminderDialog.showModal();
  }

  if (playSound) playReminderSound();
  saveReminderState(now, isOverdue);
}

function saveReminderState(lastAt, wasOverdue) {
  reminderState = { lastAt, wasOverdue };
  localStorage.setItem(REMINDER_STATE_STORAGE_KEY, JSON.stringify(reminderState));
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = nameInput.value.trim();
  const due = dueInput.value;
  if (!name || !due) return;

  tasks.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name,
    due,
    category: categoryInput.value,
    completed: false
  });

  saveTasks();
  form.reset();
  enableReminderSound();
  renderTasks();
  checkReminders();
});

closeReminder.addEventListener("click", () => {
  reminderDialog.close();
});

closeAchievement.addEventListener("click", dismissAchievementPopup);

openReminder.addEventListener("click", () => showTaskReminder());

document.querySelectorAll("[data-filter-category]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedCategory = button.dataset.filterCategory;
    renderTasks();
  });
});

document.querySelectorAll("[data-page-status]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedStatus = button.dataset.pageStatus;
    renderTasks();
  });
});

renderTasks();
checkReminders();
setInterval(() => {
  renderTasks();
  checkReminders();
}, 30 * 1000);
