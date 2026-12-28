package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
)

// newGateway serves Custd's ready-made screens (team, inbox, CSV import) to the web app.
func newGateway(app *custd.AppClient, verifier *custd.ApplicationTokenVerifier, store TaskStore) (http.Handler, error) {
	imports := taskImports{store}
	gateway, err := custd.NewAppUserGateway(app, custd.AppUserGatewayConfig{
		Verifier: verifier,
		Imports: custd.AppUserGatewayImports{
			Fields: []custd.AppUserImportField{{
				FieldRule: custd.FieldRule{Name: "title", Type: "string", Required: new(true)}, Label: "Task title",
			}},
			OnCommitted: imports.create,
			OnUndone:    imports.delete,
		},
	})
	return http.StripPrefix(custd.AppUserGatewayPrefix, gateway), err
}

// taskImports turns the rows of a CSV import into tasks.
type taskImports struct{ store TaskStore }

func (i taskImports) create(
	ctx context.Context, p custd.ApplicationPrincipal, importID string, rows []custd.AppUserImportedRow,
) error {
	now := time.Now().UTC()
	tasks := make([]Task, 0, len(rows))
	for _, row := range rows {
		title, _ := row.Values["title"].(string)
		tasks = append(tasks, Task{
			ID: fmt.Sprintf("%s%d", importedTaskPrefix(importID), row.RowNumber), OrganisationID: p.OrganisationID,
			Title: strings.TrimSpace(title), CreatedBy: p.Subject, CreatedAt: now, UpdatedAt: now,
		})
	}
	return logImportFailure(importID, i.store.CreateMissing(ctx, tasks))
}

func (i taskImports) delete(ctx context.Context, p custd.ApplicationPrincipal, importID string) error {
	return logImportFailure(importID, i.store.DeleteImported(ctx, p.OrganisationID, importID))
}

// logImportFailure keeps the reason: the gateway tells the browser only that the import did not finish.
func logImportFailure(importID string, err error) error {
	if err != nil {
		log.Printf("import %s: %v", importID, err)
	}
	return err
}
