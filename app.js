const today = new Date();

const seed = {
  events: [
    { date: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString(), time: '8:30 AM', title: 'Morning walk', location: 'Around the neighborhood', color: 'green', people: ['Alex', 'Maya'] },
    { date: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString(), time: '3:30 PM', title: 'Leo’s soccer practice', location: 'Northfield Park', color: 'yellow', people: ['Leo', 'Alex'] },
    { date: new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString(), time: '6:30 PM', title: 'Family dinner', location: 'At home', color: 'rose', people: ['Alex', 'Maya', 'Leo', 'Nora'] }
  ],
  chores: [
    { id: 1, name: 'Unload the dishwasher', due: 'Due today', person: 'Maya', done: false },
    { id: 2, name: 'Take bins to the curb', due: 'Due today', person: 'Leo', done: true },
    { id: 3, name: 'Fold laundry', due: 'Due tomorrow', person: 'Nora', done: false }
  ],
  shopping: [
    { id: 1, name: 'Oat milk', checked: false },
    { id: 2, name: 'Bananas', checked: false },
    { id: 3, name: 'Sourdough bread', checked: true },
    { id: 4, name: 'Pasta', checked: false },
    { id: 5, name: 'Tomato sauce', checked: false }
  ],
  messages: [
    { name: 'Maya', text: 'Soccer practice moved to 3:30 today.', time: '8:42 AM', person: 'maya' },
    { name: 'Leo', text: 'I packed the new blue cleats!', time: '8:50 AM', person: 'leo' },
    { name: 'Alex', text: 'Perfect. I’ll pick up snacks on the way.', time: '9:03 AM', person: 'alex', mine: true }
  ]
};

function loadState() {
  try {
    return JSON.parse(localStorage.getItem('kinfolk-state')) || seed;
  } catch (_) {
    return seed;
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem('kinfolk-state', JSON.stringify(state));
}

const supabaseConfig = window.KINFOLK_SUPABASE || {};
const supabaseClient = window.supabase && supabaseConfig.url
  ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.publishableKey)
  : null;
let currentUser = null;
let currentFamilyId = null;
let signupMode = false;

function openAuthModal() {
  document.getElementById('authBackdrop')?.classList.add('open');
  document.getElementById('authBackdrop')?.setAttribute('aria-hidden', 'false');
}

function closeAuthModal() {
  document.getElementById('authBackdrop')?.classList.remove('open');
  document.getElementById('authBackdrop')?.setAttribute('aria-hidden', 'true');
}

function updateAccountButton() {
  const button = document.getElementById('signInButton');
  if (!button) return;
  if (currentUser) {
    button.textContent = 'Account';
    button.classList.add('logged-in');
  } else {
    button.textContent = 'Sign in';
    button.classList.remove('logged-in');
  }
}

function openFamilyModal() {
  if (!currentUser) {
    openAuthModal();
    return;
  }
  document.getElementById('familyBackdrop')?.classList.add('open');
  document.getElementById('familyBackdrop')?.setAttribute('aria-hidden', 'false');
}

function closeFamilyModal() {
  document.getElementById('familyBackdrop')?.classList.remove('open');
  document.getElementById('familyBackdrop')?.setAttribute('aria-hidden', 'true');
}

async function loadFamilyData() {
  if (!supabaseClient || !currentFamilyId) return;
  const [events, chores, shopping, messages] = await Promise.all([
    supabaseClient.from('events').select('*').eq('family_id', currentFamilyId).order('event_date'),
    supabaseClient.from('chores').select('*').eq('family_id', currentFamilyId).order('created_at'),
    supabaseClient.from('shopping_items').select('*').eq('family_id', currentFamilyId).order('created_at'),
    supabaseClient.from('messages').select('*').eq('family_id', currentFamilyId).order('created_at')
  ]);

  if (!events.error) state.events = (events.data || []).map(item => {
    const date = new Date(item.event_date);
    const hour = date.getHours();
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return { id: item.id, date: date.toISOString(), time: `${displayHour}:${String(date.getMinutes()).padStart(2, '0')} ${period}`, title: item.title, location: item.location || 'Location TBD', color: item.color || 'green', people: ['Alex'] };
  });
  if (!chores.error) state.chores = (chores.data || []).map(item => ({ id: item.id, name: item.name, due: item.due || 'Due soon', person: 'Alex', done: item.done }));
  if (!shopping.error) state.shopping = (shopping.data || []).map(item => ({ id: item.id, name: item.name, checked: item.checked }));
  if (!messages.error) state.messages = (messages.data || []).map(item => {
    const date = new Date(item.created_at);
    return { name: 'Family member', text: item.text, time: date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), person: 'alex', mine: item.sender_id === currentUser.id };
  });

  saveState();
  renderToday(); renderCalendar(); renderChores(); renderShopping(); renderChat();
}

