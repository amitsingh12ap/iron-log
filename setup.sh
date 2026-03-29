#!/bin/bash
# ================================================================
# IRON LOG — One-command bootstrap
# Usage: chmod +x setup.sh && ./setup.sh
# ================================================================

set -e

BOLD="\033[1m"
GREEN="\033[0;32m"
YELLOW="\033[1;33m"
CYAN="\033[0;36m"
NC="\033[0m"

echo ""
echo -e "${BOLD}⚡ IRON LOG SETUP${NC}"
echo "=================================================="

# ── Check prerequisites ───────────────────────────────────
echo -e "\n${CYAN}Checking prerequisites...${NC}"

check() {
  if ! command -v "$1" &>/dev/null; then
    echo -e "${YELLOW}⚠️  $1 not found. Install: $2${NC}"
    exit 1
  else
    echo -e "${GREEN}✓ $1${NC}"
  fi
}

check "node"    "https://nodejs.org"
check "pnpm"    "npm install -g pnpm"
check "supabase" "brew install supabase/tap/supabase"
check "vercel"   "npm install -g vercel"

# ── Install dependencies ──────────────────────────────────
echo -e "\n${CYAN}Installing dependencies...${NC}"
pnpm install

# ── Copy env files ────────────────────────────────────────
echo -e "\n${CYAN}Setting up environment variables...${NC}"

if [ ! -f apps/web/.env.local ]; then
  cp .env.example apps/web/.env.local
  echo -e "${YELLOW}Created apps/web/.env.local — fill in your keys!${NC}"
fi

if [ ! -f apps/mobile/.env ]; then
  cp .env.example apps/mobile/.env
  echo -e "${YELLOW}Created apps/mobile/.env — fill in your keys!${NC}"
fi

# ── Supabase check ────────────────────────────────────────
echo -e "\n${CYAN}Supabase setup...${NC}"
echo "If you have a Supabase project, run:"
echo -e "  ${BOLD}supabase link --project-ref YOUR_PROJECT_REF${NC}"
echo -e "  ${BOLD}supabase db push${NC}"
echo "Or paste supabase/migrations/001_schema.sql into the SQL editor."

# ── EAS check ─────────────────────────────────────────────
echo -e "\n${CYAN}Expo / EAS setup...${NC}"
if ! command -v eas &>/dev/null; then
  echo -e "${YELLOW}Installing EAS CLI...${NC}"
  npm install -g eas-cli
fi
echo "To configure EAS builds, run:"
echo -e "  ${BOLD}cd apps/mobile && eas login && eas build:configure${NC}"

# ── Done ──────────────────────────────────────────────────
echo ""
echo -e "${BOLD}=================================================="
echo -e "✅ Setup complete!"
echo -e "=================================================="
echo ""
echo -e "Next steps:"
echo -e "  ${CYAN}1.${NC} Fill in ${BOLD}apps/web/.env.local${NC} with your API keys"
echo -e "  ${CYAN}2.${NC} Run ${BOLD}supabase db push${NC} to apply the schema"
echo -e "  ${CYAN}3.${NC} Start dev: ${BOLD}pnpm web${NC} (web) · ${BOLD}pnpm mobile${NC} (mobile)"
echo -e "  ${CYAN}4.${NC} Deploy web: ${BOLD}pnpm deploy:web${NC}"
echo -e "  ${CYAN}5.${NC} Build mobile: ${BOLD}pnpm build:mobile:ios${NC}"
echo ""
echo "See README.md for the full setup guide."
echo -e "${NC}"
