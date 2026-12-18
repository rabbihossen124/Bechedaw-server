# Bechedaw.com - Server

Backend API for **Bechedaw.com** (Community Buy & Sell Marketplace for Pre-Owned Goods).

## Tech Stack
- Express.js + TypeScript (Modular Pattern)
- MongoDB
- BetterAuth JWT Verification (`jose` JWKS)
- Stripe Payment Gateway
- Google Gemini API

## Setup
1. Copy `.env.example` to `.env` and fill in your credentials.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   ```
