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
const adminBooksList = document.querySelector('#admin-books-list');
const adminReservationsList = document.querySelector('#admin-reservations-list');
const adminDialog = document.querySelector('#admin-dialog');
const adminDialogForm = document.querySelector('#admin-dialog-form');
const adminDialogFields = document.querySelector('#admin-dialog-fields');
const adminMessage = document.querySelector('#admin-message');
const memberLoansList = document.querySelector('#member-loans-list');
const adminInventoryList = document.querySelector('#admin-inventory-list');
const adminLoansList = document.querySelector('#admin-loans-list');
const adminOverdueAlert = document.querySelector('#admin-overdue-alert');

let currentUser = null;
let books = [];
let libraries = [];
let adminBooks = [];
let adminUsers = [];
let adminReservations = [];
let adminLibraries = [];
let adminInventory = [];
let adminLoans = [];
let overdueLoans = [];
let selectedLibraryId = '';
let selectedAdminLibraryId = '';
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
  const isAdmin = user.role === 'admin';
  document.querySelector('#welcome-eyebrow').textContent = isAdmin ? 'ESPACE ADMINISTRATEUR' : 'VOTRE ESPACE';
  document.querySelector('#welcome-copy').textContent = isAdmin
    ? 'Gérez les livres, les accès et les réservations du réseau.'
    : 'Parcourez le catalogue et réservez le prochain livre qui vous tente.';
  document.querySelector('#member-catalog-section').hidden = isAdmin;
  document.querySelector('#member-reservations-section').hidden = isAdmin;
  document.querySelector('#member-loans-section').hidden = isAdmin;
  document.querySelector('#admin-panel').hidden = !isAdmin;
  refreshLibrary({ entrance: true });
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
  if (currentUser?.role === 'admin') {
    await loadAdminData();
    if (entrance) window.setTimeout(() => libraryView.classList.remove('entering'), 1400);
    return;
  }
  await loadLibraries();
  await Promise.all([loadBooks(), loadReservations()]);
  await loadLoans();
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
    const data = await api(`/api/books?libraryId=${encodeURIComponent(selectedLibraryId)}`);
    books = data.books || [];
    populateGenreFilter();
  } catch (error) {
    books = [];
    bookGrid.replaceChildren(makeEmptyState(error.message));
  }
}

async function loadLibraries() {
  try {
    const data = await api('/api/libraries');
    libraries = data.libraries || [];
    if (!libraries.some((library) => library.id === selectedLibraryId)) selectedLibraryId = libraries[0]?.id || '';
    populateLibraryFilter();
  } catch (error) {
    libraries = [];
    showLibraryMessage(error.message);
  }
}

