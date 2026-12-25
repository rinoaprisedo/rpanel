package seeders

import (
	"log"

	"rpanel/backend/config"
	"rpanel/backend/modules/menus"
	"rpanel/backend/modules/permissions"
	"rpanel/backend/modules/roles"
	"rpanel/backend/modules/settings"
	"rpanel/backend/modules/users"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Run seeds the superadmin role/user, default menu structure, permissions,
// and default settings. Safe to re-run (idempotent via FirstOrCreate).
func Run(db *gorm.DB) {
	superadminRole := seedSuperadminRole(db)
	seedSuperadminUser(db, superadminRole)
	if config.Cfg.AppEnv != "production" {
		seedUser(db, superadminRole, "Rino Aprisedo", "rinoaprisedo@gmail.com", "password!!")
	}
	menuIDs := seedMenus(db)
	seedPermissions(db, superadminRole.ID, menuIDs)
	seedSettings(db)
	log.Println("seed completed successfully")
}

func seedSuperadminRole(db *gorm.DB) roles.Role {
	var role roles.Role
	db.Where("name = ?", "Superadmin").Attrs(roles.Role{
		Name:         "Superadmin",
		Description:  "Full system access. Cannot be deleted or demoted.",
		IsSuperadmin: true,
	}).FirstOrCreate(&role)
	return role
}

func seedSuperadminUser(db *gorm.DB, role roles.Role) {
	var user users.User
	result := db.Where("email = ?", "admin@example.com").First(&user)
	if result.Error == nil {
		return
	}
	hashed, err := bcrypt.GenerateFromPassword([]byte("Admin@12345"), 12)
	if err != nil {
		log.Fatalf("failed to hash superadmin password: %v", err)
	}
	user = users.User{
		Name:     "Super Admin",
		Email:    "admin@example.com",
		Password: string(hashed),
		Status:   users.StatusActive,
		RoleID:   &role.ID,
	}
	if err := db.Create(&user).Error; err != nil {
		log.Fatalf("failed to seed superadmin user: %v", err)
	}
}

func seedUser(db *gorm.DB, role roles.Role, name, email, password string) {
	var user users.User
	result := db.Where("email = ?", email).First(&user)
	if result.Error == nil {
		return
	}
	hashed, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		log.Fatalf("failed to hash user password: %v", err)
	}
	user = users.User{
		Name:     name,
		Email:    email,
		Password: string(hashed),
		Status:   users.StatusActive,
		RoleID:   &role.ID,
	}
	if err := db.Create(&user).Error; err != nil {
		log.Fatalf("failed to seed user: %v", err)
	}
}

type menuDef struct {
	Name string
	Icon string
	Path string
}

