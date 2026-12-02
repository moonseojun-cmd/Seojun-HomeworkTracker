const STORAGE_KEY = "homeworkTrackerTasks";
const POINTS_BALANCE_STORAGE_KEY = "homeworkTrackerPointsBalance";
const CELEBRATED_MILESTONE_KEY = "homeworkTrackerCelebratedMilestone";
const REMINDER_STATE_STORAGE_KEY = "homeworkTrackerReminderState";
const LEGACY_OVERDUE_REMINDER_STORAGE_KEY = "homeworkTrackerLastOverdueReminderAt";
const DEFAULT_BIRD_MESSAGE = "Don’t forget to complete your tasks!";
const form = document.querySelector("#homework-form");
const nameInput = document.querySelector("#homework-name");
const dueInput = document.querySelector("#homework-due");
const categoryInput = document.querySelector("#homework-category");
const pointsTotal = document.querySelector("#points-total");
const refreshPointsButton = document.querySelector("#refresh-points");
const resetPointsButton = document.querySelector("#reset-points");
const mostUrgentTask = document.querySelector("#most-urgent-task");
const leastUrgentTask = document.querySelector("#least-urgent-task");
const weeklyProgressPeriod = document.querySelector("#weekly-progress-period");
const weeklyProgressChart = document.querySelector("#weekly-progress-chart");
const weeklyProgressSummary = document.querySelector("#weekly-progress-summary");
const completionPie = document.querySelector("#completion-pie");
const completionPercentage = document.querySelector("#completion-percentage");
const completionSummary = document.querySelector("#completion-summary");
const completionEncouragement = document.querySelector(".completion-encouragement");
const completionBirdMessage = document.querySelector("#completion-bird-message");
const candyJar = document.querySelector("#candy-jar");
const jarCandies = [...document.querySelectorAll(".jar-candy")];
const completedTaskCount = document.querySelector("#completed-task-count");
const unfinishedTaskCount = document.querySelector("#unfinished-task-count");
const appViewButtons = [...document.querySelectorAll("[data-app-view]")];
const appViews = [...document.querySelectorAll(".app-view")];
const statusSections = [...document.querySelectorAll(".status-section")];
const reminderDialog = document.querySelector("#reminder-dialog");
const reminderMessage = document.querySelector("#reminder-message");
const closeReminder = document.querySelector("#close-reminder");
const deleteTaskDialog = document.querySelector("#delete-task-dialog");
const deleteTaskMessage = document.querySelector("#delete-task-message");
const cancelDeleteTask = document.querySelector("#cancel-delete-task");
const confirmDeleteTask = document.querySelector("#confirm-delete-task");
const openReminder = document.querySelector("#open-reminder");
const birdReminder = document.querySelector(".bird-reminder");
const birdMessage = document.querySelector("#bird-message");
const achievementPopup = document.querySelector("#achievement-popup");
const achievementMessage = document.querySelector("#achievement-message");
const closeAchievement = document.querySelector("#close-achievement");

const POINTS_PER_TASK = 10;
const POINTS_PER_MILESTONE = 30;
const FULL_JAR_BONUS_POINTS = 20;
const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;
const REMINDER_INTERVAL_MS = 5 * 60 * 1000;
let tasks = loadTasks();
let pointsBalance = loadPointsBalance();
let selectedCategory = "all";
let selectedStatus = "upcoming";
let celebratedMilestone = loadCelebratedMilestone();
let soundHasBeenEnabled = false;
let reminderAudioContext;
let reminderState = loadReminderState();
let celebrationTimeout;
let achievementTimeout;
let pendingDeleteTaskId = null;

const popupBird = birdReminder.querySelector(".reminder-bird").cloneNode(true);
popupBird.classList.remove("reminder-bird");
popupBird.classList.add("achievement-bird");
popupBird.setAttribute("aria-hidden", "true");
achievementPopup.prepend(popupBird);

