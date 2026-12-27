# Deploy `tekron-tag-feeder` to Vercel

1. Push this repository to its own GitHub repository.
2. In Vercel, click **Add New → Project** and import this repo.
3. Keep **Root Directory** as `/`.
4. Add Environment Variables from `.env.example` (never commit `.env`).
5. Click **Deploy**.
6. *(Optional)* Add custom domain `feeder.tekron.college.edu`.

## Verify After Deploy
- Create a test holder PIN in `tekron-main-controller` → **Tag-Feeder PINs**.
- Log in here with that 6-digit PIN; confirm ONLY `team_code`, `team_name`, `leader_name`, and game(s) are visible (zero email/phone/specs).
- Revoke the holder PIN in Main Hub and verify this desk is immediately locked out.
