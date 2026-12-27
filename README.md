# VeriDesk

A step-by-step walkthrough of how to run VeriDesk, which account to log in with, and the complete journey of the product from creating a company to verifying a payslip. Read it top to bottom once, then keep Section 4 open while you demo.

> **Naming.** The product is **VeriDesk**. The repository, a few internal keys (`veristaff_token`, `veristaff_theme`) and the database name still say VeriStaff. That is harmless.

---

## 1. What VeriDesk is

VeriDesk is a **multi-tenant HR operations platform**. One installation serves many companies ("tenants"); each company's data is completely isolated. It covers the whole employee lifecycle and proves its paperwork is genuine:

| Stage | What the product does |
|---|---|
| Hire | Job openings, candidate pipeline, emailed offer letters the candidate accepts online, then one-click hire |
| Onboard | Secure invite link, employee sets password and bank details |
| Work | Leave, attendance, approvals, helpdesk tickets, expenses, assets |
| Get paid | Payroll runs, payslips, expense payouts |
| Exit | Resignation, department clearances, asset return |
| Prove | Every letter and payslip PDF carries a QR code anyone can verify without logging in |

**The headline idea for a panel:** "HR software where every document is verifiable, and every request flows through a configurable approval engine."

### Roles

| Role | Who | Lands on | Can do |
|---|---|---|---|
| `SUPER_ADMIN` | Company owner | Dashboard | Everything, including **Users & Access** |
| `HR_ADMIN` | HR team | Dashboard | People, payroll, assets, recruitment, documents, settings, mailbox, audit logs |
| `MANAGER` | Team lead | Dashboard | See their team, approve leave and expenses, act on clearances |
| `EMPLOYEE` | Everyone else | **My Space** | Self-service: own leave, attendance, expenses, payslips, documents, tickets |

The sidebar only shows pages your role may open, and the server enforces the same rules, so hiding a menu item is never the only protection.

---

## 2. Run it on your machine

**Prerequisites:** Node 20+ (project uses 24), PostgreSQL running locally, a terminal.

### 2.1 One-time setup

```bash
# backend
cd backend
npm install
# create backend/.env from backend/.env.example, then set at least:
#   DATABASE_URL=postgresql://postgres:<your-password>@localhost:5432/veristaff
#   JWT_SECRET=<any long random string>
#   FRONTEND_URL=http://localhost:5173
#   PUBLIC_APP_URL=http://localhost:5173
npx prisma migrate deploy      # creates all tables in your LOCAL database
npx prisma generate

# frontend
cd ../frontend
npm install
```

> Never run `prisma migrate reset` or point `DATABASE_URL` at the production (Azure) database while experimenting.

Cloudinary keys (`CLOUDINARY_*`) are only needed for logo upload, receipt upload and PDF storage. Everything else works without them.

### 2.2 Every time you work

Start PostgreSQL first (Windows: the `postgresql-x64-17` service, or `pg_ctl start -D <data-dir>`), then:

```bash
# terminal 1: API on http://localhost:5000
cd backend && npm run dev

# terminal 2: web app on http://localhost:5173
cd frontend && npm run dev
```

### 2.3 Load the demo company (recommended)

With the backend running, in a third terminal:

```bash
cd backend
npm run demo:seed
```

This creates **Acme Technologies** with one login per role and some sample activity. It is safe to run twice (it detects the company and just prints the logins) and it refuses to run against a non-local API.

---

## 3. Logins

Open **http://localhost:5173/login**. Password for every demo account: **`Demo@12345`**

| Role | Email | What to show with it |
|---|---|---|
| Super admin | `admin@acme.demo` | Everything, **Users & Access**, Audit Logs |
| HR admin | `hr@acme.demo` | People, Recruitment, Payroll, Assets, Documents, Mailbox |
| Manager | `manager@acme.demo` | Approvals queue, team calendar, team expenses |
| Employee | `priya@acme.demo` | My Space, apply leave, claim expenses, raise a ticket |
| Employee | `rohan@acme.demo` | A second employee under the same manager |
| Employee | `sneha@acme.demo` | A third employee, owner of a helpdesk ticket |

**Not using the demo data?** Go to http://localhost:5173/register and create your own workspace. Whoever registers becomes that company's `SUPER_ADMIN`. Everyone else is then created from inside the app (Section 4).

Tips while logged in: press **Ctrl+K** (or **Cmd+K**) for the command palette, which jumps to any page you are allowed to open; click the moon/sun icon for dark mode; collapse the sidebar with the button at its bottom.

