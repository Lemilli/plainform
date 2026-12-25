FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim AS backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

FROM backend AS dev
COPY backend/requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY backend/ ./

FROM backend AS production
COPY backend/ ./
COPY --from=frontend /app/dist ./frontend_dist
RUN python -m whitenoise.compress --quiet frontend_dist \
    && SECRET_KEY=build DATABASE_URL=sqlite://:memory: python manage.py collectstatic --noinput \
    && useradd --system app
USER app
EXPOSE 8000
ENTRYPOINT ["./entrypoint.sh"]
CMD ["sh", "-c", "gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 2 --threads 4 --no-control-socket --access-logfile - --access-logformat 'TEMP xff=%({x-forwarded-for}i)s cf=%({cf-connecting-ip}i)s %(r)s %(s)s'"]
