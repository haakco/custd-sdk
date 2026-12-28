package main

import (
	"context"
	"crypto/rand"
	"fmt"
	"time"

	custd "github.com/haakco/custd-sdk-go/v3"
)

// DigestReport is what the scheduled daily digest prints.
type DigestReport struct {
	Event          string      `json:"event"`
	Storage        string      `json:"storage"`
	Organisations  []OrgDigest `json:"organisations"`
	TotalTasks     int         `json:"totalTasks"`
	OpenTasks      int         `json:"openTasks"`
	CompletedTasks int         `json:"completedTasks"`
	Notified       int         `json:"notified"`
	GeneratedAt    time.Time   `json:"generatedAt"`
}

// RunDailyDigest counts every organisation's tasks, and emails the totals when a recipient is given.
func RunDailyDigest(ctx context.Context, store TaskStore, client *custd.CustdClient, recipient string) (DigestReport, error) {
	organisations, err := store.SummarizeByOrganisation(ctx)
	if err != nil {
		return DigestReport{}, fmt.Errorf("count tasks: %w", err)
	}
	report := DigestReport{
		Event: "daily_digest", Storage: store.StorageName(), Organisations: organisations, GeneratedAt: time.Now().UTC(),
	}
	for _, org := range organisations {
		report.OpenTasks += org.OpenCount
		report.CompletedTasks += org.CompletedCount
		report.TotalTasks += org.TotalCount
	}
	if recipient == "" {
		return report, nil
	}
	_, err = sendEmail(ctx, client, custd.NotifyRequest{
		// Custd sends each source key once, so every run needs its own.
		SourceKey:      "daily-digest:" + rand.Text(),
		EventKey:       "task.daily_digest",
		RecipientEmail: recipient,
		Title:          fmt.Sprintf("Daily task digest: %d open tasks", report.OpenTasks),
		Body: fmt.Sprintf("Daily digest across %d organisations: %d open, %d completed (%d total).",
			len(organisations), report.OpenTasks, report.CompletedTasks, report.TotalTasks),
	})
	if err != nil {
		return DigestReport{}, fmt.Errorf("send digest: %w", err)
	}
	report.Notified = 1
	return report, nil
}
