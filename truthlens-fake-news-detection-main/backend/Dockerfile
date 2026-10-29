
FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN groupadd --system app && useradd --system --gid app --create-home app \
    && mkdir -p /data \
    && chown app:app /data

COPY requirements.txt ./requirements.txt

RUN pip install --no-cache-dir --disable-pip-version-check -r requirements.txt

COPY --chown=app:app app ./app
COPY --chown=app:app data ./data
COPY --chown=app:app model ./model

USER app

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.getenv('PORT', '8000') + '/health', timeout=3)"]

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