const completionBird = birdReminder.querySelector(".reminder-bird").cloneNode(true);
completionBird.classList.remove("reminder-bird");
completionBird.classList.add("completion-bird");
completionBird.setAttribute("aria-hidden", "true");
completionEncouragement.prepend(completionBird);

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved)
      ? saved.map((task) => ({
          ...task,
          category: ["School", "Tuition", "Home"].includes(task.category)
            ? task.category
            : "School",
          completed: Boolean(task.completed),
          completedAt: task.completed &&
            typeof task.completedAt === "string" &&
            Number.isFinite(Date.parse(task.completedAt))
            ? task.completedAt
            : null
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
        const taskId = state.taskId === null || state.taskId === undefined
          ? null
          : String(state.taskId);
        return { lastAt, taskId };
      }
    } catch (error) {
      // Use the previous overdue-reminder timestamp if the new state is invalid.
    }
  }

  const legacyTime = Number(localStorage.getItem(LEGACY_OVERDUE_REMINDER_STORAGE_KEY));
  if (Number.isFinite(legacyTime) && legacyTime > 0 && legacyTime <= Date.now()) {
    return { lastAt: legacyTime, taskId: null };
  }

  return { lastAt: 0, taskId: null };
}

function getCompletedPoints() {
  return tasks.filter((task) => task.completed).length * POINTS_PER_TASK;
}

function loadPointsBalance() {
  const savedBalance = localStorage.getItem(POINTS_BALANCE_STORAGE_KEY);
  if (savedBalance !== null) {
    const balance = Number(savedBalance);
    if (Number.isInteger(balance) && balance >= 0) return balance;
  }

  const initialBalance = getCompletedPoints();
  localStorage.setItem(POINTS_BALANCE_STORAGE_KEY, String(initialBalance));
  return initialBalance;
}

function savePointsBalance() {
  localStorage.setItem(POINTS_BALANCE_STORAGE_KEY, String(pointsBalance));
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
  pointsTotal.textContent = pointsBalance;
  resetPointsButton.disabled = pointsBalance === 0;
  renderPriorityTasks();
  renderWeeklyProgress();
  renderCompletionProgress();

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

function showAppView(viewName) {
  const activeViewId = `${viewName}-view`;
  appViews.forEach((view) => {
    view.hidden = view.id !== activeViewId;
  });
  appViewButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.appView === viewName));
  });
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderWeeklyProgress() {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
  const counts = new Map(days.map((date) => [getLocalDateKey(date), 0]));

  tasks.forEach((task) => {
    if (!task.completed || !task.completedAt) return;
    const completedAt = new Date(task.completedAt);
    if (Number.isNaN(completedAt.getTime())) return;

    const dayKey = getLocalDateKey(completedAt);
    if (counts.has(dayKey)) counts.set(dayKey, counts.get(dayKey) + 1);
  });

  const totalCompleted = [...counts.values()].reduce((total, count) => total + count, 0);
  const maxCount = Math.max(1, ...counts.values());
  const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const shortWeekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const formatRangeDate = (date, includeYear = false) => date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {})
  });

  weeklyProgressPeriod.textContent =
    `${formatRangeDate(days[0])} – ${formatRangeDate(days[6], true)}`;
  weeklyProgressChart.setAttribute(
    "aria-label",
    `Tasks completed this week: ${weekdayNames.map((day, index) =>
      `${day}: ${counts.get(getLocalDateKey(days[index]))}`
    ).join(", ")}`
  );
  weeklyProgressChart.replaceChildren();

  days.forEach((date, index) => {
    const count = counts.get(getLocalDateKey(date));
    const day = document.createElement("div");
    day.className = "weekly-progress-day";
    day.setAttribute("aria-hidden", "true");

    const countLabel = document.createElement("span");
    countLabel.className = "weekly-progress-count";
    countLabel.textContent = count;

    const track = document.createElement("div");
    track.className = "weekly-progress-bar-track";

    const bar = document.createElement("span");
    bar.className = "weekly-progress-bar";
    bar.style.height = `${(count / maxCount) * 100}%`;
    track.append(bar);

    const dayLabel = document.createElement("span");
    dayLabel.className = "weekly-progress-day-label";
    dayLabel.textContent = shortWeekdayNames[index];

    day.append(countLabel, track, dayLabel);
    weeklyProgressChart.append(day);
  });

  weeklyProgressSummary.textContent = totalCompleted === 1
    ? "1 task completed this week."
    : `${totalCompleted} tasks completed this week.`;
}

