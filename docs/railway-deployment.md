# Deploy Gather on Railway

This guide deploys Gather as one Node.js service with SQLite stored on a Railway
volume. The first deployment starts with a fresh database and automatically
adds the three sample events. It does not upload or alter your local database.

## 1. Push the project to GitHub

Railway deploys code from a GitHub branch, so first push the project changes you
want to publish. Keep `.env` and `data/` out of Git; they contain local settings
and database files.

## 2. Create the Railway service and volume

1. In Railway, create a project and deploy the GitHub repository as a service.
2. Before the service's first start, add a volume to the service and set its
   mount path to `/data`.
3. Confirm the service uses the repository root as its root directory.

The included `railway.json` configures `npm start`, the `/health` health check,
and restart behavior. Railway provides the `PORT` variable automatically.

Create the volume before the first start so the initial database is created
inside persistent storage rather than on the temporary container filesystem.

## 3. Configure environment variables

In the Railway service's Variables settings, add:

| Variable | Value |
| --- | --- |
| `DATABASE_PATH` | `/data/ticketing.db` |
| `TOKEN_SECRET` | A private random value of at least 32 bytes |
| `TICKET_TOKEN_SECRET` | A different private random value of at least 32 bytes |

Generate each secret locally in PowerShell, running the command twice:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the two outputs into Railway's Variables settings. Do not commit them,
put them in frontend code, or reuse the values from `.env.example`. Do not set
`PORT`; Railway assigns it.

## 4. Deploy and check the app

Deploy the service. Once Railway reports it healthy, generate a public domain
from the service's Networking settings and open it in a browser. Check that:

- the home page loads;
- `/health` returns `{"status":"ok"}`;
- the three sample events appear;
- a visitor can register an attendee account and book a ticket.

The sample events are inserted only when the database is empty. The database
and bookings persist across service restarts as long as the volume remains
attached at `/data`.

## 5. Provision organizer or staff access privately

Public signup only creates attendee accounts. account for a demo, connect to the running service with Railway SSH and run the
provisioning script from `/app`. If `npm` and `node` are not on the shell's
`PATH`, first confirm that `/proc/1/exe` points to the running Node executable,
then invoke the script through it:

```sh
ls -l /proc/1/exe
/proc/1/exe scripts/provision-user.js
```

The command prompts for the email and role, then masks password entry. It must
run in an interactive terminal and in the service environment so it uses the
deployed database. Never add privileged credentials to source code, public
environment variables, or a public signup flow.

## Important demo limitations

- Keep a single service replica: this app uses SQLite and an in-process
  maintenance job and rate limiter. Do not scale it horizontally.
- Payments are simulated. Do not use the app to collect real payments or
  sensitive customer data.
- The rate limiter is per process and resets when the process restarts.
- A persistent volume is not a substitute for backups. Keep a separate,
  private backup before risky changes, and never commit database files.
- Use HTTPS through Railway's generated domain. For a custom domain, configure
  it in Railway and verify its TLS certificate before sharing it.
