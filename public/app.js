const userIdInput = document.querySelector('#user-id');
const profileSelect = document.querySelector('#profile');
const form = document.querySelector('#reservation-form');
const submitButton = document.querySelector('#submit-button');
const message = document.querySelector('#form-message');
const reservationList = document.querySelector('#reservation-list');
const reservationTotal = document.querySelector('#reservation-total');
const quotaCount = document.querySelector('#quota-count');

const profileLimit = () => profileSelect.value === 'teacher' ? 10 : 5;

function showMessage(text, kind = '') {
  message.textContent = text;
  message.className = `form-message ${kind}`;
}

async function loadReservations() {
  const userId = userIdInput.value.trim();
  if (!userId) {
    reservationList.replaceChildren(makeEmptyState('Saisissez un identifiant usager.'));
    reservationTotal.textContent = '0';
    quotaCount.textContent = `0 / ${profileLimit()}`;
    return;
  }

  reservationList.replaceChildren(Object.assign(document.createElement('div'), {
    className: 'loading-state',
    textContent: 'Chargement des réservations…',
  }));

  try {
    const response = await fetch(`/api/reservations?userId=${encodeURIComponent(userId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossible de charger les réservations.');
    if (userId !== userIdInput.value.trim()) return;

    const reservations = data.reservations || [];
    reservationTotal.textContent = String(reservations.length);
    quotaCount.textContent = `${data.activeCount} / ${profileLimit()}`;
    if (reservations.length === 0) {
      reservationList.replaceChildren(makeEmptyState('Aucun document pour le moment.', 'Vos réservations apparaîtront ici.'));
      return;
    }
    reservationList.replaceChildren(...reservations.map(makeReservationItem));
  } catch (error) {
    reservationList.replaceChildren(makeEmptyState(error.message || 'Erreur de connexion à l’API.'));
  }
}

function makeEmptyState(title, subtitle = '') {
  const wrapper = document.createElement('div');
  wrapper.className = 'empty-state';
  const icon = document.createElement('span');
  icon.className = 'empty-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '⌕';
  const heading = document.createElement('strong');
  heading.textContent = title;
  wrapper.append(icon, heading);
  if (subtitle) {
    const detail = document.createElement('span');
    detail.textContent = subtitle;
    wrapper.append(detail);
  }
  return wrapper;
}

function makeReservationItem(reservation) {
  const item = document.createElement('article');
  item.className = `reservation-item${reservation.active ? '' : ' inactive'}`;

  const info = document.createElement('div');
  info.className = 'document-info';
  const icon = document.createElement('span');
  icon.className = 'book-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '▤';
  const copy = document.createElement('div');
  copy.className = 'document-copy';
  const title = document.createElement('strong');
  title.textContent = `Document ${reservation.documentId}`;
  const status = document.createElement('span');
  status.textContent = reservation.active ? 'Réservation active' : 'Annulée';
  copy.append(title, status);
  info.append(icon, copy);
  item.append(info);

  if (reservation.active) {
    const cancelButton = document.createElement('button');
    cancelButton.className = 'cancel-button';
    cancelButton.type = 'button';
    cancelButton.textContent = 'Annuler';
    cancelButton.addEventListener('click', () => cancelReservation(reservation.id, cancelButton));
    item.append(cancelButton);
  }
  return item;
}

async function cancelReservation(id, button) {
  button.disabled = true;
  try {
    const response = await fetch(`/api/reservations/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossible d’annuler cette réservation.');
    showMessage('Réservation annulée.', 'success');
    await loadReservations();
  } catch (error) {
    showMessage(error.message || 'Erreur de connexion à l’API.', 'error');
    button.disabled = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const userId = userIdInput.value.trim();
  const documentId = document.querySelector('#document-id').value.trim();
  if (!userId || !documentId) return;

  submitButton.disabled = true;
  showMessage('Enregistrement en cours…');
  try {
    const response = await fetch('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, documentId, profile: profileSelect.value }),
    });
    const data = await response.json();
    if (!response.ok) {
      const detail = data.activeCount === undefined ? '' : ` (${data.activeCount}/${data.limit} réservations actives)`;
      throw new Error(`${data.error || 'La réservation a échoué.'}${detail}`);
    }
    document.querySelector('#document-id').value = '';
    showMessage('Votre réservation est confirmée.', 'success');
    await loadReservations();
  } catch (error) {
    showMessage(error.message || 'Erreur de connexion à l’API.', 'error');
  } finally {
    submitButton.disabled = false;
  }
});

let userChangeTimer;
userIdInput.addEventListener('input', () => {
  clearTimeout(userChangeTimer);
  userChangeTimer = setTimeout(loadReservations, 250);
});
profileSelect.addEventListener('change', loadReservations);
loadReservations();
