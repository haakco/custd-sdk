package main

import (
	"bytes"
	"cmp"
	"net/http"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	custd "github.com/haakco/custd-sdk-go/v3"
)

const maxAttachmentBytes = 10 << 20

// uploadAttachment stores the request body, whatever its type, as the task's one attachment.
func (s *Server) uploadAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	task, err := s.findTask(r, p)
	if err != nil {
		return err
	}
	filename, err := attachmentName(r.Header.Get("X-Filename"))
	if err != nil {
		return err
	}
	content, err := readBody(w, r, maxAttachmentBytes)
	if err != nil {
		return err
	}
	if len(content) == 0 {
		return refuse(http.StatusBadRequest, "invalid_attachment")
	}
	stored, err := s.custd.App.Files.UploadFile(r.Context(), p.OrganisationID, bytes.NewReader(content), custd.UploadFileOptions{
		Profile:             "document",
		Filename:            filename,
		DeclaredContentType: cmp.Or(r.Header.Get("Content-Type"), "application/octet-stream"),
	})
	if err != nil {
		return custdFailed("upload_failed", err)
	}
	task, err = s.store.SetAttachment(r.Context(), p.OrganisationID, task.ID, stored.FileID, stored.OriginalFilename)
	return writeTask(w, http.StatusOK, task, err)
}

// attachmentName decodes X-Filename. The web app percent-encodes it, because a header cannot carry every letter.
func attachmentName(header string) (string, error) {
	name, err := url.PathUnescape(header)
	if err != nil || !utf8.ValidString(name) || strings.ContainsFunc(name, unicode.IsControl) {
		return "", refuse(http.StatusBadRequest, "invalid_filename")
	}
	return cmp.Or(strings.TrimSpace(name), "attachment.bin"), nil
}

// linkAttachment gives the browser a short-lived link, so files never pass through this server.
func (s *Server) linkAttachment(w http.ResponseWriter, r *http.Request, p custd.ApplicationPrincipal) error {
	task, err := s.findTask(r, p)
	if err != nil {
		return err
	}
	if task.AttachmentFileID == "" {
		return errTaskNotFound
	}
	grant, err := s.custd.App.Files.CreateDownloadGrant(r.Context(), p.OrganisationID, task.AttachmentFileID,
		custd.CreateDownloadGrantRequest{Disposition: "attachment", TTLSeconds: 300})
	if err != nil {
		return custdFailed("grant_failed", err)
	}
	return writeJSON(w, http.StatusOK, map[string]string{"downloadUrl": grant.DownloadURL})
}
