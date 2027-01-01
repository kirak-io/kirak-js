# test-app

A small Kirak app for testing the SDK against a real backend. It is not published and not part
of the `kirak` or `kirak-react` packages.

The passwords and keys in this folder are for these local tests only. Never use them in a real app.

| What | Address |
|---|---|
| Backend API | `http://127.0.0.1:8799` (`GET /posts/fetch` answers 200) |
| MySQL | `127.0.0.1:3307`, user `kirak`, password `kirak_test_pw`, database `kirak_sdk_test` |

## Integration tests

They start MySQL in Docker, apply the schema, start the backend, run and remove it all again.
You need Docker running, and `kirak` and `uvicorn` on your `PATH`:

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install "kirak[mysql,storage]==1.1.2" uvicorn
```

Then, from the repository root:

```bash
npm install
npm run build
KIRAK_INTEGRATION=1 npm run test:integration
```

In PowerShell, set the variable first: `$env:KIRAK_INTEGRATION = "1"`.

## A backend to try things against

One command starts MySQL and the backend in Docker, without Python on your machine:

```bash
cd test-app
docker compose --profile app up -d --build --wait --wait-timeout 180
```

```bash
docker compose logs app -f              # what it is doing
docker compose --profile app down -v    # stop it and remove its data
```

Stop it before the integration tests: both use ports 8799 and 3307.

## By hand

To use a debugger or your own copy of Kirak, start only MySQL in Docker, from `test-app/`:

```bash
docker compose up -d --wait --wait-timeout 180
rm -rf migrations models_snapshot.json

export DB_PASSWORD=kirak_test_pw
export KIRAK_AUTH_JWT_SECRET_KEY="test-secret-key-must-be-at-least-32-bytes!!"
export KIRAK_AUTH_VERIFICATION_KEY="j9gWlg5yDPtMJ-XcbchpZna0PfKhpJVvzjctWpPEOhA="
kirak db makemigrations init
kirak db migrate
uvicorn main:app --host 127.0.0.1 --port 8799
```

In PowerShell, set the variables with `$env:NAME = "value"`. Afterwards run `docker compose down -v`.

## Troubleshooting

- **`kirak` or `uvicorn` is not found:** activate the virtual environment in this terminal.
- **`Lost connection to MySQL server` from `kirak db migrate`:** MySQL was still starting. Use
  `--wait` as above.
- **A CORS error in the browser:** add your page's exact origin to `cors.origins` in `kirak.json`.
  `http://127.0.0.1:5500` and `http://localhost:5500` are two different origins.
