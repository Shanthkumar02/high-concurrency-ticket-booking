const API = '/api';

let currentEvent = null;
let selectedSeatNumber = null;
let countdownInterval = null;

const eventSelect = document.getElementById('eventSelect');
const seatGrid = document.getElementById('seatGrid');
const activeSeatLabel = document.getElementById('activeSeatLabel');
const lockTimerBadge = document.getElementById('lockTimerBadge');
const lockSeatBtn = document.getElementById('lockSeatBtn');
const bookSeatBtn = document.getElementById('bookSeatBtn');
const raceTestBtn = document.getElementById('raceTestBtn');
const activityLog = document.getElementById('activityLog');
const bookingsList = document.getElementById('bookingsList');

function log(message) {
  const time = new Date().toLocaleTimeString();
  const div = document.createElement('div');
  div.className = 'log-item';
  div.textContent = `[${time}] ${message}`;
  activityLog.prepend(div);
}

async function loadEvents(selectId = null) {
  const res = await fetch(`${API}/events`);
  const events = await res.json();

  eventSelect.innerHTML = '<option value="">-- Select an Event --</option>';
  for (const ev of events) {
    const opt = document.createElement('option');
    opt.value = ev._id;
    opt.textContent = `${ev.title} — ₹${ev.ticketPrice}`;
    eventSelect.appendChild(opt);
  }

  const targetId = selectId || (events[0] ? events[0]._id : '');
  if (targetId) {
    eventSelect.value = targetId;
    await loadEventDetails(targetId);
  }
}

async function loadEventDetails(eventId) {
  if (!eventId) {
    currentEvent = null;
    seatGrid.innerHTML = '';
    updateActionButtons();
    return;
  }

  const res = await fetch(`${API}/events/${eventId}`);
  if (!res.ok) {
    log('Failed to load event details.');
    return;
  }

  currentEvent = await res.json();
  document.getElementById('selectedEventTitle').textContent = `3. Seat Map — ${currentEvent.title}`;
  document.getElementById('selectedEventMeta').textContent =
    `Date: ${new Date(currentEvent.date).toLocaleString()} | Ticket Price: ₹${currentEvent.ticketPrice}`;

  renderSeats();
  updateActionButtons();
}

function renderSeats() {
  seatGrid.innerHTML = '';
  if (!currentEvent) return;

  for (const seat of currentEvent.seats) {
    const btn = document.createElement('div');
    btn.className = `seat ${seat.status}`;
    if (seat.seatNumber === selectedSeatNumber) {
      btn.classList.add('selected');
    }

    let subtext = seat.status;
    if (seat.status === 'LOCKED') {
      subtext = `Lock: ${seat.lockedBy || 'user'}`;
    } else if (seat.status === 'BOOKED') {
      subtext = seat.bookedBy || 'Booked';
    }

    btn.innerHTML = `${seat.seatNumber}<small>${subtext}</small>`;
    btn.addEventListener('click', () => {
      selectedSeatNumber = seat.seatNumber;
      renderSeats();
      updateActionButtons();
    });

    seatGrid.appendChild(btn);
  }
}

