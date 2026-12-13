# StayCool Disaster Recovery & Error Monitoring Runbook

## 1. Error Monitoring & Uptime Checks
- **Uptime Endpoint**: `GET /api/health`
  - Returns `200 OK` when the Next.js app and Supabase database are reachable.
  - Returns `503 Service Unavailable` if the database check fails.
  - Connect this URL to **UptimeRobot** / **Better Stack** (free tier, 5-min checks) for outage alerts.
- **Runtime Error Boundaries**:
  - `src/app/error.tsx` and `src/app/global-error.tsx` automatically report client crashes to `POST /api/monitoring/error`.
- **Real-time Error Alerts**:
  - Set `ERROR_ALERT_WEBHOOK_URL` in `.env` (Slack or Discord incoming webhook URL) to receive instant notifications from `reportError()` in `src/lib/error-logger.ts`.

---

## 2. Database Backup Procedure
Run a full snapshot backup anytime from the project root:
```powershell
node scripts/backup_db.js
```
- Saves a timestamped JSON archive inside `backups/` (gitignored).
- **Important**: Also enable **Supabase Daily Backups / PITR** in Supabase Dashboard → Project Settings → Database → Backups for production.
- **Encryption Key Backup**: Keep a secure offline copy of `DATA_ENCRYPTION_KEY` from `.env`. Without this key, encrypted `host_kyc_details` fields cannot be decrypted after a restore.

---

## 3. Disaster Recovery (Restore) Procedure
1. **Preview the backup (Dry Run)**:
   ```powershell
   node scripts/restore_db.js --file backups/<backup-file>.json --dry-run
   ```
2. **Restore to Supabase**:
   ```powershell
   node scripts/restore_db.js --file backups/<backup-file>.json --confirm
   ```
3. **Verify Health**:
   - Check `GET /api/health` returns `status: "ok"`.
   - Verify host KYC decryption works in Admin Panel / Host Dashboard.

---

## 4. Emergency Key / Credential Compromise
1. Rotate `SUPABASE_SERVICE_ROLE_KEY`, database password, `RAZORPAY_KEY_SECRET`, and `STRIPE_SECRET_KEY` in respective dashboards.
2. Update `.env` / hosting provider environment variables and redeploy.
3. Verify `NODE_ENV=production` is set so internal migration routes (`src/lib/api-auth.ts`) and `MOCK_OTP` remain disabled.