function renderCompletionProgress() {
  const completedCount = tasks.filter((task) => task.completed).length;
  const unfinishedCount = tasks.length - completedCount;
  const percentage = tasks.length === 0
    ? 0
    : Math.round((completedCount / tasks.length) * 100);

  completionPercentage.textContent = `${percentage}%`;
  completionSummary.textContent = tasks.length === 0
    ? "No tasks yet. Add a task to start tracking your progress."
    : `${completedCount} of ${tasks.length} tasks completed.`;
  completionBirdMessage.textContent = tasks.length === 0
    ? "Let’s add a task and get started!"
    : percentage === 100
      ? "Amazing! Every task is complete!"
      : percentage >= 50
        ? "Great progress! Keep going!"
        : "You’ve got this! Pick a task and get started!";
  completedTaskCount.textContent = completedCount;
  unfinishedTaskCount.textContent = unfinishedCount;
  completionPie.style.setProperty("--completion-angle", `${percentage * 3.6}deg`);
  completionPie.setAttribute(
    "aria-label",
    `${percentage}% complete: ${completedCount} completed, ${unfinishedCount} unfinished`
  );
  const visibleCandyCount = Math.ceil(percentage / 10);
  jarCandies.forEach((candy, index) => {
    candy.hidden = index >= visibleCandyCount;
  });
  candyJar.setAttribute(
    "aria-label",
    `Candy jar is ${percentage}% full, matching ${completedCount} of ${tasks.length} tasks completed`
  );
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

  const categoryButton = document.createElement("button");
  categoryButton.type = "button";
  categoryButton.className = "edit-category-button";
  categoryButton.textContent = "Change category";

  const categoryEditorId = `category-editor-${task.id}`;
  categoryButton.setAttribute("aria-controls", categoryEditorId);
  categoryButton.setAttribute("aria-expanded", "false");

  const categoryEditor = document.createElement("div");
  categoryEditor.id = categoryEditorId;
  categoryEditor.className = "category-editor";
  categoryEditor.hidden = true;

  const categoryInputId = `category-input-${task.id}`;
  const categoryLabel = document.createElement("label");
  categoryLabel.htmlFor = categoryInputId;
  categoryLabel.textContent = "New category";

  const categorySelect = document.createElement("select");
  categorySelect.id = categoryInputId;
  ["School", "Tuition", "Home"].forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categorySelect.append(option);
  });
  categorySelect.value = task.category;

  const saveCategoryButton = document.createElement("button");
  saveCategoryButton.type = "button";
  saveCategoryButton.textContent = "Save category";
  saveCategoryButton.addEventListener("click", () => {
    updateTaskCategory(task.id, categorySelect.value);
  });

  const cancelCategoryButton = document.createElement("button");
  cancelCategoryButton.type = "button";
  cancelCategoryButton.className = "cancel-edit-button";
  cancelCategoryButton.textContent = "Cancel";
  cancelCategoryButton.addEventListener("click", () => {
    categoryEditor.hidden = true;
    categoryButton.setAttribute("aria-expanded", "false");
  });

  categoryButton.addEventListener("click", () => {
    categoryEditor.hidden = !categoryEditor.hidden;
    categoryButton.setAttribute("aria-expanded", String(!categoryEditor.hidden));
    if (!categoryEditor.hidden) categorySelect.focus();
  });

  categoryEditor.append(categoryLabel, categorySelect, saveCategoryButton, cancelCategoryButton);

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
  deleteButton.addEventListener("click", () => requestTaskDeletion(task.id));

  actions.append(completionButton, categoryButton, editButton, deleteButton, categoryEditor, dueEditor);
  item.append(name, due, actions);
  return item;
}

