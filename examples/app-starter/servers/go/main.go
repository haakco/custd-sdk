// The app's server: a JSON API for the web app, checked by Custd sign-in and stored in PostgreSQL.
//
//	server             serve the API
//	server --migrate   bring the database up to date, then exit
//	server --digest    count tasks and email the totals, then exit
package main

import (
	"cmp"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
)

// drainTimeout is how long requests in hand may take to finish once the server is told to stop.
const drainTimeout = 10 * time.Second

func main() {
	migrate := flag.Bool("migrate", false, "bring the database up to date, then exit")
	digest := flag.Bool("digest", false, "count tasks and email the totals, then exit")
	flag.Parse()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	command := serve
	switch {
	case *migrate:
		command = runMigrate
	case *digest:
		command = runDigest
	}
	if err := command(ctx); err != nil {
		log.Fatal(err)
	}
}

func runMigrate(ctx context.Context) error {
	store, err := NewPostgresTaskStore(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer cleanUp(store.Close)
	return Migrate(ctx, store.db)
}

func runDigest(ctx context.Context) error {
	store, err := openStore(ctx)
	if err != nil {
		return err
	}
	defer cleanUp(store.Close)
	recipient := os.Getenv("DIGEST_RECIPIENT_EMAIL")
	var client *custd.CustdClient
	if recipient != "" {
		if client, err = custd.FromEnvironment(); err != nil {
			return err
		}
		defer cleanUp(func() error { return client.Close(context.Background()) })
	}
	report, err := RunDailyDigest(ctx, store, client, recipient)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(report)
}

// openStore uses PostgreSQL when DATABASE_URL is set, and memory for a first look without a database.
func openStore(ctx context.Context) (TaskStore, error) {
	if url := os.Getenv("DATABASE_URL"); url != "" {
		return NewPostgresTaskStore(ctx, url)
	}
	return NewMemoryTaskStore(), nil
}

func serve(ctx context.Context) error {
	store, err := openStore(ctx)
	if err != nil {
		return err
	}
	defer cleanUp(store.Close)
	client, err := custd.FromEnvironment()
	if err != nil {
		return err
	}
	defer cleanUp(func() error { return client.Close(context.Background()) })
	handler, err := NewHandler(client, store)
	if err != nil {
		return err
	}
	server := &http.Server{
		Addr:              os.Getenv("HOST") + ":" + cmp.Or(os.Getenv("PORT"), "8080"),
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       2 * time.Minute,
	}

	drained := make(chan struct{})
	go func() {
		defer close(drained)
		<-ctx.Done()
		drain, cancel := context.WithTimeout(context.Background(), drainTimeout)
		defer cancel()
		if err := server.Shutdown(drain); err != nil {
			log.Printf("closing requests that did not finish: %v", err)
			cleanUp(server.Close)
		}
	}()
	log.Printf("listening on %s, storage %s", server.Addr, store.StorageName())
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	<-drained
	return nil
}

// cleanUp logs a failure to close something: by then there is nothing else to do about it.
func cleanUp(closeIt func() error) {
	if err := closeIt(); err != nil && !errors.Is(err, sql.ErrTxDone) { // ErrTxDone: it was committed.
		log.Printf("clean up: %v", err)
	}
}
