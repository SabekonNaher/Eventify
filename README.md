# Eventify — Event Management & Ticket Booking Platform

A full-stack academic starter project built with React + Vite, Node.js + Express, and PostgreSQL.

## Features included
- JWT registration/login with bcrypt password hashing
- Role-based access: `admin`, `organizer`, `customer`
- Event CRUD (admin/organizer; organizers manage their own events)
- Event category CRUD (admin)
- Event search and category filtering
- Ticket booking with PostgreSQL transaction + row lock to prevent overselling
- Booking history and cancellation (before event date)
- Demo payment confirmation endpoint (clearly marked as a simulation)
- QR code generation for confirmed bookings
- QR verification endpoint for organizers/admin
- Basic admin dashboard statistics

> Payment note: This starter uses a **demo payment flow**, not a real payment gateway. To accept real payments, integrate SSLCOMMERZ/Stripe using their official hosted checkout and server-side IPN/callback verification. Never trust a payment-success value sent only by the browser.

## Requirements
- Node.js 18+
- PostgreSQL 14+
- npm

## 1. Database setup
Create a PostgreSQL database:
```sql
CREATE DATABASE eventify;
```
Then run the schema:
```bash
psql -U postgres -d eventify -f database/schema.sql
```
Alternatively, open `database/schema.sql` in pgAdmin and execute it.

## 2. Backend setup
```bash
cd server
cp .env.example .env
```
Edit `.env` with your PostgreSQL credentials and a long random JWT secret.
```bash
npm install
npm run dev
```
Backend runs at `http://localhost:5000`.

Create the first admin by registering a user normally, then update the role in PostgreSQL:
```sql
UPDATE users SET role = 'admin' WHERE email = 'your-email@example.com';
```

## 3. Frontend setup
In a second terminal:
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
Open the Vite URL, usually `http://localhost:5173`.

## Demo workflow
1. Register a customer account.
2. Register another account to use as an organizer, then promote it:
   `UPDATE users SET role = 'organizer' WHERE email = 'organizer@example.com';`
3. Sign in as organizer and create an event.
4. Sign in as customer, open an event and book tickets.
5. Open **My Bookings** and click **Pay Now**.
6. The app marks the booking paid and creates a QR code.
7. Organizer/admin can use the QR verification page/endpoint.

## API overview
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/events`
- `GET /api/events/:id`
- `POST /api/events` (admin/organizer)
- `PUT /api/events/:id` (owner/admin)
- `DELETE /api/events/:id` (owner/admin)
- `GET /api/categories`
- `POST /api/categories` (admin)
- `PUT /api/categories/:id` (admin)
- `DELETE /api/categories/:id` (admin)
- `POST /api/bookings`
- `GET /api/bookings/my`
- `POST /api/bookings/:id/cancel`
- `POST /api/payments/demo/:bookingId`
- `POST /api/verify` (admin/organizer)
- `GET /api/dashboard/stats` (admin)

## Important academic/production notes
- Configure CORS, rate limiting, request validation, logging, backups, and HTTPS before deployment.
- The demo payment route is for local academic demonstration only.
- QR codes contain an opaque ticket token, not personal/payment information.
- Add email notifications, refund handling, and an actual payment provider callback before production use.