async function selectFamilyForUser() {
  if (!supabaseClient || !currentUser) return;
  const membership = await supabaseClient.from('family_members').select('family_id, families(name,invite_code)').eq('user_id', currentUser.id).limit(1).maybeSingle();
  if (!membership.error && membership.data) {
    currentFamilyId = membership.data.family_id;
    const familyName = membership.data.families?.name;
    if (familyName) document.querySelector('.family-switcher b').textContent = familyName;
    await loadFamilyData();
  } else {
    openFamilyModal();
  }
}

async function initializeSupabaseAuth() {
  if (!supabaseClient) return;
  const session = await supabaseClient.auth.getSession();
  currentUser = session.data.session?.user || null;
  updateAccountButton();
  supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
    currentUser = nextSession?.user || null;
    if (currentUser) {
      closeAuthModal();
      updateAccountButton();
      selectFamilyForUser();
    } else {
      updateAccountButton();
    }
  });
  if (currentUser) await selectFamilyForUser();
}

const avatarClass = { Alex: 'avatar-alex', Maya: 'avatar-maya', Leo: 'avatar-leo', Nora: 'avatar-nora' };
const avatarLetter = { Alex: 'A', Maya: 'M', Leo: 'L', Nora: 'N' };

function avatar(person) {
  return `<span class="avatar ${avatarClass[person] || 'avatar-alex'}">${avatarLetter[person] || person.charAt(0)}</span>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

function dateKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function renderToday() {
  document.getElementById('todayDate').textContent = today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  document.getElementById('agendaList').innerHTML = state.events.slice(0, 4).map(event => `
    <div class="agenda-item">
      <span class="agenda-time">${escapeHtml(event.time)}</span>
      <span class="agenda-accent" style="background:var(--${event.color === 'green' ? 'green' : event.color === 'yellow' ? 'yellow' : event.color === 'blue' ? 'blue' : 'rose'})"></span>
      <div class="agenda-info"><b>${escapeHtml(event.title)}</b><span>${escapeHtml(event.location)}</span></div>
      <div class="agenda-attendees">${(event.people || []).slice(0, 3).map(person => avatar(person)).join('')}</div>
    </div>`).join('') || '<p class="empty-state">Nothing planned yet.</p>';

  document.getElementById('todayTasks').innerHTML = state.chores.slice(0, 3).map(chore => `
    <div class="task-row">
      <button class="check-button ${chore.done ? 'done' : ''}" data-toggle-chore="${chore.id}" aria-label="Toggle ${escapeHtml(chore.name)}"></button>
      <b class="task-name ${chore.done ? 'done' : ''}">${escapeHtml(chore.name)}</b>
      <div class="task-person">${avatar(chore.person)}<span>${escapeHtml(chore.person)}</span></div>
    </div>`).join('');

  document.getElementById('shoppingPreview').innerHTML = state.shopping.slice(0, 5).map(item => `
    <div class="shopping-preview-row ${item.checked ? 'checked' : ''}"><span class="mini-check"></span><span>${escapeHtml(item.name)}</span></div>`).join('');

  document.getElementById('chatPreview').innerHTML = state.messages.slice(-2).reverse().map(message => `
    <div class="chat-preview-row">${avatar(message.name)}<div><b>${escapeHtml(message.name)} · ${escapeHtml(message.time)}</b><p>${escapeHtml(message.text)}</p></div></div>`).join('');
}

let calendarDate = new Date(today.getFullYear(), today.getMonth(), 1);

function renderCalendar() {
  document.getElementById('calendarMonth').textContent = calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = '';
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());

  for (let i = 0; i < 42; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const cell = document.createElement('div');
    cell.className = `calendar-cell${date.getMonth() !== month ? ' outside' : ''}`;
    const isToday = dateKey(date) === dateKey(today);
    cell.innerHTML = `<div class="calendar-day ${isToday ? 'current' : ''}">${date.getDate()}</div>`;

    state.events.filter(event => dateKey(new Date(event.date)) === dateKey(date)).forEach(event => {
      cell.insertAdjacentHTML('beforeend', `<div class="calendar-event ${event.color}" title="${escapeHtml(event.title)}">${escapeHtml(event.title)}</div>`);
    });
    grid.appendChild(cell);
  }
}

let choreFilter = 'all';

function renderChores() {
  const filtered = state.chores.filter(chore => choreFilter === 'all' || (choreFilter === 'done' ? chore.done : !chore.done));
  document.getElementById('fullTaskList').innerHTML = filtered.map(chore => `
    <div class="full-task-row">
      <button class="check-button ${chore.done ? 'done' : ''}" data-toggle-chore="${chore.id}" aria-label="Toggle ${escapeHtml(chore.name)}"></button>
      <div><b class="task-name ${chore.done ? 'done' : ''}">${escapeHtml(chore.name)}</b><small>${escapeHtml(chore.due)}</small></div>
      <div class="assignee-pill">${avatar(chore.person)}<span>${escapeHtml(chore.person)}</span></div>
    </div>`).join('') || '<p class="empty-state">No chores in this view.</p>';
}

function renderShopping() {
  document.getElementById('shoppingList').innerHTML = state.shopping.map(item => `
    <div class="shopping-row ${item.checked ? 'checked' : ''}">
      <button class="mini-check" data-toggle-shopping="${item.id}" aria-label="Toggle ${escapeHtml(item.name)}"></button>
      <b>${escapeHtml(item.name)}</b>
      <button data-delete-shopping="${item.id}" aria-label="Delete ${escapeHtml(item.name)}"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V3h8v3M19 6l-1 15H6L5 6M10 11v6M14 11v6"/></svg></button>
    </div>`).join('');

  const remaining = state.shopping.filter(item => !item.checked).length;
  const complete = state.shopping.length ? (state.shopping.length - remaining) / state.shopping.length * 100 : 0;
  document.getElementById('shoppingCount').textContent = remaining;
  document.getElementById('shoppingProgress').style.width = `${complete}%`;
}

function renderChat() {
  document.getElementById('messages').innerHTML = state.messages.map(message => `
    <div class="message ${message.mine ? 'mine' : ''}">
      ${avatar(message.name)}
      <div class="message-content"><div class="message-meta"><b>${escapeHtml(message.name)}</b><time>${escapeHtml(message.time)}</time></div><div class="message-bubble">${escapeHtml(message.text)}</div></div>
    </div>`).join('');
  const messages = document.getElementById('messages');
  messages.scrollTop = messages.scrollHeight;
}

function switchView(view) {
  document.querySelectorAll('.view').forEach(section => section.classList.remove('active'));
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  document.getElementById(`${view}View`).classList.add('active');

  const titles = { today: 'The State Members', calendar: 'The State Members', chores: 'The State Members', shopping: 'The State Members', chat: 'The State Members chat' };
  document.getElementById('pageTitle').textContent = titles[view];
}

const modalBackdrop = document.getElementById('modalBackdrop');
const modalFields = document.getElementById('modalFields');
let modalType = '';

function openModal(type) {
  modalType = type;
  const titles = { event: 'Add calendar event', chore: 'Add a chore', shopping: 'Add shopping item' };
  document.getElementById('modalTitle').textContent = titles[type];

  if (type === 'event') {
    modalFields.innerHTML = `<div class="modal-fields"><div class="field"><label for="eventTitle">Event</label><input id="eventTitle" required placeholder="Dinner with family"></div><div class="field"><label for="eventDate">Date</label><input id="eventDate" type="date" required value="${today.toISOString().slice(0, 10)}"></div><div class="field"><label for="eventTime">Time</label><input id="eventTime" type="time" value="18:00"></div><div class="field"><label for="eventLocation">Location</label><input id="eventLocation" placeholder="At home"></div></div>`;
  } else if (type === 'chore') {
    modalFields.innerHTML = `<div class="modal-fields"><div class="field"><label for="choreName">Chore</label><input id="choreName" required placeholder="Water the garden"></div><div class="field"><label for="choreDue">Due</label><input id="choreDue" placeholder="Due today"></div><div class="field"><label for="chorePerson">Assigned to</label><select id="chorePerson"><option>Alex</option><option>Maya</option><option>Leo</option><option>Nora</option></select></div></div>`;
  } else {
    modalFields.innerHTML = `<div class="modal-fields"><div class="field"><label for="shoppingName">Item</label><input id="shoppingName" required placeholder="Coffee"></div></div>`;
  }
  modalBackdrop.classList.add('open');
  modalBackdrop.setAttribute('aria-hidden', 'false');
  setTimeout(() => modalFields.querySelector('input')?.focus(), 50);
}

function closeModal() {
  modalBackdrop.classList.remove('open');
  modalBackdrop.setAttribute('aria-hidden', 'true');
}

document.addEventListener('click', event => {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) switchView(viewButton.dataset.view);

  const viewLink = event.target.closest('[data-view-link]');
  if (viewLink) switchView(viewLink.dataset.viewLink);

  const modalButton = event.target.closest('[data-open-modal]');
  if (modalButton) openModal(modalButton.dataset.openModal);

  const toggleChore = event.target.closest('[data-toggle-chore]');
  if (toggleChore) {
    const chore = state.chores.find(item => item.id === Number(toggleChore.dataset.toggleChore));
    if (chore) { chore.done = !chore.done; saveState(); renderChores(); renderToday(); }
  }

  const toggleShopping = event.target.closest('[data-toggle-shopping]');
  if (toggleShopping) {
    const item = state.shopping.find(entry => entry.id === Number(toggleShopping.dataset.toggleShopping));
    if (item) { item.checked = !item.checked; saveState(); renderShopping(); renderToday(); }
  }

  const deleteShopping = event.target.closest('[data-delete-shopping]');
  if (deleteShopping) {
    state.shopping = state.shopping.filter(item => item.id !== Number(deleteShopping.dataset.deleteShopping));
    saveState(); renderShopping(); renderToday();
  }
});

document.getElementById('modalForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (modalType === 'event') {
    const date = new Date(`${document.getElementById('eventDate').value}T12:00:00`);
    const timeValue = document.getElementById('eventTime').value;
    const [hour, minute] = timeValue.split(':').map(Number);
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    const title = document.getElementById('eventTitle').value;
    const location = document.getElementById('eventLocation').value || 'Location TBD';
    state.events.push({ date: date.toISOString(), time: `${displayHour}:${String(minute).padStart(2, '0')} ${period}`, title, location, color: 'blue', people: ['Alex'] });
    if (supabaseClient && currentFamilyId) await supabaseClient.from('events').insert({ family_id: currentFamilyId, title, event_date: date.toISOString(), location, color: 'blue', created_by: currentUser?.id });
  } else if (modalType === 'chore') {
    const name = document.getElementById('choreName').value;
    const due = document.getElementById('choreDue').value || 'Due soon';
    const person = document.getElementById('chorePerson').value;
    state.chores.push({ id: Date.now(), name, due, person, done: false });
    if (supabaseClient && currentFamilyId) await supabaseClient.from('chores').insert({ family_id: currentFamilyId, name, due, done: false });
  } else {
    const name = document.getElementById('shoppingName').value;
    state.shopping.push({ id: Date.now(), name, checked: false });
    if (supabaseClient && currentFamilyId) await supabaseClient.from('shopping_items').insert({ family_id: currentFamilyId, name, checked: false, created_by: currentUser?.id });
  }
  saveState(); closeModal(); if (currentFamilyId) await loadFamilyData(); else { renderToday(); renderCalendar(); renderChores(); renderShopping(); }
});

document.getElementById('closeModal').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', event => { if (event.target === modalBackdrop) closeModal(); });

document.getElementById('messageForm').addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('messageInput');
  const text = input.value.trim();
  if (!text) return;
  const now = new Date();
  state.messages.push({ name: 'Alex', text, time: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), person: 'alex', mine: true });
  input.value = ''; saveState(); renderChat(); renderToday();
  if (supabaseClient && currentFamilyId) {
    await supabaseClient.from('messages').insert({ family_id: currentFamilyId, sender_id: currentUser?.id, text });
    await loadFamilyData();
  }
});

document.querySelectorAll('[data-chore-filter]').forEach(button => button.addEventListener('click', () => {
  choreFilter = button.dataset.choreFilter;
  document.querySelectorAll('[data-chore-filter]').forEach(item => item.classList.toggle('active', item === button));
  renderChores();
}));

document.getElementById('prevMonth').addEventListener('click', () => { calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1); renderCalendar(); });
document.getElementById('nextMonth').addEventListener('click', () => { calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1); renderCalendar(); });
document.getElementById('currentMonth').addEventListener('click', () => { calendarDate = new Date(today.getFullYear(), today.getMonth(), 1); renderCalendar(); });

document.getElementById('familySwitcher').addEventListener('click', openFamilyModal);
document.getElementById('signInButton').addEventListener('click', openAuthModal);
document.getElementById('profileButton').addEventListener('click', openAuthModal);

document.getElementById('authSwitch').addEventListener('click', () => {
  signupMode = !signupMode;
  document.getElementById('authTitle').textContent = signupMode ? 'Create your State Members account' : 'Welcome to The State Members';
  document.getElementById('authSubmit').textContent = signupMode ? 'Create account' : 'Sign in';
  document.getElementById('authSwitch').textContent = signupMode ? 'Already have an account? Sign in' : 'New to The State Members? Create an account';
  document.getElementById('authName').style.display = signupMode ? '' : 'none';
  document.getElementById('authError').textContent = '';
});

document.getElementById('authClose').addEventListener('click', closeAuthModal);
document.getElementById('familyClose').addEventListener('click', closeFamilyModal);

document.getElementById('authForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabaseClient) return;
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const displayName = document.getElementById('authName').value.trim();
  document.getElementById('authError').textContent = 'Please wait...';
  const result = signupMode
    ? await supabaseClient.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
    : await supabaseClient.auth.signInWithPassword({ email, password });
  if (result.error) {
    document.getElementById('authError').textContent = result.error.message;
  } else if (signupMode) {
    document.getElementById('authError').textContent = 'Account created. Check your email if confirmation is required.';
  }
});

document.getElementById('createFamilyForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabaseClient || !currentUser) return;
  const name = document.getElementById('familyName').value.trim();
  const result = await supabaseClient.rpc('create_family', { family_name: name });
  if (result.error) {
    document.getElementById('familyError').textContent = result.error.message;
  } else {
    currentFamilyId = result.data;
    const family = await supabaseClient.from('families').select('name,invite_code').eq('id', currentFamilyId).maybeSingle();
    closeFamilyModal();
    await loadFamilyData();
    if (family.data?.invite_code) alert(`Family created. Invite code: ${family.data.invite_code}`);
  }
});

document.getElementById('joinFamilyForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabaseClient || !currentUser) return;
  const code = document.getElementById('familyCode').value.trim();
  const joined = await supabaseClient.rpc('join_family', { invite_code: code });
  if (joined.error) {
    document.getElementById('familyError').textContent = joined.error.message;
  } else {
    currentFamilyId = joined.data;
    closeFamilyModal();
    await loadFamilyData();
  }
});

document.addEventListener('click', async event => {
  const choreButton = event.target.closest('[data-toggle-chore]');
  if (choreButton && supabaseClient && currentFamilyId) {
    const chore = state.chores.find(item => String(item.id) === String(choreButton.dataset.toggleChore));
    if (chore) await supabaseClient.from('chores').update({ done: chore.done }).eq('id', chore.id).eq('family_id', currentFamilyId);
  }

  const shoppingButton = event.target.closest('[data-toggle-shopping]');
  if (shoppingButton && supabaseClient && currentFamilyId) {
    const item = state.shopping.find(entry => String(entry.id) === String(shoppingButton.dataset.toggleShopping));
    if (item) await supabaseClient.from('shopping_items').update({ checked: item.checked }).eq('id', item.id).eq('family_id', currentFamilyId);
  }

  const deleteButton = event.target.closest('[data-delete-shopping]');
  if (deleteButton && supabaseClient && currentFamilyId) {
    await supabaseClient.from('shopping_items').delete().eq('id', deleteButton.dataset.deleteShopping).eq('family_id', currentFamilyId);
  }
});

renderToday();
renderCalendar();
renderChores();
renderShopping();
renderChat();
initializeSupabaseAuth();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}
