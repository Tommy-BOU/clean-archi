const authView = document.querySelector('#auth-view');
const libraryView = document.querySelector('#library-view');
const accountActions = document.querySelector('#account-actions');
const loginPanel = document.querySelector('#login-panel');
const registerPanel = document.querySelector('#register-panel');
const loginTab = document.querySelector('#login-tab');
const registerTab = document.querySelector('#register-tab');
const libraryMessage = document.querySelector('#library-message');
const bookGrid = document.querySelector('#book-grid');
const reservationsList = document.querySelector('#reservations-list');
const usersList = document.querySelector('#users-list');

let currentUser = null;
let books = [];
let activeCount = 0;
let reservationLimit = 5;
let recentBookId = null;
const PAGE_SIZE = 12;
let currentPage = 1;
const stockCoverUrls = [
  'https://images.unsplash.com/photo-1585521549926-ca6526bda09e?auto=format&fit=crop&w=320&h=450&q=80',
  'https://images.unsplash.com/photo-1589367046123-21af8a04a826?auto=format&fit=crop&w=320&h=450&q=80',
  'https://images.unsplash.com/photo-1520467795206-62e33627e6ce?auto=format&fit=crop&w=320&h=450&q=80',
  'https://images.unsplash.com/photo-1585521607120-182732851afe?auto=format&fit=crop&w=320&h=450&q=80',
];

async function api(url, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) };
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers });
  let data = {};
  try { data = await response.json(); } catch { /* 204 response */ }
  if (!response.ok) throw new Error(data.error || 'La demande a échoué.');
  return data;
}

function showAuthMessage(formName, text, kind = 'error') {
  const target = document.querySelector(`#${formName}-message`);
  target.textContent = text;
  target.className = `form-message ${kind}`;
}

function setAuthTab(tab) {
  const showLogin = tab === 'login';
  loginPanel.hidden = !showLogin;
  registerPanel.hidden = showLogin;
  loginTab.classList.toggle('active', showLogin);
  registerTab.classList.toggle('active', !showLogin);
  loginTab.setAttribute('aria-selected', String(showLogin));
  registerTab.setAttribute('aria-selected', String(!showLogin));
  const activePanel = showLogin ? loginPanel : registerPanel;
  activePanel.classList.remove('panel-enter');
  void activePanel.offsetWidth;
  activePanel.classList.add('panel-enter');
}

function enterLibrary(user) {
  currentUser = user;
  currentPage = 1;
  authView.hidden = true;
  libraryView.hidden = false;
  accountActions.hidden = false;
  document.querySelector('#account-name').textContent = user.name;
  document.querySelector('#welcome-name').textContent = user.name.split(' ')[0];
  document.querySelector('#profile-name').textContent = user.name;
  document.querySelector('#profile-avatar').textContent = (user.name[0] || 'U').toUpperCase();
  const profileName = user.profile === 'teacher' ? 'Enseignant' : 'Étudiant';
  document.querySelector('#profile-label').textContent = user.role === 'admin' ? `${profileName} · Administrateur` : profileName;
  document.querySelector('#admin-panel').hidden = user.role !== 'admin';
  refreshLibrary({ entrance: true });
  if (user.role === 'admin') loadAdminUsers();
}

function leaveLibrary() {
  currentUser = null;
  libraryView.hidden = true;
  accountActions.hidden = true;
  authView.hidden = false;
  setAuthTab('login');
  document.querySelector('#login-password').value = '';
}

function showLibraryMessage(text, kind = 'error') {
  libraryMessage.textContent = text;
  libraryMessage.className = `notice ${kind}`;
  libraryMessage.hidden = !text;
}

async function refreshLibrary({ entrance = false } = {}) {
  if (entrance) libraryView.classList.add('entering');
  await Promise.all([loadBooks(), loadReservations()]);
  renderBooks({ entrance });
  if (entrance) {
    window.setTimeout(() => {
      libraryView.classList.remove('entering');
      bookGrid.querySelectorAll('.entering').forEach((card) => card.classList.remove('entering'));
    }, 1400);
  }
}

async function loadBooks() {
  try {
    const data = await api('/api/books');
    books = data.books || [];
    populateGenreFilter();
  } catch (error) {
    books = [];
    bookGrid.replaceChildren(makeEmptyState(error.message));
  }
}

