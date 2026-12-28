# VIRSA guest check-in

Staff use one shared password. There is no account setup. The password is SCANNER_PASSCODE in scanner/.env. Keep it random, at least 12 characters long, and share only this password with gate staff. Lock the scanner when unattended. Passwords stay in page memory until lock or reload.

## Local use

Run `node scanner/server.js` from the repository root with Node.js 22 or newer. Open [localhost:3200](http://localhost:3200). The local server reads SUPABASE_URL and SUPABASE_SECRET_KEY from admin/.env unless supplied in scanner/.env or the environment. Restart the server after changing settings. Run `node scanner/checkin.test.js` for offline tests.

## Phones and Vercel

1. Create a separate Vercel project from the same repository. Set its Root Directory to `scanner` and choose the Other framework preset. The included vercel.json publishes public and uses api/checkin.js as a Node function.
2. In the scanner project's environment settings add SCANNER_PASSCODE from scanner/.env and SUPABASE_URL and SUPABASE_SECRET_KEY from admin/.env. Use a dedicated Supabase secret key for the scanner if available. Never place these secrets inside public or the registration frontend.
3. Deploy and open the HTTPS URL on each phone. A plain HTTP LAN address cannot enable the camera. Allow camera access and tap Start camera. Use the QR code on the individual ticket, not the invitation's map QR.
4. Verify with a test registration before opening the gate. A successful scan immediately updates the live guest. If needed use the six-character code from the admin dashboard.

## What staff see

- Green indicates a fresh admission. Verify the name, then tap Scan next ticket.
- Amber shows a previous admission and its original time. Refer the guest to the desk.
- Red indicates an invalid ticket or an unconfirmed result. If the network failed, retry that ticket. The first update may have succeeded.

The browser decodes QR frames locally using jsQR. The server checks the password for every request. It updates only rows with the matching unique code and checked_in false, setting checked_in and checkin_time together. PostgreSQL interprets now as the transaction timestamp. No new SQL is required. The scanner needs an internet connection and shows times in India Standard Time.
