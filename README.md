# WashGo — Laundry Booking & Tracking App

WashGo is a role-based mobile application built with **React Native (Expo SDK 58)**, **Expo Router**, **TypeScript**, and **Supabase** (Auth, Postgres with Row Level Security, Realtime, and Push Notifications).

---

## 1. Project Folder Structure

```text
WashGo/
├── app.json
├── package.json
├── tsconfig.json
├── .env.example
├── supabase/
│   ├── schema.sql
│   └── functions/
│       └── push-status-notification/
│           └── index.ts
└── src/
    ├── app/
    │   ├── _layout.tsx                  # Root AuthProvider, Push listener, RoleGate redirect
    │   ├── index.tsx                    # Splash screen
    │   ├── (auth)/
    │   │   ├── _layout.tsx
    │   │   ├── login.tsx                # Shared Login (Customer, Staff, Admin)
    │   │   └── register.tsx             # Customer Registration
    │   ├── (customer)/
    │   │   ├── _layout.tsx              # Customer Tabs & hidden stack routes
    │   │   ├── index.tsx                # Home Dashboard
    │   │   ├── services.tsx             # Service List
    │   │   ├── service/[id].tsx         # Service Details & Price
    │   │   ├── book.tsx                 # Booking Form (pickup/drop-off, schedule, quantity)
    │   │   ├── booking-summary.tsx      # Booking Summary & Submit
    │   │   ├── orders.tsx               # My Orders (Active & Past)
    │   │   ├── order/[id].tsx           # Order Tracking (realtime timeline)
    │   │   ├── notifications.tsx        # Notifications
    │   │   ├── review/[bookingId].tsx   # Rate and Review
    │   │   └── profile.tsx              # Customer Profile
    │   ├── (staff)/
    │   │   ├── _layout.tsx              # Staff Tabs
    │   │   ├── index.tsx                # Staff Dashboard (status counts & today's orders)
    │   │   ├── bookings.tsx             # Booking List with status filters & search
    │   │   └── order/[id].tsx           # Order Detail & Status Update / Cancel Pending
    │   └── (admin)/
    │       ├── _layout.tsx              # Admin Tabs
    │       ├── index.tsx                # 14-Day Orders & Revenue Reports
    │       ├── services.tsx             # Manage Services (add, edit, delete/toggle)
    │       └── users.tsx                # Manage Users & Roles
    ├── components/
    │   ├── ui.tsx                       # Reusable blue/white UI components
    │   ├── OrderStatusTimeline.tsx      # Order status history timeline
    │   └── SimpleBarChart.tsx           # 14-day orders & revenue bar chart
    ├── constants/
    │   └── theme.ts                     # Blue/white laundry theme palette & status colors
    ├── context/
    │   └── AuthContext.tsx              # Auth session, profile, realtime alerts, push token
    ├── lib/
    │   ├── supabase.ts                  # Supabase client with AsyncStorage
    │   ├── notifications.ts             # Expo Notifications permissions & local alerts
    │   └── format.ts                    # Currency, date, and offline-friendly error helpers
    └── types/
        └── database.ts                  # TypeScript models for WashGo tables
```

---

## 2. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the contents of `supabase/schema.sql`, and run it.
   - Creates `users`, `services`, `bookings`, `order_status`, `reviews`, `notifications`, and the `reports` view + `get_14_day_reports()` RPC.
   - Enables Row Level Security (RLS) policies for `customer`, `staff`, and `admin`.
   - Enables Realtime on `bookings`, `order_status`, and `notifications`.
   - Seeds 5 default laundry services.
3. **(Optional) Remote Push Notifications**:
   - Deploy the Edge Function:
     ```bash
     supabase functions deploy push-status-notification
     ```
   - In Supabase Dashboard → **Database → Webhooks**, create a webhook on `public.notifications` (`INSERT` event) pointing to the `push-status-notification` Edge Function.
   - Note: Push tokens require a physical device and an Expo development build (`npx expo run:android` / `npx expo run:ios` or `eas build --profile development`), as Expo Go does not support remote push notifications.

---

## 3. Environment Configuration

Copy `.env.example` to `.env` and fill in your Supabase credentials:

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
EXPO_PUBLIC_EAS_PROJECT_ID=your-eas-project-id
```

---

## 4. Install & Run

```bash
npm install
npx expo start
```

### Testing Roles (Demo Accounts)
1. Run `supabase/seed_demo_users.sql` in the Supabase SQL Editor to create all three demo accounts (password: `Password123!`):
   - **Customer**: `customer@washgo.app`
   - **Staff**: `staff@washgo.app`
   - **Admin**: `admin@washgo.app`
2. Or use the **Quick Demo Accounts** buttons on the Login screen to sign in with one tap.

---

## 5. Verification Commands

```bash
npx tsc --noEmit
npx expo lint
```
