(() => {
  "use strict";

  const STORAGE_KEY = "daylight.personal-assistant.v1";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const createSampleNotifications = () => [
    { id: "task-added", type: "success", title: "Task Added Successfully", message: "Your Python Practice task has been added.", timestamp: "Just now.", read: false },
    { id: "upcoming-reminder", type: "reminder", title: "Upcoming Reminder", message: "Your Java Practice starts in 15 minutes.", timestamp: "Reminder.", read: false },
    { id: "event-scheduled", type: "event", title: "Event Scheduled", message: "Your meeting has been scheduled successfully.", timestamp: "Today.", read: false }
  ];
  const localISO = (date) => {
    const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return adjusted.toISOString().slice(0, 10);
  };
  const shiftDate = (amount) => {
    const date = new Date();
    date.setDate(date.getDate() + amount);
    return localISO(date);
  };
  const todayISO = () => localISO(new Date());
  const uid = () => globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const formatDate = (value, options = { month: "short", day: "numeric" }) => {
    if (!value) return "No date";
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? "No date" : date.toLocaleDateString(undefined, options);
  };
  const formatTime = (value) => {
    if (!value) return "Any time";
    const [hours, minutes] = value.split(":").map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  };
  const dateLabel = (value) => value === todayISO() ? "Today" : value === shiftDate(1) ? "Tomorrow" : formatDate(value, { weekday: "short", month: "short", day: "numeric" });

  function createSamples() {
    return {
      profile: { name: "Manas", email: "" },
      preferences: { reminders: true, theme: "light" },
      tasks: [
        { id: uid(), title: "Review project proposal", date: todayISO(), time: "10:00", priority: "high", notes: "Take a look at the latest draft.", completed: false },
        { id: uid(), title: "Reply to design feedback", date: todayISO(), time: "13:30", priority: "medium", notes: "", completed: false },
        { id: uid(), title: "Plan the week ahead", date: shiftDate(1), time: "09:00", priority: "low", notes: "", completed: false },
        { id: uid(), title: "Send updated budget", date: shiftDate(2), time: "15:00", priority: "high", notes: "", completed: true }
      ],
      events: [
        { id: uid(), title: "Creative sync", date: todayISO(), time: "15:00", notes: "Weekly team catch-up." },
        { id: uid(), title: "Coffee with Alex", date: shiftDate(1), time: "11:30", notes: "" }
      ],
      notifications: createSampleNotifications()
    };
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return createSamples();
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.events)) throw new Error("Saved data is incomplete.");
      return {
        profile: { name: "Manas", email: "", ...(parsed.profile || {}) },
        preferences: { reminders: true, theme: "light", ...(parsed.preferences || {}) },
        tasks: parsed.tasks,
        events: parsed.events,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : createSampleNotifications()
      };
    } catch (error) {
      console.error("Could not load saved Daylight data.", error);
      return createSamples();
    }
  }

  let state = loadState();
  let calendar = null;
  let pendingChange = null;
  let toastTimer;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error("Could not save Daylight data.", error);
      showToast("Your browser could not save this change. Check local storage settings.", true);
      return false;
    }
    return true;
  }

  function showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.className = `toast${isError ? " error" : ""}`;
    toast.textContent = message;
    $("#toastRegion").append(toast);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.remove(), 3500);
  }

  function openView(name) {
    const view = document.getElementById(`view-${name}`);
    if (!view) return;
    $$(".view-panel").forEach((panel) => panel.classList.toggle("active", panel === view));
    $$(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
    $("#pageCrumb").textContent = ({ dashboard: "Dashboard", tasks: "My Tasks", calendar: "Calendar", assistant: "AI Assistant", notifications: "Personal Task Assistant", settings: "Settings" })[name] || name;
    $("#topBreadcrumb").classList.toggle("notification-header", name === "notifications");
    $("#notificationDropdown").hidden = true;
    $("#topNotifications").setAttribute("aria-expanded", "false");
    if (name === "calendar") window.setTimeout(() => calendar?.updateSize(), 30);
    $("#sidebar").classList.remove("open");
    $("#mobileScrim").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function taskById(id) { return state.tasks.find((task) => task.id === id); }
  function eventById(id) { return state.events.find((event) => event.id === id); }

  function renderDashboard() {
    const completed = state.tasks.filter((task) => task.completed).length;
    const pending = state.tasks.length - completed;
    const percent = state.tasks.length ? Math.round((completed / state.tasks.length) * 100) : 0;
    $("#statTotal").textContent = state.tasks.length;
    $("#statCompleted").textContent = completed;
    $("#statPending").textContent = pending;
    $("#statEvents").textContent = state.events.length;
    $("#completedNote").textContent = percent ? `${percent}% of all your tasks` : "A clean slate";
    $("#progressPercent").textContent = `${percent}%`;
    $("#progressRing").style.background = `conic-gradient(#8978e8 ${percent * 3.6}deg, #efedf8 ${percent * 3.6}deg)`;
    $("#legendDone").textContent = completed;
    $("#legendPending").textContent = pending;
    $("#tipProgress").style.width = `${percent}%`;
    $("#navTaskCount").textContent = pending;
    const todayTasks = state.tasks.filter((task) => task.date === todayISO()).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    $("#todayTasks").innerHTML = todayTasks.slice(0, 5).map((task) => `
      <div class="today-task-row">
        <button class="check-button${task.completed ? " is-complete" : ""}" data-action="toggle-task" data-id="${escapeHtml(task.id)}" aria-label="${task.completed ? "Mark as pending" : "Mark as complete"}">${task.completed ? "✓" : ""}</button>
        <span class="priority-dot ${escapeHtml(task.priority)}"></span>
        <span class="today-task-title${task.completed ? " is-complete" : ""}">${escapeHtml(task.title)}</span>
        <span class="task-time">${escapeHtml(formatTime(task.time))}</span>
      </div>`).join("");
    $("#todayEmpty").hidden = todayTasks.length > 0;
    const upcoming = [
      ...state.tasks.filter((task) => !task.completed).map((item) => ({ ...item, kind: "task" })),
      ...state.events.map((item) => ({ ...item, kind: "event" }))
    ].filter((item) => item.date >= todayISO()).sort((a, b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`)).slice(0, 4);
    $("#upcomingList").innerHTML = upcoming.length ? upcoming.map((item) => `
      <div class="upcoming-item"><div class="date-tile"><strong>${escapeHtml(new Date(`${item.date}T12:00:00`).getDate())}</strong><span>${escapeHtml(formatDate(item.date, { month: "short" }))}</span></div>
      <i class="event-mark${item.kind === "task" ? " task-mark" : ""}"></i><div class="upcoming-meta"><strong>${escapeHtml(item.title)}</strong><span>${item.kind === "task" ? "Task" : "Event"} · ${escapeHtml(formatTime(item.time))}</span></div></div>`).join("") : `<div class="empty-state compact-empty"><span>✦</span><p>Nothing scheduled just yet.</p></div>`;
  }

  function renderTasks() {
    const query = $("#taskSearch").value.trim().toLowerCase();
    const status = $("#taskFilter").value;
    const priority = $("#priorityFilter").value;
    const tasks = [...state.tasks].filter((task) => {
      const matchesQuery = `${task.title} ${task.notes || ""}`.toLowerCase().includes(query);
      return matchesQuery && (status === "all" || (status === "completed") === task.completed) && (priority === "all" || task.priority === priority);
    }).sort((a, b) => `${a.completed}-${a.date}-${a.time || ""}`.localeCompare(`${b.completed}-${b.date}-${b.time || ""}`));
    $("#taskList").innerHTML = tasks.map((task) => `
      <div class="task-row">
        <div class="task-name-cell"><button class="check-button${task.completed ? " is-complete" : ""}" data-action="toggle-task" data-id="${escapeHtml(task.id)}" aria-label="${task.completed ? "Mark as pending" : "Mark as complete"}">${task.completed ? "✓" : ""}</button><div><strong${task.completed ? ' style="text-decoration:line-through;color:#aaa9b5"' : ""}>${escapeHtml(task.title)}</strong>${task.notes ? `<small>${escapeHtml(task.notes)}</small>` : ""}</div></div>
        <span class="due-cell">${escapeHtml(dateLabel(task.date))}${task.time ? ` · ${escapeHtml(formatTime(task.time))}` : ""}</span>
        <span class="priority-cell"><span class="priority-label ${escapeHtml(task.priority)}"><i class="priority-dot ${escapeHtml(task.priority)}"></i>${escapeHtml(task.priority)}</span></span>
        <span class="status-cell"><span class="status-label ${task.completed ? "completed" : "pending"}">${task.completed ? "Completed" : "Pending"}</span></span>
        <span class="row-actions"><button class="row-action" data-action="edit-task" data-id="${escapeHtml(task.id)}" aria-label="Edit ${escapeHtml(task.title)}">✎</button><button class="row-action delete" data-action="delete-task" data-id="${escapeHtml(task.id)}" aria-label="Delete ${escapeHtml(task.title)}">×</button></span>
      </div>`).join("");
    $("#taskEmpty").hidden = tasks.length > 0;
    $("#navTaskCount").textContent = state.tasks.filter((task) => !task.completed).length;
  }

  function notificationIcon(type) {
    const paths = {
      success: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16.5 9"/>',
      reminder: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      event: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[type] || paths.event}</svg>`;
  }

  function notificationCard(notification, compact = false) {
    return `<article class="notification-card${notification.read ? " is-read" : ""}${compact ? " compact-notification" : ""}">
      <span class="notification-icon ${escapeHtml(notification.type)}">${notificationIcon(notification.type)}</span>
      <div class="notification-copy">
        <strong>${escapeHtml(notification.title)}</strong>
        <p>${escapeHtml(notification.message)}</p>
        <span class="notification-time">${escapeHtml(notification.timestamp)}</span>
      </div>
      ${notification.read ? '<span class="read-indicator">Read</span>' : `<button class="mark-read-button" type="button" data-notification-action="read" data-id="${escapeHtml(notification.id)}">Mark as Read</button>`}
    </article>`;
  }

  function renderNotifications() {
    const items = state.notifications;
    const unreadCount = items.filter((item) => !item.read).length;
    $("#notificationList").innerHTML = items.map((item) => notificationCard(item)).join("");
    $("#dropdownNotificationList").innerHTML = items.map((item) => notificationCard(item, true)).join("");
    $("#notificationEmpty").hidden = items.length > 0;
    $("#dropdownNotificationEmpty").hidden = items.length > 0;
    $("#notificationSummary").textContent = `${items.length} notification${items.length === 1 ? "" : "s"}`;
    $("#notificationCount").textContent = unreadCount;
    $("#notificationCount").hidden = unreadCount === 0;
    $("#topNotificationBadge").textContent = unreadCount;
    $("#topNotificationBadge").hidden = unreadCount === 0;
  }

  function handleNotificationAction(action, id) {
    if (action === "read") {
      const notification = state.notifications.find((item) => item.id === id);
      if (!notification || notification.read) return;
      notification.read = true;
      if (!saveState()) {
        notification.read = false;
        return;
      }
      renderNotifications();
      return;
    }
    if (action === "clear") {
      if (!state.notifications.length) return;
      const previousNotifications = state.notifications;
      state.notifications = [];
      if (!saveState()) {
        state.notifications = previousNotifications;
        return;
      }
      renderNotifications();
      showToast("Notifications cleared.");
    }
  }

  function renderCalendar() {
    if (!calendar || typeof calendar.refetchEvents !== "function") return;
    calendar.removeAllEvents();
    const entries = [
      ...state.tasks.map((task) => ({ id: `task:${task.id}`, title: `${task.completed ? "✓ " : ""}${task.title}`, start: task.time ? `${task.date}T${task.time}` : task.date, allDay: !task.time, backgroundColor: task.completed ? "#a7a3bc" : "#8a78e2", borderColor: "transparent", extendedProps: { kind: "task", itemId: task.id } })),
      ...state.events.map((event) => ({ id: `event:${event.id}`, title: event.title, start: event.time ? `${event.date}T${event.time}` : event.date, allDay: !event.time, backgroundColor: "#6da1dc", borderColor: "transparent", extendedProps: { kind: "event", itemId: event.id } }))
    ];
    calendar.addEventSource(entries);
  }

  function renderAll() {
    const name = state.profile.name || "Friend";
    $("#welcomeName").textContent = name;
    $("#sidebarName").textContent = name;
    $("#sidebarAvatar").textContent = name.charAt(0).toUpperCase();
    $("#topAvatar").textContent = name.charAt(0).toUpperCase();
    $("#profileName").value = state.profile.name || "";
    $("#profileEmail").value = state.profile.email || "";
    $("#reminderSetting").checked = state.preferences.reminders;
    $("#themeSetting").value = state.preferences.theme || "light";
    document.body.classList.toggle("theme-dark", state.preferences.theme === "dark");
    const hour = new Date().getHours();
    $("#greeting").textContent = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    $("#todayLabel").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    $("#welcomeDate").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
    renderDashboard();
    renderTasks();
    renderNotifications();
    renderCalendar();
  }

  function initializeCalendar() {
    const calendarNode = $("#calendar");
    if (typeof FullCalendar === "undefined") {
      $("#calendarFallback").hidden = false;
      $("#calendarFallback").innerHTML = `<div class="empty-state"><span>▦</span><h3>Calendar library unavailable</h3><p>Check your internet connection to load the FullCalendar view. You can still add and manage events.</p></div>`;
      calendarNode.hidden = true;
      return;
    }
    calendar = new FullCalendar.Calendar(calendarNode, {
      initialView: "dayGridMonth",
      height: "auto",
      headerToolbar: { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" },
      buttonText: { today: "Today", month: "Month", week: "Week", day: "Day" },
      selectable: true,
      selectMirror: true,
      dayMaxEvents: 3,
      navLinks: true,
      dateClick(info) { openEditor("event", null, { date: info.dateStr.slice(0, 10) }); },
      select(info) {
        openEditor("event", null, { date: info.startStr.slice(0, 10), time: info.allDay ? "" : info.start.toTimeString().slice(0, 5) });
        calendar.unselect();
      },
      eventClick(info) {
        const { kind, itemId } = info.event.extendedProps;
        if (kind === "task") openEditor("task", taskById(itemId));
        if (kind === "event") openEditor("event", eventById(itemId));
      },
      eventDidMount(info) { info.el.title = `${info.event.title} · Select to edit (confirmation required)`; }
    });
    calendar.render();
    renderCalendar();
  }

  function openEditor(kind, item = null, defaults = {}) {
    $("#editorKind").value = kind;
    $("#editorId").value = item?.id || "";
    $("#editorAction").value = item ? "edit" : "add";
    $("#editorTitle").textContent = `${item ? "Edit" : "Add"} ${kind}`;
    $("#editorSubtitle").textContent = "Review the details, then confirm before anything is saved.";
    $("#itemTitle").value = item?.title || "";
    $("#itemDate").value = item?.date || defaults.date || todayISO();
    $("#itemTime").value = item?.time || defaults.time || "";
    $("#itemPriority").value = item?.priority || "medium";
    $("#itemNotes").value = item?.notes || "";
    $("#priorityField").hidden = kind !== "task";
    $("#editorDelete").hidden = !item;
    $("#itemTitle").focus();
    $("#editorBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeEditor() {
    $("#editorBackdrop").hidden = true;
    if ($("#confirmBackdrop").hidden) document.body.style.overflow = "";
  }

  function summaryHTML(item, kind, action) {
    const actionLabel = action === "delete" ? "Delete" : action === "complete" ? "Mark completed" : action === "reopen" ? "Mark pending" : action === "add" ? "Add" : "Update";
    return `<div class="summary-row"><span>${kind === "task" ? "Task" : "Event"}</span><strong>${escapeHtml(item.title)}</strong></div>
      <div class="summary-row"><span>Date</span><strong>${escapeHtml(formatDate(item.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</strong></div>
      <div class="summary-row"><span>Time</span><strong>${escapeHtml(formatTime(item.time))}</strong></div>
      ${kind === "task" ? `<div class="summary-row"><span>Priority</span><strong>${escapeHtml(item.priority || "medium")}</strong></div>` : ""}
      ${action === "delete" ? `<div class="summary-row"><span>Action</span><strong>${actionLabel} permanently</strong></div>` : ""}`;
  }

  function requestConfirmation({ action, kind, item, originalId = null, source = "manual" }) {
    pendingChange = { action, kind, item: { ...item }, originalId, source };
    const messages = {
      add: `You’re about to add this ${kind}. It won’t be saved unless you confirm.`,
      edit: `You’re about to update this ${kind}. Review the details before confirming.`,
      delete: `This ${kind} will be removed only if you confirm. This can’t be undone.`,
      complete: "This task will be marked complete only if you confirm.",
      reopen: "This task will be marked pending only if you confirm."
    };
    $("#confirmTitle").textContent = action === "delete" ? `Delete this ${kind}?` : action === "add" ? `Add this ${kind}?` : action === "edit" ? `Save these changes?` : "Change task status?";
    $("#confirmMessage").textContent = messages[action];
    $("#confirmSummary").innerHTML = summaryHTML(item, kind, action);
    $("#confirmBackdrop").dataset.action = action;
    $("#approveConfirmation").textContent = action === "delete" ? "Confirm delete" : action === "edit" ? "Confirm changes" : action === "add" ? "Confirm and save" : "Confirm";
    $("#confirmBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function completeConfirmation() {
    if (!pendingChange) return;
    const { action, kind, item, originalId } = pendingChange;
    if (action === "reset") return;
    const previousState = JSON.stringify(state);
    if (action === "delete") {
      if (kind === "task") state.tasks = state.tasks.filter((task) => task.id !== originalId);
      else state.events = state.events.filter((event) => event.id !== originalId);
    } else if (action === "complete" || action === "reopen") {
      const task = taskById(originalId);
      if (!task) { showToast("This task no longer exists.", true); return; }
      task.completed = action === "complete";
    } else {
      const target = kind === "task" ? state.tasks : state.events;
      if (action === "edit") {
        const index = target.findIndex((entry) => entry.id === originalId);
        if (index < 0) { showToast(`This ${kind} no longer exists.`, true); return; }
        target[index] = { ...target[index], ...item, id: originalId };
      } else {
        target.unshift({ ...item, id: uid() });
      }
    }
    if (!saveState()) {
      state = JSON.parse(previousState);
      return;
    }
    $("#confirmBackdrop").hidden = true;
    $("#editorBackdrop").hidden = true;
    document.body.style.overflow = "";
    pendingChange = null;
    renderAll();
    showToast(action === "delete" ? `${kind[0].toUpperCase()}${kind.slice(1)} deleted.` : action === "edit" ? `${kind[0].toUpperCase()}${kind.slice(1)} updated.` : action === "add" ? `${kind[0].toUpperCase()}${kind.slice(1)} added.` : `Task marked ${action === "complete" ? "complete" : "pending"}.`);
    if (kind === "task") openView("tasks");
  }

  function submitEditor(event) {
    event.preventDefault();
    if (!$("#editorForm").reportValidity()) return;
    const kind = $("#editorKind").value;
    const action = $("#editorAction").value;
    const id = $("#editorId").value;
    const item = {
      title: $("#itemTitle").value.trim(),
      date: $("#itemDate").value,
      time: $("#itemTime").value,
      notes: $("#itemNotes").value.trim()
    };
    if (kind === "task") {
      item.priority = $("#itemPriority").value;
      item.completed = action === "edit" ? Boolean(taskById(id)?.completed) : false;
    }
    if (!item.title || !item.date) { showToast("Please provide a name and date.", true); return; }
    closeEditor();
    requestConfirmation({ action, kind, item, originalId: id || null });
  }

  function taskStatusConfirmation(id) {
    const task = taskById(id);
    if (!task) return;
    requestConfirmation({ action: task.completed ? "reopen" : "complete", kind: "task", item: task, originalId: id });
  }

  function deleteConfirmation(kind, id) {
    const item = kind === "task" ? taskById(id) : eventById(id);
    if (item) requestConfirmation({ action: "delete", kind, item, originalId: id });
  }

  function parseDateFromText(text) {
    const lower = text.toLowerCase();
    if (/\btomorrow\b/.test(lower)) return shiftDate(1);
    if (/\btoday\b/.test(lower)) return todayISO();
    const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const match = weekdays.findIndex((day) => new RegExp(`\\b${day}\\b`).test(lower));
    if (match >= 0) {
      const now = new Date();
      let diff = (match - now.getDay() + 7) % 7;
      if (diff === 0 || /\bnext\b/.test(lower)) diff += 7;
      return shiftDate(diff);
    }
    const dateMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    return dateMatch ? dateMatch[1] : null;
  }

  function parseTimeFromText(text) {
    const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
    if (!match) return "";
    let hours = Number(match[1]) % 12;
    if (/p/i.test(match[3])) hours += 12;
    return `${String(hours).padStart(2, "0")}:${match[2] || "00"}`;
  }

  function assistantReply(text) {
    const lower = text.toLowerCase();
    if (/\btoday\b/.test(lower) && /\b(what|my|schedule|agenda)\b/.test(lower) && !/\b(pending|unfinished|incomplete)\b/.test(lower) && !/\b(add|create|schedule a|book)\b/.test(lower)) {
      const entries = [
        ...state.tasks.filter((task) => task.date === todayISO()).map((item) => ({ ...item, kind: "Task" })),
        ...state.events.filter((event) => event.date === todayISO()).map((item) => ({ ...item, kind: "Event" }))
      ].sort((a, b) => (a.time || "").localeCompare(b.time || ""));
      return entries.length ? `Here’s what’s on your schedule today:\n${entries.map((item) => `• ${item.time ? `${formatTime(item.time)} — ` : ""}${item.title} (${item.kind}${item.completed ? ", completed" : ""})`).join("\n")}` : "Your schedule is clear today. No tasks or events are listed.";
    }
    if (/\b(pending|incomplete|unfinished)\b/.test(lower) || /\b(show|list|what).*(tasks|to.?dos)\b/.test(lower)) {
      const pending = state.tasks.filter((task) => !task.completed);
      if (/\btoday\b/.test(lower)) {
        const todayTasks = pending.filter((task) => task.date === todayISO());
        return todayTasks.length ? `Your pending tasks for today:\n${todayTasks.map((task) => `• ${task.title}${task.time ? ` — ${formatTime(task.time)}` : ""}`).join("\n")}` : "You don’t have any pending tasks for today.";
      }
      return pending.length ? `You have ${pending.length} pending task${pending.length === 1 ? "" : "s"}:\n${pending.slice(0, 8).map((task) => `• ${task.title} — ${dateLabel(task.date)}`).join("\n")}` : "You don’t have any pending tasks. Nice work!";
    }
    if (/\b(today|schedule|agenda)\b/.test(lower) && /\b(what|my|today|schedule|agenda)\b/.test(lower) && !/\b(add|create|schedule a|book)\b/.test(lower)) {
      const entries = [
        ...state.tasks.filter((task) => task.date === todayISO()).map((item) => ({ ...item, kind: "Task" })),
        ...state.events.filter((event) => event.date === todayISO()).map((item) => ({ ...item, kind: "Event" }))
      ].sort((a, b) => (a.time || "").localeCompare(b.time || ""));
      return entries.length ? `Here’s what’s on your schedule today:\n${entries.map((item) => `• ${item.time ? `${formatTime(item.time)} — ` : ""}${item.title} (${item.kind})`).join("\n")}` : "Your schedule is clear today. No tasks or events are listed.";
    }
    const wantsChange = /\b(add|create|schedule|book|plan)\b/.test(lower);
    if (wantsChange) {
      const date = parseDateFromText(text);
      const time = parseTimeFromText(text);
      const kind = /\b(meeting|event|appointment|call|lunch|coffee)\b/.test(lower) || /\bschedule (a|an)\b/.test(lower) ? "event" : "task";
      let title = text.trim()
        .replace(/^(please\s+)?(add|create|schedule|book|plan)\s+(a|an|the)?\s*/i, "")
        .replace(/\b(on|for)\s+(today|tomorrow|next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)\b/ig, "")
        .replace(/\b(tomorrow|today|next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/ig, "")
        .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/ig, "")
        .replace(/\b(on|for)\s+\d{4}-\d{2}-\d{2}\b/ig, "")
        .replace(/[.!?]+$/, "").trim();
      if (!title) title = kind === "event" ? "New event" : "New task";
      if (!date) {
        openEditor(kind, null);
        $("#itemTitle").value = title;
        return "I’ve started a draft. Add a date and review it, then confirm if you want to save.";
      }
      const item = { title, date, time, notes: "" };
      if (kind === "task") { item.priority = "medium"; item.completed = false; }
      requestConfirmation({ action: "add", kind, item, source: "assistant" });
      return `I prepared a ${kind} suggestion for “${title}” on ${dateLabel(date)}${time ? ` at ${formatTime(time)}` : ""}. Review the confirmation dialog; nothing changes unless you confirm.`;
    }
    return "I can look up pending tasks and today’s schedule, or draft a task or event. Try “Add Python practice tomorrow at 10 AM.” I’m using local rules only; AI is not connected.";
  }

  function appendMessage(text, role) {
    const message = document.createElement("div");
    message.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = role === "user" ? (state.profile.name.charAt(0).toUpperCase() || "Y") : "✧";
    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    const body = document.createElement("p");
    body.textContent = text;
    const time = document.createElement("span");
    time.className = "message-time";
    time.textContent = new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    bubble.append(body, time);
    message.append(avatar, bubble);
    $("#chatMessages").append(message);
    $("#chatMessages").scrollTop = $("#chatMessages").scrollHeight;
  }

  function sendAssistantMessage(text) {
    if (!text.trim()) return;
    appendMessage(text.trim(), "user");
    const response = assistantReply(text.trim());
    appendMessage(response, "assistant");
    renderAll();
  }

  document.addEventListener("click", (event) => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) { event.preventDefault(); openView(viewButton.dataset.view); return; }
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const { action, id } = actionButton.dataset;
    if (action === "new-task") openEditor("task");
    if (action === "new-event") openEditor("event");
    if (action === "edit-task") openEditor("task", taskById(id));
    if (action === "edit-event") openEditor("event", eventById(id));
    if (action === "delete-task") deleteConfirmation("task", id);
    if (action === "delete-event") deleteConfirmation("event", id);
    if (action === "toggle-task") taskStatusConfirmation(id);
    if (action === "logout") showToast("Sign-in is not enabled in this local demo.");
  });

  $("#editorForm").addEventListener("submit", submitEditor);
  $$("[data-close-editor]").forEach((button) => button.addEventListener("click", closeEditor));
  $("#editorDelete").addEventListener("click", () => {
    const kind = $("#editorKind").value;
    const id = $("#editorId").value;
    closeEditor();
    deleteConfirmation(kind, id);
  });
  $("#editorBackdrop").addEventListener("click", (event) => { if (event.target === $("#editorBackdrop")) closeEditor(); });
  $("#confirmBackdrop").addEventListener("click", (event) => {
    if (event.target === $("#confirmBackdrop")) { $("#confirmBackdrop").hidden = true; pendingChange = null; document.body.style.overflow = ""; }
  });
  $("#cancelConfirmation").addEventListener("click", () => { $("#confirmBackdrop").hidden = true; pendingChange = null; document.body.style.overflow = ""; });
  $("#approveConfirmation").addEventListener("click", completeConfirmation);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#confirmBackdrop").hidden) {
      $("#confirmBackdrop").hidden = true; pendingChange = null; document.body.style.overflow = "";
    } else if (event.key === "Escape" && !$("#editorBackdrop").hidden) closeEditor();
  });
  ["#taskSearch", "#taskFilter", "#priorityFilter"].forEach((selector) => $(selector).addEventListener(selector === "#taskSearch" ? "input" : "change", renderTasks));
  $("#chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#chatInput");
    sendAssistantMessage(input.value);
    input.value = "";
    input.focus();
  });
  $$(".suggestion-chip").forEach((button) => button.addEventListener("click", () => sendAssistantMessage(button.dataset.prompt)));
  $("#clearChat").addEventListener("click", () => {
    $("#chatMessages").innerHTML = "";
    appendMessage("Conversation cleared. Ask me to find tasks or prepare a new draft.", "assistant");
  });
  $("#profileForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.profile.name = $("#profileName").value.trim() || "Friend";
    state.profile.email = $("#profileEmail").value.trim();
    if (saveState()) { renderAll(); showToast("Profile saved."); }
  });
  $("#reminderSetting").addEventListener("change", (event) => {
    state.preferences.reminders = event.target.checked;
    if (saveState()) { renderNotifications(); showToast("Reminder preference updated."); }
  });
  $("#themeSetting").addEventListener("change", (event) => {
    state.preferences.theme = event.target.value;
    if (saveState()) renderAll();
  });
  $("#resetDemo").addEventListener("click", () => {
    const sample = createSamples();
    pendingChange = { action: "reset", sample };
    $("#confirmTitle").textContent = "Restore sample data?";
    $("#confirmMessage").textContent = "This replaces your current local demo tasks, events, and preferences. Nothing changes unless you confirm.";
    $("#confirmSummary").innerHTML = `<div class="summary-row"><span>Tasks</span><strong>${sample.tasks.length} sample tasks</strong></div><div class="summary-row"><span>Events</span><strong>${sample.events.length} sample events</strong></div><div class="summary-row"><span>Action</span><strong>Replace local demo data</strong></div>`;
    $("#confirmBackdrop").dataset.action = "reset";
    $("#approveConfirmation").textContent = "Restore samples";
    $("#confirmBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  });
  $("#approveConfirmation").addEventListener("click", () => {
    if (pendingChange?.action !== "reset") return;
    const previousState = JSON.stringify(state);
    state = pendingChange.sample;
    if (!saveState()) { state = JSON.parse(previousState); return; }
    pendingChange = null;
    $("#confirmBackdrop").hidden = true;
    document.body.style.overflow = "";
    renderAll();
    showToast("Sample data restored.");
  });
  $("#profileButton").addEventListener("click", () => openView("settings"));
  $("#topNotifications").addEventListener("click", () => {
    const dropdown = $("#notificationDropdown");
    dropdown.hidden = !dropdown.hidden;
    $("#topNotifications").setAttribute("aria-expanded", String(!dropdown.hidden));
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-notification-action]")) {
      const button = event.target.closest("[data-notification-action]");
      handleNotificationAction(button.dataset.notificationAction, button.dataset.id);
      return;
    }
    if (!event.target.closest(".notification-menu") && !$("#notificationDropdown").hidden) {
      $("#notificationDropdown").hidden = true;
      $("#topNotifications").setAttribute("aria-expanded", "false");
    }
  });
  $("#menuToggle").addEventListener("click", () => { $("#sidebar").classList.add("open"); $("#mobileScrim").classList.add("open"); });
  $("#mobileScrim").addEventListener("click", () => { $("#sidebar").classList.remove("open"); $("#mobileScrim").classList.remove("open"); });

  renderAll();
  initializeCalendar();
})();
