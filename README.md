# ⚡ IRON LOG — Full-Stack Fitness App

> AI-powered workout tracker with subscription monetisation, marketplace, and trainer tools.
> Web (Next.js 14) + Mobile (Expo) · Supabase · Razorpay · Claude API

---

## Architecture

```
iron-log/
├── apps/
│   ├── web/          → Next.js 14 (App Router, TypeScript)
│   └── mobile/       → Expo 51 (React Native, TypeScript)
├── supabase/
│   └── migrations/   → PostgreSQL schema + RLS policies
├── .env.example
└── setup.sh          → One-command bootstrap
```

**Hosting**
| Service | Purpose | Deploy |
|---|---|---|
| Vercel | Web app + API routes | `vercel --prod` |
| Supabase | DB + Auth + Storage | Managed |
| EAS Build | iOS + Android binaries | `eas build` |
| Railway (optional) | Background jobs / cron | `railway up` |

---

## Prerequisites

```bash
node >= 20
pnpm >= 9          # npm i -g pnpm
supabase CLI       # brew install supabase/tap/supabase
eas-cli            # npm i -g eas-cli
vercel CLI         # npm i -g vercel
```

---

## 1. Clone & Install

```bash
git clone https://github.com/yourname/iron-log.git
cd iron-log
pnpm install
```

---

## 2. Supabase Setup

### 2a. Create project
1. Go to [supabase.com](https://supabase.com) → New project
2. Note your **Project URL**, **anon key**, **service_role key**

### 2b. Run migrations
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Or paste `supabase/migrations/001_schema.sql` directly into the Supabase SQL editor.

### 2c. Enable Auth providers
In Supabase Dashboard → Authentication → Providers:
- ✅ Email (enabled by default)
- ✅ Google OAuth → add your Client ID + Secret
- ✅ Apple Sign-In (for iOS App Store requirement)

### 2d. Storage bucket
```bash
# In Supabase SQL editor:
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
insert into storage.buckets (id, name, public) values ('plan-assets', 'plan-assets', true);
```

---

## 3. Razorpay Setup

1. Create account at [razorpay.com](https://razorpay.com)
2. Dashboard → Settings → API Keys → Generate Test Keys
3. Note **Key ID** and **Key Secret**

### Create subscription plans (do this once)
```bash
# Iron Pro Monthly
curl -u KEY_ID:KEY_SECRET \
  -X POST https://api.razorpay.com/v1/plans \
  -H "Content-Type: application/json" \
  -d '{
    "period": "monthly",
    "interval": 1,
    "item": {
      "name": "Iron Pro Monthly",
      "amount": 49900,
      "unit_amount": 49900,
      "currency": "INR",
      "description": "Iron Log Pro - Monthly"
    }
  }'

# Save the plan_id → RAZORPAY_PLAN_IRON_MONTHLY in .env

# Trainer Pro Monthly
curl -u KEY_ID:KEY_SECRET \
  -X POST https://api.razorpay.com/v1/plans \
  -H "Content-Type: application/json" \
  -d '{
    "period": "monthly",
    "interval": 1,
    "item": {
      "name": "Trainer Pro Monthly",
      "amount": 299900,
      "unit_amount": 299900,
      "currency": "INR"
    }
  }'
```

### Webhook setup
Razorpay Dashboard → Settings → Webhooks → Add:
- URL: `https://yourdomain.vercel.app/api/payments/webhook`
- Events: `payment.captured`, `subscription.activated`, `subscription.charged`, `subscription.cancelled`
- Copy the **Webhook Secret**

---

## 4. Anthropic Setup

1. [console.anthropic.com](https://console.anthropic.com) → API Keys → Create Key
2. Copy key → `ANTHROPIC_API_KEY` in .env

---

## 5. Expo Push Notifications

```bash
cd apps/mobile
eas credentials  # Follow prompts for iOS + Android
```

The push token is stored per-device in `push_tokens` table automatically.

For sending from your backend, use the **Expo Push API** (no additional setup needed for development).

---

## 6. Environment Variables

```bash
cp .env.example apps/web/.env.local
# Fill in all values
```

See `.env.example` for the complete list.

---

## 7. Local Development

```bash
# Terminal 1 — Web
cd apps/web
pnpm dev              # http://localhost:3000

# Terminal 2 — Mobile
cd apps/mobile
pnpm start            # Expo dev server
# Press 'i' for iOS simulator, 'a' for Android emulator
```

---

## 8. Deploy Web → Vercel

```bash
cd apps/web
vercel                # First time: follow prompts to link project

# Add environment variables in Vercel dashboard or:
vercel env add SUPABASE_URL production
vercel env add SUPABASE_ANON_KEY production
# ... (all vars from .env.example)

vercel --prod         # Deploy to production
```

---

## 9. Deploy Mobile → EAS

```bash
cd apps/mobile

# Build for both platforms
eas build --platform all --profile production

# Submit to stores
eas submit --platform ios
eas submit --platform android
```

---

## 10. Post-Deployment Checklist

- [ ] Set `NEXT_PUBLIC_APP_URL` to your Vercel URL
- [ ] Update Razorpay webhook URL to production domain
- [ ] Set Supabase Auth redirect URLs to production domain
- [ ] Enable Supabase Row Level Security (enabled by migration)
- [ ] Switch Razorpay from test to live mode
- [ ] Set up monthly cron to reset `ai_messages_this_month` (see below)

### Monthly AI message reset (Vercel Cron)
Add to `vercel.json`:
```json
{
  "crons": [{
    "path": "/api/cron/reset-ai-count",
    "schedule": "0 0 1 * *"
  }]
}
```

---

## Monetisation Summary

| Tier | Price | Razorpay Plan |
|---|---|---|
| Free | ₹0 | — |
| Iron Pro Monthly | ₹499/mo | `RAZORPAY_PLAN_IRON_MONTHLY` |
| Iron Pro Yearly | ₹3,999/yr | `RAZORPAY_PLAN_IRON_YEARLY` |
| Trainer Pro Monthly | ₹2,999/mo | `RAZORPAY_PLAN_TRAINER_MONTHLY` |
| Marketplace Plan | ₹999–₹2,499 (one-time) | Order API |

---

## Support

- Supabase docs: [supabase.com/docs](https://supabase.com/docs)
- Razorpay docs: [razorpay.com/docs](https://razorpay.com/docs)
- Expo docs: [docs.expo.dev](https://docs.expo.dev)
- Claude API: [docs.anthropic.com](https://docs.anthropic.com)