function updateCountdown(seat) {
  clearInterval(countdownInterval);
  if (!seat || seat.status !== 'LOCKED' || !seat.lockExpiresAt) {
    lockTimerBadge.classList.add('hidden');
    return;
  }

  const tick = () => {
    const remainingMs = new Date(seat.lockExpiresAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      clearInterval(countdownInterval);
      lockTimerBadge.classList.add('hidden');
      loadEventDetails(currentEvent._id);
      return;
    }
    const mins = Math.floor(remainingMs / 60000);
    const secs = Math.floor((remainingMs % 60000) / 1000);
    lockTimerBadge.textContent = `Expires in ${mins}:${String(secs).padStart(2, '0')}`;
    lockTimerBadge.classList.remove('hidden');
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

function updateActionButtons() {
  if (!currentEvent || !selectedSeatNumber) {
    activeSeatLabel.textContent = 'None';
    lockSeatBtn.disabled = true;
    bookSeatBtn.disabled = true;
    raceTestBtn.disabled = true;
    lockTimerBadge.classList.add('hidden');
    return;
  }

  const userId = document.getElementById('userIdInput').value.trim();
  const seat = currentEvent.seats.find(s => s.seatNumber === selectedSeatNumber);
  activeSeatLabel.textContent = selectedSeatNumber;

  const canLock = seat && (seat.status === 'AVAILABLE' || seat.status === 'LOCKED');
  const canBook = seat && seat.status === 'LOCKED' && seat.lockedBy === userId;

  lockSeatBtn.disabled = !canLock || !userId;
  bookSeatBtn.disabled = !canBook || !userId;
  raceTestBtn.disabled = !currentEvent || !selectedSeatNumber;

  updateCountdown(seat);
}

async function loadBookings() {
  const res = await fetch(`${API}/bookings`);
  const bookings = await res.json();
  bookingsList.innerHTML = '';

  if (!bookings.length) {
    bookingsList.innerHTML = '<div class="muted">No confirmed bookings yet.</div>';
    return;
  }

  for (const b of bookings) {
    const div = document.createElement('div');
    div.className = 'booking-item';
    const eventName = b.eventId && b.eventId.title ? b.eventId.title : 'Event';
    div.innerHTML = `<strong>${b.seatNumber}</strong> (${eventName}) — ${b.customerName} — ₹${b.amountPaid}`;
    bookingsList.appendChild(div);
  }
}

document.getElementById('createEventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('eventTitle').value.trim();
  const date = document.getElementById('eventDate').value;
  const ticketPrice = Number(document.getElementById('ticketPrice').value);

  const res = await fetch(`${API}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, date, ticketPrice })
  });

  const data = await res.json();
  if (res.ok) {
    log(`Created event "${data.title}" with ${data.seats.length} seats.`);
    e.target.reset();
    await loadEvents(data._id);
  } else {
    log(`Error creating event: ${data.error}`);
  }
});

eventSelect.addEventListener('change', (e) => {
  selectedSeatNumber = null;
  loadEventDetails(e.target.value);
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  if (currentEvent) loadEventDetails(currentEvent._id);
  loadBookings();
});

document.getElementById('userIdInput').addEventListener('input', updateActionButtons);

lockSeatBtn.addEventListener('click', async () => {
  const userId = document.getElementById('userIdInput').value.trim();
  const res = await fetch(`${API}/events/${currentEvent._id}/seats/${selectedSeatNumber}/lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId })
  });
  const data = await res.json();
  log(res.ok ? `LOCKED ${selectedSeatNumber} for ${userId}` : `LOCK FAILED (${res.status}): ${data.error}`);
  await loadEventDetails(currentEvent._id);
});

bookSeatBtn.addEventListener('click', async () => {
  const userId = document.getElementById('userIdInput').value.trim();
  const customerName = document.getElementById('customerNameInput').value.trim();

  const res = await fetch(`${API}/events/${currentEvent._id}/seats/${selectedSeatNumber}/book`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, customerName })
  });
  const data = await res.json();
  log(res.ok ? `BOOKED ${selectedSeatNumber} for ${customerName || userId}!` : `BOOK FAILED (${res.status}): ${data.error}`);
  await loadEventDetails(currentEvent._id);
  await loadBookings();
});

raceTestBtn.addEventListener('click', async () => {
  const seat = selectedSeatNumber;
  log(`Firing 6 simultaneous lock requests on seat ${seat}...`);

  const requests = Array.from({ length: 6 }, (_, idx) => {
    const simUser = `sim_user_${idx + 1}`;
    return fetch(`${API}/events/${currentEvent._id}/seats/${seat}/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: simUser })
    }).then(async (r) => ({ simUser, status: r.status, body: await r.json() }));
  });

  const results = await Promise.all(requests);
  for (const r of results) {
    log(`Race [${r.simUser}] on ${seat} -> HTTP ${r.status}: ${r.body.message || r.body.error}`);
  }

  await loadEventDetails(currentEvent._id);
});

// Initial load
loadEvents();
loadBookings();