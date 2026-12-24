FROM python:3.13-slim AS dependencies
COPY --from=ghcr.io/astral-sh/uv:0.11.6 /uv /usr/local/bin/uv
WORKDIR /srv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-python-downloads --python /usr/local/bin/python

FROM python:3.13-slim
WORKDIR /srv
ENV PATH="/srv/.venv/bin:${PATH}" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY --from=dependencies /srv/.venv ./.venv
COPY app/ ./app/
USER 10001:10001
EXPOSE 8000
# Task state is in memory. Keep a single worker and avoid logging task URLs.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-access-log", "--no-proxy-headers"]
