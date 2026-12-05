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
## workflow :
1. Register a customer account.
2. Register another account to use as an organizer, then promote it:
   `UPDATE users SET role = 'organizer' WHERE email = 'organizer@example.com';`
3. Sign in as organizer and create an event.
4. Sign in as customer, open an event and book tickets.
5. Open **My Bookings** and click **Pay Now**.
6. The app marks the booking paid and creates a QR code.
7. Organizer/admin can use the QR verification page/endpoint.


