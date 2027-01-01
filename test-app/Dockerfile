# Local testing only: `docker compose --profile app up`. Not published, and not used by the
# integration tests, which run Kirak on the host (test/harness/globalSetup.ts).
FROM python:3.11-slim

# asyncmy (the MySQL driver) may compile a C extension.
RUN apt-get update && apt-get install -y --no-install-recommends \
        gcc \
        default-libmysqlclient-dev \
    && rm -rf /var/lib/apt/lists/*

# The same version as in .github/workflows/ci.yml.
RUN pip install --no-cache-dir "kirak[mysql,storage]==1.1.2" uvicorn

WORKDIR /app

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 8799
ENTRYPOINT ["/entrypoint.sh"]
