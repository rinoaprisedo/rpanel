package groups

import (
	"errors"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func newSvc(t *testing.T) *Service {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&Group{}, &Member{}); err != nil {
		t.Fatal(err)
	}
	return NewService(db)
}

// Gin panics at registration on conflicting wildcard routes (/assign vs /:uuid).
func TestRoutesRegister(t *testing.T) {
	gin.SetMode(gin.TestMode)
	allow := func(string, string) gin.HandlerFunc { return func(c *gin.Context) { c.Next() } }
	NewHandler(nil).RegisterRoutes(gin.New().Group("/api/v1"), allow)
}

func TestCreateValidation(t *testing.T) {
	s := newSvc(t)
	for _, in := range []Input{{Name: "  "}, {Name: "x", Color: "red"}} {
		if _, err := s.Create(in, nil); !errors.Is(err, ErrBadInput) {
			t.Errorf("Create(%+v) = %v, want ErrBadInput", in, err)
		}
	}
	if _, err := s.Create(Input{Name: " My   Project "}, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Create(Input{Name: "my project"}, nil); !errors.Is(err, ErrBadInput) {
		t.Errorf("duplicate name (case-insensitive) = %v, want ErrBadInput", err)
	}
}

func TestAssignMovesAndClears(t *testing.T) {
	s := newSvc(t)
	a, _ := s.Create(Input{Name: "A"}, nil)
	b, _ := s.Create(Input{Name: "B"}, nil)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(s.Assign(KindWebsite, "w1", a.UUID.String()))
	must(s.Assign(KindContainer, "db", a.UUID.String()))
	must(s.Assign(KindWebsite, "w1", b.UUID.String())) // moves, never in two groups

	v, err := s.List()
	must(err)
	if len(v) != 2 || len(v[0].Websites) != 0 || len(v[0].Containers) != 1 || len(v[1].Websites) != 1 {
		t.Fatalf("unexpected membership: %+v", v)
	}
	must(s.Assign(KindFolder, "/www/wwwroot/app/", a.UUID.String())) // cleaned to the same key as without the slash
	must(s.Assign(KindFolder, "/www/wwwroot/app", b.UUID.String()))
	if err := s.Assign(KindFolder, "relative/dir", ""); !errors.Is(err, ErrBadInput) {
		t.Errorf("relative folder = %v", err)
	}
	v, _ = s.List()
	if len(v[0].Folders) != 0 || len(v[1].Folders) != 1 || v[1].Folders[0] != "/www/wwwroot/app" {
		t.Fatalf("folder membership: %+v", v)
	}
	must(s.Assign(KindFolder, "/www/wwwroot/app", ""))
	must(s.Assign(KindCron, "job-1", b.UUID.String()))
	v, _ = s.List()
	if len(v[1].Crons) != 1 || v[1].Crons[0] != "job-1" {
		t.Fatalf("cron membership: %+v", v)
	}
	must(s.Assign(KindCron, "job-1", ""))
	must(s.Assign(KindContainer, "db", ""))
	if err := s.Assign("volume", "x", ""); !errors.Is(err, ErrBadInput) {
		t.Errorf("unknown kind = %v", err)
	}
	if err := s.Assign(KindWebsite, "w2", "nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown group = %v", err)
	}

	_, err = s.Delete(b.UUID.String(), nil)
	must(err)
	v, _ = s.List()
	if len(v) != 1 || len(v[0].Websites) != 0 {
		t.Fatalf("delete should drop the group and its memberships: %+v", v)
	}
}
