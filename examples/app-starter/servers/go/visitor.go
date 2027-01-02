package main

import (
	"net/http"
	"os"
	"strings"

	custd "github.com/haakco/custd-sdk-go/v3"
)

// visitorAnswer is who Custd says is calling, both ways. A null way could not tell.
type visitorAnswer struct {
	Address   *string `json:"address"`
	Signed    *string `json:"signed"`
	Forwarded *string `json:"forwarded"`
}

// showVisitor reads the caller's address the two ways a hosted app can. Use the address for rate
// limits and abuse controls, never one the caller can choose.
func showVisitor(w http.ResponseWriter, r *http.Request) {
	answer := visitorAnswer{}
	// The signed header: Custd signs the address, and the app holds only the public key.
	if address, ok := custd.VerifyVisitorAddress(custd.VisitorAddressInput{
		PublicKey:     os.Getenv(custd.VisitorPublicKeyEnv),
		EnvironmentID: os.Getenv("CUSTD_ENVIRONMENT_ID"),
		Header:        r.Header.Get(custd.VisitorAddressHeader),
	}); ok {
		answer.Signed = &address
	}
	// The forwarded chain: read from the right, past Custd's proxies.
	if address, ok := custd.ForwardedVisitorAddress(
		strings.Join(r.Header.Values("X-Forwarded-For"), ","), os.Getenv(custd.TrustedProxyCIDRsEnv),
	); ok {
		answer.Forwarded = &address
	}
	answer.Address = answer.Signed
	if answer.Address == nil {
		answer.Address = answer.Forwarded
	}
	writeJSON(w, http.StatusOK, answer)
}
