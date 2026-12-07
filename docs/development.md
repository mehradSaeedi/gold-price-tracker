# Build and run

## Prerequisites

- Go 1.25.7 or newer (the version declared in `go.mod`)
- Node.js 20.19+ or 22.12+ and npm
- PostgreSQL configured with the project migrations

## Fresh checkout

The dashboard source is in `web/`. Vite writes its production build to
`cmd/scraper/frontend/dist/`, which is embedded into the Go executable by
`cmd/scraper/assets.go`. Build that directory before running Go commands that
compile packages: Go's `//go:embed` requires the directory to exist at compile
time.

```sh
npm ci
npm run build
go test ./...
mkdir -p bin
go build -o bin/scraper ./cmd/scraper
```

Then configure `DATABASE_URL` (and optional scraper settings) in `.env` or the
environment and run:

```sh
./bin/scraper
```

The dashboard is served at `http://localhost:8080`. The embedded `dist/`
directory is generated output and is ignored by Git; repeat `npm run build`
after changing the frontend and before compiling the Go server. For frontend
development with Vite's hot reload, first start the Go process with
`go run ./cmd/scraper` in one terminal, then use `npm run dev` in another.
Vite proxies `/api`, `/charting_library`, and `/fonts` to the Go server at port
8080.

To run the Go service directly instead of building a binary, use
`go run ./cmd/scraper` after `npm run build`.
