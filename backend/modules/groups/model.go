package groups

import "rpanel/backend/utils"

const (
	KindWebsite   = "website"
	KindContainer = "container"
	KindFolder    = "folder"
	KindCron      = "cron"
)

// Group is a named collection of websites and containers, so everything that belongs to one project can be seen together.
type Group struct {
	utils.AuditModel
	Name  string `gorm:"type:varchar(60);not null" json:"name"`
	Color string `gorm:"type:varchar(9)" json:"color"`
	Note  string `gorm:"type:varchar(255)" json:"note"`
}

func (Group) TableName() string { return "site_groups" }

// Member puts one website (Ref = website uuid), container (Ref = container name),
// file manager folder (Ref = absolute path) or cron job (Ref = job uuid) in a group.
// An item belongs to at most one group.
type Member struct {
	ID      uint64 `gorm:"primaryKey;autoIncrement" json:"-"`
	GroupID uint64 `gorm:"index;not null" json:"-"`
	Kind    string `gorm:"type:varchar(10);not null;uniqueIndex:idx_group_member" json:"kind"`
	Ref     string `gorm:"type:varchar(500);not null;uniqueIndex:idx_group_member" json:"ref"`
}

func (Member) TableName() string { return "site_group_members" }