function setTaskCompleted(taskId, completed) {
  const previousPoints = getCompletedPoints();
  const completedAt = completed ? new Date().toISOString() : null;
  tasks = tasks.map((task) =>
    task.id === taskId ? { ...task, completed, completedAt } : task
  );
  pointsBalance = Math.max(0, pointsBalance + (completed ? POINTS_PER_TASK : -POINTS_PER_TASK));

  const earnedFullJarBonus = completed &&
    tasks.length > 0 &&
    tasks.every((task) => task.completed) &&
    tasks.some((task) => !task.completionBonusAwarded);

  if (earnedFullJarBonus) {
    pointsBalance += FULL_JAR_BONUS_POINTS;
    tasks = tasks.map((task) => ({ ...task, completionBonusAwarded: true }));
  }

  saveTasks();
  savePointsBalance();
  renderTasks();
  if (earnedFullJarBonus) {
    completionBirdMessage.textContent = `Candy jar full! You earned ${FULL_JAR_BONUS_POINTS} bonus points!`;
  }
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

function updateTaskCategory(taskId, category) {
  if (!["School", "Tuition", "Home"].includes(category)) return;

  tasks = tasks.map((task) =>
    task.id === taskId ? { ...task, category } : task
  );
  saveTasks();
  renderTasks();
}

function deleteTask(taskId) {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return;

  tasks = tasks.filter((item) => item.id !== taskId);
  saveTasks();
  renderTasks();
  checkReminders();
}

function requestTaskDeletion(taskId) {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return;

  pendingDeleteTaskId = taskId;
  deleteTaskMessage.textContent = `Delete "${task.name}"? This cannot be undone.`;
  deleteTaskDialog.showModal();
}

function playReminderSound() {
  if (!soundHasBeenEnabled || !reminderAudioContext) return;

  const context = reminderAudioContext;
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
  allowReminderSound();
  playReminderSound();
}

function allowReminderSound() {
  soundHasBeenEnabled = true;

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  if (!reminderAudioContext || reminderAudioContext.state === "closed") {
    reminderAudioContext = new AudioContext();
  }

  if (reminderAudioContext.state === "suspended") {
    reminderAudioContext.resume().catch((error) => {
      console.error("Reminder sound could not be enabled.", error);
    });
  }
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
  const dueAt = new Date(urgentTask.due).getTime();
  if (!Number.isFinite(dueAt) || dueAt - now > REMINDER_WINDOW_MS) return;
  if (
    String(reminderState.taskId) === String(urgentTask.id) &&
    now - reminderState.lastAt < REMINDER_INTERVAL_MS
  ) return;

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
  saveReminderState(now, task.id);
}

function saveReminderState(lastAt, taskId) {
  reminderState = { lastAt, taskId: String(taskId) };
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

cancelDeleteTask.addEventListener("click", () => {
  pendingDeleteTaskId = null;
  deleteTaskDialog.close();
});

confirmDeleteTask.addEventListener("click", () => {
  const taskId = pendingDeleteTaskId;
  if (taskId === null) return;

  pendingDeleteTaskId = null;
  deleteTaskDialog.close();
  deleteTask(taskId);
});

deleteTaskDialog.addEventListener("close", () => {
  pendingDeleteTaskId = null;
});

refreshPointsButton.addEventListener("click", () => {
  pointsBalance = getCompletedPoints();
  savePointsBalance();
  renderTasks();
});

resetPointsButton.addEventListener("click", () => {
  if (
    pointsBalance === 0 ||
    !window.confirm("Reset your points to 0? Your completed tasks will stay completed.")
  ) return;

  pointsBalance = 0;
  savePointsBalance();
  renderTasks();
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

appViewButtons.forEach((button) => {
  button.addEventListener("click", () => showAppView(button.dataset.appView));
});

document.addEventListener("pointerdown", allowReminderSound, { once: true });
document.addEventListener("keydown", allowReminderSound, { once: true });

showAppView("tasks");
renderTasks();
checkReminders();
setInterval(() => {
  renderTasks();
  checkReminders();
}, 30 * 1000);
