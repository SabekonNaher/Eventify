require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const QRCode = require('qrcode');
const crypto = require('crypto');
const pool = require('./config/db');
const { auth, allow } = require('./middleware/auth');

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const sign = user => jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'Eventify API' }));

// Authentication
app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 8)
    return res.status(400).json({ message: 'Name, email and password (minimum 8 characters) are required' });
  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query(
      'INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role',
      [name.trim(), email.toLowerCase().trim(), hash]
    );
    res.status(201).json({ token: sign(rows[0]), user: rows[0] });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ message: 'Email is already registered' });
    throw e;
  }
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [(email || '').toLowerCase().trim()]);
  if (!rows[0] || !(await bcrypt.compare(password || '', rows[0].password_hash)))
    return res.status(401).json({ message: 'Invalid email or password' });
  const user = rows[0];
  res.json({ token: sign(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}));
app.get('/api/auth/me', auth, asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT id,name,email,role FROM users WHERE id=$1', [req.user.id]);
  res.json(rows[0] || null);
}));

// Categories
app.get('/api/categories', asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM categories ORDER BY name');
  res.json(rows);
}));
app.post('/api/categories', auth, allow('admin'), asyncRoute(async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ message: 'Category name is required' });
  const { rows } = await pool.query('INSERT INTO categories(name,description) VALUES($1,$2) RETURNING *', [name, description || null]);
  res.status(201).json(rows[0]);
}));
app.put('/api/categories/:id', auth, allow('admin'), asyncRoute(async (req, res) => {
  const { name, description } = req.body;
  const { rows } = await pool.query('UPDATE categories SET name=$1,description=$2 WHERE id=$3 RETURNING *', [name, description || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ message: 'Category not found' });
  res.json(rows[0]);
}));
app.delete('/api/categories/:id', auth, allow('admin'), asyncRoute(async (req, res) => {
  const result = await pool.query('DELETE FROM categories WHERE id=$1', [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Category not found' });
  res.json({ message: 'Category deleted' });
}));

// Events
app.get('/api/events', asyncRoute(async (req, res) => {
  const { search = '', category = '' } = req.query;
  const { rows } = await pool.query(
    `SELECT e.*, c.name AS category_name, u.name AS organizer_name
     FROM events e LEFT JOIN categories c ON c.id=e.category_id
     JOIN users u ON u.id=e.organizer_id
     WHERE e.status='published'
       AND ($1='' OR e.title ILIKE '%'||$1||'%' OR e.venue ILIKE '%'||$1||'%')
       AND ($2='' OR e.category_id::text=$2)
     ORDER BY e.event_date ASC`,
    [search, category]
  );
  res.json(rows);
}));
app.get('/api/events/:id', asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT e.*,c.name AS category_name,u.name AS organizer_name FROM events e
     LEFT JOIN categories c ON c.id=e.category_id JOIN users u ON u.id=e.organizer_id WHERE e.id=$1`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Event not found' });
  res.json(rows[0]);
}));
app.get('/api/events/manage/mine', auth, allow('admin','organizer'), asyncRoute(async (req, res) => {
  const sql = `SELECT e.*,c.name AS category_name FROM events e LEFT JOIN categories c ON c.id=e.category_id
               WHERE ($1='admin' OR e.organizer_id=$2) ORDER BY e.created_at DESC`;
  const { rows } = await pool.query(sql, [req.user.role, req.user.id]);
  res.json(rows);
}));
app.post('/api/events', auth, allow('admin','organizer'), asyncRoute(async (req, res) => {
  const { title, description, category_id, venue, event_date, ticket_price, total_tickets, image_url, status } = req.body;
  if (!title || !description || !venue || !event_date || total_tickets == null || ticket_price == null)
    return res.status(400).json({ message: 'Please complete all required event fields' });
  const total = Number(total_tickets), price = Number(ticket_price);
  if (!Number.isInteger(total) || total < 1 || !Number.isFinite(price) || price < 0)
    return res.status(400).json({ message: 'Invalid ticket quantity or price' });
  const { rows } = await pool.query(
    `INSERT INTO events(organizer_id,category_id,title,description,venue,event_date,ticket_price,total_tickets,available_tickets,image_url,status)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10) RETURNING *`,
    [req.user.id, category_id || null, title, description, venue, event_date, price, total, image_url || null, status === 'draft' ? 'draft' : 'published']
  );
  res.status(201).json(rows[0]);
}));
app.put('/api/events/:id', auth, allow('admin','organizer'), asyncRoute(async (req, res) => {
  const current = await pool.query('SELECT * FROM events WHERE id=$1', [req.params.id]);
  if (!current.rows[0]) return res.status(404).json({ message: 'Event not found' });
  if (req.user.role !== 'admin' && current.rows[0].organizer_id !== req.user.id)
    return res.status(403).json({ message: 'You can only edit your own events' });
  const b = req.body;
  const sold = current.rows[0].total_tickets - current.rows[0].available_tickets;
  const total = Number(b.total_tickets ?? current.rows[0].total_tickets);
  if (!Number.isInteger(total) || total < sold) return res.status(400).json({ message: `Total tickets cannot be less than ${sold} already reserved tickets` });
  const { rows } = await pool.query(
    `UPDATE events SET title=$1,description=$2,category_id=$3,venue=$4,event_date=$5,ticket_price=$6,
     total_tickets=$7,available_tickets=$7-$8,image_url=$9,status=$10 WHERE id=$11 RETURNING *`,
    [b.title ?? current.rows[0].title, b.description ?? current.rows[0].description,
     b.category_id ?? current.rows[0].category_id, b.venue ?? current.rows[0].venue,
     b.event_date ?? current.rows[0].event_date, b.ticket_price ?? current.rows[0].ticket_price,
     total, sold, b.image_url ?? current.rows[0].image_url, b.status ?? current.rows[0].status, req.params.id]
  );
  res.json(rows[0]);
}));
app.delete('/api/events/:id', auth, allow('admin','organizer'), asyncRoute(async (req, res) => {
  const event = await pool.query('SELECT organizer_id FROM events WHERE id=$1', [req.params.id]);
  if (!event.rows[0]) return res.status(404).json({ message: 'Event not found' });
  if (req.user.role !== 'admin' && event.rows[0].organizer_id !== req.user.id)
    return res.status(403).json({ message: 'You can only delete your own events' });
  const active = await pool.query("SELECT COUNT(*)::int AS n FROM bookings WHERE event_id=$1 AND status <> 'cancelled'", [req.params.id]);
  if (active.rows[0].n > 0) return res.status(409).json({ message: 'This event has bookings. Cancel the event instead of deleting it.' });
  await pool.query('DELETE FROM events WHERE id=$1', [req.params.id]);
  res.json({ message: 'Event deleted' });
}));

// Booking: lock event row while reserving seats
app.post('/api/bookings', auth, allow('customer'), asyncRoute(async (req, res) => {
  const eventId = Number(req.body.event_id), quantity = Number(req.body.quantity);
  if (!Number.isInteger(eventId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10)
    return res.status(400).json({ message: 'Choose between 1 and 10 tickets' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM events WHERE id=$1 AND status=$2 FOR UPDATE', [eventId, 'published']);
    const event = rows[0];
    if (!event) throw Object.assign(new Error('Event not found'), { status: 404 });
    if (new Date(event.event_date) <= new Date()) throw Object.assign(new Error('This event has already started'), { status: 400 });
    if (event.available_tickets < quantity) throw Object.assign(new Error('Not enough tickets available'), { status: 409 });
    const total = Number(event.ticket_price) * quantity;
    const booking = await client.query(
      'INSERT INTO bookings(user_id,event_id,quantity,total_amount) VALUES($1,$2,$3,$4) RETURNING *',
      [req.user.id, eventId, quantity, total]
    );
    await client.query('UPDATE events SET available_tickets=available_tickets-$1 WHERE id=$2', [quantity, eventId]);
    await client.query('COMMIT');
    res.status(201).json(booking.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(e.status || 500).json({ message: e.message || 'Booking failed' });
  } finally { client.release(); }
}));
app.get('/api/bookings/my', auth, asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT b.*,e.title AS event_title,e.venue,e.event_date,
      (SELECT json_agg(json_build_object('id',t.id,'token',t.ticket_token,'qr_data',t.qr_data,'is_used',t.is_used))
       FROM tickets t WHERE t.booking_id=b.id) AS tickets
     FROM bookings b JOIN events e ON e.id=b.event_id WHERE b.user_id=$1 ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  res.json(rows);
}));
app.post('/api/bookings/:id/cancel', auth, asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE', [req.params.id]);
    const booking = rows[0];
    if (!booking || (booking.user_id !== req.user.id && req.user.role !== 'admin'))
      throw Object.assign(new Error('Booking not found'), { status: 404 });
    if (booking.status === 'cancelled') throw Object.assign(new Error('Booking is already cancelled'), { status: 400 });
    const event = await client.query('SELECT event_date FROM events WHERE id=$1', [booking.event_id]);
    if (new Date(event.rows[0].event_date) <= new Date()) throw Object.assign(new Error('Past or ongoing events cannot be cancelled'), { status: 400 });
    await client.query("UPDATE bookings SET status='cancelled' WHERE id=$1", [booking.id]);
    await client.query('UPDATE events SET available_tickets=available_tickets+$1 WHERE id=$2', [booking.quantity, booking.event_id]);
    await client.query('UPDATE tickets SET is_used=FALSE WHERE booking_id=$1', [booking.id]);
    await client.query('COMMIT');
    res.json({ message: 'Booking cancelled' });
  } catch(e) { await client.query('ROLLBACK'); res.status(e.status || 500).json({ message: e.message }); }
  finally { client.release(); }
}));

// Demo payment only. Replace with provider checkout + signed callback/IPN in production.
app.post('/api/payments/demo/:bookingId', auth, allow('customer'), asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM bookings WHERE id=$1 AND user_id=$2 FOR UPDATE', [req.params.bookingId, req.user.id]);
    const booking = rows[0];
    if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404 });
    if (booking.status === 'cancelled') throw Object.assign(new Error('Cancelled booking cannot be paid'), { status: 400 });
    if (booking.payment_status === 'paid') throw Object.assign(new Error('Booking is already paid'), { status: 400 });
    const tx = 'DEMO-' + crypto.randomUUID();
    await client.query("INSERT INTO payments(booking_id,provider,transaction_id,amount,status) VALUES($1,'demo',$2,$3,'success')", [booking.id, tx, booking.total_amount]);
    await client.query("UPDATE bookings SET payment_status='paid',status='confirmed' WHERE id=$1", [booking.id]);
    const ticketRows = [];
    for (let i = 0; i < booking.quantity; i++) {
      const token = crypto.randomUUID();
      const qr = await QRCode.toDataURL(token);
      const t = await client.query('INSERT INTO tickets(booking_id,event_id,ticket_token,qr_data) VALUES($1,$2,$3,$4) RETURNING id,ticket_token,qr_data,is_used', [booking.id, booking.event_id, token, qr]);
      ticketRows.push(t.rows[0]);
    }
    await client.query('COMMIT');
    res.json({ message: 'Demo payment successful. No real money was charged.', transaction_id: tx, tickets: ticketRows });
  } catch(e) { await client.query('ROLLBACK'); res.status(e.status || 500).json({ message: e.message || 'Payment failed' }); }
  finally { client.release(); }
}));

// QR verification: request body { token }
app.post('/api/verify', auth, allow('admin','organizer'), asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT t.*,e.organizer_id FROM tickets t JOIN events e ON e.id=t.event_id
       WHERE t.ticket_token=$1 FOR UPDATE`, [req.body.token]
    );
    const ticket = rows[0];
    if (!ticket) {
      await client.query('ROLLBACK');
      return res.status(404).json({ valid: false, message: 'Invalid ticket' });
    }
    if (req.user.role !== 'admin' && ticket.organizer_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: 'You can only verify tickets for your own events' });
    }
    if (ticket.is_used) {
      await client.query("INSERT INTO qr_verifications(ticket_id,verified_by,result) VALUES($1,$2,'already_used')", [ticket.id, req.user.id]);
      await client.query('COMMIT');
      return res.json({ valid: false, message: 'Ticket has already been used' });
    }
    await client.query('UPDATE tickets SET is_used=TRUE,used_at=NOW() WHERE id=$1', [ticket.id]);
    await client.query("INSERT INTO qr_verifications(ticket_id,verified_by,result) VALUES($1,$2,'valid')", [ticket.id, req.user.id]);
    await client.query('COMMIT');
    res.json({ valid: true, message: 'Ticket verified. Entry allowed.' });
  } catch(e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}));

app.get('/api/dashboard/stats', auth, allow('admin'), asyncRoute(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM events) AS events,
      (SELECT COUNT(*)::int FROM bookings WHERE status <> 'cancelled') AS bookings,
      (SELECT COALESCE(SUM(amount),0)::numeric(12,2) FROM payments WHERE status='success') AS revenue
  `);
  res.json(rows[0]);
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Server error', detail: process.env.NODE_ENV === 'development' ? err.message : undefined });
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`Eventify API running at http://localhost:${port}`));
