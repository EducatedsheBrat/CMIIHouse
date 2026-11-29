# CMII Den Points — Handoff

For the faculty admins who run it. No coding needed for anything below.

**Live site:** https://cmii-house.vercel.app  ·  **Admin panel:** sign in, then *Admin* in the menu.

## Who can do what

| Role | Can do |
|---|---|
| **Admin** | Everything: seasons, add/remove people, assign houses, revoke points, audit log |
| **Faculty** | Award points, view rosters, run the sorting ceremony |
| **Read-only admin** | View the admin panel, stats, audit log and rosters. Changes nothing |
| **Student** | Waits in a lobby until sorted. After that: Leaderboard, **My Den** (their den, points, rank, den members) and Activity. Cannot award points or open admin |

**Staff** sign in with **Google**. **Students** create an account on the sign-in page (*Students → First time? Create account*) with the GSU email the admin imported, then click the confirmation link Firebase emails them. A student whose email isn't on the list sees "Your email is not registered. Contact your instructor." Adding someone only puts them on the list; the app itself sends no invite.

**Import:** *Admin → Students → Import from CSV*. Required columns: `name` (or `Student Name`) and `email`; optional: `class`, `major`, `id` (Panther ID), `phone` (template download on that page). A GoSOLAR class roster exports with these headers and imports as-is — names in "Last, First (Nickname)" form are reformatted to "First Last", and you can fix any one with the **Edit** button. Tip: before saving the roster as CSV, format the **ID** and **Phone** columns as *Text* in Excel so leading zeros aren't lost. Everyone arrives unsorted and sees the lobby until the Sorting Ceremony.

**One-time after the Dec 2026 update:** run *Admin → Seasons → Recalculate totals* once so every house gets its top-3 list for the leaderboard and kiosk.

## Everyday tasks

- **Add a person:** *Admin → Students* (or *Faculty* tab for staff). After adding, copy the invite text that appears and send it from your own email.
- **Remove a person:** the ✕ next to their name. A student with points must have their awards revoked first (*Audit Log → Revoke*).
- **Make a house leader:** *Admin → Students → Lead* (cosmetic badge).
- **Name a Den Captain:** *Roster →* pick the den → the crown button on a student's row. One per den; the captain shows first on the roster and gets a badge on their My Den page.
- **Sorting ceremony:** search for a student by name; nobody else's name is shown on screen. Use *Present* for the projector.
- **Sort new students into houses:** *Sorting Ceremony* page.
- **Fix a mistaken award:** *Audit Log → Revoke* (totals adjust automatically).

## Each year (season rollover)

1. *Admin → Seasons → Create a season* (the id is the academic year, e.g. 2027-2028).
2. **Activate** it. This closes the old season and saves its final standings. All houses and members move into the new season, and totals start at zero. Old points stay in the audit log.
3. Add or import the new students. Remove graduates.

## Where everything lives (the fragile part)

| Piece | What it is | Owner today |
|---|---|---|
| **Firebase** project `cmiihouse` | Database and sign-in | Olaiya's Google account |
| **Vercel** project `cmii-house` | Hosts the website, redeploys when code changes | Olaiya's account |
| **GitHub** `EducatedsheBrat/CMIIHouse` | The code | Olaiya's account |

The app keeps running without any change, but **if the owner's account is removed, you lose the ability to manage the database, redeploy, or fix anything.** Before leaving, make a second person an **Owner** on all three:

- Firebase console → Project settings → Users and permissions → Add member → *Owner*
- Vercel → project → Settings → Members (or transfer the project to a team)
- GitHub → repo → Settings → Collaborators (or transfer the repo)

## If something looks wrong

- **Someone can't sign in:** staff must use the Google account you added; students must use the exact imported GSU email and confirm it by clicking the emailed link. Check they're on the list.
- **"Your email is not registered" message:** the email doesn't match a person on the list (check spelling, `student.gsu.edu` vs `gsu.edu`).
- **Points look off:** *Admin → Seasons → Recalculate totals*.
