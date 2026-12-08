FROM ghcr.io/pressly/goose:v3.30.2 AS goose

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=goose /usr/local/bin/goose /goose
COPY db/migrations /migrations
ENTRYPOINT ["/goose", "-dir", "/migrations", "postgres"]