async function loadReservations() {
  try {
    const data = await api('/api/reservations');
    activeCount = data.activeCount;
    reservationLimit = data.limit;
    document.querySelector('#quota-label').textContent = `Quota : ${activeCount} / ${reservationLimit}`;
    renderReservations(data.reservations || []);
  } catch (error) {
    reservationsList.replaceChildren(makeEmptyState(error.message));
  }
}

function populateGenreFilter() {
  const filter = document.querySelector('#genre-filter');
  const selected = filter.value;
  const genres = [...new Set(books.map((book) => book.category))]
    .sort((left, right) => left.localeCompare(right, 'fr'));
  const options = [new Option('Tous les genres', ''), ...genres.map((genre) => new Option(genre, genre))];
  filter.replaceChildren(...options);
  filter.value = genres.includes(selected) ? selected : '';
}

function renderBooks({ entrance = false } = {}) {
  const search = document.querySelector('#book-search').value.trim().toLocaleLowerCase('fr');
  const genre = document.querySelector('#genre-filter').value;
  const hideReserved = document.querySelector('#hide-reserved').checked;
  const sortBy = document.querySelector('#book-sort').value;
  const visibleBooks = books
    .filter((book) => (!genre || book.category === genre)
      && (!hideReserved || book.available)
      && `${book.title} ${book.author} ${book.category}`.toLocaleLowerCase('fr').includes(search))
    .sort((left, right) => sortBy === 'genre'
      ? left.category.localeCompare(right.category, 'fr') || left.title.localeCompare(right.title, 'fr')
      : left.title.localeCompare(right.title, 'fr'));
  const totalPages = Math.ceil(visibleBooks.length / PAGE_SIZE);
  currentPage = Math.min(currentPage, Math.max(totalPages, 1));
  updatePagination(visibleBooks.length, totalPages);
  if (visibleBooks.length === 0) {
    const hasFilters = search || genre || hideReserved;
    bookGrid.replaceChildren(makeEmptyState(hasFilters ? 'Aucun livre ne correspond à ces filtres.' : 'Le catalogue est vide.'));
    return;
  }
  const firstItem = (currentPage - 1) * PAGE_SIZE;
  const pageBooks = visibleBooks.slice(firstItem, firstItem + PAGE_SIZE);
  bookGrid.replaceChildren(...pageBooks.map((book, index) => {
    const card = makeBookCard(book);
    if (entrance) {
      card.classList.add('entering');
      card.style.setProperty('--enter-delay', `${Math.min(index, 9) * 55}ms`);
    }
    return card;
  }));
  if (entrance) {
    window.setTimeout(() => bookGrid.querySelectorAll('.entering')
      .forEach((card) => card.classList.remove('entering')), 1100);
  }
}

function updatePagination(total, totalPages) {
  const pagination = document.querySelector('#catalog-pagination');
  const summary = document.querySelector('#pagination-summary');
  const count = document.querySelector('#catalog-count');
  const previous = document.querySelector('#page-previous');
  const next = document.querySelector('#page-next');
  const pageButtons = document.querySelector('#page-buttons');
  const firstItem = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(currentPage * PAGE_SIZE, total);

  count.textContent = `${total} livre${total > 1 ? 's' : ''}`;
  summary.textContent = total === 0 ? 'Aucun résultat' : `${firstItem}–${lastItem} sur ${total}`;
  pagination.hidden = totalPages <= 1;
  previous.disabled = currentPage <= 1;
  next.disabled = currentPage >= totalPages;
  pageButtons.replaceChildren();

  const firstPage = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const lastPage = Math.min(totalPages, firstPage + 4);
  for (let page = firstPage; page <= lastPage; page += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `page-number${page === currentPage ? ' active' : ''}`;
    button.textContent = String(page);
    if (page === currentPage) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => goToPage(page));
    pageButtons.append(button);
  }
}

function goToPage(page) {
  currentPage = page;
  renderBooks({ entrance: true });
}

