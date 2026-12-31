# Studio's published image: the files of `vite build`, served by the small Go server in
# server/, which also forwards Studio's calls to the gateway with the service_role key it gets
# from its environment (STUDIO_API_URL, SERVICE_ROLE_KEY), so the key never reaches the browser.

# The base images are pinned by the digest of their index, for both architectures: Dependabot updates
# them.
# The built files are the same for every platform: build them once, on the runner's platform.
FROM --platform=$BUILDPLATFORM node:26@sha256:92161bd46fb90ae229ff170d73c37f231bb152f52d2264b72b8ac5d00c760f21 AS web
WORKDIR /source
RUN npm install --global pnpm@10.33.3
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# Vite lists the licenses of the bundled packages in dist/licenses.md, but not those of the fonts.
RUN mkdir -p /licenses/fonts && cp LICENSE /licenses/ && cp dist/licenses.md /licenses/npm-packages.md && \
    for font in node_modules/@fontsource-variable/*; do cp "$font/LICENSE" "/licenses/fonts/$(basename "$font")"; done

# Cross-compiled by Go: much faster than emulating arm64 with QEMU.
FROM --platform=$BUILDPLATFORM golang:1.27@sha256:3e9fdd830830e9c6005d172aefd8a14aa1fd193c9975c6cb244b7810173f6d1a AS server
ARG TARGETOS TARGETARCH
# The release workflow passes the tag; a local build reports "dev".
ARG VERSION=dev
WORKDIR /source
COPY server/ ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w -X main.version=${VERSION}" -o /out/studio-server .
RUN mkdir -p /out/licenses/go && cp /usr/local/go/LICENSE /out/licenses/go/

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=web /source/dist /studio
COPY --from=server /out/studio-server /studio-server
COPY --from=web /licenses /licenses
COPY --from=server /out/licenses /licenses
EXPOSE 8080
ENTRYPOINT ["/studio-server"]