func seedMenus(db *gorm.DB) []uint64 {
	removeMergedMenus(db)
	splitDashboardMenu(db)
	sections := []struct {
		Section menus.MenuSection
		Menus   []menuDef
	}{
		{
			Section: menus.MenuSection{Name: "Dashboard", Icon: "LayoutDashboard", Order: 1},
			Menus: []menuDef{
				{Name: "Monitor Server", Icon: "Activity", Path: "monitor-server"},
				{Name: "Monitor Traffic", Icon: "ChartNoAxesCombined", Path: "monitor-traffic"},
				{Name: "Groups", Icon: "Folders", Path: "groups"},
			},
		},
		{
			Section: menus.MenuSection{Name: "Hosting", Icon: "Globe", Order: 2},
			Menus: []menuDef{
				{Name: "Websites", Icon: "Globe", Path: "websites"},
				{Name: "Databases", Icon: "Database", Path: "databases"},
				{Name: "File Manager", Icon: "FolderOpen", Path: "file-manager"},
				{Name: "Logs", Icon: "ScrollText", Path: "logs"},
			},
		},
		{
			Section: menus.MenuSection{Name: "Apps & Services", Icon: "Boxes", Order: 3},
			Menus: []menuDef{
				{Name: "App Store", Icon: "Store", Path: "app-store"},
				{Name: "Docker", Icon: "Container", Path: "docker"},
				{Name: "Supervisor", Icon: "Layers", Path: "supervisor"},
				{Name: "Cron", Icon: "Clock", Path: "cron"},
			},
		},
		{
			Section: menus.MenuSection{Name: "Security", Icon: "ShieldCheck", Order: 4},
			Menus: []menuDef{
				{Name: "Firewall", Icon: "ShieldCheck", Path: "firewall"},
				{Name: "Fail2ban", Icon: "ShieldAlert", Path: "fail2ban"},
			},
		},
		{
			Section: menus.MenuSection{Name: "Server", Icon: "Server", Order: 5},
			Menus: []menuDef{
				{Name: "Terminal", Icon: "Terminal", Path: "terminal"},
				{Name: "Updates", Icon: "RefreshCw", Path: "updates"},
			},
		},
		{
			Section: menus.MenuSection{Name: "User Management", Icon: "Users", Order: 6},
			Menus: []menuDef{
				{Name: "Users", Icon: "User", Path: "users"},
				{Name: "Roles", Icon: "Shield", Path: "roles"},
				{Name: "API Keys", Icon: "KeyRound", Path: "api-keys"},
			},
		},
		{
			Section: menus.MenuSection{Name: "System", Icon: "Settings", Order: 7},
			Menus: []menuDef{
				{Name: "Menus", Icon: "Menu", Path: "menus"},
				{Name: "Settings", Icon: "Settings", Path: "settings"},
				{Name: "Activity Logs", Icon: "History", Path: "activity-logs"},
			},
		},
	}

	// Installs from before the functional grouping keep their old layout until now: the first run that
	// finds no "Hosting" section moves every menu into its new section, once. After that the layout
	// belongs to whoever edits it on the Menus page.
	var hosting int64
	db.Model(&menus.MenuSection{}).Where("name = ?", "Hosting").Count(&hosting)
	regroup := hosting == 0

	var menuIDs []uint64
	for _, s := range sections {
		var section menus.MenuSection
		db.Where("name = ?", s.Section.Name).Attrs(s.Section).FirstOrCreate(&section)
		if regroup {
			db.Model(&section).Update("order", s.Section.Order)
		}

		for i, m := range s.Menus {
			var menu menus.Menu
			db.Where("path = ?", m.Path).Attrs(menus.Menu{
				MenuSectionID: section.ID,
				Name:          m.Name,
				Icon:          m.Icon,
				Path:          m.Path,
				Order:         i + 1,
				IsActive:      true,
			}).FirstOrCreate(&menu)
			if regroup {
				db.Model(&menu).Updates(map[string]any{"menu_section_id": section.ID, "order": i + 1})
			}
			menuIDs = append(menuIDs, menu.ID)
		}
	}
	moveGroupsMenu(db)
	placeGroupsAfterTraffic(db)
	return menuIDs
}

// moveGroupsMenu moves the Groups menu from Hosting to Dashboard on installs that predate the move. It runs
// once (tracked by a setting) so a later move by hand on the Menus page is respected.
func moveGroupsMenu(db *gorm.DB) {
	const key = "migrated_groups_menu"
	var done int64
	db.Model(&settings.Setting{}).Where("key = ?", key).Count(&done)
	if done > 0 {
		return
	}
	var dash menus.MenuSection
	var groups menus.Menu
	if db.Where("name = ?", "Dashboard").First(&dash).Error == nil && db.Where("path = ?", "groups").First(&groups).Error == nil && groups.MenuSectionID != dash.ID {
		var last int
		db.Model(&menus.Menu{}).Where("menu_section_id = ?", dash.ID).Select("COALESCE(MAX(`order`), 0)").Scan(&last)
		db.Model(&groups).Updates(map[string]any{"menu_section_id": dash.ID, "order": last + 1})
	}
	db.Create(&settings.Setting{Key: key, Value: "true", Type: settings.TypeBoolean})
}

// placeGroupsAfterTraffic puts Groups right below Monitor Traffic. Older installs gave the two the same
// order (or Groups came first), so the sidebar showed them in no fixed sequence. Runs once, so a later
// reorder on the Menus page is respected.
func placeGroupsAfterTraffic(db *gorm.DB) {
	const key = "migrated_groups_after_traffic"
	var done int64
	db.Model(&settings.Setting{}).Where("key = ?", key).Count(&done)
	if done > 0 {
		return
	}
	var traffic, groups menus.Menu
	if db.Where("path = ?", "monitor-traffic").First(&traffic).Error == nil && db.Where("path = ?", "groups").First(&groups).Error == nil {
		db.Model(&menus.Menu{}).Where("menu_section_id = ? AND `order` > ? AND id <> ?", traffic.MenuSectionID, traffic.Order, groups.ID).
			Update("order", gorm.Expr("`order` + 1"))
		db.Model(&groups).Updates(map[string]any{"menu_section_id": traffic.MenuSectionID, "order": traffic.Order + 1})
	}
	db.Create(&settings.Setting{Key: key, Value: "true", Type: settings.TypeBoolean})
}

