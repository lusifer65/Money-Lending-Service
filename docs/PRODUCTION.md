# Running Loan Manager yourself (local network, no online services)

Everything production lives in **`C:\Users\akash\LoanManager`**, apart from this development folder:

| Folder | What |
|---|---|
| `config\prod.env` | Settings + secret keys. **Private.** Keep a copy on a USB stick: without these keys, data and backups cannot be read. |
| `app\` | The deployed app (rebuilt by `prod:deploy`). Don't edit here. |
| `data\uploads\` | Customer documents (encrypted). |
| `certs\` | Your own HTTPS certificate authority (`ca.crt`) and server certificate. |
| `backups\` | Daily backups (database + documents + config), last 30 days kept. |
| `logs\` | `server.log`, `backup.log`. |

Database: `loan_management_prod` on your local PostgreSQL (separate from the dev database).
Sessions: logged out after 4 hours.

## Everyday commands (run in this project folder)

```powershell
npm run prod:start      # start → https://localhost
npm run prod:stop       # stop
npm run prod:status     # running?
npm run prod:backup     # backup now (also automatic daily at 21:00)
```

## First time

1. `npm run prod:setup` – already done (folders, keys, database, certificates).
2. `npm run prod:deploy` – already done.
3. `npm run prod:admin` – create your admin login (email + password). Run it again to reset a forgotten admin password.
4. Trust the certificate on this PC once (shows a Windows confirmation):
   `certutil -user -addstore Root "$env:USERPROFILE\LoanManager\certs\ca.crt"` then restart the browser.
5. `npm run prod:start` and open **https://localhost**, Staff tab, log in with your email + password.

## Other devices on the same Wi-Fi

- Address: `https://<this PC's IP>` (shown by `ipconfig`) or `https://akash.local`.
- On the phone, open `http://<this PC's IP>/ca.crt` once and install it as a CA certificate
  (Android: Settings → Security → Encryption & credentials → Install a certificate → CA certificate;
  iPhone: install the profile, then Settings → General → About → Certificate Trust Settings → turn it on).
- First start: if Windows asks whether Node.js may use **private networks**, allow it (not public networks).
- If this PC's IP changes, run `npm run prod:setup -- --renew-cert` and restart the server. Reserving a fixed
  IP for this PC in your Wi-Fi router avoids that.

## Updating to a new version of the code

```powershell
npm run prod:backup
npm run prod:stop
npm run prod:deploy     # copies code, applies database changes, builds
npm run prod:start
```

## Backups and restore

- Automatic: daily at 21:00 if the PC is on (`npm run prod:tasks -- status`). Change the time with
  `BACKUP_TIME="20:00"` in `prod.env`, then `npm run prod:tasks -- install backup`.
- Check a backup really works (uses a scratch database, changes nothing): `npm run prod:restore -- <folder> --check-only`
- Restore (replaces current data, takes a safety backup first): `npm run prod:stop` then `npm run prod:restore -- <folder>`.
- Backups sit on the same disk as the data. Copy the `backups` folder (and `config\prod.env`) to a USB drive now and then.

## Optional

- Start the server automatically when you log in to Windows: `npm run prod:tasks -- install server`.
- Remove scheduled tasks: `npm run prod:tasks -- remove`.
- Google sign-in for customers stays off (it needs internet). To turn it on later, fill `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` and `APP_URL` in `prod.env` and redeploy.
