FROM golang:1.27-alpine AS goose
RUN go install github.com/pressly/goose/v3/cmd/goose@v3.30.2

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=goose /go/bin/goose /goose
COPY db/migrations /migrations
ENTRYPOINT ["/goose", "-dir", "/migrations", "postgres"]