---

## 4. The end-to-end journey (follow this order)

Each step says **who**, **where**, **what to do**, and **what happens behind the scenes**. If you used the demo seed, steps 1 to 4 are already done for you; read them anyway to understand the flow.

### Step 1: Create the company
- **Who/where:** anyone, `/register`
- **Do:** enter organisation name, domain (e.g. `acme.demo`), your name, email and password.
- **Behind the scenes:** a `Tenant` row is created plus the first `SUPER_ADMIN` user. Default leave types (Casual 12, Sick 10, Privilege 15, Loss of Pay) appear the first time leave is used. You are logged in and taken to the dashboard.

### Step 2: Brand it
- **Who/where:** HR admin or super admin, **Settings**
- **Do:** upload a logo, pick primary and secondary colours.
- **Behind the scenes:** the whole app re-colours itself from those two values (buttons, highlights, charts), and every generated letter and payslip uses the same branding. This is the white-label feature. Until a company picks its own colours, VeriDesk uses its default logo blue and green. If no company logo is uploaded, the VeriDesk mark is used in the app and on PDFs.

### Step 3: Create staff accounts
- **Who/where:** super admin, **Users & Access**
- **Do:** create an HR admin and a Manager (name, email, password, employee code, department, designation, joining date).
- **Behind the scenes:** a login and a linked employee record are created together. Only the super admin can do this, and every change lands in the audit log.

### Step 4: Add employees and onboard them (the invite flow)
- **Who/where:** HR admin, **Employees → Add employee**, then send an invite
- **Do:** enter code, name, email, department, designation, joining date and salary (basic, HRA, allowances, deductions). Send the onboarding invite.
- **Behind the scenes:** the employee exists but cannot log in yet. An invite with a one-time token is created and an email is generated (see Section 5: you will find it in **Mailbox**).
- **Employee side:** open the invite link `/onboarding/<token>`, confirm name, enter bank account, IFSC, PAN, choose a password. The account becomes active and they can sign in. The link expires after 48 hours.
- **Then:** the super admin assigns employees to a manager (**Users & Access → manager → assign employee**). The manager now sees them in their team.

### Step 5: Hiring (optional but impressive)
- **Who/where:** HR admin, **Recruitment**
- **Do:** create a job opening, add candidates, move them through Applied → Screening → Interview → Offer, add notes.
  1. At the **Offer** stage, open the candidate and click **Send offer**: enter the role, joining date and pay, and choose how long the offer stays valid.
  2. VeriDesk generates a branded, QR-verifiable **offer letter PDF** and emails it to the candidate (attached) with a private link. In demo mode, open **Mailbox** to see that email.
  3. The candidate opens the link (no login), reads the terms and clicks **Accept** or **Decline**. HR gets a notification either way. A declined offer moves the candidate to Rejected with their reason; an expired one can be replaced with **Send a new offer**; **Withdraw** and **Resend** are available while it is pending.
  4. Once it is **Accepted**, click **Hire & onboard**. Only the employee code is asked, because the role, joining date and salary come from the accepted offer.
- **Behind the scenes:** the hire creates the employee from the accepted terms, files the same offer letter under the employee's **Documents** (its QR works before and after hiring), and emails the onboarding link, so the flow continues at Step 4. A candidate cannot be hired without an accepted offer.

**Adding an employee directly (without recruitment):** on **Employees → Add Employee** tick *Email the offer letter and onboarding link now* to generate the offer letter and send it together with the onboarding link in one email. Leave it unticked to save a draft (shown as "Not invited yet") and invite later from the employee's profile.

### Step 6: Leave
- **Employee** (`priya`): **Leave → Apply for leave**, choose type and dates. The form previews how many working days it counts (weekends and company holidays excluded).
- **Behind the scenes:** an `ApprovalRequest` is created and routed by the approval policy: **Manager first, then HR if the leave is 4+ days**. Nobody can approve their own request; if someone has no manager, the step escalates to HR.
- **Manager** (`manager`): the bell shows a notification; open **Approvals**, review, approve or reject with a comment.
- **Result:** the employee is notified (bell + email), the balance is deducted, and the **team calendar** shows the leave.
- HR can load national holidays and define leave types under **Leave**.

### Step 7: Attendance
- **Employee:** **Attendance → Check in / Check out**; the monthly view shows present, late, absent days.
- **Missed a punch?** Raise a **regularisation request**; it follows the same approval engine as leave.

