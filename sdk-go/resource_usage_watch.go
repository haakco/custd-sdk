package custd

import (
	"context"
	"iter"
	"time"
)

const (
	// resourceUsageMinInterval keeps an answer without a usable interval from becoming a tight loop.
	resourceUsageMinInterval = 5 * time.Second
	// resourceUsageFirstInterval is the wait after a read that failed before any reading arrived.
	resourceUsageFirstInterval = 15 * time.Second
	// resourceUsageSettle gives a sample time to arrive before it is asked for.
	resourceUsageSettle = 500 * time.Millisecond
)

// WatchResourceUsage reads live usage now and again each time a new sample is due, until ctx is
// canceled or the loop breaks:
//
//	read := func(ctx context.Context) (*custd.ResourceUsageLive, error) {
//		return client.AppHosting.UsageLive(ctx, environment, custd.ResourceUsageSpeedStandard)
//	}
//	for live, err := range custd.WatchResourceUsage(ctx, read) { ... }
//
// A failed read yields its error and no reading; the watch then goes on after one interval, so
// break to end it. Canceling ctx ends the loop without an error.
func WatchResourceUsage(ctx context.Context, read func(context.Context) (*ResourceUsageLive, error)) iter.Seq2[*ResourceUsageLive, error] {
	return func(yield func(*ResourceUsageLive, error) bool) {
		interval := resourceUsageFirstInterval
		for ctx.Err() == nil {
			live, err := read(ctx)
			if err != nil && ctx.Err() != nil {
				return
			}
			delay := interval
			if err != nil {
				live = nil
			} else {
				interval = resourceUsageInterval(*live)
				delay = resourceUsageDelay(*live, time.Now())
			}
			if !yield(live, err) || !waitFor(ctx, delay) {
				return
			}
		}
	}
}

// resourceUsageDelay is the time until the next sample, or one interval when the clocks disagree.
func resourceUsageDelay(live ResourceUsageLive, now time.Time) time.Duration {
	interval := resourceUsageInterval(live)
	if wait := live.NextSampleAt.Sub(now); wait > 0 && wait <= interval {
		return wait + resourceUsageSettle
	}
	return interval
}

func resourceUsageInterval(live ResourceUsageLive) time.Duration {
	return max(time.Duration(live.IntervalSeconds)*time.Second, resourceUsageMinInterval)
}

// waitFor reports whether the whole delay passed before ctx was canceled.
func waitFor(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
