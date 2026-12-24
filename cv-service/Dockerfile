# Verified Linux build (python:3.12-slim, 1.42 GB, non-root cvuser).
# GwangLab CV Microservice (Python 3.12 + FastAPI + MediaPipe Face Landmarker + OpenCV)
#
# Dual-wheel packaging note:
#   mediapipe==1.5.0 declares a transitive dependency on opencv-contrib-python alongside
#   opencv-python-headless==5.1.0.95. System libs below cover headless/GL imports on Debian slim.
#   When upgrading MediaPipe later, re-test `cv2` import order on Linux inside Docker.

FROM python:3.12-slim

ARG FACE_LANDMARKER_URL=https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
ARG FACE_LANDMARKER_SHA256=64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Minimal runtime libs for OpenCV / MediaPipe on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      libglib2.0-0 \
      libsm6 \
      libxext6 \
      libxrender1 \
      libgl1 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --shell /bin/bash cvuser
WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app

# Download official float16 Face Landmarker model and verify SHA-256 checksum.
# Alternatively, mount models/face_landmarker.task read-only at runtime and skip this step.
RUN mkdir -p /app/models \
    && curl -fsSL "$FACE_LANDMARKER_URL" -o /app/models/face_landmarker.task \
    && echo "${FACE_LANDMARKER_SHA256}  /app/models/face_landmarker.task" | sha256sum -c - \
    && chown -R cvuser:cvuser /app

USER cvuser
EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os, urllib.request; p=os.getenv('PORT','8001'); urllib.request.urlopen(f'http://127.0.0.1:{p}/health', timeout=3)" || exit 1

# Respects platform-assigned PORT (e.g., 7860 on Hugging Face Spaces Free Docker, 8001 locally).
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8001}"]