function populateLibraryFilter() {
  const filter = document.querySelector('#library-filter');
  filter.replaceChildren(...libraries.map((library) => new Option(`${library.name} · ${library.city}`, library.id)));
  filter.value = selectedLibraryId;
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

async function loadLoans() {
  try {
    const data = await api('/api/loans');
    renderMemberLoans(data.loans || []);
  } catch (error) { memberLoansList.replaceChildren(makeEmptyState(error.message)); }
}

function renderMemberLoans(loans) {
  const active = loans.filter((loan) => loan.status === 'active');
  if (!active.length) {
    memberLoansList.replaceChildren(makeEmptyState('Aucun emprunt en cours.', 'La remise du retour est validée au comptoir par une équipe de médiathèque.'));
    return;
  }
  memberLoansList.replaceChildren(...active.map((loan) => {
    const row = document.createElement('article');
    row.className = `reservation-item loan-item${loan.overdue ? ' overdue' : ''}`;
    const copy = document.createElement('div');
    copy.className = 'reservation-text';
    const title = document.createElement('strong');
    title.textContent = loan.book?.title || `Livre ${loan.documentId}`;
    const detail = document.createElement('span');
    detail.textContent = `${loan.library?.name || 'Médiathèque'} · retour prévu le ${formatDate(loan.dueAt)}${loan.overdue ? ' · EN RETARD' : ''}`;
    copy.append(title, detail);
    row.append(copy);
    return row;
  }));
}

function formatDate(value) { return new Date(value).toLocaleDateString('fr-FR'); }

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
  status.textContent = book.available ? `${book.availableCopies} exemplaire${book.availableCopies > 1 ? 's' : ''} disponible${book.availableCopies > 1 ? 's' : ''} ici` : 'Indisponible dans cette médiathèque';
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
  reserve.textContent = !book.available ? 'Indisponible ici' : activeCount >= reservationLimit ? 'Quota atteint' : 'Réserver ici';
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
  author.textContent = `${reservation.book?.author || 'Réservation active'} · ${reservation.library?.name || 'Médiathèque'}`;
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
    await api('/api/reservations', { method: 'POST', body: JSON.stringify({ bookTitle: book.title, libraryId: selectedLibraryId }) });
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

async function loadAdminData() {
  try {
    const [bookData, userData, reservationData, libraryData, loanData, overdueData] = await Promise.all([
      api('/api/admin/books'), api('/api/admin/users'), api('/api/admin/reservations'),
      api('/api/libraries'), api('/api/admin/loans'), api('/api/admin/loans/overdue'),
    ]);
    adminBooks = bookData.books || [];
    adminUsers = userData.users || [];
    adminReservations = reservationData.reservations || [];
    adminLibraries = libraryData.libraries || [];
    adminLoans = loanData.loans || [];
    overdueLoans = overdueData.loans || [];
    if (!adminLibraries.some((library) => library.id === selectedAdminLibraryId)) selectedAdminLibraryId = adminLibraries[0]?.id || '';
    populateAdminLibraryFilter();
    renderAdminBooks();
    renderAdminUsers();
    renderAdminReservations();
    renderAdminLoans();
    await loadAdminInventory();
  } catch (error) {
    showAdminMessage(error.message);
  }
}

function populateAdminLibraryFilter() {
  const filter = document.querySelector('#admin-library-filter');
  filter.replaceChildren(...adminLibraries.map((library) => new Option(`${library.name} · ${library.city}`, library.id)));
  filter.value = selectedAdminLibraryId;
}

async function loadAdminInventory() {
  if (!selectedAdminLibraryId) { adminInventoryList.replaceChildren(makeEmptyState('Aucune médiathèque configurée.')); return; }
  try {
    const data = await api(`/api/admin/inventory?libraryId=${encodeURIComponent(selectedAdminLibraryId)}`);
    adminInventory = data.inventory || [];
    renderAdminInventory();
  } catch (error) { adminInventoryList.replaceChildren(makeEmptyState(error.message)); }
}

function renderAdminInventory() {
  const rows = filterAdminRows('inventory', adminInventory, (item) => `${item.book?.title || ''} ${item.book?.author || ''}`, (item, filter) => filter === 'all' || (filter === 'available' ? item.availableCopies > 0 : item.availableCopies === 0));
  adminInventoryList.replaceChildren(...rows.map((item) => {
    const row = document.createElement('div');
    row.className = 'admin-record inventory-record';
    const identity = document.createElement('div');
    identity.className = 'admin-record-copy';
    const title = document.createElement('strong');
    title.textContent = item.book?.title || `Livre ${item.documentId}`;
    const detail = document.createElement('span');
    detail.textContent = `${item.availableCopies} disponibles · ${item.reservedCopies} réservés · ${item.loanedCopies} empruntés`;
    identity.append(title, detail);
    const controls = document.createElement('div');
    controls.className = 'stock-controls';
    const input = document.createElement('input');
    input.type = 'number'; input.min = String(item.reservedCopies + item.loanedCopies); input.max = '10000';
    input.value = String(item.totalCopies); input.setAttribute('aria-label', `Nombre total d’exemplaires de ${title.textContent}`);
    const save = actionButton('Enregistrer', () => saveAdminStock(item, input, save));
    controls.append(input, save);
    row.append(identity, controls);
    return row;
  }));
  if (!adminInventory.length) adminInventoryList.append(makeEmptyState('Aucun livre dans le catalogue.'));
}

async function saveAdminStock(item, input, button) {
  const totalCopies = Number(input.value);
  if (!Number.isInteger(totalCopies) || totalCopies < 0) { showAdminMessage('Saisissez un nombre entier positif.'); return; }
  button.disabled = true;
  try {
    await api(`/api/admin/inventory/${encodeURIComponent(item.libraryId)}/${encodeURIComponent(item.documentId)}`, {
      method: 'PUT', body: JSON.stringify({ totalCopies }),
    });
    showAdminMessage('Stock de la médiathèque mis à jour.', 'success');
    await Promise.all([loadAdminInventory(), loadAdminData()]);
  } catch (error) { showAdminMessage(error.message); }
  finally { button.disabled = false; }
}

function renderAdminLoans() {
  adminOverdueAlert.hidden = overdueLoans.length === 0;
  adminOverdueAlert.textContent = overdueLoans.length
    ? `Alerte : ${overdueLoans.length} emprunt${overdueLoans.length > 1 ? 's' : ''} en retard. Contactez les membres concernés.` : '';
  const rows = filterAdminRows('loans', adminLoans, (loan) => `${loan.book?.title || ''} ${loan.user?.name || ''} ${loan.library?.name || ''}`, (loan, filter) => filter === 'all' || (filter === 'overdue' ? loan.overdue : loan.status === filter));
  adminLoansList.replaceChildren(...rows.map((loan) => {
    const row = document.createElement('div');
    row.className = `admin-record${loan.overdue ? ' overdue' : ''}`;
    const identity = document.createElement('div');
    identity.className = 'admin-record-copy';
    const title = document.createElement('strong');
    title.textContent = loan.book?.title || `Livre ${loan.documentId}`;
    const detail = document.createElement('span');
    const status = loan.status === 'returned' ? `Rendu le ${formatDate(loan.returnedAt)}` : `Retour prévu le ${formatDate(loan.dueAt)}${loan.overdue ? ' · EN RETARD' : ''}`;
    detail.textContent = `${loan.user?.name || 'Compte supprimé'} · ${loan.library?.name || 'Médiathèque'} · ${status}`;
    identity.append(title, detail);
    const actions = document.createElement('div');
    actions.className = 'admin-record-actions';
    if (loan.status === 'active') actions.append(actionButton('Valider le retour', () => returnAdminLoan(loan), 'role-button'));
    row.append(identity, actions);
    return row;
  }));
  if (!adminLoans.length) adminLoansList.append(makeEmptyState('Aucun emprunt enregistré.'));
}

async function returnAdminLoan(loan) {
  if (!window.confirm(`Confirmer le retour de « ${loan.book?.title || 'ce livre'} » ?`)) return;
  try {
    await api(`/api/admin/loans/${encodeURIComponent(loan.id)}/return`, { method: 'POST' });
    showAdminMessage('Retour validé. L’exemplaire est de nouveau disponible.', 'success');
    await loadAdminData();
  } catch (error) { showAdminMessage(error.message); }
}

function renderAdminBooks() {
  const rows = filterAdminRows('books', adminBooks, (book) => `${book.title} ${book.author} ${book.category}`, () => true);
  adminBooksList.replaceChildren(...rows.map(makeAdminBookRow));
  if (!rows.length) adminBooksList.append(makeEmptyState('Aucun livre ne correspond à ces filtres.'));
}

function makeAdminBookRow(book) {
  const row = document.createElement('div');
  row.className = 'admin-record';
  const identity = document.createElement('div');
  identity.className = 'admin-record-copy';
  const name = document.createElement('strong');
  name.textContent = book.title;
  const detail = document.createElement('span');
  detail.textContent = `${book.author} · ${book.category} · ${book.year}`;
  identity.append(name, detail);
  const actions = document.createElement('div');
  actions.className = 'admin-record-actions';
  actions.append(actionButton('Modifier', () => openBookDialog(book)), actionButton('Supprimer', () => deleteAdminBook(book), 'danger-button'));
  row.append(identity, actions);
  return row;
}

function renderAdminUsers() {
  const rows = filterAdminRows('users', adminUsers, (user) => `${user.name} ${user.email}`, (user, filter) => filter === 'all' || user.role === filter || user.profile === filter);
  usersList.replaceChildren(...rows.map(makeAdminUserRow));
  if (!rows.length) usersList.append(makeEmptyState('Aucun compte ne correspond à ces filtres.'));
}

function makeAdminUserRow(user) {
  const row = document.createElement('div');
  row.className = 'admin-record';
  const identity = document.createElement('div');
  identity.className = 'admin-record-copy';
  const name = document.createElement('strong');
  name.textContent = user.name;
  const detail = document.createElement('span');
  detail.textContent = `${user.email} · ${user.profile === 'teacher' ? 'Enseignant' : 'Étudiant'} · ${user.role === 'admin' ? 'Administrateur' : 'Membre'}`;
  identity.append(name, detail);
  const actions = document.createElement('div');
  actions.className = 'admin-record-actions';
  actions.append(actionButton('Modifier', () => openUserDialog(user)));
  if (user.id !== currentUser.id) {
    actions.append(actionButton(user.role === 'admin' ? 'Retirer admin' : 'Donner admin', () => changeUserRole(user), 'role-button'));
    actions.append(actionButton('Supprimer', () => deleteAdminUser(user), 'danger-button'));
  }
  row.append(identity, actions);
  return row;
}

function renderAdminReservations() {
  const rows = filterAdminRows('reservations', adminReservations, (r) => `${r.book?.title || ''} ${r.user?.name || ''} ${r.library?.name || ''}`, (r, active) => r.active === active);
  adminReservationsList.replaceChildren(...rows.map(makeAdminReservationRow));
  if (!rows.length) adminReservationsList.append(makeEmptyState('Aucune réservation ne correspond à ces filtres.'));
}

function filterAdminRows(key, source, searchText, predicate) {
  const query = document.querySelector(`[data-admin-search="${key}"]`)?.value.trim().toLocaleLowerCase('fr') || '';
  const filterControl = document.querySelector(`[data-admin-filter="${key}"]`);
  const sort = document.querySelector(`[data-admin-sort="${key}"]`)?.value || '';
  const values = source.filter((item) => (!query || searchText(item).toLocaleLowerCase('fr').includes(query))
    && (key === 'reservations' ? predicate(item, document.querySelector('[data-admin-filter="reservation-active"]').checked) : predicate(item, filterControl?.value || 'all')));
  const comparators = {
    title: (a, b) => (a.book?.title || a.title || '').localeCompare(b.book?.title || b.title || '', 'fr'),
    'title-desc': (a, b) => (b.title || '').localeCompare(a.title || '', 'fr'),
    author: (a, b) => (a.author || '').localeCompare(b.author || '', 'fr'),
    'year-desc': (a, b) => (b.year || 0) - (a.year || 0),
    genre: (a, b) => (a.category || '').localeCompare(b.category || '', 'fr'),
    name: (a, b) => (a.name || '').localeCompare(b.name || '', 'fr'),
    'name-desc': (a, b) => (b.name || '').localeCompare(a.name || '', 'fr'),
    email: (a, b) => (a.email || '').localeCompare(b.email || '', 'fr'),
    'date-desc': (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    'date-asc': (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
    book: (a, b) => (a.book?.title || '').localeCompare(b.book?.title || '', 'fr'),
    member: (a, b) => (a.user?.name || '').localeCompare(b.user?.name || '', 'fr'),
    'available-desc': (a, b) => b.availableCopies - a.availableCopies,
    'available-asc': (a, b) => a.availableCopies - b.availableCopies,
    'total-desc': (a, b) => b.totalCopies - a.totalCopies,
    'due-asc': (a, b) => Date.parse(a.dueAt || 0) - Date.parse(b.dueAt || 0),
    'due-desc': (a, b) => Date.parse(b.dueAt || 0) - Date.parse(a.dueAt || 0),
  };
  return values.sort(comparators[sort] || (() => 0));
}

function makeAdminReservationRow(reservation) {
  const row = document.createElement('div');
  row.className = 'admin-record';
  const identity = document.createElement('div');
  identity.className = 'admin-record-copy';
  const name = document.createElement('strong');
  name.textContent = reservation.book?.title || `Livre ${reservation.documentId}`;
  const detail = document.createElement('span');
  detail.textContent = `${reservation.user?.name || 'Compte supprimé'} · ${reservation.active ? 'Active' : 'Terminée'} · ${new Date(reservation.createdAt).toLocaleDateString('fr-FR')}`;
  identity.append(name, detail);
  const actions = document.createElement('div');
  actions.className = 'admin-record-actions';
  actions.append(actionButton('Modifier', () => openReservationDialog(reservation)), actionButton('Supprimer', () => deleteAdminReservation(reservation), 'danger-button'));
  row.append(identity, actions);
  return row;
}

function actionButton(label, action, className = 'role-button') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function openBookDialog(book = null) {
  openAdminDialog(book ? 'Modifier le livre' : 'Ajouter un livre', [
    { name: 'title', label: 'Titre', value: book?.title || '', maxLength: 180, required: true },
    { name: 'author', label: 'Auteur', value: book?.author || '', maxLength: 140, required: true },
    { name: 'category', label: 'Genre', value: book?.category || '', maxLength: 80, required: true },
    { name: 'year', label: 'Année', type: 'number', value: book?.year ?? new Date().getFullYear(), min: 0, max: 2200, required: true },
    { name: 'description', label: 'Description', type: 'textarea', value: book?.description || '', maxLength: 3000, required: true },
    { name: 'coverUrl', label: 'URL de couverture (facultative)', value: book?.coverUrl || '', maxLength: 1000 },
  ], async (values) => {
    const editing = Boolean(book);
    await api(editing ? `/api/admin/books/${encodeURIComponent(book.id)}` : '/api/admin/books', {
      method: editing ? 'PUT' : 'POST', body: JSON.stringify({ ...values, year: Number(values.year) }),
    });
    adminDialog.close();
    showAdminMessage(editing ? 'Livre modifié.' : 'Livre ajouté.', 'success');
    await loadAdminData();
  });
}

function openUserDialog(user = null) {
  openAdminDialog(user ? 'Modifier le compte' : 'Créer un compte membre', [
    { name: 'name', label: 'Nom complet', value: user?.name || '', minLength: 2, maxLength: 80, required: true },
    { name: 'email', label: 'Adresse e-mail', type: 'email', value: user?.email || '', maxLength: 254, required: true },
    { name: 'profile', label: 'Profil', type: 'select', value: user?.profile || 'student', options: [['student', 'Étudiant'], ['teacher', 'Enseignant']] },
    ...(!user ? [{ name: 'password', label: 'Mot de passe temporaire', type: 'password', minLength: 10, maxLength: 128, required: true }] : []),
  ], async (values) => {
    const editing = Boolean(user);
    await api(editing ? `/api/admin/users/${encodeURIComponent(user.id)}` : '/api/admin/users', {
      method: editing ? 'PUT' : 'POST', body: JSON.stringify(values),
    });
    adminDialog.close();
    showAdminMessage(editing ? 'Compte modifié.' : 'Compte créé avec le rôle membre.', 'success');
    await loadAdminData();
  });
}

function openReservationDialog(reservation = null) {
  const members = adminUsers.filter((user) => user.role === 'member');
  openAdminDialog(reservation ? 'Modifier la réservation' : 'Créer une réservation', [
    { name: 'userId', label: 'Membre', type: 'select', value: reservation?.userId || '', required: true, options: members.map((user) => [user.id, `${user.name} · ${user.email}`]) },
    { name: 'documentId', label: 'Livre', type: 'select', value: reservation?.documentId || '', required: true, options: adminBooks.map((book) => [book.id, `${book.title} · ${book.author}`]) },
    { name: 'libraryId', label: 'Médiathèque de retrait', type: 'select', value: reservation?.libraryId || selectedAdminLibraryId, required: true, options: adminLibraries.map((library) => [library.id, `${library.name} · ${library.city}`]) },
    ...(reservation ? [{ name: 'active', label: 'Réservation active', type: 'checkbox', value: reservation.active }] : []),
  ], async (values) => {
    const editing = Boolean(reservation);
    await api(editing ? `/api/admin/reservations/${encodeURIComponent(reservation.id)}` : '/api/admin/reservations', {
      method: editing ? 'PUT' : 'POST', body: JSON.stringify({
        userId: values.userId, documentId: values.documentId, libraryId: values.libraryId,
        ...(editing ? { active: Boolean(values.active) } : {}),
      }),
    });
    adminDialog.close();
    showAdminMessage(editing ? 'Réservation modifiée.' : 'Réservation créée.', 'success');
    await loadAdminData();
  });
}

function openLoanDialog() {
  const members = adminUsers.filter((user) => user.role === 'member');
  openAdminDialog('Valider la remise d’un livre', [
    { name: 'userId', label: 'Membre qui récupère le livre', type: 'select', required: true, options: members.map((user) => [user.id, `${user.name} · ${user.email}`]) },
    { name: 'documentId', label: 'Livre', type: 'select', required: true, options: adminBooks.map((book) => [book.id, `${book.title} · ${book.author}`]) },
    { name: 'libraryId', label: 'Médiathèque', type: 'select', value: selectedAdminLibraryId, required: true, options: adminLibraries.map((library) => [library.id, `${library.name} · ${library.city}`]) },
  ], async (values) => {
    await api('/api/admin/loans', { method: 'POST', body: JSON.stringify(values) });
    adminDialog.close();
    showAdminMessage('Emprunt validé avec une échéance de retour à 21 jours.', 'success');
    await loadAdminData();
  });
}

function openAdminDialog(title, fields, onSubmit) {
  document.querySelector('#admin-dialog-title').textContent = title;
  document.querySelector('#admin-dialog-error').textContent = '';
  adminDialogFields.replaceChildren(...fields.map(makeDialogField));
  adminDialogForm.onsubmit = async (event) => {
    event.preventDefault();
    const submit = adminDialogForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    const values = Object.fromEntries(new FormData(adminDialogForm).entries());
    for (const field of fields) if (field.type === 'checkbox') values[field.name] = Boolean(values[field.name]);
    try { await onSubmit(values); }
    catch (error) { document.querySelector('#admin-dialog-error').textContent = error.message; }
    finally { submit.disabled = false; }
  };
  adminDialog.showModal();
}

function makeDialogField(field) {
  const wrapper = document.createElement('label');
  wrapper.className = field.type === 'checkbox' ? 'dialog-checkbox' : 'dialog-field';
  const caption = document.createElement('span');
  caption.textContent = field.label;
  if (field.type === 'checkbox') {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.name = field.name; input.checked = Boolean(field.value);
    wrapper.append(input, caption);
    return wrapper;
  }
  let input;
  if (field.type === 'select') {
    input = document.createElement('select');
    for (const [value, label] of field.options || []) input.add(new Option(label, value));
  } else if (field.type === 'textarea') input = document.createElement('textarea');
  else input = document.createElement('input');
  input.name = field.name;
  if (field.type !== 'select' && field.type !== 'textarea') input.type = field.type || 'text';
  if (field.value !== undefined) input.value = String(field.value);
  for (const attribute of ['minLength', 'maxLength', 'min', 'max']) {
    if (field[attribute] !== undefined) input.setAttribute(attribute.toLowerCase(), String(field[attribute]));
  }
  input.required = Boolean(field.required);
  wrapper.append(caption, input);
  return wrapper;
}

async function changeUserRole(user) {
  const role = user.role === 'admin' ? 'member' : 'admin';
  try {
    await api(`/api/admin/users/${encodeURIComponent(user.id)}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
    showAdminMessage(role === 'admin' ? 'Rôle administrateur attribué.' : 'Rôle administrateur retiré.', 'success');
    await loadAdminData();
  } catch (error) { showAdminMessage(error.message); }
}

async function deleteAdminBook(book) {
  if (!window.confirm(`Supprimer « ${book.title} » du catalogue ?`)) return;
  try {
    await api(`/api/admin/books/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
    showAdminMessage('Livre supprimé.', 'success'); await loadAdminData();
  } catch (error) { showAdminMessage(error.message); }
}

async function deleteAdminUser(user) {
  if (!window.confirm(`Supprimer le compte de ${user.name} et ses réservations ?`)) return;
  try {
    await api(`/api/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
    showAdminMessage('Compte et réservations supprimés.', 'success'); await loadAdminData();
  } catch (error) { showAdminMessage(error.message); }
}

async function deleteAdminReservation(reservation) {
  if (!window.confirm('Supprimer définitivement cette réservation ?')) return;
  try {
    await api(`/api/admin/reservations/${encodeURIComponent(reservation.id)}`, { method: 'DELETE' });
    showAdminMessage('Réservation supprimée.', 'success'); await loadAdminData();
  } catch (error) { showAdminMessage(error.message); }
}

function showAdminMessage(text, kind = 'error') {
  adminMessage.textContent = text;
  adminMessage.className = `notice ${kind}`;
  adminMessage.hidden = !text;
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
document.querySelector('#library-filter').addEventListener('change', () => {
  selectedLibraryId = document.querySelector('#library-filter').value;
  currentPage = 1;
  refreshLibrary();
});
document.querySelectorAll('.admin-tab').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('.admin-tab').forEach((button) => button.classList.toggle('active', button === tab));
  document.querySelectorAll('.admin-tab-panel').forEach((panel) => { panel.hidden = panel.id !== `admin-${tab.dataset.adminTab}-panel`; });
}));
document.querySelectorAll('.admin-search, [data-admin-sort], [data-admin-filter]').forEach((control) => {
  control.addEventListener(control.type === 'search' ? 'input' : 'change', () => {
    const key = control.dataset.adminFilter === 'reservation-active' ? 'reservations' : control.dataset.adminSearch || control.dataset.adminSort || control.dataset.adminFilter;
    ({ books: renderAdminBooks, users: renderAdminUsers, reservations: renderAdminReservations, inventory: renderAdminInventory, loans: renderAdminLoans })[key]?.();
  });
});
document.querySelector('#admin-add-book').addEventListener('click', () => openBookDialog());
document.querySelector('#admin-add-user').addEventListener('click', () => openUserDialog());
document.querySelector('#admin-add-reservation').addEventListener('click', () => openReservationDialog());
document.querySelector('#admin-add-loan').addEventListener('click', () => openLoanDialog());
document.querySelector('#admin-library-filter').addEventListener('change', () => {
  selectedAdminLibraryId = document.querySelector('#admin-library-filter').value;
  loadAdminInventory();
});
document.querySelector('#admin-dialog-close').addEventListener('click', () => adminDialog.close());
document.querySelector('#admin-dialog-cancel').addEventListener('click', () => adminDialog.close());

requestAnimationFrame(() => authView.classList.add('entering'));

api('/api/auth/me')
  .then((data) => enterLibrary(data.user))
  .catch(() => {
    authView.hidden = false;
    libraryView.hidden = true;
    accountActions.hidden = true;
  });