### Step 8: Expenses
- **Employee** (`priya`, `rohan`): **Expenses → New claim** (title, category, amount, date, receipt photo).
- **Approvals:** the default policy is **Manager, then HR when the amount is ₹10,000 or more** (the threshold is configurable in **Approvals → Policies**).
- **Payout:** after final approval the claim becomes "awaiting payout". HR opens **Expenses** and marks it **Paid** with a reference. The employee is notified.

### Step 9: Helpdesk
- **Employee** (`sneha`): **Helpdesk → New ticket**; category and priority set an **SLA deadline**.
- **HR:** replies in the thread (internal notes are hidden from the employee), changes status, assigns an owner. The ticket page shows SLA compliance and average resolution time.

### Step 10: Assets
- **HR:** **Assets → Add asset** (laptop, monitor...), then **Assign** to an employee. Returning one records its condition: Good goes back to stock, Damaged goes to repair, Lost is retired.
- **Why it matters later:** an employee with unreturned assets **cannot be cleared by IT at exit** (Step 13).

### Step 11: Payroll and payslips
- **HR:** **Payroll → New run**, choose a month. VeriDesk drafts every employee's pay: working days are Monday to Friday minus company holidays; **loss-of-pay days come from unpaid leave** and from days outside the joining/last-working-day window.
- **Review:** adjust LOP days or add a bonus/deduction with a note per person.
- **Finalise:** creates the real **Payslip** records and notifies each employee. **Export CSV** gives a bank-transfer sheet (last 4 digits of the account only).
- **PDFs:** open **Payslips** and use **Generate PDF**. Each carries a QR code and a verification code.
- **Employee:** **Payslips** lists their own slips for download.

### Step 12: Documents
- **HR:** **Documents → Generate** an **Offer**, **Relieving** or **Experience** letter for an employee.
- **Behind the scenes:** the server renders a branded PDF (headless Chrome via Puppeteer), stores it in Cloudinary, gives it a document number and a hash, and prints a QR code on it.

### Step 13: Exit (offboarding and clearances)
- **HR:** open the employee, **Start Offboarding**, set resignation date and last working day. The employee becomes `RESIGNED` and three clearances are created: **IT, Finance, HR**.
- **Who clears what:** the super admin can choose designated approvers per department (**Clearances → Approvers**); otherwise HR clears. Open **Clearances → My tasks**.
- **Automatic blockers:** IT cannot clear while the employee still holds assets; Finance cannot clear while there are approved-but-unpaid expense claims. The screen tells you exactly what is blocking.
- **Finish:** when all three clear, complete offboarding. The employee becomes `OFFBOARDED`, can still log in but only sees **Documents** and **Payslips**, and HR can now generate the relieving and experience letters. Their final payroll run includes a pro-rated month.

### Step 14: Verify a document (no login)
- **Anyone:** scan the QR on a PDF, or paste the code at `/` → **Verify a document**.
- **Result page:** shows **Authentic** or **Revoked**, issuer, document type and number, employee name and designation. HR can revoke a document and verification then shows it as revoked.
- **Honest caveat:** the verification hash covers the document's metadata (number, employee, type, date), not the PDF bytes. It proves the company issued this record; it does not detect edits to a downloaded PDF.

### Step 15: Oversight
- **Dashboard** (staff): headcount, leave today, open tickets, pending approvals, trends, operations tiles (assets, payouts, last payroll).
- **Org Chart:** the reporting tree, everyone can see it.
- **Audit Logs:** every sensitive action (who, what, when, IP), filterable by area.
- **Notifications:** the bell polls every 30 seconds and links straight to the item.

---

## 5. Email without a real inbox (important for demos)

Every email the app "sends" (onboarding invites, approval results, payout notices, ticket replies) is **always saved** in **Administration → Mailbox** (HR/super admin). You can open the invite there and click the link, so **no real email account is needed on stage**.

To also deliver for real, set in `backend/.env`:

| Variable | Meaning |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Any SMTP provider (Gmail app password, Brevo, Mailtrap...) |
| `MAIL_FROM` | The "from" address |
| `MAIL_REDIRECT_TO` | **Demo mode:** every email goes to this one inbox instead of the real recipients; the Mailbox still records who it was meant for |

Leave `SMTP_HOST` empty and nothing leaves your machine.

---

## 6. A 7-minute demo script

