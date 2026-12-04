# Gotta Catch 'Em Bugs: API + pagina in un solo container.
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000

COPY requirements.txt ./
COPY app/api/requirements.txt app/api/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY run.py ./
COPY app ./app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
CMD ["python", "run.py"]
