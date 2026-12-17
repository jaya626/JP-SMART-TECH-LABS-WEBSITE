# Backend with Bambu Studio for slicing customer STL files.
# See slicer-profiles/README.md. Build with:
#   docker build --build-arg BAMBU_APPIMAGE_URL=<Linux AppImage link> -t jp-backend .

FROM node:22-bookworm-slim

# Link to the Bambu Studio Linux AppImage (GitHub releases page).
ARG BAMBU_APPIMAGE_URL

# Libraries Bambu Studio needs, and a virtual display (xvfb) because the
# program starts its graphics toolkit even when only slicing.
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates curl xvfb xauth \
        libgtk-3-0 libwebkit2gtk-4.1-0 libgl1 libegl1 libglu1-mesa \
        libgstreamer1.0-0 libgstreamer-plugins-base1.0-0 \
        libsoup-3.0-0 libjavascriptcoregtk-4.1-0 libfuse2 locales \
    && rm -rf /var/lib/apt/lists/*

# Unpack the AppImage (FUSE is not available in containers).
RUN test -n "$BAMBU_APPIMAGE_URL" || (echo "Set --build-arg BAMBU_APPIMAGE_URL" && exit 1) \
    && curl -fsSL "$BAMBU_APPIMAGE_URL" -o /tmp/bambu.AppImage \
    && chmod +x /tmp/bambu.AppImage \
    && cd /opt && /tmp/bambu.AppImage --appimage-extract > /dev/null \
    && mv /opt/squashfs-root /opt/bambu-studio \
    && rm /tmp/bambu.AppImage

ENV BAMBU_STUDIO_PATH=/opt/bambu-studio/AppRun \
    BAMBU_STUDIO_WRAPPER="xvfb-run -a" \
    BAMBU_PROFILE_DIR=/app/slicer-profiles \
    NODE_ENV=production

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

EXPOSE 5000
CMD ["node", "server.js"]