1. **Landing page** (`/`): scroll the lifecycle section, say the one-sentence pitch.
2. Log in as **hr@acme.demo**. Show the dashboard, then **Ctrl+K** to jump around.
3. **Recruitment:** open Meera Joshi (already at Offer), **Send offer**. Open **Mailbox**, show the offer email, open its link in a private window and **Accept**. Back as HR, **Hire & onboard**.
4. Open the onboarding email's link in a private window, finish onboarding, log in as the new employee.
5. As **priya**: apply for leave and submit an expense over ₹10,000.
6. As **manager**: approve the leave; approve the expense (note it now waits for HR).
7. As **hr**: approve the expense, mark it paid; run **Payroll**, finalise, generate a payslip PDF.
8. Scan or paste the payslip's QR code at `/` → **Verify a document**.
9. Show **Start Offboarding** and the clearance blockers, then **Audit Logs**.

---

## 7. How it works under the hood

```
Browser (React + Vite)  ──HTTPS/JSON──▶  Express API  ──Prisma──▶  PostgreSQL
 Redux, React Router                     JWT auth, role guards      one schema, tenantId on every row
 Tailwind theme from tenant colours      Zod validation, audit log   
                                         Puppeteer → PDF → Cloudinary
                                         Nodemailer / in-app Mailbox
```

- **Auth:** login returns a JWT (stored in `localStorage` as `veristaff_token`). Every API call sends it; the server loads the user, tenant and role, and rejects mismatches. Changing a password or role invalidates old tokens (`tokenVersion`).
- **Multi-tenancy:** every table carries `tenantId`, and every query filters by the caller's tenant. Two companies cannot see each other.
- **Approval engine:** one generic engine (`ApprovalRequest → ApprovalStep`) serves leave, attendance corrections and expenses. Policies say who approves in which order and under what condition (min days / min amount). Adding a new approvable thing means registering a handler.
- **Documents:** HTML templates → Puppeteer → PDF → Cloudinary URL stored in the database; public `/verify-doc/:hash` page reads the record.
- **API:** everything is under `/api/v1/...` (auth, employees, leave, attendance, approvals, helpdesk, recruitment, assets, expenses, payroll, payslips, documents, clearances, mail, notifications, audit, dashboard, verification).

### Folder map

```
backend/                    the API (runs on the Azure VM)
  prisma/                   data model and migration history
  src/routes/               URL → controller
  src/controllers/          request handling and rules
  src/services/             approvals, payroll, clearance, mail, PDFs
  src/templates/            letter and payslip HTML
  tests/                    automated tests
  scripts/                  demo company seed, PDF and load measurements
frontend/                   the web app (runs on Vercel)
  src/pages/                one file per screen
  src/components/ui/        design system: Button, Card, Modal, Tabs, loaders...
  src/components/layout/    sidebar, top bar, command palette, notifications
  src/services/             API clients     src/store/   Redux slices
  src/index.css             design tokens, fonts, animations
  public/brand/             VeriDesk logo mark and favicon
deploy/                     Docker, server deploy script and deployment guide
.github/workflows/          automatic checks and deployment
```

### Local and production

| | Your PC | Production |
|---|---|---|
| Website | `npm run dev`, or Docker | Vercel |
| API | `npm run dev`, or Docker (`deploy/compose.yaml`) | Azure VM |
| Database | your own PostgreSQL | Azure PostgreSQL |
| API settings | `backend/.env` on your PC | `backend/.env` on the server |
| API address used by the website | `frontend/.env.development` | `frontend/.env.production` |

The right frontend file is picked automatically, so nothing is edited when
switching. `backend/.env` holds secrets and is never committed; each machine has
its own, based on `backend/.env.example`. Docker, tests and deployment are
covered in [deploy/README.md](deploy/README.md).

---

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| Login shows "Network Error" | Backend not running, or `VITE_API_URL` wrong. It must be `http://localhost:5000/api/v1` |
| `P1001 Can't reach database` | PostgreSQL is not running. Start it, then restart the backend |
| `demo:seed` says "Acme Technologies already exists" | Already seeded; just log in |
| Employee cannot log in | They have not completed the invite yet (Step 4) |
| No email arrived | Expected without SMTP. Open **Administration → Mailbox** |
| "Cannot approve your own request" | By design. Use a different account |
| Generate PDF fails | Cloudinary keys missing/invalid in `backend/.env`, or Puppeteer's browser did not download |
| Payroll "future month" | Payroll can only be run for the current or past months |

---

## 9. Not built yet / known limits

- **AI assistant** (planned, deliberately postponed).
- Document verification hash is over metadata, not PDF bytes (see Step 14).
- Payslip PDFs are generated one by one from the Payslips page, not in bulk from a payroll run.
- The `docs/` folder describes the original product and has not been updated for the new modules.