func seedPermissions(db *gorm.DB, roleID uint64, menuIDs []uint64) {
	for _, menuID := range menuIDs {
		var perm permissions.Permission
		db.Where("role_id = ? AND menu_id = ?", roleID, menuID).Attrs(permissions.Permission{
			RoleID:    roleID,
			MenuID:    menuID,
			CanView:   true,
			CanCreate: true,
			CanEdit:   true,
			CanDelete: true,
		}).FirstOrCreate(&perm)
	}
}

func seedSettings(db *gorm.DB) {
	defaults := map[string]settings.SettingType{
		"app_name":         settings.TypeString,
		"app_logo":         settings.TypeFile,
		"app_favicon":      settings.TypeFile,
		"primary_color":    settings.TypeString,
		"maintenance_mode": settings.TypeBoolean,
	}
	values := map[string]string{
		"app_name":         "RPanel",
		"app_logo":         "",
		"app_favicon":      "",
		"primary_color":    "#0a0a0a",
		"maintenance_mode": "false",
	}
	for key, t := range defaults {
		var s settings.Setting
		db.Where("key = ?", key).Attrs(settings.Setting{Key: key, Value: values[key], Type: t}).FirstOrCreate(&s)
	}
	// Installs created before the RPanel branding still hold the boilerplate
	// defaults; replace those, but never a value somebody chose themselves.
	for key, old := range map[string]string{"app_name": "BaseProject", "primary_color": "#35494d"} {
		db.Model(&settings.Setting{}).Where("key = ? AND value = ?", key, old).Update("value", values[key])
	}
	// The default look moved from red to ink on paper. sidebar_color only exists once somebody saved a theme in
	// Settings, so without it #de0202 is the old default; with it, red was picked on purpose and stays.
	var themed int64
	db.Model(&settings.Setting{}).Where("key = ?", "sidebar_color").Count(&themed)
	if themed == 0 {
		db.Model(&settings.Setting{}).Where("key = ? AND value = ?", "primary_color", "#de0202").Update("value", values["primary_color"])
	}
}

// removeMergedMenus drops the standalone "menu-sections" menu (its screen is
// now a tab of Menus) together with the permission rows that pointed at it.
func removeMergedMenus(db *gorm.DB) {
	var old menus.Menu
	if db.Where("path = ?", "menu-sections").First(&old).Error != nil {
		return
	}
	db.Unscoped().Where("menu_id = ?", old.ID).Delete(&permissions.Permission{})
	db.Delete(&old)
}

// splitDashboardMenu turns the old "Dashboard" menu (path "/") into "Monitor Server" in place, so every role keeps
// its permission, and gives the new "Monitor Traffic" menu the same permissions as the old one.
func splitDashboardMenu(db *gorm.DB) {
	var old menus.Menu
	if db.Where("path = ?", "/").First(&old).Error != nil {
		return
	}
	var exists int64
	db.Model(&menus.Menu{}).Where("path = ?", "monitor-server").Count(&exists)
	if exists > 0 {
		return
	}
	db.Model(&old).Updates(map[string]any{"name": "Monitor Server", "icon": "Activity", "path": "monitor-server"})
	var traffic menus.Menu
	db.Where("path = ?", "monitor-traffic").Attrs(menus.Menu{
		MenuSectionID: old.MenuSectionID, Name: "Monitor Traffic", Icon: "ChartNoAxesCombined", Path: "monitor-traffic", Order: old.Order + 1, IsActive: true,
	}).FirstOrCreate(&traffic)
	var perms []permissions.Permission
	db.Where("menu_id = ?", old.ID).Find(&perms)
	for _, p := range perms {
		var n int64
		db.Model(&permissions.Permission{}).Where("role_id = ? AND menu_id = ?", p.RoleID, traffic.ID).Count(&n)
		if n == 0 {
			db.Create(&permissions.Permission{RoleID: p.RoleID, MenuID: traffic.ID, CanView: p.CanView, CanCreate: p.CanCreate, CanEdit: p.CanEdit, CanDelete: p.CanDelete})
		}
	}
}
