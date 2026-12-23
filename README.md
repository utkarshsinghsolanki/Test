# MediCare Pharmacy — Full-stack starter

A local-first full-stack starter for a physical pharmacy:
- Public medicine catalogue and pharmacy information website
- Secure admin login
- Medicine master data
- Batch-wise stock and expiry tracking
- Counter billing and invoice printing
- Supplier directory
- Basic GST summaries and CSV export
- Expense records

**There is no cart, online ordering, online checkout, delivery ordering or online payment gateway.**

## Requirements
- Node.js 20 or newer
- npm

## Run locally
```bash
npm install
cp .env.example .env
npm start
```
Open http://localhost:3000

On first run the app creates:
- Username: `admin`
- Password: `ChangeMe123!` (unless `ADMIN_PASSWORD` is set)

Change the default password immediately:
```bash
npm run reset-admin -- admin "Use-A-Long-Unique-Password!"
```

The SQLite database is created automatically at `data/medicare.sqlite`.

## Included starter features
1. Public catalogue search.
2. Admin authentication using an HTTP-only session cookie and scrypt password hashes.
3. Product create/edit/archive.
4. Batch entry and inventory movement records.
5. FEFO-style eligible batch selection for sales.
6. Counter invoice creation and browser printing.
7. Supplier directory.
8. GST summary grouped by HSN and tax rate.
9. Expense records.

## Important limitations — not production-ready for statutory use
This is a functional starter/MVP, not certified pharmacy or accounting software. Before real-world use:
- Configure actual store name, address, GSTIN, drug licence, pharmacist and contact details.
- Have GST rates, HSN classification, inclusive/exclusive price treatment, place-of-supply logic, invoice format and return reporting reviewed by a CA.
- Implement complete sales returns/credit notes, purchase invoices and purchase tax reports, invoice numbering controls, financial-year handling, backups, staff roles, audit logging and proper data retention.
- The demo POS assumes product sale price is GST-inclusive and applies the product's configured GST rate. It is not a substitute for verified tax calculation.
- Prescription and regulated medicine workflows require review against applicable law and pharmacist procedures.
- The public stock quantity is a convenience indicator only and may not reflect real-time physical availability.
- Sessions are in-memory and are cleared when the server restarts. Use a persistent, hardened session store for deployment.
- Add CSRF protection, secure production cookies, HTTPS, request logging, monitoring, automated backups and restore tests before exposing the app to the internet.
- Use an accountant-approved process for invoice corrections; do not edit or delete completed tax invoices casually.

## Suggested next steps
1. Replace MediCare branding and placeholder public contact information.
2. Set a strong admin password.
3. Add product and batch data.
4. Test billing using dummy data.
5. Verify every tax calculation with a CA before using real invoices.
6. Deploy only after security and statutory review.

## API overview
Public:
- `GET /api/public/products?q=`
- `GET /api/public/categories`

Authentication:
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Protected admin:
- `GET /api/admin/summary`
- `GET/POST /api/admin/products`
- `PUT/DELETE /api/admin/products/:id`
- `GET/POST /api/admin/batches`
- `GET/POST /api/admin/suppliers`
- `POST /api/admin/sales`
- `GET /api/admin/sales`
- `GET /api/admin/sales/:id`
- `GET /api/admin/reports/gst`
- `GET /api/admin/reports/stock`
- `GET /api/admin/movements`
- `GET/POST /api/admin/expenses`

## Data storage
SQLite database: `data/medicare.sqlite`. Keep this file backed up securely. Do not commit real customer or pharmacy data to source control.
