import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

function Modal({ open, onClose, title, description, icon: Icon, children, size = 'md' }) {
  if (!open) return null
  const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-6xl' }

  // Rendered via portal into document.body so the fixed-position overlay
  // always covers the true viewport, regardless of any ancestor establishing
  // its own stacking/containing context (transform, filter, etc.).
  return createPortal(
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${sizes[size]} modal-panel max-h-[90vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-surface-card`}
      >
        <div className="modal-hero flex items-center gap-4 px-[26px] py-5">
          {Icon && (
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center border border-paper/20 text-accent">
              <Icon size={22} />
            </div>
          )}
          <div className="relative min-w-0 flex-1">
            <h3 className="text-lg font-medium leading-tight tracking-[-.02em] text-paper">{title}</h3>
            {description && <p className="mt-0.5 font-mono text-[12px] text-paper/60">{description}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="relative p-1.5 text-paper/70 transition-colors hover:bg-paper/15 hover:text-paper"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-[26px] py-6 has-[.modal-footer]:pb-0">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export default Modal
