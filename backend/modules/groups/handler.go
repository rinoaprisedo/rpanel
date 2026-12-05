package groups

import (
	"errors"

	"rpanel/backend/modules/activity_logs"
	"rpanel/backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const module = "groups"

type Handler struct{ svc *Service }

func NewHandler(db *gorm.DB) *Handler { return &Handler{svc: NewService(db)} }

func fail(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		utils.Error(c, 404, err.Error())
	case errors.Is(err, ErrBadInput):
		utils.Error(c, 400, err.Error())
	default:
		utils.Error(c, 500, "operation failed")
	}
}

// List godoc
// @Summary		List groups with their websites and containers
// @Tags			groups
// @Security		SessionCookie
// @Router			/groups [get]
func (h *Handler) List(c *gin.Context) {
	out, err := h.svc.List()
	if err != nil {
		utils.Error(c, 500, "failed to list groups")
		return
	}
	utils.Success(c, 200, "ok", out)
}

// Create godoc
// @Summary		Create a group
// @Tags			groups
// @Security		SessionCookie
// @Router			/groups [post]
func (h *Handler) Create(c *gin.Context) {
	var in Input
	if err := c.ShouldBindJSON(&in); err != nil {
		utils.Error(c, 400, "invalid request")
		return
	}
	g, err := h.svc.Create(in, utils.CurrentUserID(c))
	if err != nil {
		fail(c, err)
		return
	}
	activity_logs.Audit(c, activity_logs.ActionCreate, module, g.UUID.String(), gin.H{"name": g.Name})
	utils.Success(c, 201, "group created", g)
}

// Update godoc
// @Summary		Rename or recolor a group
// @Tags			groups
// @Security		SessionCookie
// @Router			/groups/{uuid} [put]
func (h *Handler) Update(c *gin.Context) {
	var in Input
	if err := c.ShouldBindJSON(&in); err != nil {
		utils.Error(c, 400, "invalid request")
		return
	}
	g, err := h.svc.Update(c.Param("uuid"), in, utils.CurrentUserID(c))
	if err != nil {
		fail(c, err)
		return
	}
	activity_logs.Audit(c, activity_logs.ActionUpdate, module, g.UUID.String(), gin.H{"name": g.Name})
	utils.Success(c, 200, "group updated", g)
}

// Delete godoc
// @Summary		Delete a group (its websites and containers are kept)
// @Tags			groups
// @Security		SessionCookie
// @Router			/groups/{uuid} [delete]
func (h *Handler) Delete(c *gin.Context) {
	g, err := h.svc.Delete(c.Param("uuid"), utils.CurrentUserID(c))
	if err != nil {
		fail(c, err)
		return
	}
	activity_logs.Audit(c, activity_logs.ActionDelete, module, g.UUID.String(), gin.H{"name": g.Name})
	utils.Success(c, 200, "group deleted", nil)
}

type assignReq struct {
	Kind  string `json:"kind"`
	Ref   string `json:"ref"`
	Group string `json:"group"` // group uuid; empty removes the item from its group
}

// Assign godoc
// @Summary		Put a website or container in a group (empty group removes it)
// @Tags			groups
// @Security		SessionCookie
// @Router			/groups/assign [put]
func (h *Handler) Assign(c *gin.Context) {
	var req assignReq
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "invalid request")
		return
	}
	if err := h.svc.Assign(req.Kind, req.Ref, req.Group); err != nil {
		fail(c, err)
		return
	}
	activity_logs.Audit(c, activity_logs.ActionUpdate, module, req.Group, gin.H{"kind": req.Kind, "ref": req.Ref})
	utils.Success(c, 200, "saved", nil)
}
