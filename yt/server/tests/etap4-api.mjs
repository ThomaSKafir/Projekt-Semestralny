// Test API etapu IV (uruchom przy dzialajacym serwerze: node tests/etap4-api.mjs)
const API = process.env.API || 'http://localhost:3001/api';

const day = (offset) => {
    const d = new Date(Date.now() + offset * 86400000);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

class Client {
    constructor() { this.cookie = ''; }
    async call(method, path, body) {
        const res = await fetch(API + path, {
            method,
            headers: { 'Content-Type': 'application/json', cookie: this.cookie },
            body: body ? JSON.stringify(body) : undefined
        });
        const set = res.headers.get('set-cookie');
        if (set) this.cookie = set.split(';')[0];
        return { status: res.status, body: await res.json().catch(() => ({})) };
    }
}

let failed = 0;
const check = (name, cond, info) => {
    if (!cond) failed++;
    console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${info ? ' -> ' + info : ''}`);
};

const stamp = Date.now();
const register = async (name) => {
    const c = new Client();
    await c.call('POST', '/register', { name, email: `${name}${stamp}@test.pl`, password: 'Haslo1234' });
    return c;
};

const createOrder = async (c, date, hour) => {
    const cap = (await c.call('GET', '/captcha')).body;
    const [a, b] = cap.q.split(' + ').map(Number);
    return c.call('POST', '/orders', {
        toilet_id: 1, color: 'Biały', extras: [], panel: 'Standardowy',
        renovation: false, date, hour, street: 'Testowa 1', zip: '30-001', city: 'Kraków',
        captcha: String(a + b), captchaToken: cap.token
    });
};

const getOrder = async (c, id) => (await c.call('GET', '/orders')).body.find((o) => o.id === id);

const u1 = await register('anna');
const u2 = await register('bartek');

const o1 = (await createOrder(u1, day(10), 10)).body.id;
const o2 = (await createOrder(u2, day(10), 12)).body.id;
const o3 = (await createOrder(u1, day(1), 8)).body.id;

// funkcja 1: zmiana terminu
let r = await u1.call('PATCH', `/orders/${o1}/reschedule`, { date: day(12), hour: 10, renovation: false });
check('zmiana terminu na wolny', r.status === 200 && r.body.order.date === day(12), `${r.status}`);
check('licznik zmian = 1', (await getOrder(u1, o1)).reschedule_count === 1);

r = await u1.call('PATCH', `/orders/${o1}/reschedule`, { date: day(10), hour: 12, renovation: false });
check('zmiana na zajety termin odrzucona', r.status === 409, r.body.error);
const after = await getOrder(u1, o1);
check('dane bez zmian po odrzuceniu', after.date === day(12) && after.hour === 10 && after.reschedule_count === 1);

r = await u1.call('PATCH', `/orders/${o1}/reschedule`, { date: day(12), hour: 10, renovation: false });
check('ten sam termin odrzucony', r.status === 400, r.body.error);

r = await u2.call('PATCH', `/orders/${o1}/reschedule`, { date: day(14), hour: 10, renovation: false });
check('cudze zamowienie: 403', r.status === 403, r.body.error);
r = await new Client().call('PATCH', `/orders/${o1}/reschedule`, { date: day(14), hour: 10 });
check('bez logowania: 401', r.status === 401, r.body.error);

r = await u1.call('PATCH', `/orders/${o1}/reschedule`, { date: day(13), hour: 14, renovation: false });
check('druga zmiana terminu OK', r.status === 200);
r = await u1.call('PATCH', `/orders/${o1}/reschedule`, { date: day(15), hour: 14, renovation: false });
check('trzecia zmiana: limit', r.status === 409, r.body.error);

r = await u1.call('PATCH', `/orders/${o3}/reschedule`, { date: day(20), hour: 8, renovation: false });
check('zmiana < 48h przed montazem odrzucona', r.status === 409, r.body.error);

// funkcja 2: anulowanie z powodem
r = await u1.call('POST', `/orders/${o3}/cancel`, { reason: 'Zmiana planów' });
check('anulowanie < 48h odrzucone', r.status === 409, r.body.error);
check('zamowienie nadal aktywne', (await getOrder(u1, o3)).status < 2);

r = await u2.call('POST', `/orders/${o2}/cancel`, { reason: 'abc' });
check('za krotki powod: 400', r.status === 400, r.body.error);
r = await u1.call('POST', `/orders/${o2}/cancel`, { reason: 'Nie moje zamówienie' });
check('anulowanie cudzego: 403', r.status === 403, r.body.error);
r = await u2.call('POST', `/orders/${o2}/cancel`, { reason: 'Zmiana planów remontowych' });
check('anulowanie z powodem OK', r.status === 200);
const c2 = await getOrder(u2, o2);
check('status = 4 i powod zapisany', c2.status === 4 && c2.cancel_reason === 'Zmiana planów remontowych');
r = await u2.call('POST', `/orders/${o2}/cancel`, { reason: 'Jeszcze raz' });
check('ponowne anulowanie: 409', r.status === 409, r.body.error);
r = await u2.call('PATCH', `/orders/${o2}/reschedule`, { date: day(20), hour: 8 });
check('zmiana terminu anulowanego: 409', r.status === 409, r.body.error);

// termin zwolniony po anulowaniu
const o4 = await createOrder(u1, day(10), 12);
check('termin zwolniony po anulowaniu', o4.status === 201, `${o4.status}`);

console.log(failed ? `\nBLEDY: ${failed}` : '\nWszystkie testy API zaliczone');
process.exit(failed ? 1 : 0);
