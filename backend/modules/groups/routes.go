package groups

import "github.com/gin-gonic/gin"

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, guard func(menuPath, action string) gin.HandlerFunc) {
	const m = "groups"
	g := rg.Group("/groups")
	g.GET("", guard(m, "view"), h.List)
	g.POST("", guard(m, "create"), h.Create)
	g.PUT("/assign", guard(m, "edit"), h.Assign)
	g.PUT("/:uuid", guard(m, "edit"), h.Update)
	g.DELETE("/:uuid", guard(m, "delete"), h.Delete)
}
