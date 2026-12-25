package custd

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"
)

type CampaignContactCSVExport struct {
	Content   []byte
	NextAfter string
}

// ImportContactsCSV imports one CSV atomically. A refused batch returns its typed
// refusals alongside the HTTP error. The server does not change email consent.
func (c *CampaignEmailAdminClient) ImportContactsCSV(
	ctx context.Context, companySlug string, content []byte,
) (*CampaignContactCSVImport, error) {
	client := c.admin.client
	response, err := c.exchangeContactsCSV(ctx, &bufferedRequest{
		Method: http.MethodPost, URL: c.contactsCSVURL(companySlug) + "/import", Body: content,
		Headers: client.withCredentials(map[string]string{"Content-Type": "text/csv"}),
	})
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusUnprocessableEntity {
		if err := client.checkStatus(response.StatusCode, response.Body); err != nil {
			return nil, err
		}
	}
	var result CampaignContactCSVImport
	if err := decodeAdminResponse(response.Body, &result); err != nil {
		return nil, err
	}
	return &result, client.checkStatus(response.StatusCode, response.Body)
}

// ExportContactsCSV reads one importable CSV page. Pass NextAfter to continue.
func (c *CampaignEmailAdminClient) ExportContactsCSV(
	ctx context.Context, companySlug, after string,
) (*CampaignContactCSVExport, error) {
	client := c.admin.client
	requestURL := c.contactsCSVURL(companySlug) + "/export"
	if after != "" {
		requestURL += "?" + (url.Values{"after": {after}}).Encode()
	}
	response, err := c.exchangeContactsCSV(ctx, &bufferedRequest{
		Method: http.MethodGet, URL: requestURL,
		Headers: client.withCredentials(map[string]string{"Accept": usageExportAccept}),
	})
	if err != nil {
		return nil, err
	}
	if err := client.checkStatus(response.StatusCode, response.Body); err != nil {
		return nil, err
	}
	return &CampaignContactCSVExport{
		Content: response.Body, NextAfter: response.Header.Get("X-Custd-Next-Cursor"),
	}, nil
}

// ExportCampaignMessageArchives downloads archived campaign messages as NDJSON bytes.
func (c *CampaignEmailAdminClient) ExportCampaignMessageArchives(
	ctx context.Context, companySlug, recipient, deliveryUUID string,
) ([]byte, error) {
	client := c.admin.client
	requestURL := strings.TrimRight(client.config.BaseURL, "/") + "/api/v1/campaign-email/archives/" + url.PathEscape(companySlug) + "/export"
	query := url.Values{}
	if recipient != "" {
		query.Set("recipient", recipient)
	}
	if deliveryUUID != "" {
		query.Set("deliveryUuid", deliveryUUID)
	}
	if encoded := query.Encode(); encoded != "" {
		requestURL += "?" + encoded
	}
	response, err := c.exchangeContactsCSV(ctx, &bufferedRequest{
		Method: http.MethodGet, URL: requestURL,
		Headers: client.withCredentials(map[string]string{"Accept": "application/x-ndjson"}),
	})
	if err != nil {
		return nil, err
	}
	if err := client.checkStatus(response.StatusCode, response.Body); err != nil {
		return nil, err
	}
	return response.Body, nil
}

func (c *CampaignEmailAdminClient) contactsCSVURL(companySlug string) string {
	return strings.TrimRight(c.admin.client.config.BaseURL, "/") + "/api/v1/campaign-email/contacts/" + url.PathEscape(companySlug)
}

func (c *CampaignEmailAdminClient) exchangeContactsCSV(ctx context.Context, request *bufferedRequest) (*bufferedResponse, error) {
	response, err := c.admin.client.exchange(ctx, request)
	if err != nil {
		return nil, fmt.Errorf("custd: campaign contacts CSV request failed: %w", err)
	}
	recordMetadata(ctx, response.Header.Get(requestIDHeader))
	return response, nil
}