function makeBookCard(book) {
  const card = document.createElement('article');
  card.className = `book-card${book.available ? '' : ' unavailable'}${recentBookId === book.id ? ' just-reserved' : ''}`;
  card.dataset.bookId = book.id;
  const top = document.createElement('div');
  top.className = 'book-top';
  const coverFrame = document.createElement('div');
  coverFrame.className = 'book-cover-frame';
  const cover = document.createElement('img');
  cover.className = 'book-cover';
  cover.alt = `Couverture de ${book.title}`;
  cover.loading = 'lazy';
  cover.referrerPolicy = 'no-referrer';
  const fallbackIndex = [...book.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % stockCoverUrls.length;
  cover.addEventListener('error', () => {
    if (cover.dataset.fallbackUsed || !book.coverUrl) {
      const placeholder = document.createElement('div');
      placeholder.className = 'book-cover-placeholder';
      placeholder.textContent = book.title;
      cover.replaceWith(placeholder);
      return;
    }
    cover.dataset.fallbackUsed = 'true';
    cover.src = stockCoverUrls[fallbackIndex];
  });
  cover.src = book.coverUrl || stockCoverUrls[fallbackIndex];
  coverFrame.append(cover);
  const category = document.createElement('span');
  category.className = 'book-category';
  category.textContent = book.category;
  const badges = document.createElement('div');
  badges.className = 'book-badges';
  badges.append(category);
  if (book.previouslyReserved) {
    const historyBadge = document.createElement('span');
    historyBadge.className = 'history-badge';
    historyBadge.textContent = 'Déjà réservé par le passé';
    historyBadge.title = 'Vous avez déjà réservé ce livre';
    historyBadge.setAttribute('aria-label', 'Vous avez déjà réservé ce livre par le passé');
    card.appendChild(historyBadge);
  }
  top.append(coverFrame, badges);

  const title = document.createElement('h3');
  title.textContent = book.title;
  const author = document.createElement('p');
  author.className = 'book-author';
  author.textContent = book.author;
  const status = document.createElement('p');
  status.className = `book-status${book.available ? '' : ' unavailable'}`;
  status.textContent = book.available ? 'Disponible' : 'Déjà réservé · indisponible';
  const description = document.createElement('p');
  description.className = 'book-description';
  description.textContent = book.description;
  const footer = document.createElement('div');
  footer.className = 'book-footer';
  const year = document.createElement('span');
  year.className = 'book-year';
  year.textContent = String(book.year);
  const reserve = document.createElement('button');
  reserve.type = 'button';
  reserve.className = 'reserve-button';
  reserve.textContent = !book.available ? 'Déjà réservé' : activeCount >= reservationLimit ? 'Quota atteint' : 'Réserver';
  reserve.disabled = !book.available || activeCount >= reservationLimit;
  reserve.addEventListener('click', () => reserveBook(book, reserve));
  footer.append(year, reserve);
  card.insertBefore(top, card.firstChild);
  card.insertBefore(title, top.nextSibling);
  card.insertBefore(author, title.nextSibling);
  card.append(status, description, footer);
  return card;
}

function renderReservations(reservations) {
  const active = reservations.filter((reservation) => reservation.active);
  if (active.length === 0) {
    reservationsList.replaceChildren(makeEmptyState('Aucune réservation active.', 'Choisissez un livre dans le catalogue pour commencer.'));
    return;
  }
  reservationsList.replaceChildren(...active.map(makeReservationCard));
}

function makeReservationCard(reservation) {
  const card = document.createElement('article');
  card.className = `reservation-item${recentBookId === reservation.documentId ? ' just-added' : ''}`;
  card.dataset.bookId = reservation.documentId;
  const info = document.createElement('div');
  info.className = 'reservation-info';
  const icon = document.createElement('span');
  icon.className = 'reservation-book-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '▤';
  const copy = document.createElement('div');
  copy.className = 'reservation-text';
  const title = document.createElement('strong');
  title.textContent = reservation.book?.title || `Livre ${reservation.documentId}`;
  const author = document.createElement('span');
  author.textContent = reservation.book?.author || 'Réservation active';
  copy.append(title, author);
  info.append(icon, copy);
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'cancel-button';
  cancel.textContent = 'Annuler';
  cancel.addEventListener('click', () => cancelReservation(reservation.id, cancel));
  card.append(info, cancel);
  return card;
}

async function reserveBook(book, button) {
  button.disabled = true;
  button.classList.add('pending');
  button.textContent = 'Réservation…';
  try {
    await api('/api/reservations', { method: 'POST', body: JSON.stringify({ bookTitle: book.title }) });
    recentBookId = book.id;
    showLibraryMessage(`« ${book.title} » est réservé.`, 'success');
    await refreshLibrary();
    const quota = document.querySelector('.quota-pill');
    quota.classList.remove('quota-pulse');
    void quota.offsetWidth;
    quota.classList.add('quota-pulse');
    window.setTimeout(() => quota.classList.remove('quota-pulse'), 1000);
    window.setTimeout(() => {
      document.querySelectorAll('.just-reserved, .just-added').forEach((element) => {
        element.classList.remove('just-reserved', 'just-added');
      });
      recentBookId = null;
    }, 1800);
  } catch (error) {
    recentBookId = null;
    showLibraryMessage(error.message);
    await refreshLibrary();
  }
}

async function cancelReservation(id, button) {
  button.disabled = true;
  try {
    await api(`/api/reservations/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
    showLibraryMessage('La réservation a été annulée.', 'success');
    await refreshLibrary();
  } catch (error) {
    showLibraryMessage(error.message);
    button.disabled = false;
  }
}

async function loadAdminUsers() {
  try {
    const data = await api('/api/admin/users');
    usersList.replaceChildren(...data.users.map(makeUserRow));
  } catch (error) {
    usersList.replaceChildren(makeEmptyState(error.message));
  }
}

function makeUserRow(user) {
  const row = document.createElement('div');
  row.className = 'user-row';
  const identity = document.createElement('div');
  identity.className = 'user-identity';
  const name = document.createElement('strong');
  name.textContent = user.name;
  const detail = document.createElement('span');
  detail.textContent = `${user.email} · ${user.profile === 'teacher' ? 'Enseignant' : 'Étudiant'}`;
  identity.append(name, detail);
  const access = document.createElement('div');
  access.className = 'user-access';
  const role = document.createElement('span');
  role.className = 'user-role';
  role.textContent = user.role === 'admin' ? 'Administrateur' : 'Membre';
  access.append(role);
  if (user.id !== currentUser.id) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'role-button';
    button.textContent = user.role === 'admin' ? 'Retirer admin' : 'Donner admin';
    button.addEventListener('click', () => changeUserRole(user.id, user.role === 'admin' ? 'member' : 'admin', button));
    access.append(button);
  }
  row.append(identity, access);
  return row;
}

async function changeUserRole(userId, role, button) {
  button.disabled = true;
  try {
    await api(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    await loadAdminUsers();
  } catch (error) {
    showLibraryMessage(error.message);
    button.disabled = false;
  }
}

function makeEmptyState(title, subtitle = '') {
  const wrapper = document.createElement('div');
  wrapper.className = 'empty-state';
  const heading = document.createElement('strong');
  heading.textContent = title;
  wrapper.append(heading);
  if (subtitle) {
    const detail = document.createElement('span');
    detail.textContent = subtitle;
    wrapper.append(detail);
  }
  return wrapper;
}

loginTab.addEventListener('click', () => setAuthTab('login'));
registerTab.addEventListener('click', () => setAuthTab('register'));

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.querySelector('#login-email').value,
        password: document.querySelector('#login-password').value,
      }),
    });
    enterLibrary(data.user);
  } catch (error) {
    showAuthMessage('login', error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.querySelector('#register-name').value,
        email: document.querySelector('#register-email').value,
        password: document.querySelector('#register-password').value,
        profile: document.querySelector('#register-profile').value,
      }),
    });
    enterLibrary(data.user);
  } catch (error) {
    showAuthMessage('register', error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* Clear the local view even if the session already expired. */ }
  leaveLibrary();
});

function resetCatalogPage() {
  currentPage = 1;
  renderBooks();
}

document.querySelector('#book-search').addEventListener('input', resetCatalogPage);
document.querySelector('#genre-filter').addEventListener('change', resetCatalogPage);
document.querySelector('#book-sort').addEventListener('change', resetCatalogPage);
document.querySelector('#hide-reserved').addEventListener('change', resetCatalogPage);
document.querySelector('#page-previous').addEventListener('click', () => goToPage(currentPage - 1));
document.querySelector('#page-next').addEventListener('click', () => goToPage(currentPage + 1));

requestAnimationFrame(() => authView.classList.add('entering'));

api('/api/auth/me')
  .then((data) => enterLibrary(data.user))
  .catch(() => {
    authView.hidden = false;
    libraryView.hidden = true;
    accountActions.hidden = true;
  });
