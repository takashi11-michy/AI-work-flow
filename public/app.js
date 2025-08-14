const state = {
	token: localStorage.getItem('token') || null
};

const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const navLogin = document.getElementById('nav-login');
const navDashboard = document.getElementById('nav-dashboard');
const navLogout = document.getElementById('nav-logout');

function setAuthUI() {
	if (state.token) {
		loginView.classList.add('hidden');
		dashboardView.classList.remove('hidden');
		navLogin.classList.add('hidden');
		navDashboard.classList.remove('hidden');
		navLogout.classList.remove('hidden');
		reloadAll();
	} else {
		loginView.classList.remove('hidden');
		dashboardView.classList.add('hidden');
		navLogin.classList.remove('hidden');
		navDashboard.classList.add('hidden');
		navLogout.classList.add('hidden');
	}
}

async function api(path, options = {}) {
	const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
	if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
	const res = await fetch(path, { ...options, headers });
	if (!res.ok) throw new Error((await res.json().catch(() => ({ error: res.statusText }))).error || 'Request failed');
	return res.headers.get('content-type')?.includes('application/json') ? res.json() : res.text();
}

// Auth handlers
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
loginForm.addEventListener('submit', async (e) => {
	e.preventDefault();
	loginError.textContent = '';
	try {
		const email = document.getElementById('email').value;
		const password = document.getElementById('password').value;
		const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
		state.token = data.token; localStorage.setItem('token', state.token);
		setAuthUI();
	} catch (err) {
		loginError.textContent = err.message;
	}
});

const registerForm = document.getElementById('register-form');
const registerError = document.getElementById('register-error');
registerForm.addEventListener('submit', async (e) => {
	e.preventDefault();
	registerError.textContent = '';
	try {
		const name = document.getElementById('reg-name').value;
		const email = document.getElementById('reg-email').value;
		const password = document.getElementById('reg-password').value;
		await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password, role: 'admin' }) });
		// auto login
		const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
		state.token = data.token; localStorage.setItem('token', state.token);
		setAuthUI();
	} catch (err) {
		registerError.textContent = err.message;
	}
});

navLogout.addEventListener('click', () => {
	state.token = null; localStorage.removeItem('token'); setAuthUI();
});

// Animals
const animalsList = document.getElementById('animals-list');
const animalForm = document.getElementById('animal-form');
animalForm.addEventListener('submit', async (e) => {
	e.preventDefault();
	const payload = {
		tag_id: document.getElementById('animal-tag').value,
		name: document.getElementById('animal-name').value,
		species: document.getElementById('animal-species').value
	};
	await api('/api/animals', { method: 'POST', body: JSON.stringify(payload) });
	await loadAnimals();
	animalForm.reset();
});

async function loadAnimals() {
	const animals = await api('/api/animals');
	animalsList.innerHTML = animals.map(a => `<div class="list-item"><span>${a.tag_id} - ${a.name || ''} <span class="badge">${a.species}</span></span><span class="badge">${a.status}</span></div>`).join('');
}

// Devices
const devicesList = document.getElementById('devices-list');
const deviceForm = document.getElementById('device-form');
const deviceApiKey = document.getElementById('device-api-key');
deviceForm.addEventListener('submit', async (e) => {
	e.preventDefault();
	const payload = { device_id: document.getElementById('device-id').value };
	const { device, apiKey } = await api('/api/devices', { method: 'POST', body: JSON.stringify(payload) });
	deviceApiKey.textContent = `API Key (copy now): ${apiKey}`;
	await loadDevices();
	deviceForm.reset();
});

async function loadDevices() {
	const devices = await api('/api/devices');
	devicesList.innerHTML = devices.map(d => `<div class="list-item"><span>${d.device_id} ${d.animal_tag ? '→ ' + d.animal_tag : ''}</span><span class="badge">${d.firmware || 'v1'}</span></div>`).join('');
}

// Readings
const readingsList = document.getElementById('readings-list');
async function loadReadings() {
	const readings = await api('/api/readings?limit=20');
	readingsList.innerHTML = readings.map(r => `<div class="list-item"><span>${new Date(r.recorded_at).toLocaleString()}</span><span class="badge">T: ${r.temperature ?? '-'}°C</span><span class="badge">HR: ${r.heart_rate ?? '-'}</span><span class="badge">${r.animal_tag || ''}</span></div>`).join('');
}

// Alerts
const alertsList = document.getElementById('alerts-list');
async function loadAlerts() {
	const alerts = await api('/api/alerts?unresolved=true&limit=50');
	alertsList.innerHTML = alerts.map(a => `<div class="list-item"><span>[${a.severity}] ${a.type} - ${a.message}</span><button data-id="${a.id}" class="resolve">Resolve</button></div>`).join('');
	alertsList.querySelectorAll('button.resolve').forEach(btn => btn.addEventListener('click', async () => { await api(`/api/alerts/${btn.dataset.id}/resolve`, { method: 'POST' }); loadAlerts(); }));
}

async function reloadAll() {
	await Promise.all([loadAnimals(), loadDevices(), loadReadings(), loadAlerts()]);
}

setAuthUI();

// Periodic refresh
setInterval(() => { if (state.token) reloadAll(); }, 15000);