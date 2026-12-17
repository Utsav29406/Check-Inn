-- CheckInn schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               VARCHAR(120) NOT NULL,
  email              VARCHAR(190) NOT NULL UNIQUE,
  phone              VARCHAR(20),
  password_hash      VARCHAR(100) NOT NULL,
  membership_tier    VARCHAR(10) NOT NULL DEFAULT 'none'
                     CHECK (membership_tier IN ('none', 'silver', 'gold', 'platinum')),
  membership_expires DATE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Google sign-in: accounts created with Google have no password.
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(64) UNIQUE;

CREATE TABLE IF NOT EXISTS restaurants (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug              VARCHAR(140) NOT NULL UNIQUE,
  name              VARCHAR(140) NOT NULL,
  city              VARCHAR(60) NOT NULL,
  area              VARCHAR(100) NOT NULL,
  address           VARCHAR(255) NOT NULL,
  cuisines          VARCHAR(255) NOT NULL,
  price_for_two     INT NOT NULL,
  rating            NUMERIC(2,1) NOT NULL DEFAULT 4.0,
  reviews_count     INT NOT NULL DEFAULT 0,
  image_url         VARCHAR(500) NOT NULL,
  description       TEXT NOT NULL,
  highlights        VARCHAR(500) NOT NULL DEFAULT '',
  opening_time      TIME NOT NULL,
  closing_time      TIME NOT NULL,
  capacity_per_slot INT NOT NULL DEFAULT 30,
  discount_percent  INT NOT NULL DEFAULT 0,
  is_featured       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Optional afternoon closure, e.g. lunch until 15:00 and dinner from 19:00.
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS break_start TIME;
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS break_end TIME;
-- 'veg' = pure vegetarian kitchen, 'nonveg' = serves veg and non-veg.
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS food_type VARCHAR(6) NOT NULL DEFAULT 'nonveg'
  CHECK (food_type IN ('veg', 'nonveg'));
-- Table booking fee in rupees, charged per guest.
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS booking_fee INT NOT NULL DEFAULT 99;
ALTER TABLE restaurants ALTER COLUMN booking_fee SET DEFAULT 198;
CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants (city);

CREATE TABLE IF NOT EXISTS bookings (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code              VARCHAR(12) NOT NULL UNIQUE,
  restaurant_id     BIGINT NOT NULL REFERENCES restaurants(id),
  user_id           BIGINT REFERENCES users(id),
  guest_name        VARCHAR(120) NOT NULL,
  guest_phone       VARCHAR(20) NOT NULL,
  guest_email       VARCHAR(190),
  booking_date      DATE NOT NULL,
  slot_time         TIME NOT NULL,
  guests            INT NOT NULL CHECK (guests BETWEEN 1 AND 20),
  special_request   VARCHAR(500),
  discount_percent  INT NOT NULL DEFAULT 0,
  status            VARCHAR(10) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Booking fee. With UPI QR payments on, a booking stays 'pending' (holding its seats for 15 minutes) until it's paid.
-- payment_status: 'none' (booked before fees existed), 'due' (pay at the restaurant), 'pending' (waiting for payment),
-- 'review' (paid by UPI QR, UTR not checked yet), 'paid', 'rejected' (UTR didn't match a payment; booking cancelled).
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS fee_per_guest INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(10) NOT NULL DEFAULT 'none';
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_payment_status_check
  CHECK (payment_status IN ('none', 'due', 'pending', 'review', 'paid', 'rejected'));
-- UPI reference number the guest enters after paying by QR. One payment can't confirm two bookings.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS utr VARCHAR(12);
-- When the guest was emailed a reminder of the table (the morning run sends one per booking).
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_utr ON bookings (utr) WHERE utr IS NOT NULL;
-- Razorpay was removed; these held test orders only.
ALTER TABLE bookings DROP COLUMN IF EXISTS razorpay_order_id;
ALTER TABLE bookings DROP COLUMN IF EXISTS razorpay_payment_id;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('pending', 'confirmed', 'cancelled'));
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings (restaurant_id, booking_date, slot_time);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id);

CREATE TABLE IF NOT EXISTS partner_requests (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_name VARCHAR(140) NOT NULL,
  contact_name    VARCHAR(120) NOT NULL,
  phone           VARCHAR(20) NOT NULL,
  email           VARCHAR(190) NOT NULL,
  city            VARCHAR(60) NOT NULL,
  message         VARCHAR(1000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Partner requests are worked through in the admin panel.
ALTER TABLE partner_requests ADD COLUMN IF NOT EXISTS status VARCHAR(10) NOT NULL DEFAULT 'new'
  CHECK (status IN ('new', 'contacted', 'done'));

-- Admin panel accounts: separate from customer accounts, with their own login at /admin/login.
CREATE TABLE IF NOT EXISTS admins (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Times an admin has closed for booking (one row per restaurant, date and slot).
CREATE TABLE IF NOT EXISTS slot_blocks (
  restaurant_id BIGINT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  block_date    DATE NOT NULL,
  slot_time     TIME NOT NULL,
  PRIMARY KEY (restaurant_id, block_date, slot_time)
);

-- Coupons take money off the table booking fee. Public ones are listed on /offers; personal ones (user_id set)
-- are won from scratch cards. Uses are counted from bookings that aren't cancelled, so cancelling frees the coupon.
CREATE TABLE IF NOT EXISTS coupons (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          VARCHAR(20) NOT NULL UNIQUE,
  title         VARCHAR(80) NOT NULL,
  kind          VARCHAR(7) NOT NULL CHECK (kind IN ('flat', 'percent')),
  value         INT NOT NULL CHECK (value > 0),
  max_discount  INT CHECK (max_discount > 0),
  min_guests    INT NOT NULL DEFAULT 1 CHECK (min_guests BETWEEN 1 AND 20),
  valid_until   DATE,
  max_uses      INT CHECK (max_uses > 0),
  once_per_user BOOLEAN NOT NULL DEFAULT TRUE,
  user_id       BIGINT REFERENCES users(id) ON DELETE CASCADE,
  is_public     BOOLEAN NOT NULL DEFAULT FALSE,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (kind = 'flat' OR value <= 100)
);
CREATE INDEX IF NOT EXISTS idx_coupons_user ON coupons (user_id);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coupon_id BIGINT REFERENCES coupons(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(20);
-- Rupees taken off the booking fee; amount is what's left to pay.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coupon_discount INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_bookings_coupon ON bookings (coupon_id) WHERE coupon_id IS NOT NULL;

-- One scratch card per confirmed booking by a signed-in guest. The prize is drawn when it's scratched; a card (and the
-- coupon it won) stops counting if its booking is cancelled.
CREATE TABLE IF NOT EXISTS scratch_cards (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id   BIGINT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  prize        VARCHAR(10),
  coupon_id    BIGINT REFERENCES coupons(id) ON DELETE SET NULL,
  scratched_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scratch_cards_user ON scratch_cards (user_id);

-- Festival offers (e.g. Diwali) only work, and only show, while that festival's theme is on or being previewed.
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS festival VARCHAR(20);

-- Site-wide switches set from the admin panel, e.g. festival = 'on' turns the Diwali theme on for everyone.
CREATE TABLE IF NOT EXISTS site_settings (
  key   VARCHAR(40) PRIMARY KEY,
  value VARCHAR(200) NOT NULL
);

-- Recent sign-in failures and booking attempts, for rate limits (rows older than a day are cleared as new ones arrive).
CREATE TABLE IF NOT EXISTS attempts (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind       VARCHAR(20) NOT NULL,
  key        VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_attempts_lookup ON attempts (kind, key, created_at);

-- Photos uploaded from the listing form and the admin panel, served at /api/images/<id>.
CREATE TABLE IF NOT EXISTS images (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  content_type VARCHAR(20) NOT NULL,
  data         BYTEA NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Map pin for each restaurant (shown as a map on its page, and used for directions).
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6);
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6);

-- Restaurants listed by their owners from /partner. They go on the website only when an admin approves them.
CREATE TABLE IF NOT EXISTS listings (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status         VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  name           VARCHAR(140) NOT NULL,
  city           VARCHAR(60) NOT NULL,
  area           VARCHAR(100) NOT NULL,
  address        VARCHAR(255) NOT NULL,
  latitude       NUMERIC(9, 6),
  longitude      NUMERIC(9, 6),
  cuisines       VARCHAR(255) NOT NULL,
  price_for_two  INT NOT NULL,
  food_type      VARCHAR(6) NOT NULL,
  opening_time   TIME NOT NULL,
  closing_time   TIME NOT NULL,
  description    TEXT NOT NULL,
  image_url      VARCHAR(500) NOT NULL,
  owner_name     VARCHAR(120) NOT NULL,
  owner_phone    VARCHAR(20) NOT NULL,
  owner_email    VARCHAR(190) NOT NULL,
  restaurant_id  BIGINT REFERENCES restaurants(id) ON DELETE SET NULL,
  reject_reason  VARCHAR(300),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings (status, created_at);

-- Sign-ins issued before this time stop working: set when Google is linked to an account someone else may have
-- registered with that email, and when an admin's password changes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ;

-- CheckInn Club payments, made by UPI to the owner's UPI ID. The member enters the UTR (pending → review), and an admin
-- matches it with the bank statement: verified starts or extends the membership; rejected doesn't.
CREATE TABLE IF NOT EXISTS membership_payments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier        VARCHAR(10) NOT NULL CHECK (tier IN ('silver', 'gold', 'platinum')),
  amount      INT NOT NULL CHECK (amount > 0),
  utr         VARCHAR(12) UNIQUE,
  status      VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'review', 'verified', 'rejected')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS membership_payments_status ON membership_payments (status, created_at DESC);
-- CheckInn Pay (the demo gateway) pays straight away; its reference (e.g. CPAY-CARD-VISA-1111-…) is kept here.
ALTER TABLE membership_payments ADD COLUMN IF NOT EXISTS ref VARCHAR(60);
-- Table fees paid with CheckInn Pay (the demo gateway) keep its reference here.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_ref VARCHAR(60);

-- Two-step sign-in (December 2026). An authenticator app (TOTP): the secret, encrypted with a key from AUTH_SECRET; the
-- last time step used, so a code can't be used twice; and HMACs of the unused one-time backup codes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(200);
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS backup_codes TEXT[];
ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(200);
ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS backup_codes TEXT[];
-- Codes emailed for signing in on a new device ('user:12' or 'admin:3'); rows older than a day are cleared.
CREATE TABLE IF NOT EXISTS login_codes (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account    VARCHAR(30) NOT NULL,
  code_hash  VARCHAR(64) NOT NULL,
  tries      INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS login_codes_account ON login_codes (account, created_at DESC);
