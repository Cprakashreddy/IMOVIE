# IMovies — AI-Powered Multi-City Movie Ticket Booking System

A full-stack MERN platform featuring multi-city & GeoJSON `2dsphere` nearby theatre discovery, Indian mobile OTP + JWT authentication, 400-seat A–Z cinema layouts with Balcony, atomic seat locking, UPI QR & Razorpay checkout, QR digital tickets + PDFKit downloads, Nodemailer notifications, a Theatre Owner request portal, an Admin dashboard, and a MongoDB-grounded Google Gemini AI Movie Assistant.

---

## Project Structure

```
IMovies/
  frontend/
    src/
      assets/           # Static assets including PhonePe UPI QR image
      components/       # Navbar, CitySelectorModal, MovieCard, TheatreMapView, AiAssistantWidget, ProtectedRoute
      pages/            # HomePage, MovieDetailsPage, TheatresPage, SeatSelectionPage, BookingSummaryPage,
                        # PaymentSuccessPage, PaymentFailurePage, BookingsPage, BookingDetailsPage,
                        # OwnerDashboardPage, LoginPage, RegisterPage, ProfilePage
      context/          # AuthContext, LocationContext
      hooks/            # useDebounce
      services/         # api.js, firebase.js, razorpay.js
      layouts/          # MainLayout
      admin/            # AdminDashboardPage (Analytics, QR Scanner, Movies, Cities, Theatres, Requests, Shows, Bookings)
      styles/           # theme.css
    vercel.json
    .env.example

  backend/
    config/             # db.js, firebase.js
    models/             # User, City, Theatre, Screen, Show, Booking, Payment, TheatreRequest, Movie
    controllers/        # auth, city, theatre, movie, show, booking, payment, owner, admin, ai
    routes/             # authRoutes, cityRoutes, theatreRoutes, movieRoutes, showRoutes, bookingRoutes, paymentRoutes, ownerRoutes, adminRoutes, aiRoutes
    middleware/         # authMiddleware (JWT + RBAC), errorMiddleware
    services/           # geoService, seatLockService, razorpayService, cloudinaryService, ticketService, emailService
    utils/              # jwt, validators, screenLayout (400 seats A-Z + Balcony), seed
    server.js
    .env.example

  render.yaml
  README.md
  .gitignore
```

---

## MongoDB Database Schema Overview

- **User**: `name`, `email` (unique), `phone` (unique `+91[6-9]\d{9}`), `passwordHash`, `role` (`customer` | `owner` | `admin`), `isPhoneVerified`, `preferredCityId`, `otpHash` (never plain-text).
- **City**: `name`, `state`, `slug`, `center` (GeoJSON `Point`, `2dsphere` index), `isPopular`, `isActive`.
- **Theatre**: `name`, `cityId` (ref `City`), `address`, `location` (GeoJSON `Point`, `2dsphere` index), `screens`, `amenities`, `isDemo`, `isActive`.
- **Screen**: `theatreId` (ref `Theatre`), `name`, `format`, `rows` (`A–F` Regular, `G–P` Premium, `Q–Z` Recliner Balcony = 400 seats), `totalSeats`.
- **Show**: `movieId`, `theatreId`, `screenId`, `cityId`, `showDate`, `startTime`, `pricing` (`Regular`, `Premium`, `Recliner`), `bookedSeats`, `lockedSeats` (`seatNumber`, `userId`, `bookingId`, `lockedUntil`).
- **Booking**: `userId`, `showId`, `seats`, `convenienceFee`, `totalAmount`, `bookingStatus` (`PENDING`, `CONFIRMED`, `CANCELLED`, `EXPIRED`), `paymentStatus`, `bookingReference`, `qrToken`, `ticketUsed`, `ticketUsedAt`, `refundId`, `refundStatus`.
- **Payment**: `bookingId`, `userId`, `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature`, `amountInPaise`, `status`, `webhookEvents`.
- **TheatreRequest**: `ownerId`, `theatreName`, `cityId`, `address`, `location`, `screensRequested`, `status` (`PENDING`, `APPROVED`, `REJECTED`), `createdTheatreId`.

---

## macOS Installation & Running Locally

### Prerequisites
- Node.js 18+ & npm
- MongoDB Community Edition (`brew install mongodb-community && brew services start mongodb-community`)

### Backend
```bash
cd IMovies/backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

### Frontend
```bash
cd IMovies/frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`.

---

Live url  : https://imovie-ruby.vercel.app/
## Demo Accounts (Seeded)
- **Customer**: `customer@imovies.in` / `Password@123`
- **Theatre Owner**: `owner@imovies.in` / `Owner@123`
- **Admin**: `admin@imovies.in` / `Admin@123`

---

## Configuration Guides

### 1. Firebase SMS OTP
Set `VITE_FIREBASE_*` in `frontend/.env` and `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` in `backend/.env`. When omitted in local dev, the bcrypt-hashed OTP fallback (`ALLOW_DEV_OTP_FALLBACK=true`) is used.

### 2. Razorpay Test Mode & UPI QR Checkout
- If `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are omitted or left as placeholders, checkout uses the built-in **PhonePe UPI QR** modal (`POST /api/payments/create-order` + `POST /api/payments/confirm-upi`).
- For Razorpay Test Mode, set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `backend/.env`. Keep Test Mode and Live Mode credentials separate.

### 3. Deployment (Vercel + Render + MongoDB Atlas + Cloudinary + Gemini)
1. **MongoDB Atlas**: Create a cluster, whitelist Render IPs, and set `MONGODB_URI` in Render.
2. **Backend (Render)**: Connect repo using `IMovies/render.yaml` (`rootDir: backend`, `npm install`, `npm start`), set `CLIENT_URL` to your Vercel domain, plus `JWT_SECRET`, `QR_TOKEN_SECRET`, `GEMINI_API_KEY`, `CLOUDINARY_*`, `SMTP_*`, and `RAZORPAY_*`.
3. **Frontend (Vercel)**: Import `IMovies/frontend`, set `VITE_API_BASE_URL=https://your-render-app.onrender.com/api`, and deploy (`vercel.json` handles SPA routing).
